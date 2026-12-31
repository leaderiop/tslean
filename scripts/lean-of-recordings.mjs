#!/usr/bin/env node
/**
 * Lean compiles every program that we call translated (T-P6-722): the recorded programs of the translator's tests
 * (`packages/translate/test/recorded/`) and the fixture projects of all packages. A test compiles the programs it is about; a
 * declaration that Lean refuses in any other one is seen here, and nowhere else.
 *
 *   node scripts/lean-of-recordings.mjs                 every program
 *   node scripts/lean-of-recordings.mjs --only <text>   those whose name holds the text (a test file or a tsconfig)
 *
 * `--jobs <n>` sets how many Lean processes run (default 4, or 2 at a low `CPUWeight`). It runs each night (`nightly.yml`), not before a landing.
 * Exit 1 when Lean refuses a program that `REFUSED` does not name, or another number of those it names, or when a program ends the translator.
 */
import "./lib/memory-limit.mjs"
import { spawnSync } from "node:child_process"
import { globSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"
import { atLowWeight } from "./lib/check-slots.mjs"

const SELF = fileURLToPath(import.meta.url)
const REPO = path.resolve(path.dirname(SELF), "..")
const RECORDED = "packages/translate/test/recorded"
const TIMEOUT_MS = 600_000

/** The programs that Lean refuses, by what asks for them: how many (`programs`), and what every error of theirs says (`error`). */
export const REFUSED = [
  {
    of: "packages/translate/test/large-types.test.ts",
    programs: 10,
    error: /^\(deterministic\) timeout at |` was not compiled; `compileDecls` must run on inductive types first$/,
    why: "types just over what Lean compiles in its limit: the command reads this error and translates again without them (T-P6-448)",
  },
]

/** One text for the modules of a program: what a module imports of the program stands before it, and what one opens or sets ends with it.
 * `null` for a program without a declaration. */
export function programText(files) {
  const modules = new Map(Object.entries(files).filter(([file]) => file.endsWith(".lean") && !file.endsWith("Oracle.lean")).map(([file, text]) => [file.replace(/\.lean$/, "").replaceAll("/", "."), text]))
  const imports = new Set()
  const placed = new Set()
  const parts = []
  const place = (name) => {
    if (placed.has(name)) return
    placed.add(name)
    const text = modules.get(name)
    for (const [, imported] of text.matchAll(/^import (\S+)$/gm)) modules.has(imported) ? place(imported) : imports.add(imported)
    const body = text.replace(/^import \S+$/gm, "").trim()
    if (body !== "") parts.push(`section\n${body}\nend`)
  }
  for (const name of [...modules.keys()].sort()) place(name)
  return parts.length === 0 ? null : `${[...imports].sort().map((name) => `import ${name}`).join("\n")}\n\n${parts.join("\n\n")}\n`
}

/** What is wrong with `results` (`{ name, askers, errors }`, the messages of Lean): a refused program that `refused` does not name, and an entry of
 * `refused` that names another number of programs, unless `partial`: then only more than that are wrong. */
export function verdict(results, refused = REFUSED, partial = false) {
  const found = new Map(refused.map((entry) => [entry, 0]))
  const bad = results.filter(({ askers, errors }) => {
    if (errors.length === 0) return false
    const entry = refused.find(({ of, error }) => askers.every((asker) => asker === of) && errors.every((message) => error.test(message)))
    if (entry !== undefined) found.set(entry, found.get(entry) + 1)
    return entry === undefined
  })
  return [
    ...bad.map(({ name, errors }) => `Lean refuses ${name}: ${errors.slice(0, 3).join(" | ").replace(/\s+/g, " ").slice(0, 600)}`),
    ...[...found].filter(([{ programs }, count]) => (partial ? count > programs : count !== programs)).map(([{ of, programs }, count]) => `Lean refuses ${count} programs of ${of}, and REFUSED says ${programs}`),
  ]
}

/** The recorded programs, as `{ name, askers, modules }`: the front end does not run. */
async function* recordedPrograms(only) {
  const { decodeRecording, recordingName, testOfRequests, unpackRecording } = await import("../packages/translate/test/support/recorded-program.ts")
  const wanted = new Map()
  for (const list of globSync("requests/**/*.json", { cwd: path.join(REPO, RECORDED) }).sort()) {
    for (const entry of JSON.parse(readFileSync(path.join(REPO, RECORDED, list), "utf8"))) {
      const hash = "recording" in entry ? entry.recording : recordingName(entry)
      wanted.set(hash, new Set([...(wanted.get(hash) ?? []), testOfRequests(list)]))
    }
  }
  for (const file of readdirSync(path.join(REPO, RECORDED)).filter((each) => each.endsWith(".gz")).sort()) {
    const hash = file.replace(/\..*$/, "")
    const askers = [...(wanted.get(hash) ?? [])]
    const name = `${askers.join(", ")} (${hash.slice(0, 12)})`
    if (!name.includes(only)) continue
    const { recording } = decodeRecording(unpackRecording(readFileSync(path.join(REPO, RECORDED, file))))
    if (!("refused" in recording)) yield { name, askers, modules: recording.result.program.modules }
  }
}

/** The fixture projects of all packages that the front end reads. */
async function* fixturePrograms(only) {
  const { ProjectErrors, extractTypeValid } = await import("../packages/front/src/index.ts")
  const { stdout } = spawnSync("git", ["ls-files", "-z"], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 28 })
  for (const name of stdout.split("\0").filter((file) => /^(?:packages\/[^/]+\/test\/)?fixtures\/(?:.*\/)?tsconfig[^/]*\.json$/.test(file) && file.includes(only)).sort()) {
    try {
      yield { name, askers: [name], modules: (await extractTypeValid(path.join(REPO, name), { repoRoot: REPO })).program.modules }
    } catch (error) {
      if (!(error instanceof ProjectErrors)) throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
    }
  }
}

const moduleNames = (files) => Object.keys(files).filter((file) => file.endsWith(".lean")).map((file) => file.replace(/\.lean$/, "").replaceAll("/", "."))

/** What Lean says of those module names that it does not take ("module name 'A.Nul' is not portable: …"). A program is compiled as one
 * text, which shows none of its names. */
export async function refusedNames(names) {
  const { boundedToolchain, resolveLake } = await import("../packages/cli/src/lean/start.ts")
  const text = `import Lean.Elab.Import
def names : List String := [${names.map((name) => JSON.stringify(name)).join(", ")}]
#eval show IO Unit from do
  for name in names do
    for message in (Lean.Elab.checkModuleNamePortability name.toName (Lean.Parser.mkInputContext "" "Names.lean") 0 {}).toList do
      IO.println s!"REFUSED {← message.data.toString}"
  IO.println s!"ASKED {names.length}"
`
  const run = boundedToolchain(resolveLake(), { timeoutMs: TIMEOUT_MS }).elaborate(REPO, { name: "Names", file: "Names.lean", text })
  const said = [...run.diagnostics.map(({ message }) => message), ...run.lines].join("\n")
  if (run.exit !== 0 || !said.includes(`ASKED ${names.length}`)) throw new Error(`Lean does not judge the module names: ${said.slice(0, 500)}`)
  return [...new Set([...said.matchAll(/REFUSED (.*)/g)].map(([, message]) => message))]
}

/** Lean's errors about each program (`{ name, askers, text }`). */
export async function compiled(programs, jobs) {
  const { boundedToolchain, resolveLake } = await import("../packages/cli/src/lean/start.ts")
  const built = boundedToolchain(resolveLake(), { timeoutMs: TIMEOUT_MS }).build(REPO, ["TsLean"])
  if (built.exit !== 0) throw new Error(`TsLean does not build: ${built.lines.join("\n")}`)
  const results = programs.map(({ name, askers }) => ({ name, askers, errors: [] }))
  let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs, programs.length) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(SELF, { workerData: { leanOfRecordings: true } })
    let id = -1
    const more = () => {
      id = next++
      if (id >= programs.length) return void worker.terminate().then(resolve, reject)
      worker.postMessage(programs[id].text)
    }
    worker.on("message", (errors) => {
      results[id].errors = errors
      more()
    })
    worker.on("error", reject)
    more()
  })))
  return results
}

if (!isMainThread && workerData?.leanOfRecordings === true) {
  const { boundedToolchain, resolveLake } = await import("../packages/cli/src/lean/start.ts")
  const lean = boundedToolchain(resolveLake(), { timeoutMs: TIMEOUT_MS })
  parentPort.on("message", (text) => {
    const run = lean.elaborate(REPO, { name: "Program", file: "Program.lean", text })
    // An error that Lean gives a name of its own, `error(lean.invalidField): …`, is no diagnostic of the port: it is one of the other lines.
    const errors = [...run.diagnostics.filter(({ severity }) => severity === "error").map(({ message }) => message), ...run.lines.filter((line) => /: error\([\w.]+\): /.test(line)).map((line) => line.replace(/^.*?: error/, "error"))]
    parentPort.postMessage(run.exit === 0 || errors.length > 0 ? errors : [`Lean ends with ${run.exit}: ${run.lines.slice(-3).join(" | ")}`])
  })
}

async function main(args) {
  const usage = () => (console.error("usage: node scripts/lean-of-recordings.mjs [--only <text>] [--jobs <n>]"), 2)
  let only = ""
  let jobs = atLowWeight() ? 2 : 4
  for (let i = 0; i < args.length; i += 2) {
    const value = args[i + 1]
    if (args[i] === "--only" && value) only = value
    else if (args[i] === "--jobs" && /^[1-9]\d*$/.test(value ?? "")) jobs = Number(value)
    else return usage()
  }
  const startedAt = Date.now()
  const minutes = () => `${((Date.now() - startedAt) / 60_000).toFixed(1)} min`
  const { translate } = await import("../packages/translate/src/index.ts")
  const failures = []
  const programs = new Map() // by text: many tests ask for the same one
  const names = new Set()
  let functions = 0
  for (const source of [recordedPrograms(only), fixturePrograms(only)]) {
    for await (const { name, askers, modules } of source) {
      let translation
      try {
        translation = translate(modules)
      } catch (error) {
        failures.push(`the translator ends at ${name}: ${error instanceof Error ? error.message : String(error)}`)
        continue
      }
      for (const module of moduleNames(translation.files)) names.add(module)
      const text = programText(translation.files)
      if (text === null) continue
      const known = programs.get(text)
      if (known !== undefined) {
        known.askers.push(...askers)
        continue
      }
      programs.set(text, { name, askers: [...askers], text })
      for (const outcome of translation.declarations.values()) if (outcome.status === "emitted") functions++
    }
  }
  if (programs.size === 0) return console.error(`lean-of-recordings: no program has ${JSON.stringify(only)} in its name`), 2
  console.log(`lean-of-recordings: ${programs.size} programs with ${functions} emitted declarations (${minutes()})`)
  const results = await compiled([...programs.values()], jobs)
  failures.push(...await refusedNames([...names].sort()))
  failures.push(...verdict(results, REFUSED, only !== ""))
  for (const failure of failures) console.error(`lean-of-recordings: ${failure}`)
  for (const { of, why } of REFUSED) console.log(`lean-of-recordings: ${results.filter(({ askers, errors }) => errors.length > 0 && askers.includes(of)).length} refused of ${of}: ${why}`)
  console.log(`lean-of-recordings: Lean accepts ${results.filter(({ errors }) => errors.length === 0).length} of ${results.length} programs; ${failures.length} failure(s) (${minutes()}, ${jobs} jobs)`)
  return failures.length === 0 ? 0 : 1
}

if (isMainThread && import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main(process.argv.slice(2))
