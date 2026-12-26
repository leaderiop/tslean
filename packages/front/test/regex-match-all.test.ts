import { describe, expect, it } from "vitest"
import { REGEXP_MATCH_ARRAY_TYPE, REGEXP_MATCH_LIST_TYPE, builtinCallOf, replacerParamKind } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-73: `String#matchAll` lowers to `String.matchAll:regexp` (the list of every match array) only where its iterator is
 * consumed at once (`for…of`, a spread in an array literal) and for a literal with `g` at the call; any other use keeps
 * the iterator type, which no form accepts. A function replacement of `replace` / `replaceAll` lowers to the `:fn` forms
 * when each replacer parameter is a `string`, a `string | undefined` or a `number`, under the regular-expression rules of
 * the string-replacement forms. The Lean meaning and the Node agreement are
 * `packages/translate/test/regex-match-all.test.ts`. */

const DIR = "packages/front/test/fixtures/regex-match-all"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

// Extracted inside the first test that reads it, never while the file is collected (memo-in-tests.test.ts).
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  const messages = new Map<string, string>()
  for (const o of outcomes) {
    if (!o.decl.startsWith(`v:${INPUT}#`)) continue
    const span = o.span
    const name = o.decl.slice(o.decl.indexOf("#") + 1)
    codes.set(name, o.codes)
    messages.set(name, program.diagnostics.filter((d) => span !== undefined && d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message).join("\n"))
  }
  return { codes, messages, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

function calls(value: unknown, out: TsirExpr[] = []): TsirExpr[] {
  if (Array.isArray(value)) for (const v of value) calls(v, out)
  else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>
    if (o.k === "libCall" || o.k === "extCall") out.push(o as unknown as TsirExpr)
    for (const v of Object.values(o)) calls(v, out)
  }
  return out
}

async function callsOf(name: string): Promise<TsirExpr[]> {
  const { input } = await extracted()
  const fn = input.functions.find((f) => f.name === name)
  expect(fn, name).toBeDefined()
  return calls(fn!.body)
}

const formsOf = async (name: string): Promise<string[]> => (await callsOf(name)).map((c) => (c.k === "libCall" ? (c.form ?? "opaque") : "extCall"))

describe("String#matchAll consumed at once and a function replacement (T-P6-73)", () => {
  it("matchAll in a for…of head (through parentheses) or an array spread is the list of every match array, writing nothing", async () => {
    const { codes } = await extracted()
    for (const name of ["loopAll", "loopParens", "spreadAll"]) {
      expect(codes.get(name), name).toEqual([])
      expect(await formsOf(name), name).toEqual(["String.matchAll:regexp", "RegExp.literal"])
      const call = (await callsOf(name))[0]!
      expect((call as { type: TsirType }).type, name).toEqual(REGEXP_MATCH_LIST_TYPE)
      expect(builtinCallOf(call)?.written, name).toBeUndefined()
    }
    expect(REGEXP_MATCH_LIST_TYPE).toEqual({ k: "array", elem: REGEXP_MATCH_ARRAY_TYPE, readonly: false })
    // a for…of over another String member keeps its own type and form
    expect(codes.get("splitLoop")).toEqual([])
    expect(await formsOf("splitLoop")).toEqual(["String.split"])
    expect(((await callsOf("splitLoop"))[0] as { type: TsirType }).type).toEqual({ k: "array", elem: { k: "str" }, readonly: false })
  })

  it("every other use of matchAll keeps the iterator, which no form accepts", async () => {
    const { codes, messages } = await extracted()
    // the iterator as a value, inside a loop body, without g, a g constant (shared lastIndex state): the iterator's own type
    for (const name of ["iteratorValue", "loopBody", "noGlobal", "constGlobal"]) {
      expect(codes.get(name), name).toEqual(["TSL-E102"])
      expect(messages.get(name), name).toContain("the member keyed by the symbol `iterator`")
    }
    // Array.from has no form: its argument is the iterator, which cannot be related to its Iterable parameter
    expect(codes.get("arrayFrom")).toEqual(["TSL-E305"])
    expect(messages.get("arrayFrom")).toContain("`Iterable<RegExpExecArray>`")
    // a spread into a rest parameter is no array literal: the iterator, not a list
    expect(codes.get("restSpread")).toEqual(["TSL-E214"])
    expect(messages.get("restSpread")).toContain("a spread argument of count that is not an array")
  })

  it("a function replacement with string, string | undefined and number parameters is the :fn form, writing nothing", async () => {
    const { codes } = await extracted()
    const expected: Readonly<Record<string, readonly string[]>> = {
      fnMatch: ["String.replace:regexp:fn", "RegExp.literal"],
      fnAll: ["String.replace:regexp:fn"],
      fnNone: ["String.replaceAll:regexp:fn", "RegExp.literal"],
      fnNamed: ["String.replace:regexp:fn", "RegExp.literal"],
      fnNumberAt: ["String.replace:regexp:fn", "RegExp.literal"],
      fnStringResult: ["String.replace:regexp:fn", "RegExp.literal"],
      // a string-literal union result is carried as a string (`conversionKind`)
      fnUnionResult: ["String.replace:regexp:fn", "RegExp.literal"],
    }
    for (const [name, forms] of Object.entries(expected)) {
      expect(codes.get(name), name).toEqual([])
      expect(await formsOf(name), name).toEqual(forms)
      expect(builtinCallOf((await callsOf(name))[0]!)?.written, name).toBeUndefined()
    }
    const replacer = ((await callsOf("fnAll"))[0] as { args: readonly TsirExpr[] }).args[1]!.type
    const resolver = { resolve: (t: TsirType) => t }
    expect(replacer.k === "fn" ? replacer.params.map((p) => replacerParamKind(p, resolver)) : undefined).toEqual(["str", "opt", "opt", "num", "str"])
  })

  it("a replacer the forms do not read, or a regular expression they do not take, stays the opaque external with its write", async () => {
    const { codes, messages } = await extracted()
    // a boolean parameter, a rest parameter of texts: no reader, and the captures are of no known type (T-P6-301)
    for (const name of ["fnBoolParam", "fnRest"]) {
      expect(codes.get(name), name).toEqual(["TSL-E214"])
      expect(messages.get(name), name).toContain("`String#replace`: the search is not a text, so nothing says what the function is called with after the match")
    }
    // a g constant is shared lastIndex state; replaceAll without g throws a TypeError; replaceAll on a g constant
    expect(codes.get("fnConstGlobal")).toEqual(["TSL-E313"])
    expect(messages.get("fnConstGlobal")).toContain("`String#replace` mutates its first argument, the module constant `ABG`")
    expect(codes.get("fnReplaceAllNoGlobal")).toEqual(["TSL-E313"])
    expect(codes.get("fnReplaceAllConst")).toEqual(["TSL-E313"])
    expect(messages.get("fnReplaceAllConst")).toContain("`String#replaceAll` mutates its first argument, the module constant `ABG`")
  })

  it("replacerParamKind: string, string | undefined (aliases followed) and number; nothing else", () => {
    const alias: TsirType = { k: "ref", decl: "t:x#S", args: [] } as unknown as TsirType
    const resolver = { resolve: (t: TsirType) => (t === alias ? { k: "str" } as TsirType : t) }
    expect(replacerParamKind({ k: "str" }, resolver)).toBe("str")
    expect(replacerParamKind(alias, resolver)).toBe("str")
    expect(replacerParamKind({ k: "num" }, resolver)).toBe("num")
    expect(replacerParamKind({ k: "option", some: { k: "str" }, none: "undef" }, resolver)).toBe("opt")
    expect(replacerParamKind({ k: "option", some: alias, none: "undef" }, resolver)).toBe("opt")
    expect(replacerParamKind({ k: "option", some: { k: "str" }, none: "null" }, resolver)).toBeUndefined()
    expect(replacerParamKind({ k: "option", some: { k: "num" }, none: "undef" }, resolver)).toBeUndefined()
    expect(replacerParamKind({ k: "bool" }, resolver)).toBeUndefined()
    expect(replacerParamKind({ k: "lit", value: "a" } as TsirType, resolver)).toBeUndefined()
  })
})
