import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { MODULE_CEILING } from "../scripts/lib/tslean-imports.mjs"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-557: a check-step that starts something else is red when that is red, and asks it to check, not to write. Each step runs in a folder where
 * every script and tool is a stand-in that writes down how it was called. */
const REPO = path.resolve(import.meta.dirname, "..")

/** What each step starts, in order. */
const STEPS: Readonly<Record<string, readonly string[]>> = {
  "11-dod-table.mjs": ["spec/scripts/check-dod-table.mjs"],
  "12-fixture-types.mjs": ["scripts/check-fixture-types.mjs"],
  "14-determinism.mjs": ["scripts/check-determinism.mjs"],
  "49-lean-grids.mjs": ["scripts/gen-lean-grids.mjs --check"],
  "50-lake-tslean.mjs": ["lean --version", "lake build TsLean", "lake env lean CountModules.lean"],
  "51-lake-tslean-tests.mjs": ["lake build TsLean.Tests", "scripts/check-lean-axioms.mjs TsLean"],
  "52-lake-tslean-examples.mjs": ["lake build TsLean.Examples", "scripts/check-lean-axioms.mjs TsLean.Examples"],
  "53-loop-examples.mjs": ["scripts/gen-loop-examples.mjs --check"],
  "60-typecheck-packages.mjs": ["pnpm typecheck:packages"],
  "61-typecheck-tests.mjs": ["scripts/check-test-types.mjs"],
  "70-front-hygiene.mjs": ["scripts/check-front-hygiene.mjs"],
  "71-tsir-determinism.mjs": ["scripts/check-determinism.mjs --tsir"],
  "72-tsir-goldens.mjs": ["scripts/gen-tsir-goldens.mjs --check"],
  "73-assumptions.mjs": ["scripts/check-assumptions.mjs"],
  "74-corpus-lean.mjs": ["scripts/gen-corpus-lean.mjs --check"],
  "75-lake-corpus.mjs": ["lake build TsLeanCorpus", "scripts/check-lean-axioms.mjs TsLeanCorpus"],
  "76-lake-proofs.mjs": ["lake build TsLeanProofs", "scripts/check-lean-axioms.mjs TsLeanProofs"],
  "78-lean-determinism.mjs": ["scripts/check-determinism.mjs --lean", "scripts/check-determinism.mjs --lean --self-test"],
  "79-source-maps.mjs": ["scripts/check-corpus-sourcemaps.mjs"],
  "80-lake-oracle.mjs": ["lake build tsl-oracle", "scripts/check-lean-axioms.mjs TsLeanCorpus.Oracle", "tsl-oracle"],
  "80-old-compiled-files.mjs": ["lake build EffectLean TsLeanJudge"],
  "81-lean-scenarios.mjs": ["scripts/lean-scenarios.mjs --check"],
  "82-lean-seam.mjs": ["scripts/check-lean-seam.mjs"],
  "84-translate-imports.mjs": ["scripts/check-translate-imports.mjs"],
  "85-extract-callers.mjs": ["scripts/check-extract-callers.mjs"],
  "90-report-claims.mjs": ["scripts/check-report-claims.mjs"],
}

/** Every stand-in: writes its call to `calls`, and ends as `plan.json` says for the call of that number. */
const STAND_IN = `
import { appendFileSync, readFileSync } from "node:fs"
import path from "node:path"
const root = ${JSON.stringify("ROOT")}
const { at, how } = JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8"))
const [name, ...rest] = process.argv[2]?.startsWith("tool:") ? [process.argv[2].slice(5), ...process.argv.slice(3)] : [path.relative(root, process.argv[1]), ...process.argv.slice(2)]
const calls = path.join(root, "calls")
const number = readFileSync(calls, "utf8").split("\\n").length - 1
appendFileSync(calls, [name, ...rest.map((arg) => (arg.endsWith(".lean") ? path.basename(arg) : arg))].join(" ") + "\\n")
if (number === at && how === "signal") { process.kill(process.pid, "SIGKILL"); await new Promise(() => setTimeout(() => {}, 60000)) }
if (number === at) process.exit(1)
if (name === "lean") console.log("Lean (version " + readFileSync(path.join(root, "lean-toolchain"), "utf8").trim().split(":v").pop().split(":").pop() + ", stand-in)")
if (name === "lake" && rest[0] === "env") console.log("TSL_MODULES ${MODULE_CEILING}")
if (name === "tsl-oracle") console.log('{"ok":true}')
`

/** Runs each step with each of its calls failing in turn, in one process, and prints what came out. */
const DRIVER = `
import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
const [folder, ...plans] = process.argv.slice(2)
for (const plan of plans) {
  const [step, at, how] = plan.split("|")
  writeFileSync("plan.json", JSON.stringify({ at: Number(at), how }))
  writeFileSync("calls", "")
  process.exitCode = undefined
  const { run } = await import(pathToFileURL(folder + "/" + step).href)
  let result
  try { result = await run() } catch (error) { result = "threw" }
  const red = result === "threw" || (typeof result === "number" && result !== 0) || (process.exitCode ?? 0) !== 0
  process.exitCode = 0
  console.log("RESULT " + JSON.stringify({ plan, red, calls: readFileSync("calls", "utf8").split("\\n").slice(0, -1) }))
}
`

const plansOf = (step: string): string[] => [`${step}|-1|exit`, ...STEPS[step]!.flatMap((_, at) => [`${step}|${at}|exit`, `${step}|${at}|signal`])]
let root: string
const results = new Map<string, { readonly red: boolean; readonly calls: readonly string[] }>()

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "tsl-steps-"))
  const put = (file: string, text: string, tool = false): void => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
    if (tool) chmodSync(path.join(root, file), 0o755)
  }
  const standIn = STAND_IN.replace('"ROOT"', JSON.stringify(root))
  put("stand-in.mjs", standIn)
  for (const command of Object.values(STEPS).flat()) if (command.includes("scripts/")) put(command.split(" ")[0]!, standIn)
  const tool = (name: string): string => `#!/bin/sh\nexec "${process.execPath}" "${root}/stand-in.mjs" "tool:${name}" "$@"\n`
  for (const name of ["lake", "lean", "pnpm"]) put(`bin/${name}`, tool(name), true)
  put(".lake/build/bin/tsl-oracle", tool("tsl-oracle"), true)
  put("lean-toolchain", readFileSync(path.join(REPO, "lean-toolchain"), "utf8"))
  put("lakefile.toml", `name = "steps"\n[[lean_lib]]\nname = "TsLean"\nsrcDir = "lean"\n`)
  put("lean/TsLean.lean", "import TsLean.Num\n")
  put("lean/TsLean/Examples/One.lean", "theorem one : 1 = 1 := by tsl_vcgen\n")
  put("driver.mjs", DRIVER)
  const run = runCommand(process.execPath, ["driver.mjs", path.join(REPO, "scripts/check-steps"), ...Object.keys(STEPS).flatMap(plansOf)], {
    cwd: root,
    limitMs: 200_000,
    env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, TSL_LAKE: `${root}/bin/lake` },
  })
  for (const line of run.stdout.split("\n")) {
    if (!line.startsWith("RESULT ")) continue
    const { plan, ...rest } = JSON.parse(line.slice("RESULT ".length))
    results.set(plan, rest)
  }
  if (run.code !== 0) throw new Error(`the driver ended with ${run.code}: ${run.stderr.slice(-2000)}`)
}, 240_000)
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("a check-step that starts something else", () => {
  it.each(Object.keys(STEPS))("%s is green when all of it is, and red at the first that is not", (step) => {
    expect(results.get(`${step}|-1|exit`)).toEqual({ red: false, calls: STEPS[step] })
    for (const at of STEPS[step]!.keys()) {
      const upTo = STEPS[step]!.slice(0, at + 1)
      expect(results.get(`${step}|${at}|exit`), `call ${at + 1} exits with 1`).toEqual({ red: true, calls: upTo })
      expect(results.get(`${step}|${at}|signal`), `call ${at + 1} is ended by a signal`).toEqual({ red: true, calls: upTo })
    }
  })
})
