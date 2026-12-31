/**
 * The part of the DRT mutation check that decides a result (T-P4-07, T-RUN-11, T-P4-28; split from
 * `scripts/drt-mutation.mjs` by T-P6-402): it applies a mutant to a scratch copy of the Lean tree, builds the oracle, runs
 * the gate on it and judges the report.
 *
 * This module and all it imports are an input of EVERY result of `.reports/tsl/drt/mutation.json`
 * (`scripts/lib/drt-mutation-key.mjs`): a change here makes all of them stale, and repeating them takes hours. What does
 * not decide a result (the list of the mutants, the totals, the messages, the comparison of keys) belongs in
 * `scripts/drt-mutation.mjs`. What decides one belongs here: there it would be an input that no key sees.
 */
import { spawn, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { CORPUS } from "../../packages/cli/src/pipeline/layout.ts"
import { outsideDrift } from "../../packages/drt/src/report.ts"
import { writeRunGoldens } from "./drt-goldens.mjs"
import { whenRead } from "./last-words.mjs"
import { leanRunText } from "./lean-run.mjs"

/** The Lean toolchain (D-12 L1: through the port), resolved on first use. */
let toolchain = null
const lean = () => (toolchain ??= processToolchain(resolveLake()))
const MUTANT_MODULE = "TsLeanCorpus.Mutant"

/** The mutated text of every file a post-state mutant edits, `Map(file → text)`, from the original `byFile` texts. */
export function postMutantTexts(mutant, byFile) {
  const out = new Map()
  // Every edit addresses a line of the ORIGINAL text (an edited line may become two): split once per file.
  for (const file of new Set(mutant.edits.map((e) => e.file))) {
    const text = byFile.get(file)
    if (text === undefined) throw new Error(`no text for ${file}`)
    const lines = text.split("\n")
    for (const edit of mutant.edits.filter((e) => e.file === file)) {
      if (lines[edit.line - 1] !== edit.original) throw new Error(`stale site ${mutant.id}`)
      lines[edit.line - 1] = edit.mutated
    }
    out.set(file, lines.join("\n"))
  }
  return out
}

/** The status of a post-state mutant from the DRT report of the run against its oracle. KILLED only by a confirmed
 * divergence of the kind its class expects on the mutated declaration itself (`post-short`: a harness failure of it): a
 * divergence of a caller alone proves nothing about the post-state channel. */
export function judgePost(mutant, report) {
  const mine = report.divergences.filter((d) => d.key === mutant.key && d.status === "confirmed" && mutant.expected.includes(d.kind)).sort((a, b) => a.caseIndex - b.caseIndex)
  if (mine.length > 0) {
    const d = mine[0]
    return { status: "killed", killedBy: { key: d.key, kind: d.kind, casesToDetect: d.caseIndex + 1, occurrences: d.occurrences, minimalInput: d.minimal?.input ?? d.input, node: d.minimal?.node ?? null, lean: d.minimal?.lean ?? null, detail: d.minimal?.detail ?? d.detail } }
  }
  const harness = report.harness.filter((h) => h.key === mutant.key).sort((a, b) => a.caseIndex - b.caseIndex)
  if (mutant.expected.includes("harness") && harness.length > 0) {
    return { status: "killed", killedBy: { key: harness[0].key, kind: "harness", casesToDetect: harness[0].caseIndex + 1, occurrences: harness.length, minimalInput: harness[0].input, node: null, lean: null, detail: harness[0].detail } }
  }
  const seen = [...report.divergences.filter((d) => d.key === mutant.key).map((d) => `${d.status} ${d.kind}`), ...harness.map((h) => `harness: ${h.detail}`)]
  return { status: "survived", detail: `no ${mutant.expected.join(" / ")} of ${mutant.key} was reported${seen.length === 0 ? "" : ` (saw: ${seen.slice(0, 3).join("; ")})`}` }
}

/** A scratch Lean project: the repository's `lean/` and lake files, and a
 * clone of its `.lake` build (so only mutated modules rebuild). `mutantLean`: the module of the buggy definitions. */
function makeScratch(root, mutantLean, from) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-"))
  const src = from ?? root
  for (const entry of ["lean", "lakefile.toml", "lean-toolchain", "lake-manifest.json", ".lake"]) {
    const p = join(src, entry)
    if (!existsSync(p)) continue
    if (process.platform === "darwin" && spawnSync("cp", ["-cR", p, join(dir, entry)]).status === 0) continue
    cpSync(p, join(dir, entry), { recursive: true })
  }
  writeFileSync(join(dir, "lean/TsLeanCorpus/Mutant.lean"), mutantLean)
  return dir
}

/** `lake build tsl-oracle` in the scratch tree `dir`, without blocking (the jobs build in parallel): `ok` and the
 * build's text (diagnostics, then lake's other lines). A lake that could not run (a spawn error, a signal: the port's
 * `LeanToolchainError`) is a failed build whose log is the error; a missing toolchain is not a build result and throws
 * (it is resolved outside the `try`). */
const buildTree = async (dir) => {
  const tools = lean()
  try {
    const run = await tools.buildAsync(dir, ["tsl-oracle"])
    return { ok: run.exit === 0, log: leanRunText(run) }
  } catch (e) {
    return { ok: false, log: String(e) }
  }
}

/** Did Lean itself refuse a file of the tree (an error at a line of it)? A build can also fail for a reason of the machine: lake
 * or a `lean` was killed, the disk is full. That says nothing about the mutant. */
const refusedByLean = (log) => /^error: \S+\.lean:\d+:\d+: /m.test(log)

/** Run the real gate (this repository's `packages/cli`) on `modules` of the corpus under `root` against the oracle of `dir`. It reads the TSIR
 * from `args.tsir`, the copy the keys are made of. */
export function drtRun(repo, root, dir, modules, args) {
  return new Promise((done) => {
    const out = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-out-"))
    const argv = ["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--root", root, "--tsir", args.tsir, "--profile", args.profile, "--oracle", join(dir, ".lake/build/bin/tsl-oracle"), "--no-build", "--out", out]
    if (args.seed !== null) argv.push("--seed", args.seed)
    if (args.cases !== null) argv.push("--cases", args.cases)
    for (const m of modules) argv.push("--only", `v:${m}`)
    const child = spawn(process.execPath, argv, { cwd: repo, stdio: ["ignore", "pipe", "pipe"] })
    let log = ""
    child.stdout.on("data", (c) => { log += c })
    child.stderr.on("data", (c) => { log += c })
    whenRead(child, (code) => {
      let report = null
      try {
        report = JSON.parse(readFileSync(join(out, `${args.profile}.json`), "utf8"))
      } catch {
        report = null
      }
      rmSync(out, { recursive: true, force: true })
      done({ code, report, log })
    })
  })
}

/** The first Lean errors of a failed build, the scratch path hidden. */
const buildErrors = (log, dir) => log.split("\n").filter((l) => /error:/.test(l)).slice(0, 3).join(" | ").replaceAll(dir, "<scratch>")

/** Run one post-state mutant of the synthetic program in its scratch workspace `dir` (built with `oracle`): the
 * edited generated files are written, the oracle rebuilt, the program's DRT gate run in this process; the workspace is
 * restored afterwards. */
async function runSyntheticMutant(prog, dir, oracle, mutant, originals, cases, seed) {
  const texts = postMutantTexts(mutant, originals)
  const modules = [prog.PATH]
  try {
    for (const [file, text] of texts) writeFileSync(join(dir, file), text)
    const b = await buildTree(dir)
    if (!b.ok) return { status: "error", modules, detail: `the mutant does not compile: ${buildErrors(b.log, dir)}` }
    const report = await prog.runProgram(oracle, cases, seed)
    const t = report.totals
    return { modules, run: { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness }, ...judgePost(mutant, report) }
  } finally {
    for (const file of texts.keys()) writeFileSync(join(dir, file), originals.get(file))
  }
}

/** The post-state mutants of the synthetic backward program: `jobs` scratch workspaces (the program's own Lake
 * workspace, built against a scratch clone of this repository, never the repository itself), the unmutated program
 * first (it must pass the gate), then the mutants. */
async function runSynthetic(prog, root, mutantLean, base, mutants, args, record, trees) {
  const originals = new Map(prog.programLean().map((f) => [f.file, f.text]))
  const cases = args.cases === null ? prog.CASES : Number(args.cases)
  const seed = args.seed === null ? prog.SEED : Number(args.seed)
  let repository = base
  if (repository === null) {
    repository = makeScratch(root, mutantLean)
    trees.push(repository)
  }
  const workspaces = []
  for (let i = 0; i < args.jobs; i += 1) {
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-program-"))
    trees.push(dir)
    try {
      workspaces.push({ dir, oracle: prog.buildOracleIn(dir, null, repository) })
    } catch (e) {
      return { error: `the unmutated synthetic backward program does not build: ${e instanceof Error ? e.message : String(e)}` }
    }
  }
  const unmutated = await prog.runProgram(workspaces[0].oracle, cases, seed)
  if (unmutated.verdict !== "pass") return { error: `the UNMUTATED synthetic backward program fails the gate; mutants cannot be scored (${unmutated.totals.divergences} divergence(s), ${unmutated.totals.harness} harness failure(s))` }
  let next = 0
  await Promise.all(workspaces.map(async ({ dir, oracle }) => {
    while (next < mutants.length) {
      const m = mutants[next++]
      record(m, await runSyntheticMutant(prog, dir, oracle, m, originals, cases, seed))
    }
  }))
  return { baseline: { seed, casesPerFunction: cases } }
}

const addImport = (text) => (text.includes(`import ${MUTANT_MODULE}\n`) ? text : text.replace(/^(import [^\n]+\n)(?!import )/m, `$1import ${MUTANT_MODULE}\n`))

/** The edits of one mutant: [{ file, text }] (whole-file replacements). */
function editsOf(mutant, byFile) {
  if (mutant.kind === "post-state") return [...postMutantTexts(mutant, byFile)].map(([file, text]) => ({ file, text }))
  if (mutant.kind === "model") return mutant.edits.map((e) => ({ file: e.file, text: addImport(e.text) }))
  const lines = byFile.get(mutant.file).split("\n")
  if (lines[mutant.line - 1] !== mutant.original) throw new Error(`stale site ${mutant.id}`)
  lines[mutant.line - 1] = mutant.mutated
  const text = lines.join("\n")
  return [{ file: mutant.file, text: mutant.needsMutantModule ? addImport(text) : text }]
}

/** What a result says of the cases that were cut short in its run (EL-COMP-009 §8.5): nothing when there were none. The
 * difference a mutant makes may be in one of them. */
const cutText = (cut) => `${cut} case(s) had no end and were stopped early, after others of the same function: the difference may be in one of them`

/** The status of a corpus mutant from the DRT report of its run (`report`, on `modules`) and of the unmutated run
 * (`baseline`, the same run parameters; `null` when no corpus mutant needed one). The gate decides, in its order: a
 * confirmed divergence kills; a flaky or harness record is an `error`; an outside count above the unmutated run's is the
 * outside pin's drift (EL-COMP-009 §8.6, `outsideDrift`, the function check-step 80 applies against the committed PR
 * report) and kills too (T-P4-13: kind `outside-drift`, the first rise in report order). What survives is split by the
 * baseline: `uncompared` (no case of the modules that can reach the mutant is compared there: every case outside the
 * model, e.g. `none:external`, or no runnable declaration: the gate cannot see it whatever the inputs; and, for a
 * translator mutant, `declarations` given (T-P4-28, {@link declarationReachers}), no case of the declarations that can
 * reach its declaration is compared there: a declaration the gate does not run, e.g. one with an `unknown` parameter,
 * that no compared declaration calls), `outside-only`
 * (the outside counts moved but rose for no held reason: a fall, or a rise of a reason the pin exempts, timeouts and
 * crashes) or `survived`. */
export function judgeCorpusRun(report, baseline, modules, declarations = null) {
  const t = report.totals
  const confirmed = report.divergences.filter((d) => d.status === "confirmed")
  const cut = report.functions.reduce((n, f) => n + (f.cutShort ?? 0), 0)
  const summary = { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness, ...(cut === 0 ? {} : { cutShort: cut }) }
  if (confirmed.length > 0) {
    const first = [...confirmed].sort((a, b) => a.caseIndex - b.caseIndex || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))[0]
    return {
      status: "killed",
      modules,
      run: summary,
      killedBy: { key: first.key, kind: first.kind, casesToDetect: first.caseIndex + 1, occurrences: first.occurrences, minimalInput: first.minimal?.input ?? first.input, node: first.minimal?.node ?? null, lean: first.minimal?.lean ?? null },
    }
  }
  if (t.flaky > 0 || t.harness > 0) return { status: "error", modules, run: summary, detail: `the gate failed on flaky/harness records only (not a confirmed divergence): ${[...report.harness.map((h) => h.detail), ...report.divergences.map((d) => `${d.status} ${d.kind}`)].slice(0, 2).join("; ")}` }
  if (baseline === null) return { status: "error", modules, run: summary, detail: "no unmutated run to judge the outside counts against" }
  const drift = outsideDrift(baseline, report)
  if (typeof drift === "string") return { status: "error", modules, run: summary, detail: `the outside pin refused the unmutated run: ${drift}` }
  const first = drift.rises[0]
  if (first !== undefined) {
    return {
      status: "killed",
      modules,
      run: summary,
      killedBy: { key: first.key, kind: "outside-drift", casesToDetect: null, occurrences: first.now - first.pinned, minimalInput: null, node: null, lean: null },
      detail: drift.rises.map((x) => `${x.key}: ${x.reason} ${x.pinned} -> ${x.now}`).join("; "),
    }
  }
  const before = modules.flatMap((m) => baseline.functions.filter((f) => f.key.startsWith(`v:${m}#`)))
  if (before.every((f) => f.ok + f.throw === 0)) {
    const reasons = [...new Set([...before.map((f) => `${f.key}: ${Object.keys(f.outside).join("+") || "no case"}`), ...baseline.notRun.filter((n) => modules.some((m) => n.key.startsWith(`v:${m}#`))).map((n) => `${n.key}: ${n.reason.replace(/:.*/, "")}`)])]
    return { status: "uncompared", modules, run: summary, detail: `no case of the modules that can reach it is compared in the unmutated run (${reasons.join("; ")})` }
  }
  if (declarations !== null) {
    const reaching = baseline.functions.filter((f) => declarations.includes(f.key))
    if (reaching.every((f) => f.ok + f.throw === 0)) {
      const reasons = [...reaching.map((f) => `${f.key}: ${Object.keys(f.outside).join("+") || "no case"}`), ...baseline.notRun.filter((n) => declarations.includes(n.key)).map((n) => `${n.key}: ${n.reason.replace(/:.*/, "")}`)]
      return { status: "uncompared", modules, run: summary, detail: `no case of the declarations that can reach it is compared in the unmutated run (${reasons.join("; ")})` }
    }
  }
  const after = new Map(report.functions.map((f) => [f.key, f]))
  const shifted = before.filter((f) => JSON.stringify(after.get(f.key)?.outside) !== JSON.stringify(f.outside))
  if (shifted.length > 0) {
    return { status: "outside-only", modules, run: summary, detail: shifted.map((f) => `${f.key}: outside ${JSON.stringify(f.outside)} -> ${JSON.stringify(after.get(f.key)?.outside)}`).concat(cut === 0 ? [] : [cutText(cut)]).join("; ") }
  }
  return { status: "survived", modules, run: summary, ...(cut === 0 ? {} : { detail: cutText(cut) }) }
}

/** The record of a PR survivor (`pr`) once its nightly run is judged (`nightly`, {@link judgeCorpusRun} against the
 * unmutated nightly run of the same modules), T-P4-28. Killed there, or an error there: the nightly record, marked
 * `profile: "nightly"`, the PR run kept as `pr`. Anything else (survived, outside-only, uncompared): the PR survivor,
 * with the nightly status and run as `nightly`, so it still fails the run unless it is registered. */
export function escalated(pr, nightly) {
  if (nightly.status === "killed" || nightly.status === "error") return { ...nightly, profile: "nightly", pr: pr.run }
  return { ...pr, nightly: { status: nightly.status, run: nightly.run ?? null, ...(nightly.detail === undefined ? {} : { detail: nightly.detail }) } }
}

/** Run one mutant in scratch tree `dir` with `tools` (`build`, `drt`), on the modules `scope(mutant)` gives; the tree's sources are restored afterwards, its
 * oracle binary is not (it stays the mutant's until the tree is built again). */
async function runMutant(tools, repo, root, dir, mutant, byFile, scope, args, baseline) {
  const { build, drt } = tools
  const edits = editsOf(mutant, byFile)
  const { modules, declarations } = scope(mutant)
  try {
    for (const e of edits) writeFileSync(join(dir, e.file), e.text)
    const b = await build(dir)
    if (!b.ok) {
      const error = buildErrors(b.log, dir)
      // A post-state mutant that does not compile is a defect of its enumeration, not an inapplicable mutant.
      if (mutant.kind === "post-state") return { status: "error", modules, detail: `the mutant does not compile: ${error}` }
      // Only an error of Lean says that the mutant has no program. Any other is repeated by the next run (D-35 K2).
      if (!refusedByLean(b.log)) return { status: "error", modules, detail: `the build failed, but not on an error of Lean in a file: ${error || b.log.slice(-600)}` }
      return { status: "stillborn", modules, detail: error }
    }
    const r = await drt(repo, root, dir, modules, args)
    if (r.report === null) return { status: "error", modules, detail: `drt exited ${r.code} without a report: ${r.log.slice(-600)}` }
    if (mutant.kind === "post-state") {
      const t = r.report.totals
      return { modules, run: { cases: t.cases, agree: t.agree, outside: t.outOfModel, divergences: t.divergences, flaky: t.flaky, harness: t.harness }, ...judgePost(mutant, r.report) }
    }
    return judgeCorpusRun(r.report, baseline, modules, declarations)
  } finally {
    for (const e of edits) writeFileSync(join(dir, e.file), byFile.get(e.file))
  }
}

/** Run `mutants` of the corpus under `root` and judge each: the one way a
 * result comes to be. `byFile`: the original text of every corpus file. `scope(mutant)`: the modules its run covers and the
 * declarations that can reach it (`null`: judged on its modules alone). `tools`: `build` and `drt`, the seams of a test.
 * Resolves to the results by mutant id, with the seed and the case count of the unmutated run of the corpus and of the
 * synthetic program (null: there was none), or to null when nothing could
 * be judged (the reason is printed). */
export async function runMutants({ mutants: selected, repo, root, prog, mutantLean, byFile, scope, args: options, tools }) {
  const build = tools.build ?? buildTree
  const drt = tools.drt ?? drtRun
  const corpusSelected = selected.filter((m) => m.program !== "synthetic")
  const syntheticSelected = selected.filter((m) => m.program === "synthetic")
  const trees = []
  const results = new Map()
  let finished = 0
  const record = (m, r) => {
    results.set(m.id, r)
    finished += 1
    console.log(`drt-mutation: [${finished}/${selected.length}] ${m.id}: ${r.status}${r.killedBy ? ` (${r.killedBy.key} ${r.killedBy.kind}, case ${r.killedBy.casesToDetect ?? "-"})` : ""}${r.detail ? ` — ${r.detail}` : ""}`)
  }
  let baseline = null
  let syntheticBaseline = null
  const tsir = mkdtempSync(join(tmpdir(), "tsl-drt-mutation-tsir-"))
  const args = { ...options, tsir }
  try {
    writeRunGoldens(join(root, CORPUS.goldens), tsir)
    // The null mutant: the unmutated scratch oracle must pass the gate, or no
    // kill means anything.
    let base = null
    if (corpusSelected.length > 0) {
      base = makeScratch(root, mutantLean)
      trees.push(base)
      const b = await build(base)
      if (!b.ok) {
        console.error(`drt-mutation: the unmutated scratch oracle does not build:\n${b.log.slice(-3000)}`)
        return null
      }
      const baselineModules = [...new Set(corpusSelected.flatMap((m) => scope(m).modules))].sort()
      baseline = baselineModules.length === 0 ? null : await drt(repo, root, base, baselineModules, args)
      if (baseline !== null && (baseline.report === null || baseline.report.verdict === "fail")) {
        console.error(`drt-mutation: the UNMUTATED oracle fails the gate; mutants cannot be scored:\n${baseline.log.slice(-3000)}`)
        return null
      }
      for (let i = 1; i < args.jobs; i += 1) trees.push(makeScratch(root, mutantLean, base))
      let next = 0
      await Promise.all(trees.map(async (dir) => {
        while (next < corpusSelected.length) {
          const m = corpusSelected[next++]
          if (m.kind === "model" && m.edits.length === 0) record(m, { status: "unreachable", modules: [], detail: `no corpus reference to ${m.target}` })
          else record(m, await runMutant({ build, drt }, repo, root, dir, m, byFile, scope, args, baseline?.report ?? null))
        }
      }))
      // T-P4-28: a PR survivor is judged again under the nightly profile (the same seed, the case stream extended to
      // the nightly count): the harness the TSL-S3 gate runs. An unmutated nightly run of the survivors' modules is
      // the baseline its outside drift is judged against.
      const pending = args.profile === "pr" ? corpusSelected.filter((m) => results.get(m.id)?.status === "survived") : []
      if (pending.length > 0) {
        const nightly = { ...args, profile: "nightly", cases: null }
        const modules = [...new Set(pending.flatMap((m) => scope(m).modules))].sort()
        // `base` ran mutants, and `runMutant` restores the sources but not the binary: rebuild the unmutated oracle, or
        // the "unmutated" nightly baseline is the last mutant built there (T-P4-28 review, F1).
        const rebuilt = await build(base)
        if (!rebuilt.ok) {
          console.error(`drt-mutation: the unmutated scratch oracle does not rebuild for the nightly baseline:\n${rebuilt.log.slice(-3000)}`)
          return null
        }
        const nightlyBaseline = await drt(repo, root, base, modules, nightly)
        if (nightlyBaseline.report === null || nightlyBaseline.report.verdict !== "pass") {
          console.error(`drt-mutation: the UNMUTATED oracle fails the nightly gate; PR survivors cannot be escalated:\n${nightlyBaseline.log.slice(-3000)}`)
          return null
        }
        let next = 0
        let done = 0
        await Promise.all(trees.map(async (dir) => {
          while (next < pending.length) {
            const m = pending[next++]
            const r = escalated(results.get(m.id), await runMutant({ build, drt }, repo, root, dir, m, byFile, scope, nightly, nightlyBaseline.report))
            results.set(m.id, r)
            done += 1
            console.log(`drt-mutation: [nightly ${done}/${pending.length}] ${m.id}: ${r.nightly === undefined ? r.status : `survived (nightly: ${r.nightly.status})`}${r.killedBy ? ` (${r.killedBy.key} ${r.killedBy.kind}, case ${r.killedBy.casesToDetect ?? "-"})` : ""}${r.detail ? ` — ${r.detail}` : ""}`)
          }
        }))
      }
    }
    if (syntheticSelected.length > 0) {
      const synthetic = await runSynthetic(prog, root, mutantLean, base, syntheticSelected, args, record, trees)
      if (synthetic.error !== undefined) {
        console.error(`drt-mutation: ${synthetic.error}`)
        return null
      }
      syntheticBaseline = synthetic.baseline
    }
    const of = (report) => (report == null ? null : { seed: report.seed, casesPerFunction: report.casesPerFunction })
    return { results, corpus: of(baseline?.report), synthetic: of(syntheticBaseline) }
  } finally {
    if (!args.keep) for (const dir of [tsir, ...trees]) rmSync(dir, { recursive: true, force: true })
    else console.log(`drt-mutation: kept ${[tsir, ...trees].join(", ")}`)
  }
}
