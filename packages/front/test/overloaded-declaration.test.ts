import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* T-CHK-46 (C09.49, D-09): an overloaded function DECLARATION (its call signatures, then the implementation) is ONE
 * declaration: one id, one outcome row, one located refusal naming the overload set. Before, every signature was lowered as
 * a declaration of its own (`TSL-E230` "function pick has no body" twice, then the implementation), all under the one id
 * `v:src/o.ts#pick`, and `ts-lean verify --project` died validating its own report: `ts-lean internal error: invalid
 * tsl-report/1: declarations[1]: duplicate declaration id "v:src/o.ts#pick"`. The report validator is right to throw on a
 * duplicate id (`packages/cli/src/claims.ts`); the extraction now gives it one. Overloaded function TYPES are T-CHK-30's
 * (`overloaded-function-types.test.ts`): here an overloaded const with a call-signature type is only checked for one row. */

const REPO = resolve(import.meta.dirname, "../../..")
const CLI = join(REPO, "packages/cli/src/main.ts")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(ENV.TMPDIR ?? tmpdir(), prefix))
  scratch.push(dir)
  return dir
}

function project(files: Readonly<Record<string, string>>): string {
  const dir = tempDir("tsl-overload-project-")
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true }, include: ["src"] }))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

function runCli(args: readonly string[]): { readonly code: number; readonly stdout: string; readonly stderr: string } {
  try {
    const stdout = execFileSync(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, ...args], { cwd: REPO, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
    return { code: 0, stdout, stderr: "" }
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
}

/** The task's three-line project, verbatim. */
const PICK = [
  "export function pick(a: string): string;",
  "export function pick(a: number): number;",
  "export function pick(a: string | number) { return a }",
  "",
].join("\n")

const OUTSIDE = "an overload set is outside v0 (one signature per function)"
/** T-P6-85 lowers a set whose signatures state what its implementation states (`overloaded-functions.test.ts`); a refused one
 * names the first reason it is not. */
const OVERLOAD_SET = (label: string, signatures: number, lines: string, reason: string) =>
  `${label} is overloaded: ${signatures} call signature${signatures === 1 ? "" : "s"} and an implementation (lines ${lines}); ${reason}`

describe("ts-lean verify --project: an overloaded function declaration is one report row (T-CHK-46, C09.49)", () => {
  it("the three-line project exits with a verdict and one row for pick, refused TSL-E230", () => {
    const dir = project({ "src/o.ts": PICK })
    const out = tempDir("tsl-overload-out-")
    const report = join(out, "r.json")
    const r = runCli(["verify", "--project", join(dir, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", report])
    expect(`${r.stdout}${r.stderr}`).not.toContain("internal error")
    expect(`${r.stdout}${r.stderr}`).not.toContain("duplicate declaration id")
    expect([0, 1]).toContain(r.code)
    // The report was written (a missing file throws here).
    const doc = JSON.parse(readFileSync(report, "utf8")) as { verdict: string; declarations: { id: string; extraction: { status: string; codes?: string[] } }[] }
    expect(["pass", "fail"]).toContain(doc.verdict)
    const rows = doc.declarations.filter((d) => d.id === "v:src/o.ts#pick")
    expect(rows).toHaveLength(1)
    expect(rows[0]?.extraction.status).toBe("refused")
    const ids = doc.declarations.map((d) => d.id)
    expect(new Set(ids).size).toBe(ids.length)
  }, 600_000)
})

describe("the extraction: one id per overloaded declaration, refused once, located, naming the overload set (T-CHK-46)", () => {
  const dir = project({
    "src/o.ts": PICK,
    "src/more.ts": [
      "export function one(a: number): number;",
      "export function one(a: number): number { return a + 1 }",
      "export function useOne(x: number): number { return one(x) }",
      "export function gen<T>(a: T): T;",
      "export function gen<T>(a: T): T { return a }",
      "export function useGen(x: number): number { return gen(x) }",
      "export function three(a: string): string;",
      "export function three(a: number): number;",
      "export function three(a: boolean): boolean;",
      "export function three(a: string | number | boolean): string | number | boolean { return a }",
      "export function plain(x: number): number { return x * 2 }",
      "",
    ].join("\n"),
    "src/cls.ts": [
      "export class Box {",
      "  readonly n: number",
      "  get(a: string): string;",
      "  get(a: number): number;",
      "  get(a: string | number): string | number { return a }",
      "}",
      "",
    ].join("\n"),
    "src/arrow.ts": [
      "export const twice: { (a: string): string; (a: number): number } = (a: any) => a",
      "export const callsTwice = (x: number): number => twice(x)",
      "",
    ].join("\n"),
    "src/ambient.ts": [
      "export declare function amb(a: string): string;",
      "export declare function amb(a: number): number;",
      "export function useAmb(x: number): number { return amb(x) }",
      "",
    ].join("\n"),
  })
  // T-P2-121: extracted in the first test that reads it (`memoInTests`, from a `beforeEach`), not while the file is collected.
  const extraction = memoInTests(() => extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir }))
  let program!: Awaited<ReturnType<typeof extractProgram>>["program"]
  let outcomes!: Awaited<ReturnType<typeof extractProgram>>["outcomes"]
  let fnNames!: string[]
  beforeEach(async () => {
    ;({ program, outcomes } = await extraction())
    fnNames = program.modules.flatMap((m) => m.functions.map((f) => f.name))
  })
  const rows = (id: string) => outcomes.filter((o) => o.decl === id)
  const at = (file: string, line: number) => program.diagnostics.filter((d) => d.span.file === file && d.span.line === line)

  it("no declaration id appears twice among the outcomes", () => {
    const ids = outcomes.map((o) => o.decl)
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i)
    expect(duplicates).toEqual([])
  })

  it("pick: one row, refused TSL-E230 once, at its first signature, naming the overload set; never extracted", () => {
    expect(rows("v:src/o.ts#pick")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E230"] })])
    const pickDiagnostics = program.diagnostics.filter((d) => d.span.file === "src/o.ts")
    expect(pickDiagnostics.map((d) => [d.code, d.span.line])).toEqual([["TSL-E230", 1]])
    expect(pickDiagnostics[0]?.message).toContain(OVERLOAD_SET("function pick", 2, "1-3", "call signature 1 returns `string` where the implementation returns `string | number`"))
    expect(fnNames).not.toContain("pick")
  })

  it("three signatures and an implementation: one row, the count and the lines named", () => {
    expect(rows("v:src/more.ts#three")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E230"] })])
    expect(at("src/more.ts", 7).map((d) => d.message)).toContainEqual(expect.stringContaining(OVERLOAD_SET("function three", 3, "7-10", "call signature 1 returns `string` where the implementation returns `string | number | boolean`")))
    expect(fnNames).not.toContain("three")
  })

  it("one visible signature and an implementation: still one overload set and one row, extracted at the implementation (T-P6-85)", () => {
    expect(rows("v:src/more.ts#one")).toEqual([expect.objectContaining({ status: "extracted", codes: [], span: expect.objectContaining({ line: 2 }) })])
    expect(fnNames.filter((n) => n === "one")).toEqual(["one"])
    expect(rows("v:src/more.ts#useOne")).toEqual([expect.objectContaining({ status: "extracted" })])
  })

  it("a generic overload set: one row for the declaration, no instance extracted beside it", () => {
    expect(rows("v:src/more.ts#gen")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E230"] })])
    expect(outcomes.filter((o) => o.decl.startsWith("v:src/more.ts#gen__"))).toEqual([])
    expect(fnNames.filter((n) => n.startsWith("gen"))).toEqual([])
    expect(rows("v:src/more.ts#useGen")).toEqual([expect.objectContaining({ status: "refused" })])
  })

  it("a declaration that is not overloaded still extracts", () => {
    expect(rows("v:src/more.ts#plain")).toEqual([expect.objectContaining({ status: "extracted" })])
    expect(fnNames).toContain("plain")
  })

  it("an overloaded method of a class: one row for the method, refused at its first signature, naming the overload set", () => {
    expect(rows("v:src/cls.ts#Box.get")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E230"] })])
    expect(at("src/cls.ts", 3).map((d) => d.message)).toContainEqual(expect.stringContaining(OVERLOAD_SET("method Box.get", 2, "3-5", OUTSIDE)))
  })

  it("an overloaded exported const with a call-signature type (T-CHK-30's territory): one row", () => {
    expect(rows("v:src/arrow.ts#twice")).toHaveLength(1)
    expect(rows("v:src/arrow.ts#callsTwice")).toHaveLength(1)
  })

  it("an ambient overload set (`declare function`, TSL-E243 territory): one row, still TSL-E243", () => {
    expect(rows("v:src/ambient.ts#amb")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E243"] })])
    expect(rows("v:src/ambient.ts#useAmb")).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E217"] })])
  })
})
