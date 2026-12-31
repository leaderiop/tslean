#!/usr/bin/env node
/**
 * Recorded Lean scenarios (T-PIPE-03, D-07 Decision 6; check step 81).
 *
 *   node scripts/lean-scenarios.mjs --check [name…]   re-derive every recording from the real toolchain; exit 1 on any difference
 *   node scripts/lean-scenarios.mjs --write [name…]   re-record the named scenarios (all when none is named)
 *
 * A scenario (`packages/cli/test/fixtures/lean/<name>.scenario.json`, format
 * `tsl-lean-scenario/0`) is a scratch Lake workspace (`files`, with the
 * repository spelled `{{repo}}`), the driver that runs a fixed sequence of
 * toolchain operations on it, and the calls the driver made with the real
 * toolchain's normalized answers. `recordedToolchain` replays them in tests
 * without Lean; this script is the reason to trust the replay: `--check`
 * materializes every scenario in a temporary directory, runs its driver
 * against the real toolchain and lists every call whose answer differs
 * (scenario, call index, first differing field).
 *
 * A scenario records the `lean-toolchain` it was made under; `--check` refuses
 * one that differs from the repository's ("re-record after a toolchain bump").
 * `--write` overwrites `calls` (and refreshes `toolchain` and the workspace's
 * own `lean-toolchain` file); the rest of a scenario is its hand-written seed.
 * Run `--write` only to re-record deliberately, and `--check` straight after.
 * `--check` builds the library of the repository first, if it has to.
 * `--write` records nothing while the library of the repository is not built from its
 * sources as they are, and leaves a scenario as it is when a run ended for a
 * reason that is no answer of Lean (T-P6-473).
 *
 * Exit 0 all scenarios equal (or written), 1 a difference, a refused scenario or nothing to compare, 2 usage.
 */
import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { availableParallelism, tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { withCompiledJudge } from "../packages/cli/src/lean/judge.ts"
import { checkingToolchain, decodeScenario, encodeScenario, LIBRARIES, libraryIsBuilt, materializeScenario, noAnswers, recordingToolchain } from "../packages/cli/src/lean/recording.ts"
import { leave, leaveNothing, leftFiles } from "./lib/left-files.mjs"
import { DRIVERS } from "../packages/cli/test/fixtures/lean/drivers.ts"

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SCENARIOS = path.join(REPO, "packages/cli/test/fixtures/lean")
const SUFFIX = ".scenario.json"
/** The check-step that compares, by which the new recordings are left (T-P6-684). */
const STEP = "81-lean-scenarios"

const usage = () => {
  console.error("usage: node scripts/lean-scenarios.mjs --check | --write [scenario-name…]")
  return 2
}

/** Each scenario in a process of its own, at most `jobs` at a time (the elaborations dominate: ~30 s each on a loaded machine). */
function inParallel(mode, selected, jobs) {
  return new Promise((resolve) => {
    const results = new Map()
    let next = 0
    let running = 0
    const launch = () => {
      while (running < jobs && next < selected.length) {
        const name = selected[next++]
        running += 1
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), mode, "--child", name], { stdio: ["ignore", "pipe", "pipe"] })
        let out = ""
        child.stdout.on("data", (d) => (out += d))
        child.stderr.on("data", (d) => (out += d))
        child.on("close", (code) => {
          results.set(name, { code: code ?? 1, out })
          running -= 1
          if (results.size === selected.length) resolve(selected.map((n) => results.get(n)))
          else launch()
        })
      }
    }
    launch()
  })
}

/** `folder`: where the recordings are; a test gives another one. */
export async function main(argv, folder = SCENARIOS) {
  const child = argv.includes("--child")
  const [mode, ...names] = argv.filter((a) => a !== "--child")
  if (mode !== "--check" && mode !== "--write") return usage()
  const all = readdirSync(folder).filter((f) => f.endsWith(SUFFIX)).map((f) => f.slice(0, -SUFFIX.length)).sort()
  if (all.length === 0) {
    console.error(`lean-scenarios: ${folder} holds no recording, so nothing was compared`)
    return 1
  }
  for (const n of names) {
    if (!all.includes(n)) {
      console.error(`lean-scenarios: no scenario named ${n} (have: ${all.join(", ")})`)
      return 2
    }
  }
  const selected = names.length === 0 ? all : names
  if (mode === "--write" && !child && !libraryIsBuilt(processToolchain(resolveLake()), REPO)) {
    console.error("lean-scenarios: nothing is recorded: the library of this repository is not built from its sources as they are. First: lake build TsLean TsLeanCorpus")
    return 1
  }
  if (mode === "--check" && !child) {
    // Some scenarios read modules that their own build does not make, and what is missing is no other answer of Lean (T-P6-701).
    const { exit, diagnostics, lines } = await processToolchain(resolveLake()).buildAsync(REPO, LIBRARIES)
    if (exit !== 0) {
      const said = [...diagnostics.filter((d) => d.severity === "error").map((d) => `${d.file}:${d.line}: ${d.message}`), ...lines]
      console.error(`lean-scenarios: nothing was compared: the library of this repository cannot be built:\n${said.slice(-20).join("\n")}`)
      return 1
    }
  }
  if (!child && selected.length > 1) {
    const started = Date.now()
    const results = await inParallel(mode, selected, Math.max(1, Math.min(4, availableParallelism())))
    for (const r of results) process.stdout.write(r.out)
    const bad = results.filter((r) => r.code !== 0)
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    if (bad.length > 0) {
      // A scenario that is red for another reason stays so with the new recordings of the others.
      const made = leftFiles(REPO, STEP)
      if (mode === "--check" && selected.some((name, at) => results[at].code !== 0 && !made.includes(path.relative(REPO, path.join(folder, `${name}${SUFFIX}`))))) leaveNothing(REPO, STEP)
      console.error(`lean-scenarios: ${mode === "--check" ? "FAILED" : "could not write"}: ${bad.length} of ${selected.length} scenario(s) (${seconds} s)`)
      return bad.some((r) => r.code === 2) ? 2 : 1
    }
    console.log(`lean-scenarios: ${selected.length} scenario(s) ${mode === "--check" ? "equal the real toolchain's answers" : "recorded"} (${seconds} s)`)
    return 0
  }
  const repoToolchain = readFileSync(path.join(REPO, "lean-toolchain"), "utf8")
  const started = Date.now()
  const failures = []
  let asText = 0
  let real
  // Our own program as the repository compiled it: to read its text takes Lean ten seconds at each start (T-P6-783).
  const toolchain = async () => {
    const lean = await withCompiledJudge(processToolchain(resolveLake()), REPO)
    return {
      ...lean,
      inspect(workspace, program, options) {
        const run = lean.inspect(workspace, program, options)
        if (run.loaded !== true) asText += 1
        return run
      },
    }
  }
  for (const name of selected) {
    const file = path.join(folder, `${name}${SUFFIX}`)
    const t0 = Date.now()
    let scenario
    try {
      scenario = decodeScenario(readFileSync(file, "utf8"))
    } catch (error) {
      failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }
    if (scenario.name !== name) {
      failures.push(`${name}: the scenario's name is ${JSON.stringify(scenario.name)}, not its file stem`)
      continue
    }
    const driver = DRIVERS[scenario.driver]
    if (driver === undefined) {
      failures.push(`${name}: no driver ${JSON.stringify(scenario.driver)} (have: ${Object.keys(DRIVERS).join(", ")})`)
      continue
    }
    if (mode === "--check" && scenario.toolchain !== repoToolchain) {
      failures.push(`${name}: recorded under ${JSON.stringify(scenario.toolchain.trim())} but lean-toolchain is ${JSON.stringify(repoToolchain.trim())}; re-record after a toolchain bump: node scripts/lean-scenarios.mjs --write`)
      continue
    }
    if (mode === "--check" && scenario.calls.length === 0) {
      failures.push(`${name}: it records no call, so nothing was compared`)
      continue
    }
    // Materialized under the repository's pin (a --write after a bump records under the new one).
    const seed = { ...scenario, toolchain: repoToolchain, files: "lean-toolchain" in scenario.files ? { ...scenario.files, "lean-toolchain": repoToolchain } : scenario.files }
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-scenario-"))
    try {
      materializeScenario(seed, dir, { repo: REPO })
      real ??= await toolchain()
      if (mode === "--check") {
        const made = recordingToolchain(real, dir, { repo: REPO })
        const tc = checkingToolchain(made, scenario, dir, { repo: REPO })
        await driver(tc, dir, scenario.args)
        const differences = tc.differences()
        if ("lean-toolchain" in scenario.files && scenario.files["lean-toolchain"] !== scenario.toolchain) differences.push(`${name}: files["lean-toolchain"] is not the recorded toolchain`)
        failures.push(...differences)
        if (differences.length > 0 && folder === SCENARIOS && noAnswers(made.calls).length === 0) leave(REPO, STEP, path.relative(REPO, file), encodeScenario({ ...seed, calls: made.calls }))
        console.log(`lean-scenarios: ${name}: ${differences.length === 0 ? "equal" : `${differences.length} difference(s)`} (${scenario.calls.length} calls, ${((Date.now() - t0) / 1000).toFixed(1)} s)`)
      } else {
        const tc = recordingToolchain(real, dir, { repo: REPO })
        await driver(tc, dir, scenario.args)
        const wrong = noAnswers(tc.calls)
        if (wrong.length > 0) {
          failures.push(...wrong.map((w) => `${name}: not recorded: ${w}`))
          continue
        }
        writeFileSync(file, encodeScenario({ ...seed, calls: tc.calls }), "utf8")
        console.log(`lean-scenarios: ${name}: recorded ${tc.calls.length} calls (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  // The answers are the same, so nothing else would say it.
  if (mode === "--check" && asText > 0) failures.push(`${selected.join(", ")}: ${asText} time(s) Lean read the text of our own program, and not what the repository compiled: node scripts/gen-judge.mjs --check says why`)
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (failures.length > 0) {
    for (const f of failures) console.error(`lean-scenarios: ${f}`)
    if (!child) console.error(`lean-scenarios: ${mode === "--check" ? "FAILED" : "could not write"}: ${failures.length} problem(s) in ${selected.length} scenario(s) (${seconds} s)`)
    return 1
  }
  if (!child) console.log(`lean-scenarios: ${selected.length} scenario(s) ${mode === "--check" ? "equal the real toolchain's answers" : "recorded"} (${seconds} s)`)
  return 0
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2))
