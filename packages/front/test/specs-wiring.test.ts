// T-PS-12: `//@ requires` / `//@ ensures` reach TsirFunction.specs through
// extractProgram, every annotation that cannot be attached is a located
// diagnostic, and the pass leaves nothing behind.

import * as fs from "node:fs"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import * as childProcess from "node:child_process"
import * as crypto from "node:crypto"
import * as os from "node:os"
import { tmpdir } from "node:os"
import * as workerThreads from "node:worker_threads"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { sweepStaleSpecDirs } from "../src/specs.ts"
import { programConfig } from "./support/program-config.ts"

const FIXTURE_DIR = decodeURIComponent(new URL("./fixtures/specs", import.meta.url).pathname)

const TSCONFIG = programConfig({
  compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, noUnusedParameters: true, noUnusedLocals: true },
  include: ["./**/*.ts"],
})

const tempDirs: string[] = []
// The spec pass works under os.tmpdir() (T-TRK-15). Every test gets its own, inherited by the processes it starts,
// so it sees the spec directories of its own extractions and of no other test file or agent on the machine.
const env = (globalThis as unknown as { readonly process: { readonly env: Record<string, string | undefined> } }).process.env
const outerTmpdir = env["TMPDIR"]
beforeEach(() => {
  const own = mkdtempSync(join(tmpdir(), "tslean-specs-tmp-"))
  tempDirs.push(own)
  env["TMPDIR"] = own
})
afterEach(() => {
  if (outerTmpdir === undefined) delete env["TMPDIR"]
  else env["TMPDIR"] = outerTmpdir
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
    module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], erasableSyntaxOnly: false,
  }
  writeFileSync(join(dir, "tsconfig.json"), `${programConfig({ compilerOptions, files: ["input.ts"] })}\n`)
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

  it("belongs to the function below it whatever letters its name and its parameters have, and however they are written (T-P6-654)", async () => {
    const source = [
      "//@ requires höhe > 0", "//@ exact höhe", "export function größe(höhe: number): number { return höhe }",
      "//@ ensures __result === 値", "export const 大きさ: (", "  値: number", ") => number = (値) => 値",
      "//@ ensures __result === n", "export default async function", "  \\u0061b(n: number): Promise<number> { return n }",
      "//@ ensures __result > 0", "export function weiß(n: string): any { return JSON.parse(n) }", // refused for another cause
      "export function twice(n: number): number", "export function twice(n: string): string", "//@ ensures true", "export function twice(n: any): any { return n }", "",
    ].join("\n")
    const dir = project(source)
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.modules[0]!.functions.map((f) => [f.name, f.specs?.requires.length, f.specs?.ensures.length])).toEqual([["ab", 0, 1], ["größe", 1, 0], ["大きさ", 0, 1]])
    expect(program.diagnostics.filter((d) => d.code.startsWith("TSL-E26")).map((d) => [d.code, /`(.*)` on line (\d+)/.exec(d.message)?.slice(1)])).toEqual([["TSL-E261", ["weiß", "12"]], ["TSL-E261", ["twice", "16"]]])
  }, 60_000)

  it("does not belong to a function that something else precedes in its line; a comment may (T-P6-654, review)", async () => {
    const source = [
      "//@ ensures __result === n", "class C {}; export function afterClass(n: number): number { return n }",
      "//@ ensures __result === n", "export interface I { readonly a: number } export function afterInterface(n: number): number { return n }",
      "export function outer(n: number): number {", "  return n", "//@ ensures __result === n", "} export function afterBody(n: number): number { return n }",
      "export const table = {", "  a: 1,", "//@ ensures __result === n", "}; export const afterObject = (n: number): number => n",
      "//@ ensures __result === n", "/* why */ export function afterComment(n: number): number { return n }", "",
    ].join("\n")
    const dir = project(source)
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.modules[0]!.functions.filter((f) => f.name !== "C.constructor").map((f) => [f.name, f.specs?.ensures.length])).toEqual([["afterBody", undefined], ["afterClass", undefined], ["afterComment", 1], ["afterInterface", undefined], ["afterObject", undefined], ["outer", undefined]])
    expect(program.diagnostics.map((d) => [d.code, d.span?.line, /(?:above (?:a |the )?|no )(.*?)(?: on line| follows)/.exec(d.message)?.[1]])).toEqual([["TSL-E261", 1, "class `C`"], ["TSL-E261", 3, "interface `I`"], ["TSL-E261", 7, "declaration"], ["TSL-E261", 11, "declaration"]])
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

// --- T-PS-13: an interrupted pass leaves no spec directory ------------------

// The workspace typechecks against tiny Node stubs; the child-process and fs
// members these tests use are typed here.
interface Child {
  readonly pid: number
  kill(signal: string): boolean
  on(event: "exit" | "close", listener: (code: number | null, signal: string | null) => void): unknown
}
const spawn = (childProcess as unknown as { spawn(cmd: string, args: readonly string[], options: { readonly stdio: "ignore" }): Child }).spawn
const nodeFs = fs as unknown as { utimesSync(path: string, atime: number, mtime: number): void; symlinkSync(target: string, path: string): void }
const nodeProcess = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly pid: number; readonly ppid: number } }).process

const DEAD_PID = 2 ** 22 + 12345
const hostname = (os as unknown as { hostname(): string }).hostname
const { threadId } = workerThreads as unknown as { readonly threadId: number }
/** The host tag of spec directory names: the full SHA-256 (64 hex digits) of
 * the hostname and, where the OS exposes it, the pid namespace. */
const pidNamespace = ((): string => {
  try {
    return (fs as unknown as { readlinkSync(path: string): string }).readlinkSync("/proc/self/ns/pid")
  } catch {
    return ""
  }
})()
const hostTag = (crypto as unknown as { createHash(algorithm: "sha256"): { update(data: string): { digest(encoding: "hex"): string } } })
  .createHash("sha256").update(`${hostname()}\0${pidNamespace}`).digest("hex")

const EXTRACT_URL = pathToFileURL(decodeURIComponent(new URL("../src/extract.ts", import.meta.url).pathname)).href

/** A project whose spec pass lasts long enough to be interrupted: many
 * annotated functions (the pass opens a second TypeScript project). */
function bigAnnotatedProject(): string {
  const parts: string[] = []
  for (let i = 0; i < 300; i += 1) parts.push(`//@ requires n > ${i}\n//@ ensures __result > ${i}\nexport function f${i}(n: number): number {\n  return n + 1\n}\n`)
  return project(parts.join(""))
}

/** The spec directories of this test's own temp directory. */
const specDirs = (): readonly string[] => readdirSync(tmpdir()).filter((name) => name.startsWith(".ts-lean-specs-"))

/** Spawn an extraction of `dir` in a child process, signal it as soon as its
 * spec directory exists, and return how it ended. No fixed delay: the
 * directory's appearance is the trigger, and a pass that ended before the
 * signal fails the test (exit code 0 instead of the signal). */
async function interruptedExtraction(dir: string, signal: string): Promise<{ readonly pid: number; readonly code: number | null; readonly signal: string | null }> {
  const script = join(dir, "..", `${dir.split("/").pop()!}-child.mjs`)
  writeFileSync(script, `const { extractProgram } = await import(${JSON.stringify(EXTRACT_URL)})\nawait extractProgram(${JSON.stringify(join(dir, "tsconfig.json"))}, { repoRoot: ${JSON.stringify(dir)} })\n`)
  tempDirs.push(script)
  const child = spawn(nodeProcess.execPath, ["--experimental-strip-types", "--no-warnings", script], { stdio: "ignore" })
  const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) => child.on("exit", (code, sig) => resolve({ code, signal: sig })))
  let done = false
  void exited.then(() => { done = true })
  // Wait (bounded by the test timeout) for the spec directory to appear.
  while (!done && specDirs().length === 0) await new Promise((resolve) => setTimeout(resolve, 2))
  expect(done, "the extraction ended before its spec directory was observed").toBe(false)
  child.kill(signal)
  return { pid: child.pid, ...(await exited) }
}

interface PipedChild extends Child {
  readonly stdout: { on(event: "data", listener: (chunk: unknown) => void): unknown }
}
const spawnPiped = (childProcess as unknown as { spawn(cmd: string, args: readonly string[], options: { readonly stdio: readonly ["ignore", "pipe", "inherit"] }): PipedChild }).spawn

/** Child-script prelude: `hook(name, after)` wraps a `node:fs` function so
 * `after(result, ...args)` runs right after each call (the ESM named imports
 * of `specs.ts` see the wrapper: `syncBuiltinESMExports`); `counts()` is the
 * process's SIGINT,SIGTERM,SIGHUP listener counts. */
const HOOK_PRELUDE = `import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
const isSpecDir = (p) => /[\\\\/]\\.ts-lean-specs-[^\\\\/]*$/.test(String(p))
const hook = (name, after) => {
  const original = fs[name]
  fs[name] = (...args) => { const out = original(...args); after(out, ...args); return out }
  syncBuiltinESMExports()
}
const counts = () => ["SIGINT", "SIGTERM", "SIGHUP"].map((s) => process.listenerCount(s)).join(",")
`

/** Placeholder in a host script for an extraction of its project, binding
 * `program` and `attached` (the number of functions with specs). */
const EXTRACT = "/*EXTRACT*/"

/** Spawn a host script (`source`, with `EXTRACT` expanded for `dir`) in a
 * child process; its stdout is captured. */
function spawnHost(dir: string, tag: string, source: string): {
  readonly child: Child
  readonly exited: Promise<{ readonly code: number | null; readonly signal: string | null }>
  readonly stdout: () => string
} {
  const script = join(dir, "..", `${dir.split("/").pop()!}-${tag}.mjs`)
  const extract = `const { extractProgram } = await import(${JSON.stringify(EXTRACT_URL)})\nconst { program } = await extractProgram(${JSON.stringify(join(dir, "tsconfig.json"))}, { repoRoot: ${JSON.stringify(dir)} })\nconst attached = program.modules[0].functions.filter((f) => f.specs !== null).length`
  writeFileSync(script, source.replace(EXTRACT, extract))
  tempDirs.push(script)
  const child = spawnPiped(nodeProcess.execPath, ["--experimental-strip-types", "--no-warnings", script], { stdio: ["ignore", "pipe", "inherit"] })
  let out = ""
  child.stdout.on("data", (chunk) => { out += String(chunk) })
  const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) => child.on("close", (code, sig) => resolve({ code, signal: sig })))
  return { child, exited, stdout: () => out }
}

describe("the spec directory never outlives the pass (T-PS-13)", () => {
  for (const signal of ["SIGINT", "SIGTERM"]) {
    it(`${signal} mid-pass: the process ends by ${signal} and no .ts-lean-specs-* directory remains`, async () => {
      const dir = bigAnnotatedProject()
      const ended = await interruptedExtraction(dir, signal)
      expect(ended.signal).toBe(signal)
      expect(specDirs()).toEqual([])
      expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
    }, 300_000)
  }

  it("SIGKILL cannot be caught: the next extraction sweeps the dead owner's directory", async () => {
    const dir = bigAnnotatedProject()
    const ended = await interruptedExtraction(dir, "SIGKILL")
    expect(ended.signal).toBe("SIGKILL")
    const left = specDirs()
    expect(left).toHaveLength(1)
    // Its name records its owner (host tag, the child's pid, main thread 0),
    // whenever the kill landed (T-PS-22: no owner file to wait for).
    expect(left[0]).toMatch(new RegExp(`^\\.ts-lean-specs-${hostTag}-${String(ended.pid)}-0-[A-Za-z0-9]{6}$`))
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.modules[0]!.functions.filter((f) => f.specs !== null)).toHaveLength(300)
    expect(specDirs()).toEqual([])
    expect(specDirs()).toEqual([])
    expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
  }, 300_000)

  it("SIGKILL the instant the spec directory is created, before anything is written in it: the next extraction sweeps it (T-PS-22)", async () => {
    // The T-PS-22 flake made deterministic: the child kills itself right
    // after the syscall that creates its spec directory returns — the window
    // a SIGKILL under load hit (the directory existed, its owner record did
    // not yet).
    const dir = bigAnnotatedProject()
    const { child, exited } = spawnHost(dir, "kill-at-create", `${HOOK_PRELUDE}
hook("mkdtempSync", (created) => { if (isSpecDir(created)) process.kill(process.pid, "SIGKILL") })
${EXTRACT}
process.exit(9)
`)
    expect(await exited).toEqual({ code: null, signal: "SIGKILL" })
    const left = specDirs()
    expect(left).toHaveLength(1)
    expect(readdirSync(join(tmpdir(), left[0]!))).toEqual([])
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.modules[0]!.functions.filter((f) => f.specs !== null)).toHaveLength(300)
    expect(specDirs()).toEqual([])
    expect(readdirSync(dir).sort()).toEqual(["index.ts", "tsconfig.json"])
    // Its owner was known from the moment it existed: the name records it.
    expect(left[0]).toMatch(new RegExp(`^\\.ts-lean-specs-[0-9a-f]{64}-${String(child.pid)}-0-[A-Za-z0-9]{6}$`))
  }, 300_000)

  it("the sweep removes only spec directories whose owner is gone, never anything else", () => {
    const dir = project("export const x = 1\n")
    const make = (name: string, files: Readonly<Record<string, string>>): void => {
      mkdirSync(join(dir, name))
      for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, name, file), text)
    }
    const owner = (fields: Readonly<Record<string, unknown>>): string => JSON.stringify({ host: hostname(), pid: DEAD_PID, thread: threadId, ...fields })
    make(".ts-lean-specs-dead01", { "owner.json": owner({}), "specs.ts": "" })
    make(".ts-lean-specs-alive1", { "owner.json": owner({ pid: nodeProcess.ppid }), "specs.ts": "" })
    // Our own pid: this thread's leftover is stale, another thread's is live
    // (worker_threads share the pid; reviewer amendment).
    make(".ts-lean-specs-self01", { "owner.json": owner({ pid: nodeProcess.pid }), "specs.ts": "" })
    make(".ts-lean-specs-thrd01", { "owner.json": owner({ pid: nodeProcess.pid, thread: threadId + 1 }), "specs.ts": "" })
    // Another host on a shared filesystem cannot be judged.
    make(".ts-lean-specs-host01", { "owner.json": owner({ host: `${hostname()}-other` }) })
    make(".ts-lean-specs-nohost", { "owner.json": JSON.stringify({ pid: DEAD_PID, thread: threadId }) })
    make(".ts-lean-specs-extra1", { "owner.json": owner({}), "notes.txt": "user file" })
    make(".ts-lean-specs-fresh1", { "specs.ts": "" })
    // A user's directory holding only files named like the pass's, without
    // an owner, is never removed, however old (reviewer amendment).
    make(".ts-lean-specs-user01", { "tsconfig.json": "{}" })
    make(".ts-lean-specs-user02", { "specs.ts": "export {}", "tsconfig.json": "{}" })
    // An empty ownerless directory (a pass killed between mkdtemp and its
    // owner file) is removed once old.
    make(".ts-lean-specs-empty1", {})
    make(".ts-lean-specs-empty2", {})
    make(".ts-lean-specs-badpid", { "owner.json": "{\"pid\":\"x\"}" })
    make(".ts-lean-specs-toolong7", { "owner.json": owner({}) })
    make("specs-dir", { "owner.json": owner({}) })
    nodeFs.symlinkSync(join(dir, ".ts-lean-specs-dead01"), join(dir, ".ts-lean-specs-link01"))
    // A symlink to a directory elsewhere that looks stale is not followed.
    const elsewhere = mkdtempSync(join(tmpdir(), "tslean-sweep-target-"))
    tempDirs.push(elsewhere)
    writeFileSync(join(elsewhere, "owner.json"), owner({}))
    nodeFs.symlinkSync(elsewhere, join(dir, ".ts-lean-specs-link02"))
    const old = Date.now() / 1000 - 3600
    for (const name of [".ts-lean-specs-user01", ".ts-lean-specs-user02", ".ts-lean-specs-empty1"]) nodeFs.utimesSync(join(dir, name), old, old)
    // New by the clock the sweep reads: the file system has its own.
    nodeFs.utimesSync(join(dir, ".ts-lean-specs-empty2"), Date.now() / 1000, Date.now() / 1000)
    const removed = sweepStaleSpecDirs(dir)
    expect([...removed].sort()).toEqual([".ts-lean-specs-dead01", ".ts-lean-specs-empty1", ".ts-lean-specs-self01"])
    expect(readdirSync(dir).sort()).toEqual([
      ".ts-lean-specs-alive1", ".ts-lean-specs-badpid", ".ts-lean-specs-empty2", ".ts-lean-specs-extra1", ".ts-lean-specs-fresh1",
      ".ts-lean-specs-host01", ".ts-lean-specs-link01", ".ts-lean-specs-link02", ".ts-lean-specs-nohost", ".ts-lean-specs-thrd01",
      ".ts-lean-specs-toolong7", ".ts-lean-specs-user01", ".ts-lean-specs-user02", "index.ts", "specs-dir", "tsconfig.json",
    ])
    expect(readdirSync(elsewhere)).toEqual(["owner.json"])
  })

  it("the sweep judges a directory by the owner its name records (T-PS-22), never anything else", () => {
    const dir = project("export const x = 1\n")
    const make = (name: string, files: Readonly<Record<string, string>>): string => {
      mkdirSync(join(dir, name))
      for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, name, file), text)
      return name
    }
    const named = (fields: { readonly tag?: string; readonly pid?: number; readonly thread?: number }, suffix: string): string =>
      `.ts-lean-specs-${fields.tag ?? hostTag}-${String(fields.pid ?? DEAD_PID)}-${String(fields.thread ?? threadId)}-${suffix}`
    const removedExpected = [
      // A dead owner, empty (killed the instant its directory was created —
      // the T-PS-22 window; no age condition) or holding the pass's files.
      make(named({}, "dead01"), {}),
      make(named({}, "dead02"), { "specs.ts": "", "tsconfig.json": "{}" }),
      // This very thread (not live): an earlier pass or a reused pid.
      make(named({ pid: nodeProcess.pid }, "self01"), { "specs.ts": "" }),
    ]
    const keptExpected = [
      // A live owner (the parent process), another thread of this process,
      // another host (a shared filesystem).
      make(named({ pid: nodeProcess.ppid }, "alive1"), {}),
      make(named({ pid: nodeProcess.pid, thread: threadId + 1 }, "thrd01"), {}),
      make(named({ tag: hostTag === "0".repeat(64) ? "1".repeat(64) : "0".repeat(64) }, "host01"), {}),
      // Another host whose tag shares a prefix with ours: the whole tag must
      // match (a truncated tag would let colliding hosts on a shared
      // filesystem sweep each other's live directories).
      make(named({ tag: hostTag.slice(0, 12) }, "trunc1"), {}),
      make(named({ tag: `${hostTag.slice(0, 63)}${hostTag.endsWith("0") ? "1" : "0"}` }, "near01"), {}),
      // Anything the pass does not write: a user file, or an owner file (a
      // directory of this layout never has one).
      make(named({}, "extra1"), { "notes.txt": "user file" }),
      make(named({}, "owner1"), { "owner.json": "{}" }),
      // Names that are not exactly this layout.
      make(`.ts-lean-specs-${hostTag.toUpperCase()}-${String(DEAD_PID)}-${String(threadId)}-upper1`, {}),
      make(`.ts-lean-specs-${hostTag}-0${String(DEAD_PID)}-${String(threadId)}-zero01`, {}),
      make(`${named({}, "long01")}x`, {}),
      make(named({}, "dead01").slice(1), {}),
    ]
    // A symlink named like a dead owner's directory is not followed.
    const elsewhere = mkdtempSync(join(tmpdir(), "tslean-sweep-target-"))
    tempDirs.push(elsewhere)
    nodeFs.symlinkSync(elsewhere, join(dir, named({}, "link01")))
    keptExpected.push(named({}, "link01"))
    expect([...sweepStaleSpecDirs(dir)].sort()).toEqual([...removedExpected].sort())
    expect(readdirSync(dir).sort()).toEqual([...keptExpected, "index.ts", "tsconfig.json"].sort())
    expect(readdirSync(elsewhere)).toEqual([])
  })

  it("a host with its own SIGINT listener keeps control: the listener runs, nothing is re-raised, the pass completes and its directory is gone", async () => {
    const dir = bigAnnotatedProject()
    const script = join(dir, "..", `${dir.split("/").pop()!}-host.mjs`)
    writeFileSync(script, `let got = 0\nprocess.on("SIGINT", () => { got += 1 })\nconst { extractProgram } = await import(${JSON.stringify(EXTRACT_URL)})\nconst { program } = await extractProgram(${JSON.stringify(join(dir, "tsconfig.json"))}, { repoRoot: ${JSON.stringify(dir)} })\nconst n = program.modules[0].functions.filter((f) => f.specs !== null).length\nawait new Promise((r) => setTimeout(r, 50))\nprocess.exit(got === 1 && n === 300 ? 7 : 8)\n`)
    tempDirs.push(script)
    const child = spawn(nodeProcess.execPath, ["--experimental-strip-types", "--no-warnings", script], { stdio: "ignore" })
    const exited = new Promise<{ code: number | null; signal: string | null }>((resolve) => child.on("exit", (code, sig) => resolve({ code, signal: sig })))
    let done = false
    void exited.then(() => { done = true })
    while (!done && specDirs().length === 0) await new Promise((resolve) => setTimeout(resolve, 2))
    expect(done, "the extraction ended before its spec directory was observed").toBe(false)
    child.kill("SIGINT")
    expect(await exited).toEqual({ code: 7, signal: null })
    expect(specDirs()).toEqual([])
  }, 300_000)

  it("processes extracting the same root at once: neither removes the other's live directory", async () => {
    const dir = bigAnnotatedProject()
    const script = join(dir, "..", `${dir.split("/").pop()!}-pair.mjs`)
    writeFileSync(script, `const { extractProgram } = await import(${JSON.stringify(EXTRACT_URL)})\nconst { program } = await extractProgram(${JSON.stringify(join(dir, "tsconfig.json"))}, { repoRoot: ${JSON.stringify(dir)} })\nconst n = program.modules[0].functions.filter((f) => f.specs !== null).length\nconst bad = program.diagnostics.filter((d) => /^TSL-E26/.test(d.code)).length\nprocess.exit(n === 300 && bad === 0 ? 0 : 3)\n`)
    tempDirs.push(script)
    const run = (): Promise<number | null> => new Promise((resolve) => {
      const child = spawn(nodeProcess.execPath, ["--experimental-strip-types", "--no-warnings", script], { stdio: "ignore" })
      child.on("exit", (code) => resolve(code))
    })
    const codes = await Promise.all([run(), run(), run()])
    expect(codes).toEqual([0, 0, 0])
    expect(specDirs()).toEqual([])
  }, 300_000)

  it("a tsconfig naming `types` resolves them from the root's node_modules, though the spec project is in the OS temp dir (unlinked it fails TS2688)", async () => {
    // The project fails to load at all when `types` cannot be resolved, so
    // the function need not use the declaration.
    const dir = project("//@ ensures __result > 0\nexport function g(n: number): number {\n  return n + 1\n}\n")
    mkdirSync(join(dir, "node_modules", "@types", "foo"), { recursive: true })
    writeFileSync(join(dir, "node_modules", "@types", "foo", "index.d.ts"), "declare const FOO: number\n")
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ ...JSON.parse(TSCONFIG), compilerOptions: { ...JSON.parse(TSCONFIG).compilerOptions, types: ["foo"] } }))
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(specDiagnostics(program)).toEqual([])
    expect(fn(program, "g").specs?.ensures).toHaveLength(1)
  }, 60_000)
})

// --- T-PS-18: the signal listener lives only as long as the pass needs it ---
//
// Every test runs a host in a child process: its listeners are those of the pass alone, not also those of vitest's worker.

describe("the spec pass's signal listener is installed only while the pass needs it (T-PS-18)", () => {
  it("installed while the directory exists, gone once the extraction has resolved: the host's listener counts are unchanged", async () => {
    const dir = bigAnnotatedProject()
    const { exited, stdout } = spawnHost(dir, "counts", `${HOOK_PRELUDE}
console.log("before " + counts())
hook("mkdtempSync", (created) => { if (isSpecDir(created)) console.log("during " + counts()) })
${EXTRACT}
console.log("after " + counts() + " " + attached)
`)
    expect(await exited).toEqual({ code: 0, signal: null })
    expect(stdout().trim().split("\n")).toEqual(["before 0,0,0", "during 1,1,1", "after 0,0,0 300"])
  }, 300_000)

  it("gone also when the pass throws", async () => {
    const dir = bigAnnotatedProject()
    const { exited, stdout } = spawnHost(dir, "throws", `${HOOK_PRELUDE}
hook("mkdtempSync", (created) => { if (isSpecDir(created)) { fs.rmdirSync(created); throw new Error("injected") } })
try {
  ${EXTRACT}
  console.log("resolved " + attached)
} catch (error) {
  console.log("rejected " + error.message + " " + counts())
}
`)
    expect(await exited).toEqual({ code: 0, signal: null })
    expect(stdout().trim()).toBe("rejected injected 0,0,0")
    expect(specDirs()).toEqual([])
  }, 300_000)

  // The pass runs in whatever event-loop phase the host calls it from: at
  // the top level of its main module, or in an I/O callback (the poll phase,
  // after which the check phase runs before any new poll).
  for (const [entry, before] of [["the main module", ""], ["an I/O callback", "await new Promise((resolve) => fs.readFile(import.meta.filename, resolve))\n"]] as const) {
    it(`a signal that arrives during the pass is not dropped (called from ${entry}): a host without a listener ends by it once the pass has cleaned up`, async () => {
      const dir = bigAnnotatedProject()
      // Raised at the pass's last step (the removal of its directory): the
      // pass is synchronous, so the signal is still undelivered when it
      // returns — removing the listener then would drop it and the host would
      // run on.
      const { exited, stdout } = spawnHost(dir, "late-signal", `${HOOK_PRELUDE}
hook("rmSync", (_, path) => { if (isSpecDir(path)) process.kill(process.pid, "SIGINT") })
${before}${EXTRACT}
console.log("survived " + attached)
process.exit(9)
`)
      expect(await exited).toEqual({ code: null, signal: "SIGINT" })
      expect(stdout()).toBe("")
      expect(specDirs()).toEqual([])
    }, 300_000)
  }

  it("a signal right after the pass takes the default action at once, inside synchronous code", async () => {
    const dir = bigAnnotatedProject()
    const { exited, stdout } = spawnHost(dir, "after-signal", `${HOOK_PRELUDE}
${EXTRACT}
console.log("extracted " + attached)
process.kill(process.pid, "SIGINT")
const until = Date.now() + 2000
while (Date.now() < until) {}
console.log("survived")
process.exit(9)
`)
    expect(await exited).toEqual({ code: null, signal: "SIGINT" })
    expect(stdout().trim()).toBe("extracted 300")
  }, 300_000)

  it("a host without a listener, busy in a synchronous loop after the pass, is killed by an external SIGINT without yielding", async () => {
    const dir = bigAnnotatedProject()
    const { child, exited, stdout } = spawnHost(dir, "busy", `${HOOK_PRELUDE}
${EXTRACT}
console.log("busy " + attached)
const until = Date.now() + 60_000
while (Date.now() < until) {}
console.log("survived")
process.exit(9)
`)
    let done = false
    void exited.then(() => { done = true })
    while (!done && !stdout().includes("busy")) await new Promise((resolve) => setTimeout(resolve, 2))
    expect(done, "the host ended before its busy loop").toBe(false)
    child.kill("SIGINT")
    expect(await exited).toEqual({ code: null, signal: "SIGINT" })
    expect(stdout().trim()).toBe("busy 300")
  }, 300_000)

  it("concurrent passes in one process: installed while any runs, gone once all have resolved", async () => {
    const a = bigAnnotatedProject()
    const b = bigAnnotatedProject()
    const { exited, stdout } = spawnHost(a, "concurrent", `${HOOK_PRELUDE}
hook("mkdtempSync", (created) => { if (isSpecDir(created)) console.log("during " + counts()) })
const { extractProgram } = await import(${JSON.stringify(EXTRACT_URL)})
const run = (dir) => extractProgram(dir + "/tsconfig.json", { repoRoot: dir }).then(({ program }) => program.modules[0].functions.filter((f) => f.specs !== null).length)
const results = await Promise.all([run(${JSON.stringify(a)}), run(${JSON.stringify(b)}), run(${JSON.stringify(a)})])
console.log("after " + counts() + " " + results.join(","))
`)
    expect(await exited).toEqual({ code: 0, signal: null })
    expect(stdout().trim().split("\n")).toEqual(["during 1,1,1", "during 1,1,1", "during 1,1,1", "after 0,0,0 300,300,300"])
    expect(specDirs()).toEqual([])
  }, 300_000)

  it("a host's own listener stays and keeps receiving signals after the pass", async () => {
    const dir = bigAnnotatedProject()
    const { exited, stdout } = spawnHost(dir, "host-listener", `${HOOK_PRELUDE}
let got = 0
process.on("SIGTERM", () => { got += 1 })
${EXTRACT}
console.log("after " + counts() + " " + attached)
process.kill(process.pid, "SIGTERM")
await new Promise((r) => setTimeout(r, 50))
console.log("got " + got)
`)
    expect(await exited).toEqual({ code: 0, signal: null })
    expect(stdout().trim().split("\n")).toEqual(["after 0,1,0 300", "got 1"])
  }, 300_000)
})
