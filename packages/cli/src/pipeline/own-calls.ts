/**
 * The calls that a project's own tests make of its functions (T-P6-632, EL-COMP-009 §8.8). A drawn string is hardly ever an offset or a
 * version, so a function that wants one only throws; the project's tests say what it is really given. Every test file runs once in a process
 * of its own over an instrumented copy, and the arguments of each call of each function are kept, whoever made it: the test or, on its way,
 * another function of the project. Nobody chooses among them: the first {@link MOST} different ones of a function are taken, in the order
 * of the files' names and of the calls. What a test expects is not looked at.
 *
 * A test gets its packages as one stand-in that answers everything and is no value of any type, but for two that only compute and that the
 * arguments are made with: `effect` and `fast-check`, which are taken from the project (T-P6-831). What a test of effect returns only says what
 * to do, so it is run, under the test clock of effect: no sleep waits.
 */
import { Buffer } from "node:buffer"
import { execFile } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { deserialize } from "node:v8"
import type { DrtFunction } from "@ts-lean/drt"
import { AS_COMMONJS, compilerRun, writtenTo } from "@ts-lean/front/compiler-runs.ts"

/** The most different argument lists that are kept of one function. */
export const MOST = 200
const LIMIT_MS = 600_000
/** Node itself refuses the tests, and the packages that they get, a write to any file but the result, a program and a worker, and from Node 25 on the network. */
const WITHOUT_RIGHTS = [(process as unknown as { readonly allowedNodeEnvironmentFlags: ReadonlySet<string> }).allowedNodeEnvironmentFlags.has("--permission") ? "--permission" : "--experimental-permission", "--allow-fs-read=*"]
/** The most calls of one function that are looked at: most of them are the same again. */
const LOOKED_AT = 50 * MOST
/** The moment at which every test runs, but for one that sets another. */
const NOW = Date.UTC(2024, 0, 15, 12)

export interface OwnCalls {
  /** By the key of the function: the argument lists, one value for each parameter. */
  readonly calls: ReadonlyMap<string, readonly (readonly unknown[])[]>
  /** The argument lists among `calls` whose copy is not exactly what the test gave: an object of it lost its class, a symbol key, a hidden
   * property or an accessor, an error its fields, or it could not be changed before and can be now. Both sides get the same copy, so the comparison holds, for that copy. */
  readonly inexact: ReadonlySet<readonly unknown[]>
  /** By the key of the function: how many of the calls looked at could not be copied out of the tests, by reason. */
  readonly lost: ReadonlyMap<string, Readonly<Record<string, number>>>
  /** The test files that ran, and those that could not be loaded to their end, by their path in the project. */
  readonly files: number
  readonly unread: readonly string[]
  /** The modules for which the tests got the stand-in, and how many functions that were handed to a test framework ended with an error, so that no call behind it
   * was made: also where a test expects one, unless it says so by `expect`. */
  readonly standIns: readonly string[]
  readonly stopped: number
}

/** The cap is said with its two numbers wherever the calls behind it are counted. */
const AFTER_FIRST = `not looked at, after the first ${String(MOST)} different or ${LOOKED_AT.toLocaleString("en")} calls`
/** The most levels of a value that is recorded. Node copies some 2,500 of a small object and a worker takes half of that, but how many exactly depends on the code
 * around the copy and on the release of Node, and a report must not. */
const LEVELS = 1000
const TOO_DEEP = `deeper than ${LEVELS.toLocaleString("en")} levels, or too large to be copied`

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

/* A test framework that only runs what it is given: every function handed to it is called, and its answers have every member. */
const RECORDER = String.raw`"use strict"
const { createHash } = require("node:crypto")
const { deserialize, serialize } = require("node:v8")
const { writeFileSync } = require("node:fs")
const Module = require("node:module")
const { join, sep } = require("node:path")
const TOO_DEEP = ${JSON.stringify(TOO_DEEP)}
const [, , root, listed, out, project, copy] = process.argv
const { files, most, lookedAt, mostLevels, afterFirst, now } = JSON.parse(require("node:fs").readFileSync(listed, "utf8"))

const HostDate = Date
let clock = now
globalThis.Date = new Proxy(HostDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [clock] : args, newTarget),
  apply: () => new HostDate(clock).toString(),
  get: (target, key, self) => (key === "now" ? () => clock : Reflect.get(target, key, self)),
})
HostDate.prototype.constructor = globalThis.Date
Math.random = () => 0.5

// What is not there is not needed: then the tests get the stand-in.
const inProject = (request) => { try { return Module.createRequire(join(project, "package.json")).resolve(request) } catch { return undefined } }
const effect = (() => {
  const [Effect, Clock] = ["effect/Effect", "effect/testing/TestClock"].map(inProject)
  try { return Effect === undefined || Clock === undefined ? undefined : { Effect: require(Effect), layer: () => require(Clock).layer() } } catch { return undefined }
})()

// Whether Node's copy of the arguments says less than they do. It keeps the own, visible values of plain objects and lists, and the contents of
// what the language itself makes, and it drops everything else without a word.
const OPEN = new Set([Object.prototype, Array.prototype])
const CLOSED = new Set([Map, Set, HostDate, ArrayBuffer, DataView, Boolean, Number, String, BigInt, BigInt64Array, BigUint64Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array].map((c) => c.prototype))
const losesSomething = (args) => {
  const met = new Set()
  const open = [...args]
  while (open.length > 0) {
    const x = open.pop()
    if (typeof x !== "object" || x === null || met.has(x)) continue
    met.add(x)
    const proto = Object.getPrototypeOf(x)
    if (!Object.isExtensible(x)) return true
    if (CLOSED.has(proto)) {
      // A view and a boxed text have their parts as own keys, and the text its length.
      const parts = ArrayBuffer.isView(x) ? x.length ?? 0 : x instanceof String ? x.length + 1 : 0
      if (Reflect.ownKeys(x).length > parts) return true
      if (ArrayBuffer.isView(x) && x.byteLength < x.buffer.byteLength) return true
      if (x instanceof Map) for (const [k, v] of x) open.push(k, v)
      else if (x instanceof Set) for (const v of x) open.push(v)
      continue
    }
    if (!OPEN.has(proto)) return true
    for (const key of Reflect.ownKeys(x)) {
      const own = Object.getOwnPropertyDescriptor(x, key)
      if (typeof key === "symbol" || own.writable !== true) return true
      if (key === "length" && Array.isArray(x)) continue
      if (!own.enumerable || !own.configurable) return true
      open.push(own.value)
    }
  }
  return false
}

// Of a text its units: as UTF-8 every half of a pair that stands alone would be one and the same.
const sumOf = (data) => createHash("sha256").update(data, "utf16le").digest("base64")
// What tells two copies apart: their values. Their bytes do not, for the engine writes one value in several ways, by how it holds it just then.
const valueOf = (args) => {
  const met = new Map()
  const said = []
  const open = [args]
  // At what level each value of open stands; the list of the arguments is level 0.
  const levels = [0]
  while (open.length > 0) {
    const x = open.pop()
    const level = levels.pop()
    if (level > mostLevels) throw new RangeError(TOO_DEEP)
    if (typeof x === "string") said.push("s" + x.length + ":" + x)
    else if (typeof x !== "object" || x === null) said.push(Object.is(x, -0) ? "-0" : typeof x + String(x))
    else if (met.has(x)) said.push("#" + met.get(x))
    else {
      met.set(x, met.size)
      const kind = Object.prototype.toString.call(x)
      if (x instanceof Map) { said.push(kind + x.size); for (const [k, v] of x) open.push(v, k) }
      else if (x instanceof Set) { said.push(kind + x.size); for (const v of x) open.push(v) }
      else if (ArrayBuffer.isView(x)) said.push(kind + Buffer.from(x.buffer, x.byteOffset, x.byteLength).toString("hex"))
      else if (x instanceof ArrayBuffer) said.push(kind + Buffer.from(x).toString("hex"))
      else if (x instanceof HostDate) said.push(kind + x.getTime())
      else if (x instanceof RegExp) said.push(kind + x)
      else if (x instanceof Error) { const more = Object.hasOwn(x, "cause"); said.push(kind + more); open.push(x.message, x.name); if (more) open.push(x.cause) }
      else if (x instanceof Number || x instanceof String || x instanceof Boolean || x instanceof BigInt) { said.push(kind); open.push(x.valueOf()) }
      else {
        const keys = Object.keys(x)
        said.push(kind + (Array.isArray(x) ? x.length + "," : "") + keys.length)
        for (const key of keys) { said.push("s" + key.length + ":" + key); open.push(x[key]) }
      }
      while (levels.length < open.length) levels.push(level + 1)
    }
  }
  return sumOf(said.join("|"))
}

const kept = new Map()
const wrapped = new WeakSet()
globalThis.__tslOwn = (key, given) => {
  if (typeof given !== "function" || wrapped.has(given)) return given
  if (!kept.has(key)) kept.set(key, { looked: 0, texts: new Map(), bytes: new Map(), inexact: new Set(), lost: {} })
  const of = kept.get(key)
  const lose = (why) => { of.lost[why] = (of.lost[why] ?? 0) + 1 }
  const own = new Proxy(given, { apply(target, self, args) {
    if (of.texts.size >= most || of.looked >= lookedAt) lose(afterFirst)
    else {
      of.looked += 1
      // What cannot be copied cannot be given to the model either.
      try {
        const copy = serialize([...args])
        const bytes = sumOf(copy)
        if (!of.bytes.has(bytes)) of.bytes.set(bytes, valueOf(deserialize(copy)))
        const value = of.bytes.get(bytes)
        const isNew = !of.texts.has(value)
        if (isNew) of.texts.set(value, copy.toString("base64"))
        // One call that the copy holds exactly is enough: then it is an input of the tests.
        if (isNew ? losesSomething(args) : of.inexact.has(value) && !losesSomething(args)) { if (isNew) of.inexact.add(value); else of.inexact.delete(value) }
      } catch (failure) {
        lose(failure instanceof RangeError ? TOO_DEEP : holdsStandIn(args) ? "holds a stand-in for a package that the recording does not load" : "holds what cannot be copied, as a function or a symbol")
      }
    }
    return Reflect.apply(target, self, args)
  } })
  wrapped.add(own)
  return own
}

// A framework runs the tests when the file has been read to its end, so a constant may stand below the test that reads it.
let later = []
const atEnd = (job) => { if (later === undefined) job(); else later.push(job) }
let stopped = 0
const run = (f, args, expected = false) => {
  const reading = later !== undefined
  const again = (failure) => {
    if (reading && failure instanceof ReferenceError) atEnd(() => run(f, args, expected))
    else if (!expected) stopped += 1
  }
  try {
    const got = f(...args)
    if (got instanceof Promise) got.catch(again)
    else if (effect?.Effect.isEffect(got)) {
      const { scoped, provide, runPromiseExit } = effect.Effect
      atEnd(() => { void runPromiseExit(scoped(provide(got, effect.layer()))).then((end) => { if (end._tag === "Failure") stopped += 1 }) })
    }
  } catch (failure) { again(failure) }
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
const expect = new Proxy(function () {}, { get: (_, key) => anything[key], apply: (_, __, [x]) => { if (typeof x === "function") run(x, [], true); return anything } })
for (const name of ["describe", "it", "test", "expect", "beforeEach", "afterEach", "beforeAll", "afterAll", "vi", "jest", "Deno"]) globalThis[name] = name === "expect" ? expect : anything
const holdsStandIn = (args) => {
  const met = new Set()
  const open = [args]
  while (open.length > 0) {
    const x = open.pop()
    if (x === anything) return true
    if (typeof x !== "object" || x === null || met.has(x)) continue
    met.add(x)
    for (const part of x instanceof Map ? [...x].flat() : x instanceof Set ? x : Object.values(Object.getOwnPropertyDescriptors(x)).map((d) => d.value)) open.push(part)
  }
  return false
}
// Of Node's modules a test gets those that only compute: a pinned test writes no file, starts no program and opens no connection here.
const COMPUTES = /^(?:node:)?(?:path|util|url|buffer|querystring|string_decoder|events)(?:\/|$)/
const load = Module._load
const standIns = new Set()
const ARGUMENTS = /^(?:effect|fast-check)(?:\/|$)/
const inCopy = copy + sep
Module._load = (request, parent, ...rest) => {
  // A path, a module that only computes, and what a package that was really loaded needs itself.
  if (/^(?:\/|\.{1,2}(?:\/|$))/.test(request) || COMPUTES.test(request) || parent?.filename?.startsWith(inCopy) === false) return load(request, parent, ...rest)
  const path = ARGUMENTS.test(request) ? inProject(request) : undefined
  if (path !== undefined) return load(path, parent, ...rest)
  standIns.add(request)
  return anything
}
for (const name of ["fetch", "WebSocket", "EventSource"]) globalThis[name] = anything
for (const name of ["getBuiltinModule", "binding", "dlopen", "kill", "exit", "abort"]) process[name] = anything

const unread = []
process.on("unhandledRejection", () => {})
process.on("uncaughtException", () => {})
for (const file of files) {
  clock = now
  process.env.TZ = "UTC"
  later = []
  try { require(join(root, file)) } catch { unread.push(file) }
  const jobs = later
  later = undefined
  for (const job of jobs) job()
}
// Node says so when nothing is left that could still go on: every test has ended, or waits for what never comes. No clock decides it, so a
// loaded machine loses no call; a test that never comes to rest is stopped by the caller's limit, and that is an error.
process.once("beforeExit", () => { writeFileSync(out, JSON.stringify({ unread, standIns: [...standIns].sort(), stopped, calls: [...kept].map(([key, { texts, inexact, lost }]) => [key, [...texts].map(([value, text]) => [text, inexact.has(value)]), lost]) })) })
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
export async function ownCalls({ tsconfig, sources, work, functions, limitMs = LIMIT_MS }: { readonly tsconfig: string; readonly sources: string; readonly work: string; readonly functions: readonly DrtFunction[]; readonly limitMs?: number }): Promise<OwnCalls> {
  const tests = testsIn(sources).sort()
  if (tests.length === 0) return { calls: new Map(), inexact: new Set(), lost: new Map(), files: 0, unread: [], standIns: [], stopped: 0 }
  const copy = join(work, "js")
  const root = writtenTo(copy, resolve(sources))
  const config = join(work, "tsconfig.json")
  writeFileSync(config, JSON.stringify({ extends: tsconfig, compilerOptions: { types: [] }, files: tests.map((file) => join(sources, file)), include: [], exclude: [] }))
  // Unchecked: the packages that the tests import are not there. A file that was not written shows below as one that cannot be read.
  const { program, args } = compilerRun({ for: "node", tsconfig: config, out: copy, form: AS_COMMONJS })
  const emitted = await exec(program, args, { cwd: work })
  const inCopy = (path: string): string => path.replace(/\.ts$/, ".js")
  if (tests.every((file) => textOf(join(root, inCopy(file))) === undefined)) throw new Error(`the tests of ${tsconfig} were not emitted: ${emitted.text.split("\n")[0] ?? ""}`)
  // A file outside of the folder of the sources lies beside that folder in the copy.
  for (const folder of [copy, root]) writeFileSync(join(folder, "package.json"), '{"type":"commonjs"}\n')

  const byKey = new Map(functions.filter((f) => f.kind === "function" && !f.name.includes(".")).map((f) => [f.key, f]))
  for (const f of byKey.values()) {
    const file = join(root, inCopy(f.module))
    const text = textOf(file)
    // No test reaches the module.
    if (text === undefined) continue
    const key = JSON.stringify(f.key)
    const exported = JSON.stringify(f.exportName ?? f.name)
    const local = f.name !== "default" && IDENTIFIER.test(f.name) ? `try { ${f.name} = __tslOwn(${key}, ${f.name}) } catch {}\n` : ""
    // A constant takes no other value, and only as a variable is a function that it holds recorded inside its own module.
    const open = local === "" ? text : text.replace(new RegExp(`^const (?=${f.name.replaceAll("$", "\\$")}\\b)`, "m"), "let ")
    writeFileSync(file, `${open}\n${local}${f.exported ? `if (Object.getOwnPropertyDescriptor(exports, ${exported})?.writable) exports[${exported}] = __tslOwn(${key}, exports[${exported}])\n` : ""}`)
  }
  const [recorder, listed, out] = [join(work, "record.cjs"), join(work, "files.json"), join(work, "calls.json")]
  writeFileSync(recorder, RECORDER)
  writeFileSync(listed, JSON.stringify({ files: tests.map(inCopy), most: MOST, lookedAt: LOOKED_AT, mostLevels: LEVELS, afterFirst: AFTER_FIRST, now: NOW }))
  const { error, text } = await exec(process.execPath, [...WITHOUT_RIGHTS, `--allow-fs-write=${out}`, recorder, root, listed, out, dirname(resolve(tsconfig)), copy], { cwd: root, env: { TZ: "UTC" }, timeout: limitMs })
  const written = textOf(out)
  if (error !== null || written === undefined) throw new Error(`the calls of the tests of ${tsconfig} were not recorded: ${text.split("\n")[0] || error?.message || "no result"}`)
  const got = JSON.parse(written) as { readonly unread: readonly string[]; readonly standIns: readonly string[]; readonly stopped: number; readonly calls: readonly (readonly [string, readonly (readonly [string, boolean])[], Readonly<Record<string, number>>])[] }
  const calls = new Map<string, unknown[][]>()
  const inexact = new Set<readonly unknown[]>()
  const lost = new Map<string, Record<string, number>>()
  for (const [key, texts, why] of got.calls) {
    const read: unknown[][] = []
    let deep = 0
    for (const [t, loses] of texts) {
      // To read a copy takes more of the stack than to make it.
      try {
        const args = atParameters(byKey.get(key)!, deserialize(Buffer.from(t, "base64")) as unknown[])
        read.push(args)
        if (loses) inexact.add(args)
      } catch (failure) {
        if (!(failure instanceof RangeError)) throw failure
        deep += 1
      }
    }
    calls.set(key, read)
    const left = deep === 0 ? why : { ...why, [TOO_DEEP]: (why[TOO_DEEP] ?? 0) + deep }
    if (Object.keys(left).length > 0) lost.set(key, left)
  }
  return { calls, inexact, lost, files: tests.length, unread: got.unread.map((file) => file.replace(/\.js$/, ".ts")), standIns: got.standIns, stopped: got.stopped }
}
