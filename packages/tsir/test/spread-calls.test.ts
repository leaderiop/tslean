import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { fromCharCodes, maxOf, minOf, pushAll } from "../src/bulk.ts"
import { words } from "../../../tests/support/random.ts"

/** T-CHK-16 (C09.14) repo-level guard: no call in a package source spreads an input-sized array into its argument list.
 *
 * `target.push(...items)`, `Math.max(...items)`, `String.fromCharCode(...items)` and `f(...items)` put EVERY element on
 * the stack, so an array of about 120,000 elements throws `RangeError: Maximum call stack size exceeded`: a crash where
 * the contract is a result or a located refusal. The extractor, the translator, the SMT encoder and the DRT all build
 * arrays whose length follows the user's program (declarations, statements, assumptions, emitted lines, SMT terms), so
 * each goes through `pushAll` / `maxOf` / `minOf` / `fromCharCodes` (`packages/tsir/src/bulk.ts`) or loops.
 *
 * The scan finds every CALL with a spread argument (array and object spreads are not calls, a rest PARAMETER is a
 * declaration) in `packages/<pkg>/src`. A call that stays is listed in `BOUNDED` with the bound that makes it safe; a
 * listed call that no longer exists fails too, so the list cannot rot. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

function listing(target: string): string[] | undefined {
  try {
    return readdirSync(target)
  } catch {
    return undefined
  }
}

function sourceFiles(directory: string): string[] {
  const out: string[] = []
  for (const name of (listing(directory) ?? []).sort()) {
    const target = path.join(directory, name)
    if (listing(target) !== undefined) out.push(...sourceFiles(target))
    else if (/\.[cm]?ts$/.test(name) && !name.endsWith(".d.ts")) out.push(target)
  }
  return out
}

/** Whether a `/` after `out` starts a regular expression (not a division): after an operator, an opening bracket, a
 *  separator or a keyword that takes an expression. */
function startsRegex(out: readonly string[]): boolean {
  let k = out.length - 1
  while (k >= 0 && /\s/.test(out[k]!)) k -= 1
  if (k < 0) return true
  const last = out[k]!
  if ("(,=:[!&|?{};<>+-*%^~".includes(last)) return true
  if (!/[A-Za-z]/.test(last)) return false
  let word = ""
  for (let j = k; j >= 0 && /[A-Za-z]/.test(out[j]!); j--) word = out[j]! + word
  return ["return", "typeof", "case", "in", "of", "void", "delete", "throw", "yield", "await"].includes(word)
}

/** The source with comments and the CONTENT of string and template literals blanked (offsets and newlines kept), so
 *  prose and messages that spell `new Map(...)` do not look like calls. A `${…}` hole of a template stays code. */
export function blanked(source: string): string {
  const out: string[] = []
  // A stack of open templates: each entry is the brace depth at which its current `${` hole closes.
  const holes: number[] = []
  let depth = 0
  let i = 0
  let quote: string | null = null
  const blank = (c: string): string => (c === "\n" ? "\n" : " ")
  while (i < source.length) {
    const c = source[i]!
    const next = source[i + 1]
    if (quote === "`") {
      if (c === "\\") {
        out.push(" ", blank(next ?? ""))
        i += 2
      } else if (c === "`") {
        quote = null
        out.push(c)
        i += 1
      } else if (c === "$" && next === "{") {
        holes.push(depth)
        depth += 1
        quote = null
        out.push("${")
        i += 2
      } else {
        out.push(blank(c))
        i += 1
      }
    } else if (quote !== null) {
      if (c === "\\") {
        out.push(" ", blank(next ?? ""))
        i += 2
      } else {
        if (c === quote) quote = null
        out.push(c === quote || c === '"' || c === "'" ? c : blank(c))
        i += 1
      }
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c
      out.push(c)
      i += 1
    } else if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") {
        out.push(" ")
        i += 1
      }
    } else if (c === "/" && next !== "*" && startsRegex(out)) {
      // A regular expression literal: its content (a quote, a bracket) is not code.
      out.push("/")
      i += 1
      let inClass = false
      while (i < source.length && source[i] !== "\n") {
        const r = source[i]!
        if (r === "\\") {
          out.push(" ", " ")
          i += 2
          continue
        }
        if (r === "[") inClass = true
        else if (r === "]") inClass = false
        else if (r === "/" && !inClass) break
        out.push(" ")
        i += 1
      }
      out.push("/")
      i += 1
    } else if (c === "/" && next === "*") {
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        out.push(blank(source[i]!))
        i += 1
      }
      out.push("  ")
      i += 2
    } else {
      if (c === "{") depth += 1
      if (c === "}") {
        depth -= 1
        if (holes.length > 0 && holes[holes.length - 1] === depth) {
          holes.pop()
          quote = "`"
        }
      }
      out.push(c)
      i += 1
    }
  }
  return out.join("")
}

/** The index of the bracket that closes the one at `open`, or -1. */
function closing(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (c === "(" || c === "[" || c === "{") depth += 1
    else if (c === ")" || c === "]" || c === "}") {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

/** The arguments of a call, split at the commas of depth zero. */
function splitArguments(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === "(" || c === "[" || c === "{") depth += 1
    else if (c === ")" || c === "]" || c === "}") depth -= 1
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  const last = text.slice(start).trim()
  if (last !== "") parts.push(last)
  return parts
}

export interface SpreadCall {
  readonly line: number
  /** `callee(args)` on one line, whitespace collapsed: the key of a `BOUNDED` entry. */
  readonly text: string
}

/** Every call or `new` with a spread argument in `source`. A rest parameter (`(...terms: string[])`,
 *  `(...args) => …`) is a declaration, not a call. */
export function spreadCalls(source: string): SpreadCall[] {
  const text = blanked(source)
  const found: SpreadCall[] = []
  for (const match of text.matchAll(/([A-Za-z0-9_$\]>)!?])\s*\(/g)) {
    const open = (match.index ?? 0) + match[0].length - 1
    const close = closing(text, open)
    if (close < 0) continue
    const args = splitArguments(text.slice(open + 1, close))
    const spread = args.filter((a) => a.startsWith("..."))
    if (spread.length === 0) continue
    // A declaration: a typed rest parameter, or an arrow function's parameter list.
    if (spread.some((a) => /^\.\.\.[A-Za-z_$][\w$]*\s*:/.test(a))) continue
    if (/^\s*=>/.test(text.slice(close + 1, close + 8))) continue
    // `function f(...rest)` / `method(...rest) {` : a parameter list followed by a body or a return type.
    if (/^\s*[{:]/.test(text.slice(close + 1, close + 4)) && /^\.\.\.[A-Za-z_$][\w$]*$/.test(spread[0]!) && /(?:function\s*\*?\s*[\w$]*|^[\s}]*[\w$]+)\s*$/m.test(text.slice(Math.max(0, open - 40), open))) continue
    const before = text.slice(Math.max(0, open - 80), open)
    const callee = /([A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*(?:<[^()]*>)?)\s*$/.exec(before)?.[1] ?? before.trim()
    const original = source.slice(open + 1, close).replace(/\s+/g, " ").trim()
    found.push({ line: text.slice(0, open).split("\n").length, text: `${callee}(${original})` })
  }
  return found
}

/** Calls that spread an array and are safe, by file and call text, with the bound. */
const BOUNDED: ReadonlyArray<{ readonly file: string; readonly call: string; readonly why: string }> = [
  { file: "packages/cli/src/pipeline/translation.ts", call: "leanCorpusTranslation(...args)", why: "forwards the parameters of leanCorpusFiles (a tuple of three)" },
  { file: "packages/cli/src/pipeline/defects.ts", call: "run(...args)", why: "forwards the parameters of a command (a tuple of its few arguments)" },
  { file: "packages/translate/src/unions.ts", call: "lines.push(`def", why: "the spread is a conditional of at most one line (`union.variants.length > 1 ? [...] : []`)" },
  { file: "packages/cli/src/lean/discovery.ts", call: 'join(home, ...ELAN_REL.split("/"))', why: "the segments of a constant relative path" },
  { file: "packages/cli/src/lean/source-scan.ts", call: 'join(dir, ...module.split("."))', why: "the dotted components of one Lean module name, which is a file path" },
  { file: "packages/tsir/src/bulk.ts", call: "String.fromCharCode(...units.slice(i, i + CHUNK))", why: "at most CHUNK (4096) arguments by construction" },
  ...[
    "fc.constantFrom(...SPECIAL_NUMBERS)",
    "fc.constantFrom(...ASTRAL_CHARS)",
    "fc.constantFrom(...PLAIN_OBJECT_KEYS)",
    "fc.constantFrom(...NEAR_INSTANTS)",
    'fc.constantFrom("a", "z", ...HIGH_BMP_CHARS, ...ASTRAL_CHARS)',
  ].map((call) => ({ file: "packages/drt/src/arbitrary.ts", call, why: "a constant table of the generator" })),
  { file: "packages/drt/src/arbitrary.ts", call: "fc.constantFrom(...instants)", why: "the last changes of the clock in one zone, four of them (`CHANGES`)" },
  { file: "packages/drt/src/arbitrary.ts", call: "fc.oneof({ weight: 2, arbitrary: fc.constant(Number.NaN) }", why: "the spread is a conditional of at most one arm" },
  ...[
    "fc.constantFrom(...pool)",
    "fc.constantFrom(...named)",
    "fc.constantFrom(...parts)",
    "fc.constantFrom(...lasts)",
    "fc.constantFrom(...separators)",
    "fc.constantFrom<unknown[]>(...key.members)",
    "fc.constantFrom(...form.members)",
    "fc.constantFrom(...decl.members)",
    "fc.tuple(...elems)",
    "fc.tuple(...ty.elems.map((elem) => buildTypeAt(elem, level, b)))",
    "fc.tuple(...each)",
    "fc.oneof(...tagged)",
    "fc.oneof(...lowest.map(",
    // A union of primitive members and at most one array or record (T-P6-08, T-P6-22, T-P6-135): one member per kind.
    "fc.oneof(...decl.members.filter(",
    "fc.oneof(...(yield* each(decl.members.filter((member) => !isRecordMember(member, b)))))",
  ].map((call) => ({ file: "packages/drt/src/arbitrary.ts", call, why: "fast-check's variadic combinators: the arity is the member count of ONE declared union, tuple or literal pool, never a count of declarations; the front refuses a union past the checker's own limit (TS2590) before a DRT run reads it" })),
  // The Effect gate's reply generator (T-P5-11).
  { file: "packages/drt/src/effect-gate.ts", call: "fc.constantFrom(...DEFECTS)", why: "a constant table of the generator (two defect payloads)" },
  { file: "packages/drt/src/effect-gate.ts", call: "fc.oneof(...arms)", why: "at most three arms by construction (succeed, fail, die)" },
  ...["fc.tuple(...effect.ports.map(", "fc.tuple(...port.ops.map("].map((call) => ({
    file: "packages/drt/src/effect-gate.ts",
    call,
    why: "the arity is the port count of ONE Effect function's requirements `R`, or the operation count of ONE declared service interface, never a count of declarations",
  })),
  {
    file: "packages/drt/src/effect-gate.ts",
    call: "fc.tuple(...requiredData(port).map(",
    why: "the arity is the required data-field count of ONE declared service interface (T-P5-21), never a count of declarations",
  },
]

describe("the bounded-stack helpers (T-CHK-16)", () => {
  it("pushAll appends in order and takes any iterable", () => {
    const target = [1]
    pushAll(target, [2, 3])
    pushAll(target, new Set([4]))
    expect(target).toEqual([1, 2, 3, 4])
  })

  it("pushAll, maxOf, minOf and fromCharCodes survive an array a call spread cannot hold", () => {
    const big = Array.from({ length: 4_000_000 }, (_, i) => i)
    expect(() => Math.max(...big)).toThrow(RangeError) // the control: the idiom the helpers replace
    const target: number[] = []
    pushAll(target, big)
    expect(target.length).toBe(4_000_000)
    expect(maxOf(big)).toBe(3_999_999)
    expect(minOf(big)).toBe(0)
    expect(fromCharCodes(big.map(() => 97)).length).toBe(4_000_000)
  })

  it("agree with the spread forms on small inputs, empty included", () => {
    expect(maxOf([])).toBe(Math.max())
    expect(minOf([])).toBe(Math.min())
    expect(maxOf([3, 9, 2])).toBe(Math.max(3, 9, 2))
    expect(minOf(new Set([3, 9, 2]))).toBe(Math.min(3, 9, 2))
    expect(fromCharCodes([72, 105, 0xd83d, 0xde00])).toBe(String.fromCharCode(72, 105, 0xd83d, 0xde00))
    expect(fromCharCodes([])).toBe("")
  })

  it("keep the engine's edge semantics: NaN poisons, -0 under +0, units past 0xFFFF wrap, a surrogate pair split by a chunk boundary joins (reviewer)", () => {
    expect(maxOf([1, Number.NaN, 3])).toBeNaN()
    expect(minOf([1, Number.NaN, 3])).toBeNaN()
    expect(Object.is(maxOf([-0, 0]), Math.max(-0, 0))).toBe(true)
    expect(Object.is(maxOf([0, -0]), Math.max(0, -0))).toBe(true)
    expect(Object.is(minOf([0, -0]), Math.min(0, -0))).toBe(true)
    expect(Object.is(minOf([-0, 0]), Math.min(-0, 0))).toBe(true)
    expect(maxOf([Infinity, 1])).toBe(Infinity)
    expect(minOf([-Infinity, 1])).toBe(-Infinity)
    const odd = [0x1f600, 0x10000, -1, 65536 + 97, 1.5, Number.NaN, 2 ** 40, -(2 ** 33) + 66]
    expect(fromCharCodes(odd)).toBe(String.fromCharCode(...odd))
    // a surrogate pair straddling every chunk boundary (4095|4096, 8191|8192) is the same string as the spread form
    const pair = (at: number): number[] => {
      const units = Array.from({ length: 9000 }, () => 97)
      units[at] = 0xd83d
      units[at + 1] = 0xde00
      return units
    }
    for (const at of [4095, 8191, 0, 8998]) expect(fromCharCodes(pair(at))).toBe(String.fromCharCode(...pair(at)))
    expect(Array.from(fromCharCodes(pair(4095)))).toHaveLength(8999)
    // a deterministic pseudo-random sweep against the spread forms
    const next = words(12345)
    const met = new Set<string>()
    for (let round = 0; round < 200; round++) {
      const xs = Array.from({ length: next() % 40 }, () => [next() % 7 === 0 ? Number.NaN : (next() % 2001) - 1000, -0, 0][next() % 3 === 0 ? 1 + (next() % 2) : 0]!)
      expect(Object.is(maxOf(xs), Math.max(...xs))).toBe(true)
      expect(Object.is(minOf(xs), Math.min(...xs))).toBe(true)
      expect(fromCharCodes(xs)).toBe(String.fromCharCode(...xs))
      met.add(xs.map((x) => (Object.is(x, -0) ? "-0" : String(x))).join())
    }
    expect(met.size).toBeGreaterThan(190)
  })
})

describe("the scanner finds call spreads and only call spreads (T-CHK-16)", () => {
  const calls = (source: string): string[] => spreadCalls(source).map((c) => c.text)

  it("flags push, Math.max, fromCharCode, a free function and a method with a spread argument", () => {
    expect(calls("lines.push(...a)")).toEqual(["lines.push(...a)"])
    expect(calls("x = Math.max(...ys, -1)")).toEqual(["Math.max(...ys, -1)"])
    expect(calls("String.fromCharCode(...units)")).toEqual(["String.fromCharCode(...units)"])
    expect(calls("or(...terms.map((t) => t.g))")).toEqual(["or(...terms.map((t) => t.g))"])
    expect(calls("(program.diagnostics as D[]).push(\n  ...a,\n  ...b,\n)")).toHaveLength(1)
  })

  it("does not flag array or object spreads, rest parameters, comments or string text", () => {
    expect(calls("const a = [...x, ...y]; const o = { ...p, q: 1 }")).toEqual([])
    expect(calls("function and(...terms: readonly string[]): string { return '' }")).toEqual([])
    expect(calls("const f = (...args) => args.length")).toEqual([])
    expect(calls("// lines.push(...a)\n/* Math.max(...b) */ const s = 'new Map(...)'")).toEqual([])
    expect(calls("const m = `hint: ${'Only new Set(...) is supported'}`")).toEqual([])
  })

  it("reads a call inside a template hole", () => {
    expect(calls("const s = `${xs.push(...ys)} text`")).toEqual(["xs.push(...ys)"])
  })
})

describe("no input-sized array is spread into a call in a package source (T-CHK-16, C09.14)", () => {
  const roots = (listing(path.join(repoRoot, "packages")) ?? []).map((name) => path.join(repoRoot, "packages", name, "src")).filter((directory) => listing(directory) !== undefined)
  const files = roots.flatMap((root) => sourceFiles(root))
  const rel = (file: string): string => file.slice(repoRoot.length + 1).split("\\").join("/")

  it("scans the source trees", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((file) => rel(file) === "packages/front/src/extract.ts")).toBe(true)
  })

  it("every call that still spreads an array is listed as bounded, and every listed call still exists", () => {
    const seen: Array<{ readonly file: string; readonly text: string }> = []
    const unlisted: string[] = []
    for (const file of files) {
      for (const call of spreadCalls(readFileSync(file, "utf8"))) {
        seen.push({ file: rel(file), text: call.text })
        if (!BOUNDED.some((b) => b.file === rel(file) && call.text.startsWith(b.call))) unlisted.push(`${rel(file)}:${call.line}: ${call.text}`)
      }
    }
    expect(unlisted).toEqual([])
    const stale = BOUNDED.filter((b) => !seen.some((c) => c.file === b.file && c.text.startsWith(b.call))).map((b) => `${b.file} :: ${b.call}`)
    expect(stale).toEqual([])
    for (const b of BOUNDED) expect(b.why).not.toBe("")
  })
})
