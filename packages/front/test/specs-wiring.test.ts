// T-PS-12: `//@ requires` / `//@ ensures` reach TsirFunction.specs through
// extractProgram, every annotation that cannot be attached is a located
// diagnostic, and the pass leaves nothing behind.

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

const FIXTURE_DIR = decodeURIComponent(new URL("./fixtures/specs", import.meta.url).pathname)

const TSCONFIG = JSON.stringify({
  compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, noUnusedParameters: true, noUnusedLocals: true },
  include: ["./**/*.ts"],
})

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function project(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-specs-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(join(dir, "index.ts"), source)
  return dir
}

/** A private copy of the T-PS-02 fixture (specs.test.ts rewrites the shared
 * fixture's tsconfig while it runs; test files run in parallel). */
function fixtureCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-specs-fixture-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "input.ts"), readFileSync(join(FIXTURE_DIR, "input.ts"), "utf8"))
  // The fixture's compiler options (its tsconfig is not read: see above).
  const compilerOptions = {
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, allowImportingTsExtensions: true,
    module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [], erasableSyntaxOnly: false,
  }
  writeFileSync(join(dir, "tsconfig.json"), `${JSON.stringify({ compilerOptions, files: ["input.ts"] }, null, 2)}\n`)
  return dir
}

function fn(program: TsirProgram, name: string): TsirFunction {
  const found = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`${name} not extracted`)
  return found
}

function specDiagnostics(program: TsirProgram): readonly string[] {
  return program.diagnostics
    .filter((d) => /^TSL-E26[0-3]$/.test(d.code))
    .map((d) => `${d.code} ${d.span.file}:${d.span.line}:${d.span.column}`)
}

describe("extractProgram attaches //@ specs (T-PS-12)", () => {
  it("the T-PS-02 fixture: pos has one requires and one ensures; the tsconfig and the directory are untouched", async () => {
    const dir = fixtureCopy()
    const before = readdirSync(dir).sort()
    const tsconfig = readFileSync(join(dir, "tsconfig.json"), "utf8")
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const pos = fn(program, "pos")
    expect(pos.specs?.requires).toHaveLength(1)
    expect(pos.specs?.ensures).toHaveLength(1)
    expect(pos.specs?.requires[0]).toMatchObject({ k: "num", op: "gt", args: [{ k: "var", ref: "l:n" }, { k: "lit", value: 0 }] })
    expect(pos.specs?.ensures[0]).toMatchObject({ k: "num", op: "gt", args: [{ k: "var", ref: "l:__result" }, { k: "lit", value: 0 }] })
    // Re-located onto the annotation text: `n > 0` on line 1 of input.ts.
    expect(pos.specs?.requires[0]?.span).toEqual({ file: "input.ts", start: 13, end: 18, line: 1, column: 14 })
    expect(readdirSync(dir).sort()).toEqual(before)
    expect(readFileSync(join(dir, "tsconfig.json"), "utf8")).toBe(tsconfig)
  }, 60_000)

  it("a spec that calls another function: specs null, a located diagnostic, no crash", async () => {
    const dir = fixtureCopy()
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(fn(program, "specWithCall").specs).toBeNull()
    expect(specDiagnostics(program)).toEqual(["TSL-E262 input.ts:11:14"])
  }, 60_000)

  it("a spec whose call type-checks is refused by the lowering (side-effect-free specs)", async () => {
    const dir = project("//@ requires Date.now() > n\nexport function f(n: number): number {\n  return n\n}\n")
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(fn(program, "f").specs).toBeNull()
    const [d] = program.diagnostics.filter((x) => x.code === "TSL-E262")
    expect(d?.message).toContain("is refused")
    expect(d?.span).toMatchObject({ file: "index.ts", line: 1, column: 14 })
  }, 60_000)

  it("reports every annotation it cannot attach, located, and attaches none of a broken block", async () => {
    const source = [
      "//@ ensure __result > 0", // 1: unknown keyword
      "export function typo(n: number): number { return n }",
      "//@ ensures __result >", // 3: does not parse
      "export function syntax(n: number): number { return n }",
      "//@ ensures __result > \"a\"", // 5: does not type-check
      "export function badType(n: number): number { return n }",
      "//@ ensures __result > 0", // 7: reserved parameter name
      "export function reserved(__result: number): number { return __result }",
      "//@ requires n > 0", // 9: part of a block with a bad line → specs stay null
      "//@ requires", // 10: empty
      "export function half(n: number): number { return n }",
      "export function inner(n: number): number {",
      "  //@ ensures __result > 0", // 13: orphan
      "  return n",
      "}",
      "//@ ensures __result > 0", // 16: orphan at end of file
      "",
    ].join("\n")
    const dir = project(source)
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(specDiagnostics(program)).toEqual([
      "TSL-E260 index.ts:1:1",
      "TSL-E263 index.ts:7:1",
      "TSL-E260 index.ts:10:1",
      "TSL-E261 index.ts:13:3",
      "TSL-E261 index.ts:16:1",
      "TSL-E260 index.ts:3:13",
      "TSL-E262 index.ts:5:13",
    ])
    for (const name of ["typo", "syntax", "badType", "reserved", "half", "inner"]) expect(fn(program, name).specs, name).toBeNull()
    // Nothing is left behind in the project root (success and failure paths).
    expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
  }, 60_000)

  it("is deterministic: two extractions attach byte-identical specs", async () => {
    const dir = project("//@ requires a >= 0\n//@ ensures __result > 0\nexport function score(a: number, b: number): number {\n  if (a === 6546435456) return -1\n  return 1\n}\n")
    const first = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const second = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    // (Whole-program byte identity across processes is the TSIR determinism
    // gate's job; in one process the trust-assumption counter keeps counting.)
    expect(JSON.stringify(fn(second.program, "score").specs)).toBe(JSON.stringify(fn(first.program, "score").specs))
    expect(second.program.diagnostics).toEqual(first.program.diagnostics)
    expect(JSON.stringify(first.program)).not.toContain(".ts-lean-specs")
    expect(fn(first.program, "score").specs?.ensures).toHaveLength(1)
  }, 60_000)

  it("records a spec's non-null assertion as a module assumption under a spec id", async () => {
    const dir = project("//@ ensures __result === xs[0]!\nexport function first(xs: readonly number[]): number {\n  return xs[0]!\n}\n")
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const ensures = JSON.stringify(fn(program, "first").specs?.ensures)
    expect(ensures).toContain('"assumption":"a:spec.first.ensures0.nonNull.1"')
    const module = program.modules.find((m) => m.path === "index.ts")!
    expect(module.assumptions.map((a) => a.id)).toContain("a:spec.first.ensures0.nonNull.1")
  }, 60_000)

  it("attaches a block only to the function declared right below it, never to a same-named function elsewhere (reviewer finding)", async () => {
    const dir = project([
      "export function g(x: number): number { return x }",
      "export function h(y: number): number {",
      "  //@ ensures __result > 100",
      "  const g = (z: number): number => z",
      "  return g(y)",
      "}",
      "//@ ensures __result > 0",
      "export const multi =",
      "  (x: number): number => x",
      "",
    ].join("\n"))
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    // The block inside h belongs to the nested lambda, not to the top-level g.
    expect(fn(program, "g").specs).toBeNull()
    expect(specDiagnostics(program)).toEqual(["TSL-E261 index.ts:3:3"])
    // A declaration split after `=` still attaches.
    expect(fn(program, "multi").specs?.ensures).toHaveLength(1)
  }, 60_000)

  it("leaves a program without annotations unchanged", async () => {
    const dir = project("export function f(n: number): number {\n  return n\n}\n")
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(fn(program, "f").specs).toBeNull()
    expect(specDiagnostics(program)).toEqual([])
  }, 60_000)
})
