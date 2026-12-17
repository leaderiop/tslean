import { describe, expect, it } from "vitest"
import { REGEXP_LITERAL_MODEL, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-07: a regular-expression literal lowers to the call form `RegExp.literal` (EL-COMP-012 §6.1) where the front
 * refused TSL-E208; `RegExp#test` is the form `RegExp.test` only on a receiver whose `lastIndex` is unobservable,
 * `String#replace` / `String#split` with a regular expression the `:regexp` forms; what the engine does not carry is
 * TSL-E247. The Lean meaning and the Node agreement are `packages/translate/test/regex-literal.test.ts`. */

const DIR = "packages/front/test/fixtures/regex-literal"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

// Extracted inside the first test that reads it, never while the file is collected (memo-in-tests.test.ts).
const extractedProgram = memoInTests(() => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractedProgram()
  const codes = new Map<string, readonly string[]>()
  const messages = new Map<string, string>()
  for (const o of outcomes) {
    if (!o.decl.startsWith(`v:${DIR}/`)) continue
    const name = o.decl.slice(o.decl.indexOf("#") + 1)
    codes.set(name, o.status === "extracted" || o.status === "typeOnly" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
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

async function formsOf(name: string): Promise<string[]> {
  const { input } = await extracted()
  const fn = input.functions.find((f) => f.name === name)
  expect(fn, name).toBeDefined()
  return calls(fn!.body).map((c) => (c.k === "libCall" ? c.form ?? "?" : "extCall"))
}

describe("regular-expression literals (T-P6-07)", () => {
  it("a literal is the RegExp.literal call of the constructor row, its pattern and flags as written, its value the regex type", async () => {
    const { input, codes } = await extracted()
    expect(codes.get("plain")).toEqual([])
    expect(codes.get("flagged")).toEqual([])
    const flagged = input.constants.find((v) => v.name === "flagged")!
    expect(flagged.type).toEqual(REGEXP_VALUE_TYPE)
    const init = flagged.value as Extract<TsirExpr, { k: "libCall" }>
    expect(init.k).toBe("libCall")
    expect(init.model).toBe(REGEXP_LITERAL_MODEL)
    expect(init.form).toBe("RegExp.literal")
    expect(init.receiver).toBeNull()
    expect(init.args.map((a) => (a.k === "lit" ? a.value : a.k))).toEqual(["^x.$", "gims"])
    expect(init.type).toEqual(REGEXP_VALUE_TYPE)
  })

  it("the TypeScript type RegExp is the regex value type; a user type of another name is not", async () => {
    const { input, codes } = await extracted()
    const through = input.functions.find((f) => f.name === "passesThrough")!
    expect(through.params[0]!.type).toEqual(REGEXP_VALUE_TYPE)
    expect(through.result).toEqual(REGEXP_VALUE_TYPE)
    expect(codes.get("userType")).toEqual([])
    const { program } = await extractedProgram()
    const user = program.modules.find((m) => m.path === `${DIR}/user-regexp.ts`)!.functions.find((f) => f.name === "userSource")!
    expect(user.params[0]!.type.k).toBe("ref")
    expect(user.params[0]!.type).not.toEqual(REGEXP_VALUE_TYPE)
    // A generic user interface and a user class of that name reach the type mapper by their reference name: the
    // declaration's origin, not the name, decides.
    for (const [file, name] of [["user-regexp-generic.ts", "userGenericValue"], ["user-regexp-class.ts", "userClassCount"]] as const) {
      expect(codes.get(name), name).toEqual([])
      const fn = program.modules.find((m) => m.path === `${DIR}/${file}`)!.functions.find((f) => f.name === name)!
      expect(fn.params[0]!.type.k, name).toBe("ref")
    }
  })

  it("the value is read only by its call forms: a member read is TSL-E214, a member write TSL-E314", async () => {
    const { codes, messages } = await extracted()
    expect(codes.get("sourceRead")).toEqual(["TSL-E214"])
    expect(messages.get("sourceRead")).toContain("a member read (`.source`) of a regular expression")
    expect(codes.get("flagsElementRead")).toEqual(["TSL-E214"])
    expect(codes.get("lastIndexWrite")).toEqual(["TSL-E314"])
  })

  it("RegExp#test on a fresh literal or a const literal without g is the RegExp.test form", async () => {
    expect(await formsOf("freshTest")).toEqual(["RegExp.test", "RegExp.literal"])
    expect(await formsOf("freshGlobalTest")).toEqual(["RegExp.test", "RegExp.literal"])
    expect(await formsOf("constTest")).toEqual(["RegExp.test"])
    expect(await formsOf("parenthesizedConstTest")).toEqual(["RegExp.test"])
    expect(await formsOf("importedTest")).toEqual(["RegExp.test"])
    expect(await formsOf("localConstTest")).toEqual(["RegExp.literal", "RegExp.test", "RegExp.test"])
  })

  it("replace and split with a regular expression are the :regexp forms; a string separator keeps String.split", async () => {
    expect(await formsOf("replaceAll")).toEqual(["String.replace:regexp", "RegExp.literal"])
    expect(await formsOf("splitOnSpaces")).toEqual(["String.split:regexp", "RegExp.literal"])
    expect(await formsOf("stringSplitStays")).toEqual(["String.split"])
    expect(await formsOf("replaceStatelessConst")).toEqual(["String.replace:regexp"])
    expect(await formsOf("splitGlobalConst")).toEqual(["String.split:regexp"])
  })

  it("a pattern that is not a literal at the call or a const bound to one keeps replace and split off the :regexp forms", async () => {
    const { codes, messages } = await extracted()
    // a parameter may be sticky, `v`, a subclass overriding [Symbol.replace]/[Symbol.split] or carry an own `exec`: the
    // opaque external. The lib's `[Symbol.replace]`/`[Symbol.split]` protocol member is no record field (T-P6-44 review F1,
    // `symbolKeyOf`), so no record flow (TSL-E305) is found there: `replace` keeps the catalogue's write of its first
    // argument (TSL-E313), and `split`, which writes none, is the opaque external call
    // `replace` with a `g` const writes its `lastIndex`: not the modelled form either
    for (const name of ["replaceParam", "replaceGlobalConst"]) expect(codes.get(name), name).toEqual(["TSL-E313"])
    expect(messages.get("replaceParam")).toContain("`String#replace` mutates its first argument, the parameter `re`")
    expect(messages.get("replaceGlobalConst")).toContain("`String#replace` mutates its first argument, the module constant `GLOBAL`")
    expect(codes.get("splitParam")).toEqual([])
    expect(await formsOf("splitParam")).toEqual(["extCall"])
  })

  it("a call-result, member, conditional or as source is of unknown provenance: never RegExp.test or a :regexp form", async () => {
    const { codes, messages } = await extracted()
    expect(codes.get("makeRegex")).toEqual([])
    // a call result or a member may be a `g`/`y` value whose lastIndex is observed: the receiver write, TSL-E313
    expect(codes.get("callResultTest")).toEqual(["TSL-E313"])
    expect(messages.get("callResultTest")).toContain("`RegExp#test` mutates its receiver, the result of a call")
    expect(codes.get("memberTest")).toEqual(["TSL-E313"])
    expect(messages.get("memberTest")).toContain("`RegExp#test` mutates its receiver, the field `re` of the parameter `o`")
    // a conditional, a member or an `as` pattern: the opaque external, which keeps the catalogue's write of `replace`'s
    // first argument (the protocol member is no record field, T-P6-44 review F1)
    for (const name of ["replaceConditional", "replaceAs"]) {
      expect(codes.get(name), name).toEqual(["TSL-E313"])
      expect(messages.get(name), name).toContain("`String#replace` mutates its first argument")
    }
    expect(codes.get("splitMember")).toEqual([])
    expect(await formsOf("splitMember")).toEqual(["extCall"])
  })

  it("a receiver whose lastIndex may be observed keeps the receiver write: TSL-E313", async () => {
    const { codes, messages } = await extracted()
    for (const name of ["globalConstTest", "importedGlobalTest", "parameterTest", "letTest", "aliasTest"]) expect(codes.get(name), name).toContain("TSL-E313")
    expect(messages.get("parameterTest")).toContain("`RegExp#test` mutates its receiver, the parameter `re`")
  })

  it("what the engine does not carry is TSL-E247, naming the construct and its offset", async () => {
    const { codes, messages } = await extracted()
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["lookbehind", "a lookbehind assertion, at offset 1 of `/(?<=a)b/`"],
      ["sticky", "`/a/y`"],
      ["namedGroup", "`/(?<x>a)/`"],
      ["caselessBackref", "a back-reference under the `i` flag, at offset 4 of `/(a)\\1/i`"],
      ["unicodeCaseless", "`/k/iu`"],
      ["unicodeNotWordBoundary", "can match between the two halves of a surrogate pair, a position V8 tries and the model does not), at offset 1 of `/\\B/u`"],
    ]
    for (const [name, text] of cases) {
      expect(codes.get(name), name).toEqual(["TSL-E247"])
      expect(messages.get(name), name).toContain(text)
    }
    expect(JSON.stringify([...codes.values()])).not.toContain("TSL-E208")
  })
})
