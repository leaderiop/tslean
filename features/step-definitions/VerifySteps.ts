/**
 * Step vocabulary for the `ts-lean verify` CLI contract (REQ-EL-012,
 * BDD-S41..S45). Steps invoke the real CLI (`ts-lean verify --project`) as a
 * child process on a fresh temp project per scenario (outside the
 * repository: the project needs nothing but TypeScript), with an optional
 * proof library, and assert on the exit code, the text summary and the
 * `tsl-report/1` document it writes. The generated Lake workspace requires
 * this repository for TsLean, so the build is real Lean.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))

const TSCONFIG = JSON.stringify({
  compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true },
  include: ["./**/*.ts"],
})

const DOUBLE = "export function double(n: number): number {\n  return n * 2\n}\n"

interface ReportFailure {
  readonly message: string
  readonly ts: readonly { readonly decl: string; readonly file: string; readonly line: number; readonly column: number }[]
}
interface Report {
  readonly verdict: string
  readonly steps: readonly { readonly step: string; readonly status: string; readonly failures: readonly ReportFailure[] }[]
  readonly theorems: readonly { readonly name: string; readonly status: string; readonly kernelChecked: boolean; readonly axioms: readonly string[]; readonly about: readonly string[] }[]
  readonly declarations: readonly { readonly id: string; readonly extraction: { readonly status: string }; readonly translation: { readonly status: string }; readonly build: string }[]
}

interface VerifyRun {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
  readonly report: Report | null
  readonly wroteTsir: boolean
}

/** Per-scenario state (vitest runs with isolate:false; every Given resets it). */
let root: string | undefined
let proofLibrary: string | undefined
let lastRun: VerifyRun | undefined

function freshProject(files: Readonly<Record<string, string>>): void {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
  lastRun = undefined
  proofLibrary = undefined
  root = mkdtempSync(path.join(tmpdir(), "tsl-bdd-verify-"))
  mkdirSync(path.join(root, "project"))
  writeFileSync(path.join(root, "project", "tsconfig.json"), TSCONFIG)
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(root, "project", name), text)
}

/** `double N = M` → the Lean statement about the translated `double`. */
function leanClaim(claim: string): string {
  const m = /^double (\d+) = (\d+)$/.exec(claim)
  assert.ok(m !== null, `unsupported claim "${claim}" (expected "double <n> = <m>")`)
  return `double (ε := Empty) (JsNum.int ${m[1]}) = pure (JsNum.int ${m[2]})`
}

function writeProofs(lib: string, theorem: string, statement: string, proof: string): void {
  assert.ok(root !== undefined, "no temp project was created")
  proofLibrary = lib
  mkdirSync(path.join(root, "proofs"), { recursive: true })
  writeFileSync(
    path.join(root, "proofs", `${lib}.lean`),
    ["import TsLeanProject.Index", "", `namespace ${lib}`, "open TsLean TsLeanProject.Index", "", `theorem ${theorem} : ${statement} := by ${proof}`, "", `end ${lib}`, ""].join("\n"),
  )
}

function runVerify(withProofs: boolean): void {
  const dir = root
  assert.ok(dir !== undefined, "no temp project was created")
  const report = path.join(dir, "out", "report.json")
  const workspace = path.join(dir, "out", "workspace")
  const proofs = withProofs ? ["--proofs", proofLibrary ?? "", "--proof-dir", path.join(dir, "proofs")] : []
  try {
    const r = spawnSync(
      process.execPath,
      ["--experimental-strip-types", path.join(REPO_ROOT, "packages/cli/src/main.ts"), "verify", "--gate", "--project", path.join(dir, "project", "tsconfig.json"), "--workspace", workspace, "--report", report, ...proofs],
      { encoding: "utf8", cwd: REPO_ROOT, maxBuffer: 64 * 1024 * 1024 },
    )
    lastRun = {
      status: r.status ?? 1,
      stdout: r.stdout ?? "",
      stderr: r.stderr ?? "",
      report: existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as Report) : null,
      wroteTsir: existsSync(path.join(workspace, "tsir")),
    }
  } finally {
    // The temp project never outlives its scenario, assertion failure or not.
    rmSync(dir, { recursive: true, force: true })
    root = undefined
  }
}

function run(): VerifyRun {
  assert.ok(lastRun !== undefined, "verify did not run")
  return lastRun
}

function report(): Report {
  const r = run()
  assert.ok(r.report !== null, `no report written; stdout: ${r.stdout.slice(0, 500)} stderr: ${r.stderr.slice(0, 500)}`)
  return r.report
}

function stepOf(name: string): Report["steps"][number] {
  const s = report().steps.find((x) => x.step === name)
  assert.ok(s !== undefined, `the report has no ${name} step`)
  return s
}

export const verifySteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("a temp project whose module {string} exports the function {string}", function* (module: string, fn: string) {
    assert.equal(`${module}#${fn}`, "index.ts#double", "the vocabulary knows one project: index.ts exporting double")
    freshProject({ [module]: DOUBLE })
  })

  Given("a temp project whose module {string} also declares a variable with a type error on line {int}", function* (module: string, line: number) {
    // DOUBLE is three lines; the ill-typed declaration is the fourth.
    assert.equal(line, 4)
    freshProject({ [module]: `${DOUBLE}export const broken: number = "not a number"\n` })
  })

  Given("a proof library {string} whose theorem {string} proves {string}", function* (lib: string, theorem: string, claim: string) {
    writeProofs(lib, theorem, leanClaim(claim), "rfl")
  })

  Given("a proof library {string} whose theorem {string} claims {string}", function* (lib: string, theorem: string, claim: string) {
    // The same proof as the true claim: `rfl` cannot close a false one.
    writeProofs(lib, theorem, leanClaim(claim), "rfl")
  })

  Given("a proof library {string} whose theorem {string} states {string} by sorry", function* (lib: string, theorem: string, claim: string) {
    writeProofs(lib, theorem, leanClaim(claim), "sorry")
  })

  When("verify runs on the project with the proof library", function* () {
    assert.ok(proofLibrary !== undefined, "no proof library was written")
    runVerify(true)
  })

  When("verify runs on the project without a proof library", function* () {
    runVerify(false)
  })

  Then("the verify exit status is {int}", function* (expected: number) {
    const r = run()
    assert.equal(r.status, expected, `stdout: ${r.stdout.slice(0, 2000)} stderr: ${r.stderr.slice(0, 1000)}`)
  })

  Then("every verify step passes", function* () {
    const doc = report()
    assert.deepEqual(doc.steps.map((s) => [s.step, s.status]), [["extract", "pass"], ["translate", "pass"], ["build", "pass"], ["audit", "pass"], ["theorems", "pass"]])
    assert.equal(doc.verdict, "pass")
    assert.ok(run().stdout.includes("verify: verdict pass"), run().stdout)
  })

  Then("theorem {string} is PROVEN, kernel-checked, about {string}", function* (name: string, decl: string) {
    const t = report().theorems.find((x) => x.name === name)
    assert.ok(t !== undefined, `theorem ${name} not reported`)
    assert.equal(t.status, "PROVEN")
    assert.equal(t.kernelChecked, true)
    assert.deepEqual(t.about, [decl])
    const row = report().declarations.find((d) => d.id === decl)
    assert.ok(row !== undefined, `no declaration row ${decl}`)
  })

  Then("theorem {string} is UNPROVEN, depending on {string}", function* (name: string, axiom: string) {
    const t = report().theorems.find((x) => x.name === name)
    assert.ok(t !== undefined, `theorem ${name} not reported`)
    assert.equal(t.status, "UNPROVEN")
    assert.ok(t.axioms.includes(axiom), `axioms: ${t.axioms.join(", ")}`)
    assert.equal(report().verdict, "fail")
  })

  Then("the {string} step fails at {string} for {string}", function* (name: string, at: string, decl: string) {
    const s = stepOf(name)
    assert.equal(s.status, "fail")
    const [file, line, column] = at.split(":")
    const located = s.failures.find((f) => f.ts.some((t) => t.decl === decl && t.file === file && t.line === Number(line) && t.column === Number(column)))
    assert.ok(located !== undefined, `no ${name} failure at ${at} (${decl}): ${JSON.stringify(s.failures)}`)
    // The text summary names the TS location too (what a user reads).
    assert.ok(run().stdout.includes(`— at ${at} (${decl})`), run().stdout)
  })

  Then("the {string} step fails at {string} with {string}", function* (name: string, at: string, code: string) {
    const s = stepOf(name)
    assert.equal(s.status, "fail")
    assert.ok(s.failures.some((f) => f.message.startsWith(`${at}: ${code} `)), JSON.stringify(s.failures))
    assert.ok(run().stdout.includes(`${at}: ${code} `), run().stdout)
  })

  Then("the {string}, {string}, {string} and {string} steps are skipped", function* (a: string, b: string, c: string, d: string) {
    for (const name of [a, b, c, d]) assert.equal(stepOf(name).status, "skipped", name)
  })

  Then("no TSIR was written to the workspace", function* () {
    assert.equal(run().wroteTsir, false, "a refused project must not write TSIR")
  })

  Then("no theorem is reported", function* () {
    assert.deepEqual(report().theorems, [])
  })

  Then("declaration {string} is extracted, translated and built", function* (decl: string) {
    const row = report().declarations.find((d) => d.id === decl)
    assert.ok(row !== undefined, `no declaration row ${decl}`)
    assert.deepEqual([row.extraction.status, row.translation.status, row.build], ["extracted", "translated", "built"])
  })
})
