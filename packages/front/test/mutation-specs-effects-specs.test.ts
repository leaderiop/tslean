// T-P2-132 (front mutation area specs-effects): in-process tests of the `//@` spec pass
// (`attachSpecAnnotations`, its spec directory and the stale-directory sweep).
//
// specs-wiring.test.ts holds the T-PS-12/13/18 behaviour, but it starts child processes (signals, two
// processes on one root), so the mutation run leaves the whole file out (stryker.config.vitest.mjs) and every
// failure path of the pass had no covering test there. This file states the same behaviour in process, plus the
// paths specs-wiring reaches only through a child: the sweep inside an extraction, the listener bookkeeping of
// concurrent passes, and every diagnostic text and span of the pass. It starts no process.

import * as crypto from "node:crypto"
import * as fs from "node:fs"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import * as os from "node:os"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as workerThreads from "node:worker_threads"
import { afterEach, describe, expect, it } from "vitest"

import type { Diagnostic, TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { scanSpecAnnotations, sweepStaleSpecDirs } from "../src/specs.ts"
import { annotationsIn, blocksOf } from "./support/annotations-in.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

const TSCONFIG_OPTIONS = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, noUnusedParameters: true, noUnusedLocals: true }
const TSCONFIG = programConfig({ compilerOptions: TSCONFIG_OPTIONS, include: ["./**/*.ts"] })

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function project(source: string, tsconfig: string = TSCONFIG): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-mut-specs-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), tsconfig)
  writeFileSync(join(dir, "index.ts"), source)
  return dir
}

async function extract(dir: string): Promise<TsirProgram> {
  return (await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).program
}

function fn(program: TsirProgram, name: string): TsirFunction {
  const found = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`${name} not extracted`)
  return found
}

const specDiagnostics = (program: TsirProgram): readonly Diagnostic[] => program.diagnostics.filter((d) => /^TSL-E26[0-3]$/.test(d.code))
const located = (program: TsirProgram): readonly string[] => specDiagnostics(program).map((d) => `${d.code} ${d.span.file}:${d.span.line}:${d.span.column}`)
const specDirs = (dir: string): readonly string[] => readdirSync(dir).filter((name) => name.startsWith(".ts-lean-specs-"))

// The owner a spec directory's name records (the layout `createSpecDir` writes).
const nodeFs = fs as unknown as { utimesSync(path: string, atime: number, mtime: number): void; symlinkSync(target: string, path: string): void; readlinkSync(path: string): string }
interface ProcessView {
  readonly pid: number
  readonly ppid: number
  listenerCount(signal: string): number
}
const nodeProcess = (globalThis as unknown as { readonly process: ProcessView }).process
const DEAD_PID = 2 ** 22 + 12345
const hostname = (os as unknown as { hostname(): string }).hostname
const { threadId } = workerThreads as unknown as { readonly threadId: number }
const pidNamespace = ((): string => {
  try {
    return nodeFs.readlinkSync("/proc/self/ns/pid")
  } catch {
    return ""
  }
})()
const hostTag = (crypto as unknown as { createHash(algorithm: "sha256"): { update(data: string): { digest(encoding: "hex"): string } } })
  .createHash("sha256").update(`${hostname()}\0${pidNamespace}`).digest("hex")
const named = (fields: { readonly tag?: string; readonly pid?: number; readonly thread?: number }, suffix: string): string =>
  `.ts-lean-specs-${fields.tag ?? hostTag}-${String(fields.pid ?? DEAD_PID)}-${String(fields.thread ?? threadId)}-${suffix}`

function makeDir(root: string, name: string, files: Readonly<Record<string, string>>): string {
  mkdirSync(join(root, name))
  for (const [file, text] of Object.entries(files)) writeFileSync(join(root, name, file), text)
  return name
}

describe("attachSpecAnnotations through extractProgram (in process)", () => {
  it("attaches one requires and one ensures, relocated onto the annotation text, and leaves the root as it was", async () => {
    const dir = project("//@ requires n > 0\n//@ ensures __result > 0\nexport function pos(n: number): number {\n  return n\n}\n")
    const before = readdirSync(dir).sort()
    const program = await extract(dir)
    const pos = fn(program, "pos")
    expect(pos.specs?.requires).toHaveLength(1)
    expect(pos.specs?.ensures).toHaveLength(1)
    expect(pos.specs?.requires[0]).toMatchObject({ k: "num", op: "gt", args: [{ k: "var", ref: "l:n" }, { k: "lit", value: 0 }] })
    expect(pos.specs?.ensures[0]).toMatchObject({ k: "num", op: "gt", args: [{ k: "var", ref: "l:__result" }, { k: "lit", value: 0 }] })
    // `n > 0` starts at offset 13 of line 1; `__result > 0` at offset 31 of line 2.
    expect(pos.specs?.requires[0]?.span).toEqual({ file: "index.ts", start: 13, end: 18, line: 1, column: 14 })
    expect(pos.specs?.ensures[0]?.span).toEqual({ file: "index.ts", start: 31, end: 43, line: 2, column: 13 })
    expect(specDiagnostics(program)).toEqual([])
    expect(readdirSync(dir).sort()).toEqual(before)
  }, 60_000)

  it("relocates every sub-expression span inside the annotation's expression", async () => {
    const dir = project("//@ ensures __result >= a + b\nexport function add(a: number, b: number): number {\n  return a + b\n}\n")
    const program = await extract(dir)
    const ensures = fn(program, "add").specs?.ensures[0] as unknown as { span: unknown; args: readonly { span: unknown; args?: readonly { span: unknown }[] }[] }
    // `__result >= a + b` at offsets 12..29 of line 1.
    expect(ensures.span).toEqual({ file: "index.ts", start: 12, end: 29, line: 1, column: 13 })
    expect(ensures.args[0]?.span).toEqual({ file: "index.ts", start: 12, end: 20, line: 1, column: 13 })
    expect(ensures.args[1]?.span).toEqual({ file: "index.ts", start: 24, end: 29, line: 1, column: 25 })
    expect(ensures.args[1]?.args?.[0]?.span).toEqual({ file: "index.ts", start: 24, end: 25, line: 1, column: 25 })
    expect(ensures.args[1]?.args?.[1]?.span).toEqual({ file: "index.ts", start: 28, end: 29, line: 1, column: 29 })
    expect(JSON.stringify(program)).not.toContain(".ts-lean-specs")
  }, 60_000)

  it("a spec whose call type-checks is refused by the lowering: specs null, one located TSL-E262 naming the refusal", async () => {
    const dir = project("//@ requires Date.now() > n\nexport function f(n: number): number {\n  return n\n}\n")
    const program = await extract(dir)
    expect(fn(program, "f").specs).toBeNull()
    const diagnostics = specDiagnostics(program)
    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]?.code).toBe("TSL-E262")
    expect(diagnostics[0]?.message).toMatch(/^Spec annotation on `f` is refused: `Date\.now\(\) > n` — TSL-E\d+: /)
    expect(diagnostics[0]?.span).toEqual({ file: "index.ts", start: 13, end: 27, line: 1, column: 14 })
    expect(diagnostics[0]?.hint).toBe("Specs are side-effect-free expressions in the verified subset: no calls.")
  }, 60_000)

  it("reports every annotation it cannot attach, located, with its message, and attaches none of a broken block", async () => {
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
    const program = await extract(dir)
    expect(located(program)).toEqual([
      "TSL-E260 index.ts:1:1",
      "TSL-E263 index.ts:7:1",
      "TSL-E260 index.ts:10:1",
      "TSL-E261 index.ts:13:3",
      "TSL-E261 index.ts:16:1",
      "TSL-E260 index.ts:3:13",
      "TSL-E262 index.ts:5:13",
    ])
    const messages = specDiagnostics(program).map((d) => d.message)
    expect(messages[1]).toBe("Spec annotation on `reserved`, whose parameter is named `__result`: the name is reserved for the function's result in specs")
    expect(messages[3]).toBe("Spec annotation is not attached to a function: no declaration follows the `//@` block")
    expect(messages[4]).toBe("Spec annotation is not attached to a function: no declaration follows the `//@` block")
    expect(messages[5]).toMatch(/^Malformed spec annotation on `syntax`: `__result >` does not parse as an expression \(.+\)$/)
    expect(messages[6]).toMatch(/^Spec annotation on `badType` does not type-check: `__result > "a"` \(.+\)$/)
    expect(specDiagnostics(program).map((d) => d.hint).slice(1, 2)).toEqual(["Rename the parameter."])
    expect(specDiagnostics(program)[4]?.hint).toBe("Put the `//@` lines directly above the function they specify, and make sure that function extracts.")
    expect(specDiagnostics(program)[5]?.hint).toBe("A spec is a Boolean TypeScript expression over `__result` and the function's parameters.")
    expect(specDiagnostics(program)[6]?.hint).toBe("A spec is a Boolean TypeScript expression over `__result` and the function's parameters.")
    // The parse and type errors are located on the expression text.
    expect(specDiagnostics(program)[5]?.span).toEqual({ file: "index.ts", start: 89, end: 99, line: 3, column: 13 })
    for (const name of ["typo", "syntax", "badType", "reserved", "half", "inner"]) expect(fn(program, name).specs, name).toBeNull()
    expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
  }, 60_000)

  it("one failing annotation of a function fails all of its specs; the other functions keep theirs", async () => {
    const dir = project([
      "//@ requires n > 0",
      "//@ ensures __result > \"a\"",
      "export function bad(n: number): number { return n }",
      "//@ requires m > 0",
      "//@ requires m < 10",
      "//@ ensures __result === m",
      "export function good(m: number): number { return m }",
      "",
    ].join("\n"))
    const program = await extract(dir)
    expect(fn(program, "bad").specs).toBeNull()
    expect(fn(program, "good").specs?.requires).toHaveLength(2)
    expect(fn(program, "good").specs?.ensures).toHaveLength(1)
    expect(located(program)).toEqual(["TSL-E262 index.ts:2:13"])
  }, 60_000)

  it("a block with only a malformed line attached to a function: specs null, only the malformed diagnostic", async () => {
    const dir = project("//@ exact 1x\nexport function f(n: number): number { return n }\n")
    const program = await extract(dir)
    expect(fn(program, "f").specs).toBeNull()
    expect(located(program)).toEqual(["TSL-E260 index.ts:1:1"])
  }, 60_000)

  it("a block of only `//@ exact` lines attaches no specs and needs no spec pass", async () => {
    const dir = project("//@ exact o\nexport function f(o: { a: number }): number { return o.a }\n")
    const program = await extract(dir)
    expect(fn(program, "f").specs).toBeNull()
    expect(located(program)).toEqual([])
  }, 60_000)

  it("is deterministic: two extractions attach byte-identical specs and diagnostics", async () => {
    const dir = project("//@ requires a >= 0\n//@ ensures __result > 0\nexport function score(a: number, b: number): number {\n  if (a === 6546435456) return -1\n  return 1\n}\n")
    const first = await extract(dir)
    const second = await extract(dir)
    expect(JSON.stringify(fn(second, "score").specs)).toBe(JSON.stringify(fn(first, "score").specs))
    expect(second.diagnostics).toEqual(first.diagnostics)
    expect(JSON.stringify(first)).not.toContain(".ts-lean-specs")
    expect(fn(first, "score").specs?.requires).toHaveLength(1)
    expect(fn(first, "score").specs?.ensures).toHaveLength(1)
  }, 60_000)

  it("records a spec's non-null assertion as a module assumption under a spec id, relocated onto the annotation", async () => {
    const dir = project("//@ ensures __result === xs[0]!\nexport function first(xs: readonly number[]): number {\n  return xs[0]!\n}\n")
    const program = await extract(dir)
    const ensures = JSON.stringify(fn(program, "first").specs?.ensures)
    expect(ensures).toContain('"assumption":"a:spec.first.ensures0.nonNull.1"')
    const module = program.modules.find((m) => m.path === "index.ts")!
    const assumption = module.assumptions.find((a) => a.id === "a:spec.first.ensures0.nonNull.1")
    expect(assumption).toBeDefined()
    expect(assumption?.span.file).toBe("index.ts")
    expect(assumption?.span.line).toBe(1)
    expect(JSON.stringify(module.assumptions)).not.toContain(".ts-lean-specs")
  }, 60_000)

  it("numbers spec assumption ids per kind and per annotation; a failed function's assumptions are not attached", async () => {
    const dir = project([
      "//@ requires xs[0]! > 0",
      "//@ requires xs[1]! > 0",
      "//@ ensures __result === xs[0]!",
      "export function two(xs: readonly number[]): number { return xs[0]! }",
      "//@ requires ys[0]! > 0",
      "//@ ensures __result > \"a\"",
      "export function broken(ys: readonly number[]): number { return ys[0]! }",
      "",
    ].join("\n"))
    const program = await extract(dir)
    const ids = program.modules.find((m) => m.path === "index.ts")!.assumptions.map((a) => a.id).filter((id) => id.startsWith("a:spec."))
    expect(ids.sort()).toEqual(["a:spec.two.ensures0.nonNull.1", "a:spec.two.requires0.nonNull.1", "a:spec.two.requires1.nonNull.1"].sort())
    expect(fn(program, "broken").specs).toBeNull()
  }, 60_000)

  it("attaches a block only to the function declared right below it, never to a same-named function elsewhere", async () => {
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
    const program = await extract(dir)
    expect(fn(program, "g").specs).toBeNull()
    expect(located(program)).toEqual(["TSL-E261 index.ts:3:3"])
    expect(specDiagnostics(program)[0]?.message).toBe(
      "Spec annotation is not attached to an extracted function: `g` on line 4 is not a function the front-end extracted (refused, nested in another body, or not a function)",
    )
    expect(fn(program, "multi").specs?.ensures).toHaveLength(1)
  }, 60_000)

  it("leaves a program without annotations unchanged, and one with only diagnostics gets them without a pass", async () => {
    const plain = await extract(project("export function f(n: number): number {\n  return n\n}\n"))
    expect(fn(plain, "f").specs).toBeNull()
    expect(specDiagnostics(plain)).toEqual([])
    const orphan = await extract(project("export function f(n: number): number {\n  return n\n}\n//@ ensures __result > 0\n"))
    expect(fn(orphan, "f").specs).toBeNull()
    expect(located(orphan)).toEqual(["TSL-E261 index.ts:4:1"])
  }, 60_000)

  it("annotations in two modules attach to each module's own function", async () => {
    const dir = project("//@ requires x > 0\nexport function a(x: number): number { return x }\n")
    writeFileSync(join(dir, "other.ts"), "//@ ensures __result.length >= 0\nexport function b(xs: number[]): number[] { return xs }\n")
    const program = await extract(dir)
    expect(fn(program, "a").specs?.requires).toHaveLength(1)
    expect(fn(program, "b").specs?.ensures).toHaveLength(1)
    expect(fn(program, "b").specs?.ensures[0]?.span.file).toBe("other.ts")
    expect(specDiagnostics(program)).toEqual([])
  }, 60_000)

  it("an error of the spec project outside the synthetic file fails every annotation once, with the project's message", async () => {
    // The spec project loads what `types` names and no other file of the project: a declaration that needs one is an error there.
    const options = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: ["./env.d.ts"] }
    const dir = project(
      "//@ requires n > 0\n//@ requires n < 9\nexport function f(n: number): number { return n }\n//@ ensures __result > 0\nexport function g(n: number): number { return n }\n",
      programConfig({ compilerOptions: options, include: ["./**/*.ts"] }),
    )
    writeFileSync(join(dir, "env.d.ts"), "declare const LIMIT: Limit\n")
    writeFileSync(join(dir, "limit.d.ts"), "type Limit = 5\n")
    const program = await extract(dir)
    expect(fn(program, "f").specs).toBeNull()
    expect(fn(program, "g").specs).toBeNull()
    const diagnostics = specDiagnostics(program)
    expect(diagnostics.map((d) => [d.code, d.span.line, d.span.column, d.span.start, d.span.end])).toEqual([
      ["TSL-E262", 1, 14, 13, 18],
      ["TSL-E262", 2, 14, 32, 37],
      ["TSL-E262", 4, 13, 100, 112],
    ])
    const reported = "the spec project reported TS2304: Cannot find name 'Limit'."
    expect(diagnostics.map((d) => d.message)).toEqual(["f", "f", "g"].map((name) => `Spec annotation of \`${name}\` could not be checked: ${reported}`))
    expect(diagnostics.map((d) => d.hint)).toEqual(Array(3).fill("Fix the project configuration error, then re-run."))
    expect(specDirs(dir)).toEqual([])
  }, 60_000)

  it("a spec whose lowered form names a type only the wrapper declares is refused, located on the annotation", async () => {
    const dir = project("//@ ensures ({ a: __result }).a === __result\nexport function f(n: number): number { return n }\n//@ ensures __result === n\nexport function h(n: number): number { return n }\n")
    const program = await extract(dir)
    expect(fn(program, "f").specs).toBeNull()
    expect(fn(program, "h").specs?.ensures).toHaveLength(1)
    const diagnostics = specDiagnostics(program)
    expect(diagnostics.map((d) => [d.code, d.message, d.hint, d.span.line, d.span.column])).toEqual([[
      "TSL-E262",
      "Spec annotation on `f` refers to a type only the spec wrapper declares: `({ a: __result }).a === __result`",
      "Restrict specs to numbers, strings, booleans, literals and arrays of them.",
      1,
      13,
    ]])
    expect(JSON.stringify(program)).not.toContain(".ts-lean-specs")
  }, 60_000)

  it("a tsconfig naming `types` resolves them from the root's node_modules, though the spec project is in the OS temp dir", async () => {
    const dir = project("//@ ensures __result > 0\nexport function g(n: number): number {\n  return n + 1\n}\n")
    mkdirSync(join(dir, "node_modules", "@types", "foo"), { recursive: true })
    writeFileSync(join(dir, "node_modules", "@types", "foo", "index.d.ts"), "declare const FOO: number\n")
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...TSCONFIG_OPTIONS, types: ["foo"] }, include: ["./**/*.ts"] }))
    const program = await extract(dir)
    expect(specDiagnostics(program)).toEqual([])
    expect(fn(program, "g").specs?.ensures).toHaveLength(1)
  }, 60_000)

  it("the spec pass's signal listener is gone once the extraction resolves, also for concurrent passes", async () => {
    const counts = (): string => ["SIGINT", "SIGTERM", "SIGHUP"].map((s) => nodeProcess.listenerCount(s)).join(",")
    const before = counts()
    const dirs = [0, 1, 2].map((i) => project(`//@ requires n > ${String(i)}\nexport function f(n: number): number { return n }\n`))
    const programs = await Promise.all(dirs.map((dir) => extract(dir)))
    expect(counts()).toBe(before)
    for (const program of programs) expect(fn(program, "f").specs?.requires).toHaveLength(1)
    for (const dir of dirs) expect(specDirs(dir)).toEqual([])
  }, 120_000)
})

describe("an annotation that is not read, and an error that is none of an annotation (T-P6-578)", () => {
  const f = (expression: string, name = "f"): string => `//@ ensures ${expression}\nexport function ${name}(n: number): number { return n }\n`
  const g = f("n > 0", "g")
  /** The names of the functions that kept their specification, and what is said of the others. */
  const read = async (source: string): Promise<{ readonly kept: readonly string[]; readonly said: readonly (readonly [number, string, string])[] }> => {
    const program = await extract(project(source))
    return { kept: program.modules.flatMap((m) => m.functions).filter((each) => each.specs !== null).map((each) => each.name), said: specDiagnostics(program).map((d) => [d.span.line, d.code, d.message]) }
  }

  it("one bad annotation names itself and leaves the other functions their own", async () => {
    // Its text closes the wrapper, or the body of it: the whole line is no expression, and what stands before the break is not taken for it.
    for (const text of ["true) } export function h(): boolean { return (true", "true); return (false", "true) || (false"]) {
      expect(await read(f(text) + g)).toEqual({ kept: ["g"], said: [[1, "TSL-E260", `Malformed spec annotation on \`f\`: \`${text}\` is not one expression`]] })
    }
    // The checker cannot read it.
    const { kept, said } = await read(f("__result !== 1e999") + g)
    expect([kept, said.map(([line, code]) => [line, code])]).toEqual([["g"], [[1, "TSL-E262"]]])
    expect(said[0]![2]).toMatch(/^Spec annotation on `f` is refused: `__result !== 1e999` — TSL-E218: /)
  }, 60_000)

  it("a function with a default value or a pattern among its parameters takes no annotation; it is named, and the others are read", async () => {
    const taking = (parameters: string): string => `//@ requires true\n//@ ensures __result > n\nexport function f(n: number, ${parameters}): number { return n }\n`
    for (const parameters of ["by: number = 1", "{ a }: { a: number }", "[a, b]: [number, number]"]) {
      expect(await read(taking(parameters) + g), parameters).toEqual({
        kept: ["g"],
        said: [[1, "TSL-E262", "Spec annotation on `f`: parameter 2 has a default value or is a pattern, and a function with such a parameter takes no `requires` or `ensures`"]],
      })
    }
    expect((await read(taking("by?: number") + g)).kept).toEqual(["f", "g"])
  }, 60_000)

  it("each line end of TypeScript begins an annotation, and ends it", async () => {
    for (const end of ["\r", "\r\n", "\u2028", "\u2029"]) expect(await read(["const a = 1", ...f("n > 0").split("\n")].join(end) + g), JSON.stringify(end)).toEqual({ kept: ["f", "g"], said: [] })
    expect((await blocksOf("a\r//@ requires x\r\nfunction f() {}\u2028")).map((b) => [b.declared?.name, b.declLine, b.span.line, b.span.start, b.span.end])).toEqual([["f", 3, 2, 2, 16]])
  }, 60_000)

  it("settings that say how to emit keep no annotation from being read", async () => {
    const emits = { noEmit: false, outDir: "dist", declaration: true }
    for (const options of [{ declarationMap: true }, { declarationMap: true, mapRoot: "maps" }, { declarationDir: "types" }, { emitDeclarationOnly: true }, { isolatedDeclarations: true }, { composite: true }, { incremental: true, tsBuildInfoFile: "dist/x.tsbuildinfo" }]) {
      const program = await extract(project(f("n > 0"), programConfig({ compilerOptions: { ...TSCONFIG_OPTIONS, ...emits, ...options }, include: ["./**/*.ts"] })))
      expect([fn(program, "f").specs?.ensures.length, specDiagnostics(program)], JSON.stringify(options)).toEqual([1, []])
    }
  }, 60_000)

  it("an entry of `types` that is a path is found from the folder of the tsconfig", async () => {
    for (const types of [["./env.d.ts"], ["./types/env"], ["../env"]]) {
      const root = project("")
      const dir = join(root, "p")
      mkdirSync(join(dir, "types"), { recursive: true })
      for (const at of [join(root, "env.d.ts"), join(dir, "env.d.ts"), join(dir, "types/env.d.ts")]) writeFileSync(at, "declare const LIMIT: 5\n")
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...TSCONFIG_OPTIONS, types }, include: ["./*.ts"] }))
      writeFileSync(join(dir, "index.ts"), f("n > 0"))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: root })
      expect([fn(program, "f").specs?.ensures.length, specDiagnostics(program)], types[0]).toEqual([1, []])
    }
  }, 60_000)

  it("an annotation that keeps the others from being read is named, and each of them too", async () => {
    expect(await read(f("n > 0 /*") + g + f("*/ n > 0", "k"))).toEqual({
      kept: [],
      said: [
        [5, "TSL-E260", "Malformed spec annotation on `k`: `*/ n > 0` does not parse as an expression (TS1005: ')' expected.)"],
        [1, "TSL-E260", "Malformed spec annotation on `f`: `n > 0 /*` is not one expression"],
        [3, "TSL-E262", "Spec annotation of `g` could not be checked: the text of another annotation reaches over it"],
      ],
    })
    expect(await read(f(`${"(".repeat(300)}n${")".repeat(300)} > 0`) + g)).toEqual({
      kept: [],
      said: [
        [1, "TSL-E262", "Spec annotation on `f` could not be checked: it nests deeper than 256 levels"],
        [3, "TSL-E262", "Spec annotation of `g` could not be checked: another annotation of the program stopped the reading of all"],
      ],
    })
  }, 60_000)

  it("an error of the lowering goes through and is not told of the annotation", async () => {
    const dir = project(f("Math.abs(n) > 0"))
    const { attachSpecAnnotations } = await import("../src/specs.ts")
    const result = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const annotations = await annotationsIn(dir, result.program)
    const registry = new Proxy({}, { get: () => { throw new Error("a defect of the lowering") } }) as Parameters<typeof attachSpecAnnotations>[4]
    await expect(attachSpecAnnotations(result, annotations, join(dir, "tsconfig.json"), dir, registry)).rejects.toThrow("a defect of the lowering")
    // A source that was there and is gone: its annotations are those of the text that was extracted, and are not passed over in silence.
    rmSync(join(dir, "index.ts"))
    await expect(attachSpecAnnotations(result, annotations, join(dir, "tsconfig.json"), dir, registry)).rejects.toThrow("a defect of the lowering")
    expect(specDirs(dir)).toEqual([])
  }, 60_000)
})

describe("the spec directory sweep (in process)", () => {
  it("an extraction sweeps a dead owner's directory an earlier version left in the root and keeps a live one, a foreign host's and a user's", async () => {
    const dir = project("//@ requires n > 0\nexport function f(n: number): number { return n }\n")
    const dead = makeDir(dir, named({}, "dead01"), { "specs.ts": "", "tsconfig.json": "{}" })
    const alive = makeDir(dir, named({ pid: nodeProcess.ppid }, "alive1"), {})
    const user = makeDir(dir, named({}, "user01"), { "notes.txt": "mine" })
    const program = await extract(dir)
    expect(fn(program, "f").specs?.requires).toHaveLength(1)
    expect(specDirs(dir)).not.toContain(dead)
    expect([...specDirs(dir)].sort()).toEqual([alive, user].sort())
  }, 60_000)

  it("removes only spec directories whose owner is gone (legacy owner-file layout)", () => {
    const dir = project("export const x = 1\n")
    const owner = (fields: Readonly<Record<string, unknown>>): string => JSON.stringify({ host: hostname(), pid: DEAD_PID, thread: threadId, ...fields })
    makeDir(dir, ".ts-lean-specs-dead01", { "owner.json": owner({}), "specs.ts": "" })
    makeDir(dir, ".ts-lean-specs-dead02", { "owner.json": owner({}), "specs.ts": "", "tsconfig.json": "{}" })
    makeDir(dir, ".ts-lean-specs-alive1", { "owner.json": owner({ pid: nodeProcess.ppid }), "specs.ts": "" })
    makeDir(dir, ".ts-lean-specs-self01", { "owner.json": owner({ pid: nodeProcess.pid }), "specs.ts": "" })
    makeDir(dir, ".ts-lean-specs-thrd01", { "owner.json": owner({ pid: nodeProcess.pid, thread: threadId + 1 }), "specs.ts": "" })
    makeDir(dir, ".ts-lean-specs-host01", { "owner.json": owner({ host: `${hostname()}-other` }) })
    makeDir(dir, ".ts-lean-specs-nohost", { "owner.json": JSON.stringify({ pid: DEAD_PID, thread: threadId }) })
    makeDir(dir, ".ts-lean-specs-extra1", { "owner.json": owner({}), "notes.txt": "user file" })
    makeDir(dir, ".ts-lean-specs-fresh1", { "specs.ts": "" })
    makeDir(dir, ".ts-lean-specs-user01", { "tsconfig.json": "{}" })
    makeDir(dir, ".ts-lean-specs-user02", { "specs.ts": "export {}", "tsconfig.json": "{}" })
    makeDir(dir, ".ts-lean-specs-empty1", {})
    makeDir(dir, ".ts-lean-specs-empty2", {})
    makeDir(dir, ".ts-lean-specs-badpid", { "owner.json": "{\"pid\":\"x\"}" })
    makeDir(dir, ".ts-lean-specs-pid000", { "owner.json": owner({ pid: 0 }) })
    makeDir(dir, ".ts-lean-specs-pidneg", { "owner.json": owner({ pid: -DEAD_PID }) })
    makeDir(dir, ".ts-lean-specs-pidflt", { "owner.json": owner({ pid: DEAD_PID + 0.5 }) })
    makeDir(dir, ".ts-lean-specs-thrstr", { "owner.json": owner({ thread: String(threadId) }) })
    makeDir(dir, ".ts-lean-specs-nojson", { "owner.json": "{" })
    makeDir(dir, ".ts-lean-specs-toolong7", { "owner.json": owner({}) })
    makeDir(dir, "specs-dir", { "owner.json": owner({}) })
    writeFileSync(join(dir, ".ts-lean-specs-file01"), "a file, not a directory")
    nodeFs.symlinkSync(join(dir, ".ts-lean-specs-dead02"), join(dir, ".ts-lean-specs-link01"))
    const elsewhere = mkdtempSync(join(tmpdir(), "tslean-mut-sweep-target-"))
    tempDirs.push(elsewhere)
    writeFileSync(join(elsewhere, "owner.json"), owner({}))
    nodeFs.symlinkSync(elsewhere, join(dir, ".ts-lean-specs-link02"))
    const old = Date.now() / 1000 - 3600
    for (const name of [".ts-lean-specs-user01", ".ts-lean-specs-user02", ".ts-lean-specs-empty1"]) nodeFs.utimesSync(join(dir, name), old, old)
    // New by the clock the sweep reads: the file system has its own.
    nodeFs.utimesSync(join(dir, ".ts-lean-specs-empty2"), Date.now() / 1000, Date.now() / 1000)
    const removed = sweepStaleSpecDirs(dir)
    expect([...removed].sort()).toEqual([".ts-lean-specs-dead01", ".ts-lean-specs-dead02", ".ts-lean-specs-empty1", ".ts-lean-specs-self01"])
    expect(readdirSync(dir).sort()).toEqual([
      ".ts-lean-specs-alive1", ".ts-lean-specs-badpid", ".ts-lean-specs-empty2", ".ts-lean-specs-extra1", ".ts-lean-specs-file01", ".ts-lean-specs-fresh1",
      ".ts-lean-specs-host01", ".ts-lean-specs-link01", ".ts-lean-specs-link02", ".ts-lean-specs-nohost", ".ts-lean-specs-nojson", ".ts-lean-specs-pid000",
      ".ts-lean-specs-pidflt", ".ts-lean-specs-pidneg", ".ts-lean-specs-thrd01", ".ts-lean-specs-thrstr", ".ts-lean-specs-toolong7", ".ts-lean-specs-user01",
      ".ts-lean-specs-user02", "index.ts", "specs-dir", "tsconfig.json",
    ])
    expect(readdirSync(elsewhere)).toEqual(["owner.json"])
  })

  it("an ownerless empty legacy directory is stale only once older than a minute (the `now` argument decides)", () => {
    const dir = project("export const x = 1\n")
    makeDir(dir, ".ts-lean-specs-empty3", {})
    const now = Date.now()
    nodeFs.utimesSync(join(dir, ".ts-lean-specs-empty3"), now / 1000, now / 1000)
    expect(sweepStaleSpecDirs(dir, now)).toEqual([])
    expect(sweepStaleSpecDirs(dir, now + 30_000)).toEqual([])
    expect(sweepStaleSpecDirs(dir, now + 61_000)).toEqual([".ts-lean-specs-empty3"])
    expect(specDirs(dir)).toEqual([])
    // The boundary: exactly a minute old is not stale yet.
    makeDir(dir, ".ts-lean-specs-empty4", {})
    const mtime = 1_700_000_000
    nodeFs.utimesSync(join(dir, ".ts-lean-specs-empty4"), mtime, mtime)
    expect(sweepStaleSpecDirs(dir, mtime * 1000 + 60_000)).toEqual([])
    expect(sweepStaleSpecDirs(dir, mtime * 1000 + 60_001)).toEqual([".ts-lean-specs-empty4"])
    // A directory holding a file is never stale without an owner, however old.
    makeDir(dir, ".ts-lean-specs-file02", { "specs.ts": "" })
    nodeFs.utimesSync(join(dir, ".ts-lean-specs-file02"), mtime, mtime)
    expect(sweepStaleSpecDirs(dir, mtime * 1000 + 3_600_000)).toEqual([])
  })

  it("judges a directory by the owner its name records, never anything else", () => {
    const dir = project("export const x = 1\n")
    const removedExpected = [
      makeDir(dir, named({}, "dead01"), {}),
      makeDir(dir, named({}, "dead02"), { "specs.ts": "", "tsconfig.json": "{}" }),
      makeDir(dir, named({}, "dead03"), { "specs.ts": "" }),
      makeDir(dir, named({ pid: nodeProcess.pid }, "self01"), { "specs.ts": "" }),
      makeDir(dir, named({ thread: 0 }, "thr000"), {}),
      makeDir(dir, named({ pid: 1_000_000_000 + 7 }, "bigpid"), {}),
    ]
    const keptExpected = [
      makeDir(dir, named({ pid: nodeProcess.ppid }, "alive1"), {}),
      makeDir(dir, named({ pid: nodeProcess.pid, thread: threadId + 1 }, "thrd01"), {}),
      makeDir(dir, named({ tag: hostTag === "0".repeat(64) ? "1".repeat(64) : "0".repeat(64) }, "host01"), {}),
      makeDir(dir, named({ tag: hostTag.slice(0, 12) }, "trunc1"), {}),
      makeDir(dir, named({ tag: `${hostTag.slice(0, 63)}${hostTag.endsWith("0") ? "1" : "0"}` }, "near01"), {}),
      makeDir(dir, named({}, "extra1"), { "notes.txt": "user file" }),
      makeDir(dir, named({}, "owner1"), { "owner.json": "{}" }),
      makeDir(dir, `.ts-lean-specs-${hostTag.toUpperCase()}-${String(DEAD_PID)}-${String(threadId)}-upper1`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-0${String(DEAD_PID)}-${String(threadId)}-zero01`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-${String(DEAD_PID)}-0${String(threadId)}-zero02`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-0-${String(threadId)}-zero03`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-12345678901-${String(threadId)}-long11`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-${String(DEAD_PID)}-${String(threadId)}-short`, {}),
      makeDir(dir, `.ts-lean-specs-${hostTag}-${String(DEAD_PID)}-${String(threadId)}-ab_cd!`, {}),
      makeDir(dir, `x.ts-lean-specs-${hostTag}-${String(DEAD_PID)}-${String(threadId)}-xpre01`, {}),
      makeDir(dir, `${named({}, "long01")}x`, {}),
      makeDir(dir, named({}, "dead01").slice(1), {}),
    ]
    const elsewhere = mkdtempSync(join(tmpdir(), "tslean-mut-sweep-target-"))
    tempDirs.push(elsewhere)
    nodeFs.symlinkSync(elsewhere, join(dir, named({}, "link01")))
    keptExpected.push(named({}, "link01"))
    expect([...sweepStaleSpecDirs(dir)].sort()).toEqual([...removedExpected].sort())
    expect(readdirSync(dir).sort()).toEqual([...keptExpected, "index.ts", "tsconfig.json"].sort())
    expect(readdirSync(elsewhere)).toEqual([])
  })

  it("a root that cannot be read sweeps nothing", () => {
    expect(sweepStaleSpecDirs(join(tmpdir(), "tslean-mut-no-such-root", "deeper"))).toEqual([])
  })
})

describe("scanSpecAnnotations: blocks, spans and messages", () => {
  it("one block: parsed lines with their offsets, the declaration name and line", async () => {
    const text = "const a = 1\n  //@ requires  n > 0  \n// a plain comment\n\n//@ensures __result>0\nexport async function f(n: number) { return n }\n"
    const [block, ...rest] = await blocksOf(text)
    expect(rest).toEqual([])
    expect(block?.declared).toMatchObject({ name: "f", annotates: true })
    expect(block?.declLine).toBe(6)
    expect(block?.malformed).toEqual([])
    expect(block?.exact).toEqual([])
    expect(block?.lines).toEqual([
      { kind: "requires", expression: "n > 0", line: 2, lineStart: 12, exprStart: 28, exprEnd: 33 },
      { kind: "ensures", expression: "__result>0", line: 5, lineStart: 56, exprStart: 67, exprEnd: 77 },
    ])
    // The block span starts at the first `//@` (after the indentation) and ends at the last line's text.
    expect(block?.span).toEqual({ file: "m.ts", start: 14, end: 77, line: 2, column: 3 })
  })

  it("the declaration that a block names, by the syntax tree", async () => {
    const names = async (decl: string): Promise<unknown> => (await blocksOf(`//@ requires x > 0\n${decl}\n`)).map((b) => [b.declLine, b.declared?.name, b.declared?.annotates])
    const forms: readonly (readonly [string, string])[] = [
      ["function g(x: number) {}", "g"], ["export default function g(x: number) {}", "g"], ["export default async function g(x: number) {}", "g"], ["export function* gen(x: number) {}", "gen"],
      ["let $v = (x: number) => x", "$v"], ["var _w = (x: number) => x", "_w"], ["export const k =\n(x: number) => x", "k"], ["export const k: (\nx: number\n) => number = (x) => x", "k"], ["export const k = 1, l = 2", "k"],
      ["export function größe(x: number) {}", "größe"], ["export const 大きさ = (x: number) => x", "大きさ"], ["export function \\u0061b(x: number) {}", "ab"], ["export function\ng(x: number) {}", "g"],
      ["/* why */ export function g(x: number) {}", "g"], ["export const a = 1; export const b = 2", "a"],
    ]
    for (const [decl, name] of forms) expect(await names(decl), decl).toEqual([[2, name, true]])
    for (const decl of ["class C {}", "g(1)", "const { a } = { a: 1 }", "export default function (x: number) {}", "/** Of g.\n */\nfunction g(x: number) {}"]) expect(await names(decl), decl).toEqual([[2, undefined, undefined]])
    // Another function of this name can stand in the module.
    for (const decl of ["export function g(x: number): void\nexport function g(x: number) {}"]) expect(await names(decl), decl).toEqual([[2, "g", false]])
    expect((await blocksOf("export const h = () => {\n//@ requires x > 0\nconst g = 1\nreturn g }\n")).map((b) => b.declared)).toMatchObject([{ name: "g", annotates: false }])
    expect((await blocksOf("export const a = 1\n//@ requires x > 0")).map((b) => b.declared)).toEqual([undefined])
  }, 60_000)

  it("malformed lines: keyword, empty expression and `//@ exact` shapes, each located on its line", () => {
    const text = "//@ ensure x\n//@\n//@ requires\n//@ exact a b\n//@ exact\n//@ exact $ok_1\n//@ ensures   \nfunction f(a: number) {}\n"
    const [block] = scanSpecAnnotations("m.ts", text, () => true)
    expect(block?.malformed.map((d) => [d.code, d.message, d.span.line, d.span.column, d.span.start, d.span.end])).toEqual([
      ["TSL-E260", "Malformed spec annotation: `//@ ensure x` — the keyword must be `requires`, `ensures` or `exact`, not `ensure`", 1, 1, 0, 12],
      ["TSL-E260", "Malformed spec annotation: `//@` — the keyword must be `requires`, `ensures` or `exact`", 2, 1, 13, 16],
      ["TSL-E260", "Malformed spec annotation: `//@ requires` has no expression", 3, 1, 17, 29],
      ["TSL-E260", "Malformed spec annotation: `//@ exact a b` — `//@ exact` takes exactly one parameter name", 4, 1, 30, 43],
      ["TSL-E260", "Malformed spec annotation: `//@ exact` — `//@ exact` takes exactly one parameter name", 5, 1, 44, 53],
      ["TSL-E260", "Malformed spec annotation: `//@ ensures` has no expression", 7, 1, 70, 81],
    ])
    expect(block?.malformed.map((d) => d.hint)).toEqual([
      "Write `//@ requires <boolean expression>`, `//@ ensures <boolean expression over __result and the parameters>` or `//@ exact <parameter>`.",
      "Write `//@ requires <boolean expression>`, `//@ ensures <boolean expression over __result and the parameters>` or `//@ exact <parameter>`.",
      "Write the Boolean expression after the keyword on the same line.",
      "Write one `//@ exact <parameter>` line per parameter.",
      "Write one `//@ exact <parameter>` line per parameter.",
      "Write the Boolean expression after the keyword on the same line.",
    ])
    expect(block?.exact).toEqual([{ param: "$ok_1", span: { file: "m.ts", start: 64, end: 69, line: 6, column: 11 } }])
    expect(block?.lines).toEqual([])
  })

  it("a keyword that also occurs in the expression locates the expression after the keyword", () => {
    const [block] = scanSpecAnnotations("m.ts", "//@ requires requires > 0\n//@ exact exact\nfunction f(requires: number, exact: object) {}\n", () => true)
    expect(block?.lines[0]).toMatchObject({ expression: "requires > 0", exprStart: 13, exprEnd: 25 })
    expect(block?.exact[0]?.span).toMatchObject({ start: 36, end: 41, column: 11 })
  })

  it("two blocks separated by code are two blocks; lines that are not `//@` end a block", async () => {
    const blocks = await blocksOf("//@ requires a > 0\nfunction f(a: number) {}\nconst z = 0\n  //@ ensures __result\n  const g = (b: number) => b\n")
    expect(blocks.map((b) => [b.declared?.name, b.lines.map((l) => l.line), b.span.line, b.span.column])).toEqual([["f", [1], 1, 1], ["g", [4], 4, 3]])
    expect(scanSpecAnnotations("m.ts", "// //@ requires a\nconst a = 1 //@ requires a\n", () => true)).toEqual([])
  })
})
