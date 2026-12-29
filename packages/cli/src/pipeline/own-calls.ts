/**
 * The calls that a project's own tests make of its functions (T-P6-632, EL-COMP-009 §8.8). A drawn string is hardly ever an offset or a
 * version, so a function that wants one only throws; the project's tests say what it is really given. Every test file runs once in a process
 * of its own over an instrumented copy, and the arguments of each call of each function are kept, whoever made it: the test or, on its way,
 * another function of the project. Nobody chooses among them: the first {@link MOST} different ones of a function are taken, in the order
 * of the files' names and of the calls. What a test expects is not looked at.
 */
import { Buffer } from "node:buffer"
import { execFile } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deserialize } from "node:v8"
import type { DrtFunction } from "@ts-lean/drt"

/** The most different argument lists that are kept of one function. */
export const MOST = 200
const LIMIT_MS = 120_000
/** The moment at which every test runs, but for one that sets another. */
const NOW = Date.UTC(2024, 0, 15, 12)

export interface OwnCalls {
  /** By the key of the function: the argument lists, one value for each parameter. */
  readonly calls: ReadonlyMap<string, readonly (readonly unknown[])[]>
  /** The test files that ran, and those that could not be loaded to their end, by their path in the project. */
  readonly files: number
  readonly unread: readonly string[]
}

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

/* A test framework that only runs what it is given: every function handed to it is called, and its answers have every member. */
const RECORDER = String.raw`"use strict"
const { serialize } = require("node:v8")
const { writeFileSync } = require("node:fs")
const Module = require("node:module")
const { join } = require("node:path")
const [, , root, listed, out] = process.argv
const { files, most, now } = JSON.parse(require("node:fs").readFileSync(listed, "utf8"))

const HostDate = Date
let clock = now
globalThis.Date = new Proxy(HostDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [clock] : args, newTarget),
  apply: () => new HostDate(clock).toString(),
  get: (target, key, self) => (key === "now" ? () => clock : Reflect.get(target, key, self)),
})
HostDate.prototype.constructor = globalThis.Date
Math.random = () => 0.5

const kept = new Map()
const wrapped = new WeakSet()
globalThis.__tslOwn = (key, given) => {
  if (typeof given !== "function" || wrapped.has(given)) return given
  if (!kept.has(key)) kept.set(key, { looked: 0, texts: new Set() })
  const of = kept.get(key)
  const own = new Proxy(given, { apply(target, self, args) {
    if (of.texts.size < most && of.looked < 50 * most) {
      of.looked += 1
      // What cannot be copied (a function, a symbol) cannot be given to the model either.
      try { of.texts.add(serialize([...args]).toString("base64")) } catch {}
    }
    return Reflect.apply(target, self, args)
  } })
  wrapped.add(own)
  return own
}

const run = (f, args) => {
  try {
    const got = f(...args)
    if (got instanceof Promise) got.catch(() => {})
  } catch {}
}
const each = (table) => (_, f) => { if (Array.isArray(table) && typeof f === "function") for (const row of table) run(f, Array.isArray(row) ? row : [row]) }
const clocks = { setSystemTime: (at) => { clock = new HostDate(at).getTime() }, useRealTimers: () => { clock = now } }
const anything = new Proxy(function () {}, {
  get: (_, key) => (key === "then" || typeof key === "symbol" ? undefined : key === "each" ? each : key === "expect" ? expect : Object.hasOwn(clocks, key) ? clocks[key] : anything),
  apply: (_, __, args) => {
    for (const x of args) {
      if (typeof x === "function" && x !== anything) run(x, [anything])
      else if (x !== null && typeof x === "object" && typeof x.fn === "function") run(x.fn, [anything])
    }
    return anything
  },
  construct: () => anything,
})
const expect = new Proxy(function () {}, { get: (_, key) => anything[key], apply: (_, __, [x]) => { if (typeof x === "function") run(x, []); return anything } })
for (const name of ["describe", "it", "test", "expect", "beforeEach", "afterEach", "beforeAll", "afterAll", "vi", "jest", "Deno"]) globalThis[name] = name === "expect" ? expect : anything
// Of Node's modules a test gets those that only compute: a pinned test writes no file, starts no program and opens no connection here.
const COMPUTES = /^(?:node:)?(?:path|util|url|buffer|querystring|string_decoder|events)(?:\/|$)/
const load = Module._load
Module._load = (request, ...rest) => (/^\.{0,2}\//.test(request) || COMPUTES.test(request) ? load(request, ...rest) : anything)
for (const name of ["fetch", "WebSocket", "EventSource"]) globalThis[name] = anything
for (const name of ["getBuiltinModule", "binding", "dlopen", "kill", "exit", "abort"]) process[name] = anything

const unread = []
process.on("unhandledRejection", () => {})
process.on("uncaughtException", () => {})
for (const file of files) {
  clock = now
  process.env.TZ = "UTC"
  try { require(join(root, file)) } catch { unread.push(file) }
}
// Node says so when nothing is left that could still go on: every test has ended, or waits for what never comes. No clock decides it, so a
// loaded machine loses no call; a test that never comes to rest is stopped by the caller's limit, and that is an error.
process.once("beforeExit", () => { writeFileSync(out, JSON.stringify({ unread, calls: [...kept].map(([key, { texts }]) => [key, [...texts]]) })) })
`

const exec = (file: string, args: readonly string[], options: { readonly cwd: string; readonly env?: Readonly<Record<string, string>>; readonly timeout?: number }): Promise<{ readonly error: Error | null; readonly text: string }> =>
  new Promise((done) => {
    execFile(file, args, { ...options, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => { done({ error, text: `${stdout}${stderr}`.trim() }) })
  })

/** What the file holds; `undefined`: there is none. */
const textOf = (path: string): string | undefined => {
  try {
    return readFileSync(path, "utf8")
  } catch {
    return undefined
  }
}

/** The test files under `dir`, relative to it. */
const testsIn = (dir: string, at = ""): string[] =>
  readdirSync(join(dir, at), { withFileTypes: true }).flatMap((e) => {
    const path = at === "" ? e.name : `${at}/${e.name}`
    return e.isDirectory() ? (e.name === "node_modules" ? [] : testsIn(dir, path)) : /[._](?:test|spec)\.ts$/.test(e.name) ? [path] : []
  })

/** The arguments of a call as the parameters of `fn` hold them: a rest parameter takes its list, and one that was not given is `undefined`. */
const atParameters = (fn: DrtFunction, args: readonly unknown[]): unknown[] =>
  fn.params.map((_, i) => (fn.rest === true && i === fn.params.length - 1 ? args.slice(i) : args[i]))

/** The calls that the tests under `sources` make of `functions`. `work`: an empty folder. A member of a class is not among them. */
export async function ownCalls({ tsconfig, sources, repository, work, functions, limitMs = LIMIT_MS }: { readonly tsconfig: string; readonly sources: string; readonly repository: string; readonly work: string; readonly functions: readonly DrtFunction[]; readonly limitMs?: number }): Promise<OwnCalls> {
  const tests = testsIn(sources).sort()
  if (tests.length === 0) return { calls: new Map(), files: 0, unread: [] }
  const root = join(work, "js")
  const config = join(work, "tsconfig.json")
  const compilerOptions = { noEmit: false, noCheck: true, outDir: root, rootDir: sources, module: "commonjs", moduleResolution: "bundler", rewriteRelativeImportExtensions: true, target: "es2024", types: [] }
  writeFileSync(config, JSON.stringify({ extends: tsconfig, compilerOptions, files: tests.map((file) => join(sources, file)), include: [], exclude: [] }))
  // Unchecked: the packages that the tests import are not there. A file that was not written shows below as one that cannot be read.
  const emitted = await exec(join(repository, "node_modules/.bin/tsc"), ["-p", config, "--pretty", "false"], { cwd: repository })
  const inCopy = (path: string): string => path.replace(/\.ts$/, ".js")
  if (tests.every((file) => textOf(join(root, inCopy(file))) === undefined)) throw new Error(`the tests of ${tsconfig} were not emitted: ${emitted.text.split("\n")[0] ?? ""}`)
  writeFileSync(join(root, "package.json"), '{"type":"commonjs"}\n')

  const byKey = new Map(functions.filter((f) => f.kind === "function" && !f.name.includes(".")).map((f) => [f.key, f]))
  for (const f of byKey.values()) {
    const file = join(root, inCopy(f.module))
    const text = textOf(file)
    // No test reaches the module.
    if (text === undefined) continue
    const key = JSON.stringify(f.key)
    const exported = JSON.stringify(f.exportName ?? f.name)
    const local = f.name !== "default" && IDENTIFIER.test(f.name) ? `try { ${f.name} = __tslOwn(${key}, ${f.name}) } catch {}\n` : ""
    writeFileSync(file, `${text}\n${local}${f.exported ? `if (Object.getOwnPropertyDescriptor(exports, ${exported})?.writable) exports[${exported}] = __tslOwn(${key}, exports[${exported}])\n` : ""}`)
  }
  const [recorder, listed, out] = [join(work, "record.cjs"), join(work, "files.json"), join(work, "calls.json")]
  writeFileSync(recorder, RECORDER)
  writeFileSync(listed, JSON.stringify({ files: tests.map(inCopy), most: MOST, now: NOW }))
  const { error, text } = await exec(process.execPath, [recorder, root, listed, out], { cwd: root, env: { TZ: "UTC" }, timeout: limitMs })
  const written = textOf(out)
  if (error !== null || written === undefined) throw new Error(`the calls of the tests of ${tsconfig} were not recorded: ${text.split("\n")[0] || error?.message || "no result"}`)
  const got = JSON.parse(written) as { readonly unread: readonly string[]; readonly calls: readonly (readonly [string, readonly string[]])[] }
  const calls = new Map(got.calls.map(([key, texts]) => [key, texts.map((t) => atParameters(byKey.get(key)!, deserialize(Buffer.from(t, "base64")) as unknown[]))] as const))
  return { calls, files: tests.length, unread: got.unread.map((file) => file.replace(/\.js$/, ".ts")) }
}
