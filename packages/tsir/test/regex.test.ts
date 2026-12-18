import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinCallOf, builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { formById, replacerParamKind, selectForm, REGEXP_MATCH_LIST_TYPE } from "../src/builtins/forms.ts"
import type { FormCall, TypeResolver } from "../src/builtins/forms.ts"
import { compileRegex, isRegexRefusal, normalizeRanges, REGEXP_MATCH_ARRAY_TYPE, REGEXP_VALUE_TYPE } from "../src/builtins/regex.ts"
import type { CompiledRegex, RegexNode } from "../src/builtins/regex.ts"
import type { TsirExpr, TsirType } from "../src/schema.ts"

/* T-P6-07: the pattern compiler `compileRegex` (`@ts-lean/tsir/builtins`). A reference evaluator below runs a compiled
 * node with the matcher of `lean/TsLean/Regex.lean`, transcribed (the continuation-passing Matcher of ECMA-262 §22.2.2);
 * every pattern's matches are compared with Node's own `exec` at every start position of every input, captures
 * included. The Lean engine itself is compared with Node by `packages/translate/test/regex-literal.test.ts`. */

type Caps = (readonly [number, number] | undefined)[]
type Outcome = readonly [number, Caps] | null

function evaluate(re: CompiledRegex, input: string, start: number): { index: number; end: number; caps: Caps } | null {
  const units = input
  const isLT = (u: number) => u === 0x0a || u === 0x0d || u === 0x2028 || u === 0x2029
  const isWord = (u: number) => (u >= 0x61 && u <= 0x7a) || (u >= 0x41 && u <= 0x5a) || (u >= 0x30 && u <= 0x39) || u === 0x5f
  const read = (p: number): [number, number] | undefined => {
    if (p >= units.length) return undefined
    const u = units.charCodeAt(p)
    if (re.unicode && u >= 0xd800 && u <= 0xdbff && p + 1 < units.length) {
      const v = units.charCodeAt(p + 1)
      if (v >= 0xdc00 && v <= 0xdfff) return [(u - 0xd800) * 0x400 + (v - 0xdc00) + 0x10000, p + 2]
    }
    return [u, p + 1]
  }
  const step = (node: RegexNode, p: number, caps: Caps, k: (p: number, caps: Caps) => Outcome): Outcome => {
    switch (node.k) {
      case "empty":
        return k(p, caps)
      case "set": {
        const c = read(p)
        return c !== undefined && node.ranges.some(([lo, hi]) => lo <= c[0] && c[0] <= hi) ? k(c[1], caps) : null
      }
      case "seq": {
        const go = (i: number, q: number, cs: Caps): Outcome => (i === node.parts.length ? k(q, cs) : step(node.parts[i]!, q, cs, (q2, cs2) => go(i + 1, q2, cs2)))
        return go(0, p, caps)
      }
      case "alt": {
        for (const option of node.options) {
          const r = step(option, p, caps, k)
          if (r !== null) return r
        }
        return null
      }
      case "group":
        return step(node.body, p, caps, (q, cs) => {
          const next = [...cs]
          next[node.index] = [p, q]
          return k(q, next)
        })
      case "rep": {
        if (node.max === 0) return k(p, caps)
        const again = (q: number, cs: Caps): Outcome => (node.min === 0 && q === p ? null : step({ ...node, min: Math.max(0, node.min - 1), max: node.max === null ? null : node.max - 1 }, q, cs, k))
        const cleared = [...caps]
        for (let i = node.capFrom; i < node.capTo; i += 1) cleared[i] = undefined
        if (node.min !== 0) return step(node.body, p, cleared, again)
        if (node.greedy) return step(node.body, p, cleared, again) ?? k(p, caps)
        return k(p, caps) ?? step(node.body, p, cleared, again)
      }
      case "lineStart":
        return p === 0 || (re.multiline && isLT(units.charCodeAt(p - 1))) ? k(p, caps) : null
      case "lineEnd":
        return p === units.length || (re.multiline && isLT(units.charCodeAt(p))) ? k(p, caps) : null
      case "wordBoundary": {
        const a = p > 0 && isWord(units.charCodeAt(p - 1))
        const b = p < units.length && isWord(units.charCodeAt(p))
        return a !== b !== node.negated ? k(p, caps) : null
      }
      case "look": {
        const r = step(node.body, p, caps, (q, cs) => [q, cs])
        if (node.negated) return r === null ? k(p, caps) : null
        return r === null ? null : k(p, r[1])
      }
      case "backref": {
        const cap = caps[node.index]
        if (cap === undefined) return k(p, caps)
        const text = units.slice(cap[0], cap[1])
        const q = p + text.length
        // Under `u` the comparison is over characters: the end must not split a surrogate pair of the input.
        const splits = re.unicode && q > 0 && /[\uD800-\uDBFF]/.test(units[q - 1] ?? "") && /[\uDC00-\uDFFF]/.test(units[q] ?? "")
        return units.startsWith(text, p) && !splits ? k(q, caps) : null
      }
    }
  }
  for (let p = start; p <= units.length; ) {
    const r = step(re.node, p, Array.from({ length: re.groups + 1 }, () => undefined), (q, cs) => [q, cs])
    if (r !== null) return { index: p, end: r[0], caps: r[1] }
    const c = re.unicode ? read(p) : undefined
    p = c !== undefined ? c[1] : p + 1
  }
  return null
}

/** Node's answer at `start`, in the evaluator's shape. */
function nodeExec(source: string, flags: string, input: string, start: number): { index: number; end: number; caps: (string | undefined)[] } | null {
  const re = new RegExp(source, flags.includes("g") ? flags : `${flags}g`)
  re.lastIndex = start
  const m = re.exec(input)
  if (m === null) return null
  return { index: m.index, end: m.index + m[0].length, caps: [...m].slice(1) }
}

function compiled(source: string, flags = ""): CompiledRegex {
  const re = compileRegex(source, flags)
  if (isRegexRefusal(re)) throw new Error(`refused /${source}/${flags}: ${re.refused} at ${re.offset}`)
  return re
}

function agree(source: string, flags: string, inputs: readonly string[]): void {
  const re = compiled(source, flags)
  for (const input of inputs) {
    for (let start = 0; start <= input.length; start += 1) {
      // Under `u` a start inside a surrogate pair is read from the pair's start (§22.2.7.2's inputIndex); the modelled
      // rows only ever start at 0 or after a whole match or code point (AdvanceStringIndex), so those starts are skipped.
      if (re.unicode && start > 0 && /[\uD800-\uDBFF]/.test(input[start - 1]!) && /[\uDC00-\uDFFF]/.test(input[start] ?? "")) continue
      const mine = evaluate(re, input, start)
      const theirs = nodeExec(source, flags, input, start)
      const shown = mine === null ? null : { index: mine.index, end: mine.end, caps: mine.caps.slice(1).map((c) => (c === undefined ? undefined : input.slice(c[0], c[1]))) }
      expect(shown, `/${source}/${flags} on ${JSON.stringify(input)} from ${start}`).toEqual(theirs)
    }
  }
}

const GENERAL_INPUTS = ["", "a", "ab", "abc", "aab", "xaabbcc", "AbC", "a\nb", "a\r\nb c", " \t x", "12-34", "a_b c", "\u{1F600}", "a\u{1F600}b", "\uD83D", "\uDE00x", "Ä ä ß ſ K k K", "aaaa", "abab", "ba", "-+P1Y", "{!12!}"]

/** Patterns of the generality corpus (`fixtures/generality`, the census rows of T-P6-02) and adversarial shapes. */
const PATTERNS: readonly (readonly [string, string, readonly string[]])[] = [
  ["[0-9A-Za-z-]+", "", ["", "abc", "!!", "-", "1.2.3-beta"]],
  ["^\\s+-\\s+", "", [" - x", "-", "  -  1", "\t-\n"]],
  ["\\s+", "", ["a b  c", "", "　﻿", "​"]],
  ["\\s*\\|\\|\\s*", "", ["a || b", "a||b", "|", "||"]],
  ["^[+-]\\d{2}:\\d{2}:\\d{2}", "", ["+05:32:11", "-05:32", "+0532", "05:32:11"]],
  ["^[+-]\\d{6}", "", ["+053211", "+05321", "-1234567"]],
  ["([+-])([0-3][0-9]):?([0-5][0-9])(?::?([0-5][0-9]))?", "", ["+05:32", "-0532", "+05:32:11", "x+0532119", "+5:32"]],
  ["^([+-])[0-3][0-9]:[0-5][0-9](?::[0-5][0-9])?$", "", ["+05:32", "+05:32:11", "+05:3"]],
  ["^([0-9]{4})-([0-1][0-9])(?:-([0-3][0-9]))?(?:[T ]?([0-2][0-9])(?::([0-5][0-9]))?(?::([0-5][0-9]))?)?(\\.[0-9]+)?(Z|(?:\\+|\\-)[0-9]{2}:?[0-9]{2}(?::?[0-9]{2})?)?$", "", ["2024-01", "2024-01-15", "2024-01-15T10:20:30.5Z", "2024-01-15 10:20+05:30", "2024-13-99T99"]],
  ["^\\{!(\\d+)!\\}$", "", ["{!12!}", "{!!}", "{!1!}x"]],
  ["(\\{!\\d+!\\})", "", ["a{!3!}b", "{!}"]],
  ["^[A-Z]+$", "u", ["ABC", "AbC", "\u{1F600}", ""]],
  ["\\s", "g", ["a b", " "]],
  ["\\d", "", ["x9", "x"]],
  ["\"([^\"]+)\":", "g", ['{"a":1,"bc":2}', '"":']],
  ["^c[^\\s-]{8,}$", "i", ["cjld2cjxh0000qzrmn831i7rn", "Cabcdefgh", "c-abcdefgh", "cabc"]],
  ["^[0-9a-z]+$", "", ["abc123", "ABC"]],
  ["^[0-9A-HJKMNP-TV-Z]{26}$", "", ["01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAI"]],
  ["^[0-9a-fA-F]{8}\\b-[0-9a-fA-F]{4}\\b-[0-9a-fA-F]{4}\\b-[0-9a-fA-F]{4}\\b-[0-9a-fA-F]{12}$", "i", ["123e4567-e89b-12d3-a456-426614174000", "123E4567-E89B-12D3-A456-42661417400Z"]],
  ["^[a-z0-9_-]{21}$", "i", ["V1StGXR8_Z5jdHi6B-myT", "V1StGXR8_Z5jdHi6B-my"]],
  ["^[-+]?P(?!$)(?:(?:[-+]?\\d+Y)|(?:[-+]?\\d+[.,]\\d+Y$))?(?:(?:[-+]?\\d+M)|(?:[-+]?\\d+[.,]\\d+M$))?(?:T(?=[\\d+-])(?:(?:[-+]?\\d+H)|(?:[-+]?\\d+[.,]\\d+H$))?(?:[-+]?\\d+(?:[.,]\\d+)?S)?)??$", "", ["P1Y2M", "P", "PT1H", "PT", "P1.5Y", "-P1Y"]],
  ["^(?!\\.)(?!.*\\.\\.)([A-Z0-9_'+\\-\\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\\-]*\\.)+[A-Z]{2,}$", "i", ["a.b@example.com", ".a@example.com", "a..b@example.com", "a@b.c"]],
  ["^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$", "", ["192.168.0.1", "256.1.1.1", "1.2.3"]],
  ["^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$", "", ["SGVsbG8=", "SGVsbG8", "SGk=", "===="]],
  // adversarial: backtracking order, empty iterations, captures reset per iteration, lazy, back-references
  ["(a|ab)(c|bcd)(d*)", "", ["abcd", "abcdd", "xabcx"]],
  ["(a*)*b", "", ["aaab", "aaa", "b"]],
  ["(a*)+", "", ["aaa", "b"]],
  ["(z)((a+)?(b+)?(c))*", "", ["zaacbbbcac"]],
  ["(?:(a)|b)+", "", ["ab", "ba", "abb"]],
  ["a*?", "g", ["aaa"]],
  ["a{2,3}?b", "", ["aaab", "ab"]],
  ["(a)\\1", "", ["aa", "ab", "xaax"]],
  // a back-reference under u compares characters: a captured lone lead surrogate is not the lead half of a pair
  ["(.)\\1", "u", ["\uD83D\u{1F400}", "\u{1F600}\u{1F600}", "\uD83D\uD83D", "x\uD83D\uD83Dx"]],
  ["(.)\\1", "", ["\uD83D\u{1F400}"]],
  ["(\\uD83D)\\1", "u", ["\uD83D\u{1F600}", "\uD83D\uD83D"]],
  // under u, \b, a positive lookahead, \B or a negative lookahead next to a character, beside astral characters
  ["\\b", "u", ["a\u{1F600}b", "-\u{1F600}-", "\u{1F600}"]],
  ["\\Bb", "u", ["a\u{1F600}b", "-\u{1F600}b", "ab"]],
  ["(?!\\u{1F600}).", "u", ["\u{1F600}a", "\u{1F600}\u{1F600}"]],
  ["(?=\\uDE00)", "u", ["\u{1F600}", "\uDE00"]],
  ["\\B|x*", "u", ["a\u{1F600}b"]],
  ["\\1(a)", "", ["aa", "a"]],
  ["(?=(a+))a*b\\1", "", ["baaabac"]],
  ["(?!(a))\\1b", "", ["b", "ab"]],
  ["^.$", "", ["a", "\u{1F600}", "\n", ""]],
  ["^.$", "u", ["a", "\u{1F600}", "\uD83D", "\n"]],
  ["^.$", "s", ["\n", "\r"]],
  ["^b", "m", ["a\nb", "a\rb", "ab", "a b"]],
  ["a$", "m", ["a\nb", "ba", "ab"]],
  ["\\bfoo\\B", "", ["foobar", "foo bar", "a foo"]],
  ["[^\\d\\s]+", "", ["12 ab3", " x"]],
  ["[\\b]", "", ["a\bb", "ab"]],
  ["\\cJ\\x41\\u0042\\0", "", ["\nAB\0", "\nAB0"]],
  ["\\u{1F600}+", "u", ["\u{1F600}\u{1F600}x", "\uD83D"]],
  ["[\\u{1F600}-\\u{1F64F}]", "u", ["x\u{1F601}", "😀"]],
  ["[😀]", "", ["\uDE00", "\uD83D"]],
  ["\\uD83D\\uDE00", "u", ["\u{1F600}"]],
  ["[a-z]+", "i", ["ABC", "K", "ſ", "é"]],
  ["k", "i", ["K", "K", "k"]],
  ["é", "i", ["É", "E"]],
  ["σ", "i", ["Σ", "ς"]],
  ["[^a]", "i", ["A", "b"]],
  ["\\W", "i", ["ſ", "s", "K"]],
  ["\\-\\'\\/\\@\\_", "", ["-'/@_"]],
  ["[\\-\\.]+", "", ["-.-", "x"]],
  ["a|", "", ["b", "a"]],
  ["()", "", ["x"]],
  ["[]", "", ["a", ""]],
  ["[^]", "", ["a", "\n", ""]],
  ["x]}", "", ["x]}"]],
]

describe("compileRegex: compiled patterns agree with Node's own matcher (T-P6-07)", () => {
  it("every pattern of the list, at every start of every input, captures included", () => {
    for (const [source, flags, inputs] of PATTERNS) agree(source, flags, [...inputs, ...GENERAL_INPUTS])
  })

  it("the i flag closes sets under the non-Unicode Canonicalize: no Kelvin sign for k, no long s for s", () => {
    const re = compiled("s", "i")
    expect(re.node).toEqual({ k: "set", ranges: [[0x53, 0x53], [0x73, 0x73]] })
    const kelvin = compiled("k", "i")
    expect(kelvin.node).toEqual({ k: "set", ranges: [[0x4b, 0x4b], [0x6b, 0x6b]] })
    expect(compiled("\u00e9", "i").node).toEqual({ k: "set", ranges: [[0xc9, 0xc9], [0xe9, 0xe9]] })
  })

  it("records the source, the flags and the run-time flags as written", () => {
    const re = compiled("a(b)(?:c)(d)", "gmi")
    expect([re.pattern, re.flags, re.groups, re.global, re.multiline, re.ignoreCase, re.unicode, re.dotAll]).toEqual(["a(b)(?:c)(d)", "gmi", 2, true, true, true, false, false])
  })

  it("normalizeRanges sorts and merges adjacent and overlapping ranges", () => {
    expect(normalizeRanges([[5, 6], [1, 2], [3, 4], [10, 12], [11, 20], [22, 22]])).toEqual([[1, 6], [10, 20], [22, 22]])
  })
})

const MID_PAIR = "a `\\B` or a negative lookahead under the `u` flag on a path that reads no character (it can match between the two halves of a surrogate pair, a position V8 tries and the model does not)"

describe("compileRegex: what the model does not carry is refused, located (T-P6-07)", () => {
  const cases: readonly (readonly [string, string, string, number])[] = [
    ["(?<=a)b", "", "a lookbehind assertion", 0],
    ["x(?<!a)b", "", "a lookbehind assertion", 1],
    ["(?<n>a)", "", "a named capture group", 0],
    ["a\\k<n>", "", "a named back-reference", 1],
    ["(?i:a)", "", "a group modifier or an unknown group kind", 0],
    ["\\p{L}", "u", "a Unicode property escape", 0],
    ["a", "d", "the flag `d` (match indices)", 2],
    ["a", "gy", "the flag `y` (sticky matching reads and writes `lastIndex`)", 3],
    ["a", "v", "the flag `v` (Unicode sets)", 2],
    ["ab", "gg", "the flag `g` given twice", 4],
    ["a", "iu", "the flags `i` and `u` together (simple case folding)", 3],
    ["(a)\\1", "i", "a back-reference under the `i` flag", 3],
    ["a\\2", "", "a decimal escape that names no group (Annex B octal or identity escape)", 1],
    ["\\01", "", "a legacy octal escape", 0],
    ["[\\1]", "", "a legacy octal escape", 1],
    ["\\a", "", "an identity escape of a letter or a digit (Annex B)", 0],
    ["\\-", "u", "an identity escape the `u` flag does not allow", 0],
    ["a{", "", "a lone `{` (Annex B literal brace)", 1],
    ["{1}", "", "a quantifier with nothing to repeat", 0],
    ["*a", "", "a quantifier with nothing to repeat", 0],
    ["a{3,2}", "", "a quantifier range out of order", 1],
    ["(?=a)*", "", "a quantifier on a lookahead (Annex B quantified assertion)", 5],
    ["^*", "", "a quantifier on an anchor", 1],
    ["[\\d-z]", "", "a class range with a class escape at one end", 1],
    ["[z-a]", "", "a class range out of order", 1],
    ["[ab", "", "an unterminated character class", 0],
    ["(ab", "", "an unterminated group", 0],
    ["ab)", "", "an unmatched `)`", 2],
    ["\\x4", "", "a `\\x` without two hexadecimal digits (Annex B identity escape)", 0],
    ["\\u12", "", "a `\\u` without four hexadecimal digits (Annex B identity escape)", 0],
    ["\\c1", "", "a `\\c` not followed by an ASCII letter (Annex B)", 0],
    ["]", "u", "a lone bracket under the `u` flag", 0],
    ["\\u{110000}", "u", "a `\\u{…}` escape above U+10FFFF", 0],
    // under u these can match between the two halves of a surrogate pair without reading a character (V8 tries those
    // positions: /\B/u.test("a\u{1F600}b") is true in Node)
    ["\\B", "u", MID_PAIR, 0],
    ["a|\\B", "u", MID_PAIR, 2],
    ["(?!\\u{1F600})", "u", MID_PAIR, 0],
    ["x?(?=(?!a))", "u", MID_PAIR, 5],
    ["\\Ba{0,1}", "su", MID_PAIR, 0],
    ["(?!\\uDE00)\\B", "u", MID_PAIR, 0],
    ["a*\\B", "gu", MID_PAIR, 2],
  ]
  it.each(cases)("/%s/%s: %s at offset %d", (source, flags, reason, offset) => {
    expect(compileRegex(source, flags)).toEqual({ refused: reason, offset })
  })
})

describe("the RegExp call forms (T-P6-07)", () => {
  const identity: TypeResolver = { resolve: (t) => t }
  const str: TsirType = { k: "str" }
  const num: TsirType = { k: "num" }
  const lit = (value: string): TsirType => ({ k: "lit", value })
  const rowOf = (id: string) => builtinRow(builtinRef(id)!)
  const formOf = (id: string, call: FormCall, facts?: Parameters<typeof selectForm>[3]) => {
    const selected = selectForm(rowOf(id), call, identity, facts)
    return selected.k === "form" ? selected.form.id : selected.reason
  }
  const noCallbacks = new Map()

  it("RegExp.test needs a receiver whose lastIndex is unobservable", () => {
    const call: FormCall = { receiver: REGEXP_VALUE_TYPE, args: [str], result: { k: "bool" } }
    expect(formOf("lib:es/RegExp#prototype.test", call, { callbacks: noCallbacks, regexReceiver: "fresh" })).toBe("RegExp.test")
    expect(formOf("lib:es/RegExp#prototype.test", call, { callbacks: noCallbacks, regexReceiver: "stateless" })).toBe("RegExp.test")
    expect(formOf("lib:es/RegExp#prototype.test", call, { callbacks: noCallbacks })).toMatch(/lastIndex/)
    expect(formOf("lib:es/RegExp#prototype.test", call)).toMatch(/lastIndex/)
    expect(formOf("lib:es/RegExp#prototype.test", { ...call, args: [num] }, { callbacks: noCallbacks, regexReceiver: "fresh" })).toMatch(/not a string/)
    expect(formOf("lib:es/RegExp#prototype.test", { ...call, receiver: str }, { callbacks: noCallbacks, regexReceiver: "fresh" })).toMatch(/not a regular expression/)
  })

  it("String.split takes a string separator, String.split:regexp a regular expression and a plain-number limit", () => {
    const call = (args: TsirType[]): FormCall => ({ receiver: str, args, result: { k: "array", elem: str, readonly: false } })
    const literal = { callbacks: noCallbacks, regexArgument: "fresh" as const }
    expect(formOf("lib:es/String#prototype.split", call([str]))).toBe("String.split")
    expect(formOf("lib:es/String#prototype.split", call([REGEXP_VALUE_TYPE]), literal)).toBe("String.split:regexp")
    expect(formOf("lib:es/String#prototype.split", call([REGEXP_VALUE_TYPE, num]), literal)).toBe("String.split:regexp")
    expect(formOf("lib:es/String#prototype.split", call([REGEXP_VALUE_TYPE, str]), literal)).toMatch(/limit/)
    expect(formOf("lib:es/String#prototype.split", { ...call([REGEXP_VALUE_TYPE]), receiver: num }, literal)).toMatch(/receiver/)
    // The regex form checks its own separator (the row's order selects `String.split` first for a string, so only the
    // form's own rule refuses a string at `String.split:regexp`).
    expect(formById("String.split:regexp").accepts(call([str]), identity)).toMatch(/not a regular expression/)
  })

  it("String.replace:regexp takes a regular expression and a string replacement, never a string pattern; a function replacement is the :fn form (T-P6-73)", () => {
    const call = (args: TsirType[]): FormCall => ({ receiver: lit("ab"), args, result: str })
    const literal = { callbacks: noCallbacks, regexArgument: "fresh" as const }
    expect(formOf("lib:es/String#prototype.replace", call([REGEXP_VALUE_TYPE, str]), literal)).toBe("String.replace:regexp")
    expect(formOf("lib:es/String#prototype.replace", call([REGEXP_VALUE_TYPE, { k: "fn", params: [str], result: str, throws: null }]), literal)).toBe("String.replace:regexp:fn")
    // a replacer parameter no reader reads: neither form; the row's last reason is the :fn form's
    expect(formOf("lib:es/String#prototype.replace", call([REGEXP_VALUE_TYPE, { k: "fn", params: [{ k: "bool" }], result: str, throws: null }]), literal)).toMatch(/parameter 1 is not a `string`/)
    expect(formOf("lib:es/String#prototype.replace", call([str, str]), literal)).toMatch(/not a regular expression/)
    expect(formOf("lib:es/String#prototype.replace", { ...call([REGEXP_VALUE_TYPE, str]), receiver: num }, literal)).toMatch(/receiver/)
  })

  it("the :regexp string forms read only a literal at the call or a const bound to one; replace also needs lastIndex unobservable", () => {
    const replace: FormCall = { receiver: str, args: [REGEXP_VALUE_TYPE, str], result: str }
    const split: FormCall = { receiver: str, args: [REGEXP_VALUE_TYPE], result: { k: "array", elem: str, readonly: false } }
    const from = (regexArgument?: "fresh" | "stateless" | "global") => (regexArgument === undefined ? { callbacks: noCallbacks } : { callbacks: noCallbacks, regexArgument })
    // a parameter, a field, a call result: no source, so neither form (the opaque external); with a string replacement the
    // row's last form (`String.replace:regexp:fn`, T-P6-73) gives the last reason, so the function-replacement call is the
    // one that shows the source rule
    const replaceFn: FormCall = { ...replace, args: [REGEXP_VALUE_TYPE, { k: "fn", params: [str], result: str, throws: null }] }
    expect(formOf("lib:es/String#prototype.replace", replace, from())).toMatch(/not a function value/)
    expect(formOf("lib:es/String#prototype.replace", replaceFn, from())).toMatch(/not a literal at the call/)
    expect(formOf("lib:es/String#prototype.replace", replaceFn)).toMatch(/not a literal at the call/)
    expect(formOf("lib:es/String#prototype.split", split, from())).toMatch(/not a literal at the call/)
    expect(formOf("lib:es/String#prototype.split", split)).toMatch(/not a literal at the call/)
    // a const bound to a `g` literal: split never writes it, replace sets its lastIndex
    expect(formOf("lib:es/String#prototype.split", split, from("global"))).toBe("String.split:regexp")
    expect(formOf("lib:es/String#prototype.replace", replaceFn, from("global"))).toMatch(/lastIndex/)
    for (const source of ["fresh", "stateless"] as const) {
      expect(formOf("lib:es/String#prototype.replace", replace, from(source))).toBe("String.replace:regexp")
      expect(formOf("lib:es/String#prototype.split", split, from(source))).toBe("String.split:regexp")
    }
    // the receiver rule of RegExp#test is not the argument rule
    expect(formOf("lib:es/String#prototype.replace", replaceFn, { callbacks: noCallbacks, regexReceiver: "fresh" })).toMatch(/not a literal at the call/)
    expect(formOf("lib:es/RegExp#prototype.test", { receiver: REGEXP_VALUE_TYPE, args: [str], result: { k: "bool" } }, from("fresh"))).toMatch(/lastIndex/)
  })

  it("RegExp.literal: the literal's two texts, no receiver, the regex value", () => {
    const call: FormCall = { receiver: null, args: [lit("a+"), lit("g")], result: REGEXP_VALUE_TYPE }
    expect(formOf("lib:es/RegExp#constructor", call)).toBe("RegExp.literal")
    expect(formOf("lib:es/RegExp#constructor", { ...call, args: [str, lit("g")] })).toMatch(/literal's text/)
    expect(formOf("lib:es/RegExp#constructor", { ...call, result: str })).toMatch(/modelled regular expression/)
    expect(formOf("lib:es/RegExp#constructor", { ...call, receiver: str })).toMatch(/no receiver/)
    expect(formById("RegExp.literal").args).toEqual({ min: 2, max: 2 })
  })

  it("a RegExp.test libCall writes nothing; the same member as an opaque external keeps the receiver write", () => {
    const span = { file: "m.ts", start: 0, end: 1, line: 1, column: 1 }
    const receiver: TsirExpr = { k: "var", ref: "l:re", type: REGEXP_VALUE_TYPE, span }
    const arg: TsirExpr = { k: "var", ref: "l:s", type: str, span }
    const lib: TsirExpr = { k: "libCall", model: "lib:es/RegExp#prototype.test", form: "RegExp.test", receiver, args: [arg], type: { k: "bool" }, span }
    const ext: TsirExpr = { k: "extCall", ext: "x:es/RegExp#prototype.test", receiver, args: [arg], type: { k: "bool" }, span }
    expect(builtinCallOf(lib)?.row.facts.writes).toBeNull()
    expect(builtinCallOf(lib)?.written).toBeUndefined()
    expect(builtinCallOf(ext)?.row.facts.writes).toMatchObject({ operand: "receiver" })
    expect(builtinCallOf(ext)?.written).toBe(receiver)
    expect(builtinCallOf({ ...lib, form: null } as TsirExpr)?.row.facts.writes).toMatchObject({ operand: "receiver" })
  })

  it("a String member given a regular expression writes its lastIndex (args[0]), except the String.replace:regexp libCall", () => {
    const span = { file: "m.ts", start: 0, end: 1, line: 1, column: 1 }
    const s: TsirExpr = { k: "var", ref: "l:s", type: str, span }
    const re: TsirExpr = { k: "var", ref: "l:re", type: REGEXP_VALUE_TYPE, span }
    const text: TsirExpr = { k: "var", ref: "l:t", type: str, span }
    const ext = (member: string, args: TsirExpr[]): TsirExpr => ({ k: "extCall", ext: `x:es/String#prototype.${member}`, receiver: s, args, type: str, span })
    for (const member of ["replace", "replaceAll", "match", "search"]) {
      expect(builtinCallOf(ext(member, [re, text]))?.row.facts.writes, member).toMatchObject({ operand: "arg0", returnsOperand: false })
      expect(builtinCallOf(ext(member, [re, text]))?.written, member).toBe(re)
      // a string pattern is not written
      expect(builtinCallOf(ext(member, [text, text]))?.row.facts.writes, member).toBeNull()
    }
    // split builds a new splitter, matchAll a clone: neither writes its argument
    expect(builtinCallOf(ext("split", [re]))?.row.facts.writes).toBeNull()
    expect(builtinCallOf(ext("matchAll", [re]))?.row.facts.writes).toBeNull()
    // the modelled replace is selected only where the write is unobservable
    const lib: TsirExpr = { k: "libCall", model: "lib:es/String#prototype.replace", form: "String.replace:regexp", receiver: s, args: [re, text], type: str, span }
    expect(builtinCallOf(lib)?.row.facts.writes).toBeNull()
    expect(builtinCallOf(lib)?.written).toBeUndefined()
  })
})

describe("matchAll and the function replacements (T-P6-73)", () => {
  const identity: TypeResolver = { resolve: (t) => t }
  const str: TsirType = { k: "str" }
  const num: TsirType = { k: "num" }
  const noCallbacks = new Map()
  const fresh = { callbacks: noCallbacks, regexArgument: "fresh" as const }
  const literal = (flags: string): TsirExpr =>
    ({ k: "libCall", model: "lib:es/RegExp#constructor", form: "RegExp.literal", receiver: null, args: [{ k: "lit", value: "a", type: { k: "lit", value: "a" } }, { k: "lit", value: flags, type: { k: "lit", value: flags } }], type: REGEXP_VALUE_TYPE }) as unknown as TsirExpr
  const reference = { k: "ref", name: "re", type: REGEXP_VALUE_TYPE } as unknown as TsirExpr
  const formOf = (id: string, call: FormCall, facts?: Parameters<typeof selectForm>[3]) => {
    const selected = selectForm(builtinRow(builtinRef(id)!), call, identity, facts)
    return selected.k === "form" ? selected.form.id : selected.reason
  }
  const replacer = (params: TsirType[], result: TsirType = str, rest = false): TsirType => ({ k: "fn", params, result, throws: null, ...(rest ? { rest: true as const } : {}) })

  it("String.matchAll:regexp: a string receiver, a literal with g at the call, a result consumed as the list of match arrays", () => {
    const call = (over: Partial<FormCall> = {}): FormCall => ({ receiver: str, args: [REGEXP_VALUE_TYPE], result: REGEXP_MATCH_LIST_TYPE, argExprs: [literal("g")], ...over })
    expect(formOf("lib:es/String#prototype.matchAll", call(), fresh)).toBe("String.matchAll:regexp")
    expect(formOf("lib:es/String#prototype.matchAll", call({ argExprs: [literal("gu")] }), fresh)).toBe("String.matchAll:regexp")
    expect(formOf("lib:es/String#prototype.matchAll", call({ receiver: num }), fresh)).toMatch(/receiver is not a string/)
    expect(formOf("lib:es/String#prototype.matchAll", call({ args: [str] }), fresh)).toMatch(/not a regular expression/)
    expect(formOf("lib:es/String#prototype.matchAll", call({ argExprs: [literal("u")] }), fresh)).toMatch(/not a literal with the `g` flag/)
    expect(formOf("lib:es/String#prototype.matchAll", call({ argExprs: [reference] }), fresh)).toMatch(/not a literal with the `g` flag/)
    const { argExprs: _absent, ...withoutExprs } = call()
    expect(formOf("lib:es/String#prototype.matchAll", withoutExprs, fresh)).toMatch(/not a literal with the `g` flag/)
    // the iterator's own type (any type but the list) is no form's
    expect(formOf("lib:es/String#prototype.matchAll", call({ result: { k: "array", elem: str, readonly: false } }), fresh)).toMatch(/not consumed at once/)
    expect(formOf("lib:es/String#prototype.matchAll", call({ result: REGEXP_MATCH_ARRAY_TYPE }), fresh)).toMatch(/not consumed at once/)
    // matchAll writes no argument (it matches on a clone): no form, no write either way
    const node = { k: "libCall", model: "lib:es/String#prototype.matchAll", form: "String.matchAll:regexp", receiver: { k: "ref", name: "s", type: str }, args: [literal("g")], type: REGEXP_MATCH_LIST_TYPE } as unknown as TsirExpr
    expect(builtinCallOf(node)?.written).toBeUndefined()
    expect(builtinCallOf({ ...node, form: null } as unknown as TsirExpr)?.written).toBeUndefined()
  })

  it("String.replace:regexp:fn: a replacer of string, string | undefined and number parameters returning a string", () => {
    const call = (fn: TsirType, over: Partial<FormCall> = {}): FormCall => ({ receiver: str, args: [REGEXP_VALUE_TYPE, fn], result: str, argExprs: [literal(""), reference], ...over })
    const optional: TsirType = { k: "option", some: str, none: "undef" }
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str, optional, num, str])), fresh)).toBe("String.replace:regexp:fn")
    expect(formOf("lib:es/String#prototype.replace", call(replacer([])), fresh)).toBe("String.replace:regexp:fn")
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str], { k: "lit", value: "x" })), fresh)).toBe("String.replace:regexp:fn")
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str]), { receiver: num }), fresh)).toMatch(/receiver is not a string/)
    expect(formById("String.replace:regexp:fn").accepts(call(replacer([str]), { args: [str, replacer([str])] }), identity)).toMatch(/pattern that is not a regular expression/)
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str, { k: "bool" }])), fresh)).toMatch(/parameter 2 is not a `string`/)
    expect(formOf("lib:es/String#prototype.replace", call(replacer([{ k: "array", elem: str, readonly: false }], str, true)), fresh)).toMatch(/rest parameter/)
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str], num)), fresh)).toMatch(/does not return a string/)
    // a string replacement is String.replace:regexp; a function one under a g constant is shared lastIndex state
    expect(formById("String.replace:regexp:fn").accepts(call(str), identity)).toMatch(/not a function value/)
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str])), { callbacks: noCallbacks, regexArgument: "global" })).toMatch(/lastIndex/)
    expect(formOf("lib:es/String#prototype.replace", call(replacer([str])), { callbacks: noCallbacks, regexArgument: "stateless" })).toBe("String.replace:regexp:fn")
    // the call writes nothing (LASTINDEX_FREE_FORMS); the same call no form accepts keeps the write on the pattern
    const node = { k: "libCall", model: "lib:es/String#prototype.replace", form: "String.replace:regexp:fn", receiver: { k: "ref", name: "s", type: str }, args: [literal("g"), reference], type: str } as unknown as TsirExpr
    expect(builtinCallOf(node)?.written).toBeUndefined()
    expect(builtinCallOf({ ...node, form: null } as unknown as TsirExpr)?.written).toBeDefined()
  })

  it("String.replaceAll:regexp:fn: the replacer rule and a literal with g at the call", () => {
    const call = (flags: string, fn: TsirType = replacer([str])): FormCall => ({ receiver: str, args: [REGEXP_VALUE_TYPE, fn], result: str, argExprs: [literal(flags), reference] })
    expect(formOf("lib:es/String#prototype.replaceAll", call("g"), fresh)).toBe("String.replaceAll:regexp:fn")
    expect(formOf("lib:es/String#prototype.replaceAll", call(""), fresh)).toMatch(/not a literal with the `g` flag/)
    expect(formOf("lib:es/String#prototype.replaceAll", call("g", replacer([{ k: "bool" }])), fresh)).toMatch(/parameter 1 is not a `string`/)
    const node = { k: "libCall", model: "lib:es/String#prototype.replaceAll", form: "String.replaceAll:regexp:fn", receiver: { k: "ref", name: "s", type: str }, args: [literal("g"), reference], type: str } as unknown as TsirExpr
    expect(builtinCallOf(node)?.written).toBeUndefined()
  })

  it("replacerParamKind reads string, string | undefined and number, aliases followed", () => {
    const alias = { k: "ref", decl: "t:a#S", args: [] } as unknown as TsirType
    const types: TypeResolver = { resolve: (t) => (t === alias ? str : t) }
    expect(replacerParamKind(str, types)).toBe("str")
    expect(replacerParamKind(alias, types)).toBe("str")
    expect(replacerParamKind(num, types)).toBe("num")
    expect(replacerParamKind({ k: "option", some: alias, none: "undef" }, types)).toBe("opt")
    expect(replacerParamKind({ k: "option", some: str, none: "null" }, types)).toBeUndefined()
    expect(replacerParamKind({ k: "option", some: num, none: "undef" }, types)).toBeUndefined()
    expect(replacerParamKind({ k: "bool" }, types)).toBeUndefined()
  })
})
