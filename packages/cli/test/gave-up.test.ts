import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { REPO, removeScratch, runCli, tempDir, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-448, with real Lean: it gives a function up whose parameter and result are 17 function types in each other, each of the next one
 * twice. The function is refused by name, with its caller in another module, and every other declaration keeps its answers. */

removeScratch()

const PROJECT = {
  "input.ts": `export interface Point { readonly a: number; readonly b: number }
${Array.from({ length: 17 }, (_, i) => `export type T${i} = (x: T${i + 1}) => T${i + 1}\n`).join("")}export type T17 = Point
export interface Only { readonly n: number; readonly s: string }
export function over(x: T0, only: Only): T0 { return only.n > 0 ? x : x }
export function rest(n: number): number { return n }
`,
  "other.ts": `import { over, type Only, type T0 } from "./input"
export function caller(x: T0, only: Only): number { over(x, only); return 1 }
export function own(n: number): number { return n }
`,
}
const PROOFS = (more: string): string => `import TsLeanProject.Input
import TsLeanProject.Other
open TsLean

namespace MyProofs
theorem rest_same (n : JsNum) : TsLeanProject.Input.rest (ε := Empty) n = pure n := rfl
theorem own_same (n : JsNum) : TsLeanProject.Other.own (ε := Empty) n = pure n := rfl
${more}end MyProofs
`

describe("a function that Lean gives up on", () => {
  it("verify: it is refused with its caller; a theorem about another function is proven, one about either of them is not and says why", () => {
    const project = tsProject(PROJECT)
    const out = tempDir("tsl-gave-up-")
    mkdirSync(join(out, "proofs"))
    const verified = (proofs: string): { readonly code: number; readonly stdout: string; readonly report: Report } => {
      writeFileSync(join(out, "proofs/MyProofs.lean"), proofs)
      const { code, stdout, stderr } = runCli(["verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--proofs", "MyProofs", "--proof-dir", join(out, "proofs"), "--report", join(out, "r.json")])
      return { code, stdout, report: jsonFrom<Report>({ code, stdout, stderr }, join(out, "r.json")) }
    }
    const status = (report: Report): unknown => Object.fromEntries(report.declarations.map((d) => [d.id.slice(d.id.indexOf("#") + 1), `${d.translation.status} ${d.build}`]))
    const answers = { Only: "translated built", Point: "translated built", over: "refused not-reached", rest: "translated built", caller: "refused not-reached", own: "translated built" }

    const apart = verified(PROOFS(""))
    expect(apart.code, apart.stdout).toBe(0)
    expect(status(apart.report)).toMatchObject(answers)
    expect(apart.report.theorems.map((t) => [t.name, t.status])).toEqual([["MyProofs.own_same", "PROVEN"], ["MyProofs.rest_same", "PROVEN"]])

    const about = verified(PROOFS("theorem over_same : TsLeanProject.Input.over (ε := Empty) = fun x _ => pure x := rfl\ntheorem caller_one : TsLeanProject.Other.caller (ε := Empty) = fun _ _ => pure 1 := rfl\n"))
    expect(about.code).toBe(1)
    expect(about.report.verdict).toBe("fail")
    expect(status(about.report)).toMatchObject(answers)
    expect(about.report.theorems).toEqual([])
    expect(about.stdout).toMatch(/Unknown identifier `TsLeanProject\.Input\.over`: v:input\.ts#over was refused \(TSL-E500\), so it is not in Lean and nothing about it is proven: is one that Lean gave up on .*\[in over_same\] — at input\.ts:21:1/)
    expect(about.stdout).toMatch(/Unknown identifier `TsLeanProject\.Other\.caller`: v:other\.ts#caller was refused \(TSL-E507\), .*\[in caller_one\] — at other\.ts:2:1/)
  }, 1_200_000)

  it("verify: a proof that Lean gives up on refuses nothing, also in a file whose path ends in that of a generated module", () => {
    const project = tsProject({ "input.ts": "export function rest(n: number): number { return n }\nexport function other(n: number): number { return n }\n" })
    const out = tempDir("tsl-gave-up-")
    mkdirSync(join(out, "proofs/MyProofs/TsLeanProject"), { recursive: true })
    writeFileSync(join(out, "proofs/MyProofs.lean"), "import MyProofs.TsLeanProject.Input\n")
    // `other` starts before line 200 of the generated `TsLeanProject/Input.lean`, and is the last that does.
    writeFileSync(join(out, "proofs/MyProofs/TsLeanProject/Input.lean"), `import TsLeanProject.Input\n${"\n".repeat(200)}theorem deep : (List.range 3000).foldr (· + ·) 0 = 4498500 := by decide\n`)
    const { code, stdout, stderr } = runCli(["verify", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--proofs", "MyProofs", "--proof-dir", join(out, "proofs"), "--report", join(out, "r.json")])
    expect(stdout).toMatch(/proofs\/MyProofs\/TsLeanProject\/Input\.lean:\d+:\d+: .*(maximum recursion depth has been reached|maximum number of heartbeats)/)
    expect(code).toBe(1)
    const report = jsonFrom<Report>({ code, stdout, stderr }, join(out, "r.json"))
    // The generated module of that name is built, and the error is of no TypeScript declaration.
    expect(report.declarations.map((d) => `${d.translation.status} ${d.build}`)).toEqual(["translated built", "translated built"])
    expect(stdout).toContain("(no TS declaration located)")
  }, 1_200_000)

  it("analyze: the oracle is built without it, so the inputs found for the other functions are run in Lean", () => {
    const project = tsProject(Object.fromEntries(Object.entries(PROJECT).map(([name, text]) => [name, text.replace('"./input"', '"./input.ts"')])))
    const config = JSON.parse(readFileSync(join(project, "tsconfig.json"), "utf8")) as { compilerOptions: Record<string, unknown> }
    config.compilerOptions["allowImportingTsExtensions"] = true
    writeFileSync(join(project, "tsconfig.json"), JSON.stringify(config))
    const out = join(tempDir("tsl-gave-up-"), "analyze.json")
    const { code, stdout, stderr } = runCli(["analyze", "--root", REPO, "--project", join(project, "tsconfig.json"), "--out", out])
    const { functions } = jsonFrom<{ readonly functions: readonly { readonly fn: string; readonly lean?: unknown }[] }>({ code, stdout, stderr }, out)
    expect(Object.fromEntries(functions.map((f) => [f.fn, f.lean])), stdout + stderr).toMatchObject({ rest: { k: "agree" }, own: { k: "agree" } })
  }, 1_200_000)
})
