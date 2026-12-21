#!/usr/bin/env node
// Curated test262 subset for the Lean built-in models (T-P4-06, KPI TSL-S7).
//
// test262 is the official ECMAScript conformance suite. Full test262 relies on harness features ts-lean refuses
// (descriptors, Proxies, realms: review R-11), so a curated subset is the external oracle: every test of the
// in-scope built-ins is executed once, at extraction time, in a Node `vm` sandbox whose in-scope built-in methods are
// wrapped by a recording Proxy. A recorded call becomes an input/expected PAIR only when
//   (1) the call is made by the test's own code (not by the harness),
//   (2) its receiver and arguments lie inside the typed domain the Lean model takes (the documented FILTERS below), and
//   (3) its result is checked by test262 itself: it is the single built-in call inside one `assert.sameValue`,
//       `assert`, `assert.compareArray`, `compareArray`, `assert.throws(RangeError, …)` check, or the left operand of a
//       legacy one-line `if (<call> !== <literal>)` check. The EXPECTED value is test262's (the assertion's expected
//       operand or literal), and the sandbox run proves the engine agrees with it (the test passed).
// The pairs are committed in fixtures/test262/pairs.json; the default mode re-expresses each pair as a Lean term over
// the built-in models (lean/TsLean/{String,Array,Num}.lean), evaluates them with `lake env lean`, and reports the pass
// rate against the TSL-S7 target with every failure and its reason.
//
// Usage (from the repository root):
//   node scripts/test262-subset.mjs                        run the committed pairs on the Lean models (offline)
//   node scripts/test262-subset.mjs --pairs <file>         run another pairs document (e.g. a mutated copy)
//   node scripts/test262-subset.mjs --fetch <dir>          sparse-clone tc39/test262 at the pinned commit (network)
//   node scripts/test262-subset.mjs --extract --source <dir> > fixtures/test262/pairs.json   regenerate the pairs
//   node scripts/test262-subset.mjs --extract --check --source <dir>  verify the committed pairs are current
//
// The script never writes inside the repository (the T-TRK-08 tripwire, tests/test-tree-purity.test.ts): extraction
// prints the pairs document on stdout and the maintainer redirects it; the runner works in a temporary directory.
//   node scripts/test262-subset.mjs --self-test            offline unit checks of the extractor (no test262, no Lean)
//
// Exit codes: 0 pass; 1 below the TSL-S7 target, stale pairs, a failed self-test or a bad invocation; 2 a Lean
// evaluation error. Output is deterministic (sorted files, execution order within a file, no clock or randomness).

import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { types } from "node:util"
import vm from "node:vm"
import yaml from "js-yaml"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { leanRunText } from "./lib/lean-run.mjs"

/** The pinned test262 commit (tc39/test262 main, 2026-11-30). Also recorded in THIRD_PARTY_NOTICES.md. */
export const TEST262_SHA = "380d42b73e4b386bdd4364655ca130b03c3ba735"
export const TEST262_URL = "https://github.com/tc39/test262"
/** TSL-S7 (KPI-GATES.md): at least 98 % of the curated subset passes. */
export const TARGET = 0.98

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "..")
const PAIRS_FILE = path.join("fixtures", "test262", "pairs.json")

// ---------------------------------------------------------------------------------------------------------------------
// Scope: the in-scope test262 directories and the model signature of each method.
//
// A parameter is `num` (a JsNum) or `str` (a JsString); `optional` parameters are `Option` in the model (an absent or
// `undefined` argument is `none`; these methods test `is undefined`, not the argument count). `frac: true` admits a
// non-integral number (encoded as the abstract `.frac`): only the Number predicates, whose result does not depend on
// the fraction's value.
// ---------------------------------------------------------------------------------------------------------------------

const S = { type: "str" }
const N = { type: "num" }
const opt = (p) => ({ ...p, optional: true })

export const METHODS = {
  "String.prototype.slice": { recv: "string", params: [opt(N), opt(N)] },
  "String.prototype.substring": { recv: "string", params: [opt(N), opt(N)] },
  "String.prototype.indexOf": { recv: "string", params: [S, opt(N)] },
  "String.prototype.includes": { recv: "string", params: [S, opt(N)] },
  "String.prototype.startsWith": { recv: "string", params: [S, opt(N)] },
  "String.prototype.endsWith": { recv: "string", params: [S, opt(N)] },
  "String.prototype.split": { recv: "string", params: [opt(S), opt(N)] },
  "String.prototype.trim": { recv: "string", params: [] },
  "String.prototype.repeat": { recv: "string", params: [N] },
  "String.prototype.padStart": { recv: "string", params: [N, opt(S)] },
  "Array.prototype.includes": { recv: "array", elems: ["num"], params: [{ type: "elem" }] },
  "Array.prototype.indexOf": { recv: "array", elems: ["num"], params: [{ type: "elem" }] },
  "Array.prototype.slice": { recv: "array", elems: ["num", "str"], params: [opt(N), opt(N)] },
  "Array.prototype.concat": { recv: "array", elems: ["num", "str"], params: [{ type: "array" }] },
  "Array.prototype.join": { recv: "array", elems: ["num"], params: [opt(S)] },
  "Array.prototype.sort": { recv: "array", elems: ["num", "str"], params: [] },
  "Array.prototype.at": { recv: "array", elems: ["num", "str"], params: [N] },
  "Number.isNaN": { recv: "any", params: [{ type: "num", frac: true }] },
  "Number.isFinite": { recv: "any", params: [{ type: "num", frac: true }] },
  "Number.isInteger": { recv: "any", params: [{ type: "num", frac: true }] },
  "Number.isSafeInteger": { recv: "any", params: [{ type: "num", frac: true }] },
}

/** test262 directory of each method (relative to the checkout). */
export const testDir = (method) =>
  method.startsWith("Number.") ? `test/built-ins/Number/${method.slice(7)}` : `test/built-ins/${method.split(".")[0]}/prototype/${method.split(".")[2]}`

/** The documented filters: every recorded call outside the curated domain is counted under exactly one reason. */
export const FILTERS = {
  "file-flags": "the test is a module, async, raw or negative (parse/early-error) test, or needs the `$262` host object (realms, agents): the sandbox runs plain scripts in one realm",
  "file-error": "the test does not pass in the extraction sandbox (reported, never silently dropped)",
  receiver:
    "the receiver is not a string (or an unmodified String wrapper) / a dense, plain array: `this`-coercion tests (TypeError on null/undefined `this`, array-likes, generic objects) are irrelevant to typed TS",
  coercion:
    "an argument outside the parameter's type (booleans, null, objects, symbols, a string where a number is expected, `undefined` for a required parameter, a RegExp separator): implicit coercion, irrelevant to typed TS",
  fraction: "a non-integral number argument or element: JsNum abstracts fractions (`frac` carries no value), so the model cannot be asked",
  "not-modeled": "an argument the model's signature does not take (Array includes/indexOf `fromIndex`, concat of several or non-array values, a sort comparator, extra arguments)",
  "element-type": "an array element type with no model form (join/includes/indexOf over non-numbers, mixed or nested arrays)",
  "signed-zero": "the expected value contains -0: JsNum.int 0 carries no sign",
  thrown: "the call throws something other than a RangeError (a TypeError from `this` coercion or a user-defined throwing argument)",
  size: "a string longer than 4096 code units, an array longer than 1024 elements, or a `repeat` count above 65536 (the model unfolds `List.replicate count`, so `\"\".repeat(2 ** 31 - 1)` would run for billions of steps): too large to evaluate",
  unchecked:
    "the call's result is not the subject of a single-call test262 check (it feeds a later property read, a combined expression, a negation or a loop accumulator)",
}

// ---------------------------------------------------------------------------------------------------------------------
// Value encoding (pairs.json) and the shared rendering both sides compare.
// ---------------------------------------------------------------------------------------------------------------------

/** Encode a JS value: strings and numbers exactly (an integral number as its exact BigInt digits), arrays recursively. */
export function encode(v) {
  if (typeof v === "string") return { s: v }
  if (typeof v === "boolean") return { b: v }
  if (v === undefined) return { u: true }
  if (typeof v === "number") {
    if (Object.is(v, -0)) return { n: "-0" }
    if (Number.isNaN(v)) return { n: "NaN" }
    if (v === Infinity) return { n: "Infinity" }
    if (v === -Infinity) return { n: "-Infinity" }
    if (Number.isInteger(v)) return { n: BigInt(v).toString() }
    return { n: String(v) }
  }
  if (Array.isArray(v)) return { a: v.map(encode) }
  throw new Error(`test262-subset: cannot encode ${typeof v}`)
}

const isIntDigits = (n) => /^-?\d+$/.test(n)

/** The canonical text both the JS side (expected) and the Lean renderers (actual) produce. */
export function render(e) {
  if ("s" in e) return `s:${[...Array(e.s.length).keys()].map((i) => e.s.charCodeAt(i)).join(",")}`
  if ("b" in e) return `b:${e.b}`
  if ("u" in e) return "u"
  if ("throws" in e) return "throws"
  if ("a" in e) return `a:[${e.a.map(render).join(";")}]`
  if ("n" in e) return e.n === "-0" ? "n:0" : isIntDigits(e.n) || ["NaN", "Infinity", "-Infinity"].includes(e.n) ? `n:${e.n}` : "n:frac"
  throw new Error(`test262-subset: cannot render ${JSON.stringify(e)}`)
}

const hasSignedZero = (e) => ("n" in e && e.n === "-0") || ("a" in e && e.a.some(hasSignedZero))

// ---------------------------------------------------------------------------------------------------------------------
// Qualification: is a recorded call inside the model's typed domain? Returns { reason } or { elem } (the array element
// type, or null).
// ---------------------------------------------------------------------------------------------------------------------

const MAX_STR = 4096
const MAX_ARR = 1024
const MAX_REPEAT = 65536

function arrayInfo(xs, pristine) {
  // a Proxy over an array passes Array.isArray and forwards every inspection: never a plain array
  if (!Array.isArray(xs) || types.isProxy(xs) || Object.getPrototypeOf(xs) !== pristine.ArrayProto) return { reason: "receiver" }
  const keys = Reflect.ownKeys(xs)
  if (keys.length !== xs.length + 1) return { reason: "receiver" } // a hole, or an extra own property
  for (let i = 0; i < xs.length; i++) {
    const d = Object.getOwnPropertyDescriptor(xs, i)
    if (d === undefined || !("value" in d)) return { reason: "receiver" }
  }
  if (xs.length > MAX_ARR) return { reason: "size" }
  const kinds = new Set(xs.map((x) => (typeof x === "number" ? "num" : typeof x === "string" ? "str" : "other")))
  if (kinds.has("other") || kinds.size > 1) return { reason: "element-type" }
  if (xs.some((x) => typeof x === "number" && Number.isFinite(x) && !Number.isInteger(x))) return { reason: "fraction" }
  if (xs.some((x) => typeof x === "string" && x.length > MAX_STR)) return { reason: "size" }
  return { elem: kinds.size === 0 ? null : [...kinds][0] }
}

function stringReceiver(r, pristine) {
  if (typeof r === "string") return { value: r }
  // An unmodified String wrapper: ToString(RequireObjectCoercible(this)) of it is its [[StringData]].
  if (r !== null && typeof r === "object" && !types.isProxy(r) && Object.getPrototypeOf(r) === pristine.StringProto && pristine.stringProtoIntact()) {
    let value
    try {
      value = pristine.valueOf.call(r)
    } catch {
      return { reason: "receiver" }
    }
    if (Reflect.ownKeys(r).length !== value.length + 1) return { reason: "receiver" }
    return { value }
  }
  return { reason: "receiver" }
}

function argOk(p, a, elem) {
  const t = p.type === "elem" ? elem : p.type
  if (a === undefined) return p.optional ? null : "coercion"
  if (t === "num") {
    if (typeof a !== "number") return "coercion"
    if (Number.isFinite(a) && !Number.isInteger(a) && !p.frac) return "fraction"
    return null
  }
  if (t === "str") {
    if (typeof a !== "string") return "coercion"
    return a.length > MAX_STR ? "size" : null
  }
  return "coercion"
}

/** Qualify one recorded call; on success returns the normalised { receiver, args } to encode. */
export function qualify(method, thisArg, args, pristine) {
  const m = METHODS[method]
  let receiver
  let elem = null
  if (m.recv === "string") {
    const r = stringReceiver(thisArg, pristine)
    if (r.reason) return r
    if (r.value.length > MAX_STR) return { reason: "size" }
    receiver = r.value
  } else if (m.recv === "array") {
    const info = arrayInfo(thisArg, pristine)
    if (info.reason) return info
    elem = info.elem
    receiver = thisArg
  }
  if (args.length > m.params.length) {
    // trailing `undefined`s are absent arguments; anything else is an argument the model does not take
    if (args.slice(m.params.length).some((a) => a !== undefined)) return { reason: "not-modeled" }
    args = args.slice(0, m.params.length)
  }
  for (let i = 0; i < m.params.length; i++) {
    const p = m.params[i]
    const a = args[i]
    if (p.type === "array") {
      const info = arrayInfo(a, pristine)
      if (info.reason) return { reason: info.reason === "receiver" ? "not-modeled" : info.reason }
      if (elem !== null && info.elem !== null && elem !== info.elem) return { reason: "element-type" }
      elem = elem ?? info.elem
      continue
    }
    const bad = argOk(p, a, elem ?? "num")
    if (bad) return { reason: bad }
  }
  if (m.elems && elem !== null && !m.elems.includes(elem)) return { reason: "element-type" }
  if (method === "String.prototype.repeat" && args[0] > MAX_REPEAT && Number.isFinite(args[0])) return { reason: "size" }
  if (method === "Array.prototype.join" && typeof args[0] === "string" && /[\ud800-\udfff]/.test(args[0])) return { reason: "coercion" }
  while (args.length > 0 && args[args.length - 1] === undefined) args = args.slice(0, -1)
  return { receiver: Array.isArray(receiver) ? [...receiver] : receiver, args: [...args], elem }
}

// ---------------------------------------------------------------------------------------------------------------------
// The sandbox: run one test file with recording wrappers and assertion hooks.
// ---------------------------------------------------------------------------------------------------------------------

const FRAME = /\(?((?:[^()\s]|\([^()]*\))+?):(\d+):(\d+)\)?$/

/** The first stack frame outside this script: who called the wrapper. */
function callerFrame() {
  const lines = new Error().stack.split("\n").slice(1)
  for (const line of lines) {
    const m = FRAME.exec(line.trim())
    if (!m) continue
    if (m[1].includes(SELF) || m[1].startsWith("node:")) continue
    return { file: m[1], line: Number(m[2]), col: Number(m[3]) }
  }
  return null
}

function frontMatter(src) {
  const m = /\/\*---([\s\S]*?)---\*\//.exec(src)
  return m ? (yaml.load(m[1]) ?? {}) : {}
}

const LITERAL = /^(-?\d+(?:\.\d+)?|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|true|false)$/

/** Split a one-line legacy check `if (<lhs> !== <literal>)` into { open, cond, lhs, value }, or null. */
function legacyCheck(text) {
  if (text === undefined) return null
  const start = /^\s*if\s*\(/.exec(text)
  if (start === null) return null
  const open = start[0].length - 1
  let depth = 0
  let close = -1
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++
    else if (text[i] === ")" && --depth === 0) {
      close = i
      break
    }
  }
  if (close < 0) return null
  const cond = text.slice(open + 1, close)
  const op = cond.lastIndexOf("!==")
  if (op < 0) return null
  const lhs = cond.slice(0, op).trimEnd()
  const rhs = cond.slice(op + 3).trim()
  if (!LITERAL.test(rhs)) return null
  return { open, cond, lhs, value: vm.runInNewContext(rhs) }
}

/** The legacy check `if (<receiver>.<method>(<args>) !== <literal>)` on one line, with the call at (line, col). */
export function legacyExpected(srcLines, line, col, name) {
  const check = legacyCheck(srcLines[line - 1])
  if (check === null) return null
  const { open, cond, lhs } = check
  const nameAt = col - 1 - (open + 1) // the method name's offset inside cond
  if (nameAt < 1 || cond[nameAt - 1] !== "." || cond.slice(nameAt, nameAt + name.length + 1) !== `${name}(`) return null
  // the call must END the left operand: its argument list closes exactly at the end of `lhs`
  let depth = 0
  for (let i = nameAt + name.length; i < lhs.length; i++) {
    if (lhs[i] === "(") depth++
    else if (lhs[i] === ")" && --depth === 0) return i === lhs.length - 1 ? { value: check.value } : null
  }
  return null
}

/** The legacy element check `if (<name>.length !== <literal>)` / `if (<name>[<k>] !== <literal>)` reading `key`. */
export function legacyReadExpected(srcLines, line, key) {
  const check = legacyCheck(srcLines[line - 1])
  if (check === null) return null
  const m = /(?:^|[^\w$.\]])[\w$]+(?:\.(length)|\[(\d+)\])$/.exec(check.lhs.trim())
  if (m === null || (m[1] ?? m[2]) !== key) return null
  return { value: check.value }
}

const sameValue = (a, b) => Object.is(a, b)

/** Methods whose result is a fresh array (never the receiver): their results may be traced element by element. */
const FRESH_ARRAY = new Set(["String.prototype.split", "Array.prototype.slice", "Array.prototype.concat"])

/** Run one test262 file; returns { pairs, filtered: {reason: count}, error } in execution order. */
export function runTest(rel, src, harness) {
  const meta = frontMatter(src)
  const flags = meta.flags ?? []
  const filtered = {}
  const bump = (r) => (filtered[r] = (filtered[r] ?? 0) + 1)
  if (meta.negative || flags.includes("module") || flags.includes("async") || flags.includes("raw") || /\$262\b/.test(src)) {
    bump("file-flags")
    return { pairs: [], filtered, error: null }
  }
  const ctx = vm.createContext({})
  for (const inc of ["sta.js", "assert.js", ...(meta.includes ?? [])]) {
    new vm.Script(harness(inc), { filename: `harness/${inc}` }).runInContext(ctx)
  }
  const g = (expr) => vm.runInContext(expr, ctx)
  const StringProto = g("String.prototype")
  const origToString = StringProto.toString
  const origValueOf = StringProto.valueOf
  const pristine = {
    ArrayProto: g("Array.prototype"),
    StringProto,
    valueOf: origValueOf,
    stringProtoIntact: () =>
      StringProto.toString === origToString && StringProto.valueOf === origValueOf && !Reflect.ownKeys(StringProto).includes(g("Symbol.toPrimitive")),
  }
  const isTest = (f) => f !== null && f.file === rel
  /** calls recorded since the last assertion boundary */
  let window = []
  const records = []
  const srcLines = src.split("\n")

  for (const method of Object.keys(METHODS)) {
    const parts = method.split(".") // "String.prototype.slice" or "Number.isNaN"
    const name = parts[parts.length - 1]
    const holder = g(parts.slice(0, -1).join("."))
    const orig = holder[name]
    holder[name] = new Proxy(orig, {
      apply(target, thisArg, args) {
        const frame = callerFrame()
        if (!isTest(frame)) return Reflect.apply(target, thisArg, args)
        // snapshot before the call: sort mutates its receiver
        let q
        try {
          q = qualify(method, thisArg, [...args], pristine)
        } catch {
          q = { reason: "receiver" } // e.g. a revoked Proxy receiver: inspecting it throws
        }
        const rec = { method, name, frame, q, linked: false }
        records.push(rec)
        window.push(rec)
        try {
          rec.raw = Reflect.apply(target, thisArg, args)
          rec.result = rec.raw
          // A fresh array result is observed through a read-tracing Proxy, so a test that checks it element by element
          // (`assert.sameValue(r.length, n)` and `assert.sameValue(r[i], e[i])` for every index) links it too.
          if (FRESH_ARRAY.has(method) && !q.reason && Array.isArray(rec.raw)) rec.result = traced(rec)
          return rec.result
        } catch (err) {
          rec.threw = err
          throw err
        }
      },
    })
  }

  const traced = (rec) => {
    rec.reads = new Map()
    rec.readEvents = []
    return new Proxy(rec.raw, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver)
        if (typeof key === "string" && (key === "length" || /^(0|[1-9]\d*)$/.test(key)) && isTest(callerFrame())) {
          // reading the result means the call itself is not the next assertion's subject: the read replaces it
          window = window.filter((e) => e !== rec)
          const event = { read: true, rec, key, value, frame: callerFrame() }
          rec.readEvents.push(event)
          window.push(event)
        }
        return value
      },
    })
  }
  const link = (rec, expected, via) => {
    rec.linked = true
    rec.expected = expected
    rec.via = via
  }
  /** close the window at an assertion: link its single call when `matches` holds */
  const boundary = (matches, expectedOf, via, actual) => {
    const w = window
    window = []
    if (w.length !== 1) return
    const e = w[0]
    if (e.read) {
      if (via === "assert.sameValue" && sameValue(e.value, actual) && !e.rec.reads.has(e.key)) e.rec.reads.set(e.key, expectedOf())
      return
    }
    if (!("threw" in e) && matches(e)) link(e, expectedOf(e), via)
  }
  const origAssert = g("assert")
  const hookedAssert = function (value, message) {
    if (isTest(callerFrame())) boundary((r) => value === true && r.result === true, () => true, "assert")
    return origAssert(value, message)
  }
  for (const k of Reflect.ownKeys(origAssert)) {
    if (k !== "length" && k !== "name" && k !== "prototype") hookedAssert[k] = origAssert[k]
  }
  const origSame = origAssert.sameValue
  hookedAssert.sameValue = function (actual, expected, message) {
    if (isTest(callerFrame())) boundary((r) => sameValue(r.result, actual), () => expected, "assert.sameValue", actual)
    return origSame(actual, expected, message)
  }
  const origCA = origAssert.compareArray
  const arrayMatch = (actual, expected) => (r) => r.result === actual && Array.isArray(expected)
  hookedAssert.compareArray = function (actual, expected, message) {
    if (isTest(callerFrame())) boundary(arrayMatch(actual, expected), () => [...expected], "assert.compareArray")
    return origCA(actual, expected, message)
  }
  const origCmp = g("compareArray")
  const hookedCmp = function (a, b) {
    const res = origCmp(a, b)
    if (isTest(callerFrame())) boundary((r) => res === true && arrayMatch(a, b)(r), () => [...b], "compareArray")
    return res
  }
  hookedCmp.format = origCmp.format
  const origThrows = origAssert.throws
  const RangeErrorCtor = g("RangeError")
  hookedAssert.throws = function (ctor, fn, message) {
    if (!isTest(callerFrame())) return origThrows(ctor, fn, message)
    window = []
    const out = origThrows(ctor, fn, message)
    const w = window
    window = []
    if (w.length === 1 && w[0].threw instanceof RangeErrorCtor) link(w[0], { throws: "RangeError" }, "assert.throws")
    return out
  }
  ctx.assert = hookedAssert
  ctx.compareArray = hookedCmp

  const body = flags.includes("onlyStrict") ? `"use strict";\n${src}` : src
  const offset = flags.includes("onlyStrict") ? 1 : 0
  try {
    new vm.Script(body, { filename: rel, lineOffset: -offset }).runInContext(ctx, { timeout: 10000 })
  } catch (err) {
    bump("file-error")
    const text = err !== null && typeof err === "object" && typeof err.message === "string" ? `${err.constructor?.name ?? "Error"}: ${err.message}` : String(err)
    return { pairs: [], filtered, error: text.split("\n")[0] }
  }

  const pairs = []
  const seen = new Set()
  for (const rec of records) {
    if (!rec.linked && rec.reads) {
      for (const e of rec.readEvents) {
        if (rec.reads.has(e.key)) continue
        const legacy = legacyReadExpected(srcLines, e.frame.line, e.key)
        if (legacy !== null && sameValue(legacy.value, e.value)) rec.reads.set(e.key, legacy.value)
      }
      const n = rec.reads.get("length")
      if (n === rec.raw.length && [...Array(n).keys()].every((i) => rec.reads.has(String(i)))) {
        link(rec, [...Array(n).keys()].map((i) => rec.reads.get(String(i))), "elements")
      }
    }
    if (!rec.linked && !("threw" in rec)) {
      const legacy = legacyExpected(srcLines, rec.frame.line, rec.frame.col, rec.name)
      if (legacy !== null && sameValue(legacy.value, rec.raw)) link(rec, legacy.value, "if-!==")
    }
    if (rec.q.reason) {
      bump(rec.q.reason)
      continue
    }
    if ("threw" in rec && !(rec.threw instanceof RangeErrorCtor)) {
      bump("thrown")
      continue
    }
    if (!rec.linked) {
      bump("unchecked")
      continue
    }
    const expected = rec.via === "assert.throws" ? rec.expected : encode(rec.expected)
    if (hasSignedZero(expected)) {
      bump("signed-zero")
      continue
    }
    // the engine's result must agree with test262's expectation (the test passed; this guards the linking)
    const engine = "threw" in rec ? { throws: "RangeError" } : encode(rec.raw)
    if (render(engine) !== render(expected)) {
      throw new Error(`test262-subset: ${rel}:${rec.frame.line}: linked ${rec.method} result ${render(engine)} disagrees with test262 ${render(expected)}`)
    }
    const pair = { method: rec.method, line: rec.frame.line, via: rec.via, elem: rec.q.elem, receiver: rec.q.receiver === undefined ? null : encode(rec.q.receiver), args: rec.q.args.map(encode), expected }
    const key = JSON.stringify([pair.method, pair.elem, pair.receiver, pair.args, pair.expected])
    if (seen.has(key)) continue
    seen.add(key)
    pairs.push(pair)
  }
  return { pairs, filtered, error: null }
}

// ---------------------------------------------------------------------------------------------------------------------
// Extraction: every in-scope file of a checkout at the pinned commit -> fixtures/test262/pairs.json.
// ---------------------------------------------------------------------------------------------------------------------

export function extract(source) {
  const head = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  if (head !== TEST262_SHA) throw new Error(`test262-subset: ${source} is at ${head}, not the pinned ${TEST262_SHA}`)
  const harnessCache = new Map()
  const harness = (name) => {
    if (!harnessCache.has(name)) harnessCache.set(name, readFileSync(path.join(source, "harness", name), "utf8"))
    return harnessCache.get(name)
  }
  const tests = []
  const filtered = {}
  const errors = []
  for (const method of Object.keys(METHODS)) {
    const dir = testDir(method)
    const files = readdirSync(path.join(source, dir), { recursive: true })
      .map(String)
      .filter((f) => f.endsWith(".js") && !f.includes("_FIXTURE"))
      .sort()
    for (const f of files) {
      const rel = `${dir}/${f}`
      const out = runTest(rel, readFileSync(path.join(source, rel), "utf8"), harness)
      for (const [r, n] of Object.entries(out.filtered)) filtered[r] = (filtered[r] ?? 0) + n
      if (out.error) errors.push({ file: rel, error: out.error })
      if (out.pairs.length > 0) tests.push({ file: rel, method, pairs: out.pairs })
    }
  }
  const sortedFiltered = Object.fromEntries(Object.keys(FILTERS).filter((k) => filtered[k]).map((k) => [k, filtered[k]]))
  const doc = {
    schema: "tsl-test262-subset/1",
    source: { repository: TEST262_URL, commit: TEST262_SHA, license: "BSD-3-Clause (fixtures/test262/LICENSE)" },
    generator: "node scripts/test262-subset.mjs --extract --source <test262 checkout at the pinned commit> > fixtures/test262/pairs.json",
    filters: FILTERS,
    filtered: sortedFiltered,
    errors,
    tests: [],
  }
  // one pair per line keeps the committed file reviewable and its diffs local
  const header = JSON.stringify(doc, null, 1).replace(/"tests": \[\]\n\}$/, "")
  const body = tests.map((t) => ` {"file": ${JSON.stringify(t.file)}, "method": ${JSON.stringify(t.method)}, "pairs": [\n${t.pairs.map((p) => `  ${JSON.stringify(p)}`).join(",\n")}\n ]}`)
  return `${header}"tests": [\n${body.join(",\n")}\n]\n}\n`
}

// ---------------------------------------------------------------------------------------------------------------------
// The Lean side: a fixed driver over the built-in models reads one case per line at run time (`lean --run`), so the
// cost does not grow with elaboration of hundreds of literal terms.
//
// Case line: `<id> TAB <method> TAB <elem> TAB <receiver> TAB <arg>...`, each value one token: `s<u>,<u>,…` a
// JsString by its UTF-16 code units, `n<int>|nNaN|nInfinity|n-Infinity|nfrac` a JsNum, `a<v>;<v>;…` a list, `-` absent.
// ---------------------------------------------------------------------------------------------------------------------

export const LEAN_DRIVER = `import TsLean.String
import TsLean.Array
import TsLean.Num
import TsLean.Result

open TsLean

namespace T262

def rStr (s : JsString) : String := "s:" ++ ",".intercalate (s.units.toList.map (fun u => toString u.toNat))
def rNum : JsNum → String
  | .int i => s!"n:{i}"
  | .frac => "n:frac"
  | .nan => "n:NaN"
  | .posInf => "n:Infinity"
  | .negInf => "n:-Infinity"
def rBool (b : Bool) : String := if b then "b:true" else "b:false"
def rList {α : Type} (f : α → String) (xs : List α) : String := "a:[" ++ ";".intercalate (xs.map f) ++ "]"
def rOpt {α : Type} (f : α → String) : Option α → String
  | none => "u"
  | some x => f x
def rLeanStr (s : String) : String := rStr (JsString.ofString s)
def rRes {α : Type} (f : α → String) (r : JsResult Unit α) : String :=
  match r.run with
  | none => "diverge"
  | some (.ok x) => f x
  | some (.error (.thrown _)) => "throws"
  | some (.error (.model e)) => s!"model:{repr e}"

inductive V where
  | s (x : JsString)
  | n (x : JsNum)
  | a (xs : List V)
  | absent

partial def parseV (t : String) : Option V :=
  let body := toString (t.drop 1)
  if t == "-" then some .absent
  else if t.startsWith "s" then
    if body.isEmpty then some (.s (JsString.ofUnits #[]))
    else ((body.splitOn ",").mapM String.toNat?).map (fun ns => .s (JsString.ofUnits (ns.toArray.map UInt16.ofNat)))
  else if t.startsWith "n" then
    match body with
    | "NaN" => some (.n .nan)
    | "Infinity" => some (.n .posInf)
    | "-Infinity" => some (.n .negInf)
    | "frac" => some (.n .frac)
    | _ => body.toInt?.map (fun i => .n (.int i))
  else if t.startsWith "a" then
    if body.isEmpty then some (.a []) else ((body.splitOn ";").mapM parseV).map .a
  else none

def str : V → Option JsString | .s x => some x | _ => none
def num : V → Option JsNum | .n x => some x | _ => none
def optStr : V → Option (Option JsString) | .absent => some none | .s x => some (some x) | _ => none
def optNum : V → Option (Option JsNum) | .absent => some none | .n x => some (some x) | _ => none
def strs : V → Option (List JsString) | .a xs => xs.mapM str | _ => none
def nums : V → Option (List JsNum) | .a xs => xs.mapM num | _ => none
/-- A separator for \`join\` (a Lean \`String\`): BMP scalar values only (the extractor filters the rest). -/
def leanStr (s : JsString) : String := String.ofList (s.units.toList.map (fun u => Char.ofNat u.toNat))

def runCase (op elem : String) (r : V) (args : List V) : Option String := do
  let a0 := args.getD 0 .absent
  let a1 := args.getD 1 .absent
  match op, elem with
  | "String.prototype.slice", _ => pure (rRes rStr (JsString.slice (← str r) (← optNum a0) (← optNum a1)))
  | "String.prototype.substring", _ => pure (rRes rStr (JsString.substring (← str r) (← optNum a0) (← optNum a1)))
  | "String.prototype.indexOf", _ => pure (rRes rNum (JsString.indexOf (← str r) (← str a0) (← optNum a1)))
  | "String.prototype.includes", _ => pure (rRes rBool (JsString.includes (← str r) (← str a0) (← optNum a1)))
  | "String.prototype.startsWith", _ => pure (rRes rBool (JsString.startsWith (← str r) (← str a0) (← optNum a1)))
  | "String.prototype.endsWith", _ => pure (rRes rBool (JsString.endsWith (← str r) (← str a0) (← optNum a1)))
  | "String.prototype.split", _ => pure (rRes (rList rStr) (JsString.split (← str r) (← optStr a0) (← optNum a1)))
  | "String.prototype.trim", _ => pure (rStr (JsString.trim (← str r)))
  | "String.prototype.repeat", _ => pure (rRes rStr (JsString.repeatStr (← str r) (← num a0) ()))
  | "String.prototype.padStart", _ => pure (rRes rStr (JsString.padStart (← str r) (← num a0) (← optStr a1)))
  | "Array.prototype.includes", "num" => pure (rRes rBool (TsLean.Array.includesM TsLean.Array.sameValueZeroNumM (← nums r) (← num a0)))
  | "Array.prototype.indexOf", "num" => pure (rRes rNum (TsLean.Array.indexOfM TsLean.Array.strictNumM (← nums r) (← num a0)))
  | "Array.prototype.slice", "num" => pure (rRes (rList rNum) (TsLean.Array.slice (← nums r) (← num a0) (← num a1)))
  | "Array.prototype.slice", "str" => pure (rRes (rList rStr) (TsLean.Array.slice (← strs r) (← num a0) (← num a1)))
  | "Array.prototype.concat", "num" => pure (rList rNum (TsLean.Array.concat (← nums r) (← nums a0)))
  | "Array.prototype.concat", "str" => pure (rList rStr (TsLean.Array.concat (← strs r) (← strs a0)))
  | "Array.prototype.join", "num" => pure (rRes rLeanStr (TsLean.Array.join (leanStr (← str a0)) (← nums r)))
  | "Array.prototype.sort", "num" => pure (rRes (rList rNum) (TsLean.Array.sortDefault (← nums r)))
  | "Array.prototype.sort", "str" => pure (rList rStr (TsLean.Array.sortDefaultStr (← strs r)))
  | "Array.prototype.at", "num" => pure (rRes (rOpt rNum) (TsLean.Array.atIndex (← nums r) (← num a0)))
  | "Array.prototype.at", "str" => pure (rRes (rOpt rStr) (TsLean.Array.atIndex (← strs r) (← num a0)))
  | "Number.isNaN", _ => pure (rBool (JsNum.isNaN (← num a0)))
  | "Number.isFinite", _ => pure (rBool (JsNum.isFinite (← num a0)))
  | "Number.isInteger", _ => pure (rBool (JsNum.isInteger (← num a0)))
  | "Number.isSafeInteger", _ => pure (rBool (JsNum.isSafeInteger (← num a0)))
  | _, _ => none

end T262

def main (args : List String) : IO Unit := do
  let text ← IO.FS.readFile (args.getD 0 "cases.txt")
  for line in text.splitOn "\\n" do
    match line.splitOn "\\t" with
    | id :: op :: elem :: recv :: rest =>
      let out := do
        let r ← T262.parseV recv
        let vs ← rest.mapM T262.parseV
        T262.runCase op elem r vs
      IO.println s!"{id}\\t{out.getD "malformed"}"
      (← IO.getStdout).flush
    | _ => pure ()
`

/** One value token of a case line. */
function token(e) {
  if (e === undefined || "u" in e) return "-" // absent, or an explicit `undefined` (a non-trailing optional argument)
  if ("s" in e) return `s${render(e).slice(2)}`
  if ("a" in e) return `a${e.a.map(token).join(";")}`
  return `n${render(e).slice(2)}`
}

/**
 * The case line of one pair. The absent-argument conventions the translator's facade applies are made explicit here:
 * `Array.prototype.slice` takes an absent start as 0 and an absent end as the length (packages/translate/src/facade.ts
 * "Array.slice"), and `join` an absent separator as ",".
 */
export function caseLine(id, p) {
  const args = [...p.args]
  if (p.method === "Array.prototype.slice") {
    args[0] ??= { n: "0" }
    args[1] ??= { n: String(p.receiver.a.length) }
  }
  if (p.method === "Array.prototype.join") args[0] ??= { s: "," }
  return [id, p.method, p.elem ?? "num", p.receiver === null ? "-" : token(p.receiver), ...args.map(token)].join("\t")
}

function evaluateLean(cases) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "test262-subset-"))
  try {
    const data = path.join(dir, "cases.txt")
    writeFileSync(data, `${cases.map((c, i) => caseLine(i, c.pair)).join("\n")}\n`)
    // Lean through the LeanToolchain port (D-12 L1, T-PIPE-11): the driver is elaborated with an `#eval` of its `main`
    // on the cases file, which prints the same `<id>\t<result>` lines `lean --run` printed.
    const lean = processToolchain(resolveLake(), { maxBuffer: 1 << 28 })
    const build = lean.build(ROOT, ["TsLean"])
    if (build.exit !== 0) return { error: `lake build TsLean failed:\n${leanRunText(build)}` }
    const run = lean.elaborate(ROOT, { name: "test262-driver", file: "T262Driver.lean", text: `${LEAN_DRIVER}\n#eval main [${JSON.stringify(data)}]\n` })
    const text = leanRunText(run)
    if (run.exit !== 0) return { error: `the Lean driver failed:\n${text.slice(0, 4000)}` }
    const out = new Map()
    // A result line printed right after a diagnostic is kept in its message (parseLeanDiagnostics), so the whole text is read.
    for (const line of text.split("\n")) {
      const m = /^(\d+)\t(.*)$/.exec(line)
      if (m) out.set(Number(m[1]), m[2])
    }
    return { out }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const show = (e) => {
  if ("s" in e) return JSON.stringify(e.s)
  if ("n" in e) return e.n
  if ("b" in e) return String(e.b)
  if ("u" in e) return "undefined"
  if ("throws" in e) return `throws ${e.throws}`
  return `[${e.a.map(show).join(", ")}]`
}
const clip = (s) => (s.length > 120 ? `${s.slice(0, 117)}...` : s)

function reason(actual, expected) {
  if (actual === undefined) return "no result printed for this case"
  if (actual.startsWith("model:")) return `the model leaves its verified domain (${actual.slice(6)}) where test262 expects ${render(expected)}`
  if (actual === "diverge") return "the model diverges"
  if (actual === "throws") return `the model throws where test262 expects ${render(expected)}`
  if (render(expected) === "throws") return `the model returns ${actual} where test262 expects a RangeError`
  return `the model returns ${actual} where test262 expects ${render(expected)}`
}

export function runPairs(doc) {
  const cases = []
  for (const t of doc.tests) for (const pair of t.pairs) cases.push({ test: t, pair })
  const res = evaluateLean(cases)
  if (res.error) {
    console.error(`test262-subset: ${res.error}`)
    return 2
  }
  const failures = []
  const failedTests = new Set()
  const perMethod = new Map()
  cases.forEach((c, i) => {
    const actual = res.out.get(i)
    const ok = actual === render(c.pair.expected)
    const m = perMethod.get(c.pair.method) ?? { pass: 0, total: 0 }
    m.total++
    if (ok) m.pass++
    perMethod.set(c.pair.method, m)
    if (!ok) {
      failedTests.add(c.test.file)
      failures.push({ c, reason: reason(actual, c.pair.expected) })
    }
  })
  const pct = (a, b) => (b === 0 ? "n/a" : `${((100 * a) / b).toFixed(2)} %`)
  const testsPass = doc.tests.length - failedTests.size
  const pairsPass = cases.length - failures.length
  console.log(`test262-subset: ${doc.source.repository} @ ${doc.source.commit}`)
  console.log(`  curated tests: ${testsPass}/${doc.tests.length} pass (${pct(testsPass, doc.tests.length)}); pairs: ${pairsPass}/${cases.length} pass (${pct(pairsPass, cases.length)})`)
  for (const [m, s] of [...perMethod].sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${m.padEnd(28)} ${String(s.pass).padStart(4)}/${s.total}`)
  console.log(`  filtered calls (documented filters, fixtures/test262/README.md): ${Object.entries(doc.filtered).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`)
  if (doc.errors.length > 0) console.log(`  extraction errors: ${doc.errors.length} (${doc.errors.map((e) => e.file).join(", ")})`)
  if (failures.length === 0) console.log("  failures: none")
  else {
    console.log(`  failures (${failures.length}):`)
    for (const { c, reason: why } of failures) {
      const call = `${c.pair.receiver === null ? "" : `${clip(show(c.pair.receiver))}.`}${c.pair.method.split(".").pop()}(${c.pair.args.map(show).join(", ")})`
      console.log(`    - ${c.test.file}:${c.pair.line} ${call}: ${why}`)
    }
  }
  // TSL-S7 is measured over TESTS (KPI-GATES.md: "≥ 98 % of the curated test262 subset"): a test passes when every
  // pair extracted from it passes. The pair rate is reported alongside, never instead.
  const pass = doc.tests.length > 0 && testsPass / doc.tests.length >= TARGET
  console.log(`  TSL-S7 (tests): ${pct(testsPass, doc.tests.length)}; target >= ${TARGET * 100} %: ${pass ? "PASS" : "FAIL"} (pairs: ${pct(pairsPass, cases.length)})`)
  return pass ? 0 : 1
}

// ---------------------------------------------------------------------------------------------------------------------
// Self-test: the extractor's linking and filters on synthetic tests (offline).
// ---------------------------------------------------------------------------------------------------------------------

const MINI_HARNESS = {
  "sta.js": "function Test262Error(m) { this.message = m || '' }",
  "assert.js": `function assert(v, m) { if (v !== true) throw new Test262Error(m) }
assert._isSameValue = function (a, b) { return a === b ? a !== 0 || 1 / a === 1 / b : a !== a && b !== b }
assert.sameValue = function (a, e, m) { if (!assert._isSameValue(a, e)) throw new Test262Error(m) }
assert.notSameValue = function (a, e, m) { if (assert._isSameValue(a, e)) throw new Test262Error(m) }
assert.throws = function (C, f) { try { f() } catch (e) { if (e.constructor !== C) throw new Test262Error('wrong'); return } throw new Test262Error('none') }
function compareArray(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (!assert._isSameValue(a[i], b[i])) return false; return true }
assert.compareArray = function (a, e, m) { if (!compareArray(a, e)) throw new Test262Error(m) }
compareArray.format = function (x) { return String(x) }`,
}

export function selfTest() {
  const results = []
  const check = (name, src, want) => {
    let got
    try {
      const out = runTest("t.js", src.startsWith("/*---") ? src : `/*---\n---*/\n${src}`, (n) => MINI_HARNESS[n])
      got = { pairs: out.pairs.map((p) => `${p.method.split(".").pop()}:${p.via}:${p.args.length}:${render(p.expected)}`), filtered: out.filtered, error: out.error }
    } catch (err) {
      got = { aborted: String(err.message) }
    }
    const ok = JSON.stringify(got) === JSON.stringify(want)
    results.push({ name, ok, got, want })
  }
  const P = (...pairs) => ({ pairs, filtered: {}, error: null })
  check("sameValue links a single call", `assert.sameValue("abc".slice(1), "bc")`, P("slice:assert.sameValue:1:s:98,99"))
  check("assert(true) links a boolean call", `assert("abc".includes("b"))`, P("includes:assert:1:b:true"))
  check("negation is unchecked", `assert(!"abc".includes("z"))`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("two calls in one assertion are unchecked", `assert.sameValue("ab".indexOf("a"), "ab".indexOf("a"))`, { pairs: [], filtered: { unchecked: 2 }, error: null })
  check("legacy if-!== links", `if ("abc".slice(0, 2) !== "ab") { throw new Test262Error() }`, P("slice:if-!==:2:s:97,98"))
  check("legacy if on a property read is unchecked", `if ("a,b".split(",").length !== 2) { throw 1 }`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("compareArray links by identity", `assert.compareArray("a,b".split(","), ["a", "b"])`, P("split:assert.compareArray:1:a:[s:97;s:98]"))
  check("assert(compareArray(...)) links", `assert(compareArray([3, 1, 2].sort(), [1, 2, 3]))`, P("sort:compareArray:0:a:[n:1;n:2;n:3]"))
  check("RangeError throws links", `assert.throws(RangeError, function () { "a".repeat(-1) })`, P("repeat:assert.throws:1:throws"))
  check("TypeError this is a receiver filter", `assert.throws(TypeError, function () { String.prototype.trim.call(null) })`, { pairs: [], filtered: { receiver: 1 }, error: null })
  check("boolean argument is coercion", `assert.sameValue("abc".slice(true), "bc")`, { pairs: [], filtered: { coercion: 1 }, error: null })
  check("string index argument is coercion", `assert.sameValue("abc".slice("1"), "bc")`, { pairs: [], filtered: { coercion: 1 }, error: null })
  check("fractional index is a fraction filter", `assert.sameValue("abc".slice(1.5), "bc")`, { pairs: [], filtered: { fraction: 1 }, error: null })
  check("fractional Number predicate argument is kept", `assert.sameValue(Number.isInteger(0.5), false)`, P("isInteger:assert.sameValue:1:b:false"))
  check("fromIndex is not modeled", `assert.sameValue([1, 2].includes(2, 1), true)`, { pairs: [], filtered: { "not-modeled": 1 }, error: null })
  check("trailing undefined is absent", `assert.sameValue("abc".slice(1, undefined), "bc")`, P("slice:assert.sameValue:1:s:98,99"))
  check("a huge repeat count is a size filter", `assert.sameValue("".repeat(2147483647), "")`, { pairs: [], filtered: { size: 1 }, error: null })
  check("undefined for a required parameter is coercion", `assert.sameValue("ab".repeat(undefined), "")`, { pairs: [], filtered: { coercion: 1 }, error: null })
  check("string elements have no includes form", `assert.sameValue(["a"].includes("a"), true)`, { pairs: [], filtered: { "element-type": 1 }, error: null })
  check("an extra own property is a receiver filter", `var a = [1, 2]; a.foo = 1; assert.sameValue(a.at(0), 1)`, { pairs: [], filtered: { receiver: 1 }, error: null })
  check("legacy if on an arithmetic expression is unchecked", `if ("abc".indexOf("b") * 1 !== 1) { throw 1 }`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("compareArray links only the compared array", `var x = "a".split(","); assert.compareArray(["q"], ["q"])`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("assert links only a call whose result is true", `var n = "ab".indexOf("b"); assert(true)`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("holes are a receiver filter", `assert.sameValue([1, , 3].at(0), 1)`, { pairs: [], filtered: { receiver: 1 }, error: null })
  check("mixed elements are an element-type filter", `assert.sameValue([1, "a"].at(0), 1)`, { pairs: [], filtered: { "element-type": 1 }, error: null })
  check("signed zero expected is filtered", `assert.sameValue([-0].at(0), -0)`, { pairs: [], filtered: { "signed-zero": 1 }, error: null })
  check("String wrapper receiver is unwrapped", `assert.sameValue(new String("ab").slice(1), "b")`, P("slice:assert.sameValue:1:s:98"))
  check("modified String wrapper is a receiver filter", `var o = new String("ab"); o.x = 1; assert.sameValue(o.slice(1), "b")`, { pairs: [], filtered: { receiver: 1 }, error: null })
  check(
    "an element-by-element check links a fresh array",
    `var r = "a,b".split(","); var e = ["a", "b"]; assert.sameValue(r.length, e.length); for (var i = 0; i < e.length; i++) assert.sameValue(r[i], e[i])`,
    P("split:elements:1:a:[s:97;s:98]"),
  )
  check(
    "a legacy element-by-element check links a fresh array",
    `var x = [0, 1, 2]; var arr = x.slice(0, 2);\nif (arr.length !== 2) { throw 1 }\nif (arr[0] !== 0) { throw 1 }\nif (arr[1] !== 1) { throw 1 }`,
    P("slice:elements:2:a:[n:0;n:1]"),
  )
  check("a partial element check is unchecked", `var r = "a,b".split(","); assert.sameValue(r.length, 2); assert.sameValue(r[0], "a")`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("a Proxy over an array is a receiver filter", `assert.sameValue(new Proxy([1, 2], {}).at(0), 1)`, { pairs: [], filtered: { receiver: 1 }, error: null })
  check("tests that need $262 are skipped", `assert.sameValue($262.createRealm().global.String.prototype.slice.call("ab", 1), "b")`, { pairs: [], filtered: { "file-flags": 1 }, error: null })
  check("an unasserted call is unchecked", `var r = "ab".slice(1); assert.sameValue(r.length, 1)`, { pairs: [], filtered: { unchecked: 1 }, error: null })
  check("loop duplicates are deduplicated", `for (var i = 0; i < 2; i++) assert.sameValue("ab".slice(1), "b")`, P("slice:assert.sameValue:1:s:98"))
  check("a failing test is an extraction error", `assert.sameValue("ab".slice(1), "a")`, { pairs: [], filtered: { "file-error": 1 }, error: "Test262Error: " })
  check("module tests are skipped", `/*---\nflags: [module]\n---*/`, { pairs: [], filtered: { "file-flags": 1 }, error: null })
  check(
    "sort snapshots its receiver",
    `var a = [2, 1]; assert.compareArray(a.sort(), [1, 2])`,
    P("sort:assert.compareArray:0:a:[n:1;n:2]"),
  )
  // calls the harness makes are not recorded: a sameValue that itself calls an in-scope method leaves the link intact
  const busyHarness = (n) => (n === "assert.js" ? `${MINI_HARNESS[n]}\nvar plainSame = assert.sameValue; assert.sameValue = function (a, e, m) { "x".trim(); return plainSame(a, e, m) }` : MINI_HARNESS[n])
  let busy
  try {
    busy = runTest("t.js", `assert.sameValue("ab".slice(1), "b")`, busyHarness)
  } catch (err) {
    busy = { aborted: String(err.message), pairs: [] }
  }
  results.push({ name: "harness calls are not recorded", ok: busy.pairs.length === 1 && JSON.stringify(busy.filtered) === "{}", got: busy, want: "1 pair, nothing filtered" })
  // the engine-agreement guard: a harness whose sameValue checks nothing must not let a wrong expectation through
  const laxHarness = (n) => (n === "assert.js" ? `${MINI_HARNESS[n]}\nassert.sameValue = function () {}` : MINI_HARNESS[n])
  let aborted = null
  try {
    runTest("t.js", `assert.sameValue("ab".slice(1), "zz")`, laxHarness)
  } catch (err) {
    aborted = String(err.message)
  }
  results.push({ name: "a linked result that disagrees with test262 aborts the extraction", ok: aborted !== null && aborted.includes("disagrees with test262"), got: aborted, want: "… disagrees with test262 …" })
  const undefLine = caseLine(1, { method: "String.prototype.slice", elem: null, receiver: { s: "ab" }, args: [{ u: true }, { n: "1" }] })
  results.push({ name: "an explicit undefined argument is the absent token", ok: undefLine === "1\tString.prototype.slice\tnum\ts97,98\t-\tn1", got: undefLine, want: "1\tString.prototype.slice\tnum\ts97,98\t-\tn1" })
  let sortPair
  try {
    sortPair = runTest("t.js", `var a = [2, 1]; assert.compareArray(a.sort(), [1, 2])`, (n) => MINI_HARNESS[n]).pairs[0]
  } catch {
    sortPair = undefined
  }
  results.push({ name: "sort receiver is the pre-call array", ok: sortPair !== undefined && render(sortPair.receiver) === "a:[n:2;n:1]", got: sortPair && render(sortPair.receiver), want: "a:[n:2;n:1]" })
  results.push({ name: "render -0 as int 0, fraction as frac", ok: render(encode(-0)) === "n:0" && render(encode(0.5)) === "n:frac" && render(encode(1e21)) === "n:1000000000000000000000", got: [render(encode(-0)), render(encode(0.5)), render(encode(1e21))], want: ["n:0", "n:frac", "n:1000000000000000000000"] })
  const sliceLine = caseLine(0, { method: "Array.prototype.slice", elem: "num", receiver: { a: [{ n: "1" }, { n: "2" }] }, args: [] })
  results.push({ name: "Array.slice case fills absent bounds (facade convention)", ok: sliceLine === "0\tArray.prototype.slice\tnum\tan1;n2\tn0\tn2", got: sliceLine, want: "0\tArray.prototype.slice\tnum\tan1;n2\tn0\tn2" })
  let failed = 0
  for (const r of results) {
    if (!r.ok) {
      failed++
      console.log(`FAIL ${r.name}\n  got  ${JSON.stringify(r.got)}\n  want ${JSON.stringify(r.want)}`)
    }
  }
  console.log(`test262-subset self-test: ${results.length - failed}/${results.length} passed`)
  return failed === 0 ? 0 : 1
}

// ---------------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------------

function fetchPinned(dir) {
  const sparse = ["harness", "LICENSE", ...Object.keys(METHODS).map(testDir)]
  const git = (...args) => execFileSync("git", args, { stdio: "inherit" })
  git("clone", "--filter=blob:none", "--no-checkout", TEST262_URL, dir)
  git("-C", dir, "sparse-checkout", "set", "--no-cone", ...sparse)
  git("-C", dir, "checkout", "--detach", TEST262_SHA)
}

function main(argv) {
  const flag = (f) => argv.includes(f)
  const value = (f) => {
    const i = argv.indexOf(f)
    return i >= 0 ? argv[i + 1] : undefined
  }
  process.chdir(ROOT)
  if (flag("--self-test")) return selfTest()
  if (flag("--fetch")) {
    const dir = value("--fetch")
    if (!dir) return usage()
    fetchPinned(dir)
    return 0
  }
  if (flag("--extract")) {
    const source = value("--source")
    if (!source || !existsSync(source)) return usage()
    const text = extract(path.resolve(source))
    if (flag("--check")) {
      const committed = existsSync(PAIRS_FILE) ? readFileSync(PAIRS_FILE, "utf8") : ""
      if (committed !== text) {
        console.error(`test262-subset: ${PAIRS_FILE} is stale; re-run: node scripts/test262-subset.mjs --extract --source ${source} > ${PAIRS_FILE}`)
        return 1
      }
      console.log(`test262-subset: ${PAIRS_FILE} is current`)
      return 0
    }
    process.stdout.write(text)
    const doc = JSON.parse(text)
    console.error(`test262-subset: extracted ${doc.tests.length} tests, ${doc.tests.reduce((n, t) => n + t.pairs.length, 0)} pairs`)
    return 0
  }
  // `--pairs <file>` runs another pairs document (a reviewer's mutated copy, for instance)
  const pairsFile = value("--pairs") ?? PAIRS_FILE
  if (argv.length > 0 && !(argv.length === 2 && argv[0] === "--pairs" && argv[1] !== undefined)) return usage()
  return runPairs(JSON.parse(readFileSync(pairsFile, "utf8")))
}

function usage() {
  console.error("usage: node scripts/test262-subset.mjs [--pairs <file> | --self-test | --fetch <dir> | --extract [--check] --source <dir>]")
  return 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) process.exitCode = main(process.argv.slice(2))
