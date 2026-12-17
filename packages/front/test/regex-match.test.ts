import { describe, expect, it } from "vitest"
import { REGEXP_MATCH_ARRAY_TYPE, builtinCallOf } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-44: `RegExp#exec`, `String#match` (with and without `g`), `String#search` and `String#replaceAll` with a regular
 * expression lower to the call forms of the modelled engine (EL-COMP-012 §6.1) under the receiver and argument rules of
 * T-P6-07 (`LASTINDEX_FREE_FORMS`); the lib's `RegExpMatchArray` / `RegExpExecArray` map to `(string | undefined)[]`
 * (`REGEXP_MATCH_ARRAY_TYPE`), whose own properties are refused; and the module-state scan reads `RegExp#test` / `exec`
 * on a `const` literal without `g` as the non-writing call the lowering selects. The Lean meaning and the Node agreement
 * are `packages/translate/test/regex-match.test.ts`. */

const DIR = "packages/front/test/fixtures/regex-match"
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
    if (!o.decl.startsWith(`v:${DIR}/`)) continue
    const name = o.decl.slice(o.decl.indexOf("#") + 1)
    codes.set(name, o.codes)
    const span = o.span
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

const MATCH_RESULT = { k: "option", some: REGEXP_MATCH_ARRAY_TYPE, none: "null" }

describe("regular-expression match results (T-P6-44)", () => {
  it("exec, match, search and replaceAll with a literal or a const without g are the engine's forms, writing nothing", async () => {
    const { codes } = await extracted()
    for (const name of ["year", "firstExec", "where", "all", "everyMatch"]) expect(codes.get(name), name).toEqual([])
    expect(await formsOf("year")).toEqual(["String.match:regexp"])
    expect(await formsOf("firstExec")).toEqual(["RegExp.exec"])
    expect(await formsOf("where")).toEqual(["String.search:regexp", "RegExp.literal"])
    expect(await formsOf("all")).toEqual(["String.replaceAll:regexp", "RegExp.literal"])
    expect(await formsOf("everyMatch")).toEqual(["String.match:regexp", "RegExp.literal"])
    for (const name of ["year", "firstExec", "where", "all", "everyMatch"]) {
      const call = (await callsOf(name))[0]!
      // LASTINDEX_FREE_FORMS: the call writes no operand (the regular expression's `lastIndex` write is unobservable).
      expect(builtinCallOf(call)?.written, name).toBeUndefined()
    }
    expect(((await callsOf("year"))[0] as { type: unknown }).type).toEqual(MATCH_RESULT)
    expect(((await callsOf("firstExec"))[0] as { type: unknown }).type).toEqual(MATCH_RESULT)
  })

  it("RegExpMatchArray and RegExpExecArray are (string | undefined)[] wherever they appear", async () => {
    const { input, codes } = await extracted()
    expect(codes.get("lengthOf")).toEqual([])
    expect(codes.get("captureOf")).toEqual([])
    expect(input.functions.find((f) => f.name === "lengthOf")!.params[0]!.type).toEqual(REGEXP_MATCH_ARRAY_TYPE)
    expect(input.functions.find((f) => f.name === "captureOf")!.params[0]!.type).toEqual(REGEXP_MATCH_ARRAY_TYPE)
  })

  it("a program type named RegExpMatchArray is the program's, not the lib's match array", async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
    const user = program.modules.find((m) => m.path === `${DIR}/user-match.ts`)!
    const userMatch = user.functions.find((f) => f.name === "userMatch")!
    expect(userMatch.params[0]!.type.k).toBe("ref")
    expect(user.functions.find((f) => f.name === "userExec")!.params[0]!.type.k).toBe("ref")
  })

  it("a read of a match array's own property (index, input, groups) is refused TSL-E214, located", async () => {
    const { codes, messages } = await extracted()
    for (const [name, property] of [["idx", "index"], ["input", "input"], ["groups", "groups"]] as const) {
      expect(codes.get(name), name).toEqual(["TSL-E214"])
      expect(messages.get(name), name).toContain(`a read of \`.${property}\` of a match array`)
    }
  })

  it("a call the forms do not model stays the opaque external with its write", async () => {
    const { codes, messages } = await extracted()
    // a `g` constant is shared `lastIndex` state; a literal without `g` throws a TypeError in `replaceAll`
    expect(codes.get("replaceAllConst")).toEqual(["TSL-E313"])
    expect(messages.get("replaceAllConst")).toContain("`String#replaceAll` mutates its first argument, the module constant `GLOBAL_REPLACED`")
    expect(codes.get("replaceAllNoG")).toEqual(["TSL-E313"])
    // a parameter may be sticky, a subclass or carry its own `exec`
    expect(codes.get("execParam")).toEqual(["TSL-E313"])
    expect(messages.get("execParam")).toContain("`RegExp#exec` mutates its receiver, the parameter `re`")
    // a `g` constant: `exec` writes its `lastIndex` (RegExp.test's receiver rule)
    expect(codes.get("execGlobalConst")).toEqual(["TSL-E313"])
    expect(messages.get("execGlobalConst")).toContain("`RegExp#exec` mutates its receiver, the module constant `GLOBAL_EXECUTED`")
    // a parameter given to `search`: no `:regexp` form, the lib's protocol record (TSL-E305)
    expect(codes.get("searchParam")).toEqual(["TSL-E305"])
    expect(messages.get("searchParam")).toContain("es/String#prototype.search")
    // a string argument is no regular expression: no form, the opaque external
    expect(codes.get("matchString")).toEqual([])
    expect(await formsOf("matchString")).toEqual(["extCall"])
  })

  it("the module-state scan: test / exec on a const literal without g write nothing; on a g constant they write lastIndex", async () => {
    const { codes, messages } = await extracted()
    for (const name of ["refusedTest", "refusedExec", "refusedGlobal"]) expect(codes.get(name), name).toEqual(["TSL-E206"])
    expect(codes.get("TESTED")).toEqual([])
    expect(codes.get("EXECUTED")).toEqual([])
    expect(codes.get("ISO")).toEqual([])
    expect(codes.get("GLOBAL_TESTED")).toEqual(["TSL-E244"])
    expect(messages.get("GLOBAL_TESTED")).toContain("the function refusedGlobal, which is not extracted")
    // `test` taken as a value, not called here: the write stays counted
    expect(codes.get("refusedDetached")).toEqual(["TSL-E214"])
    expect(codes.get("DETACHED")).toEqual(["TSL-E244"])
    expect(messages.get("DETACHED")).toContain("the function refusedDetached, which is not extracted")
  })
})
