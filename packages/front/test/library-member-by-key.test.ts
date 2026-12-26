import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-235: a member of a value of the library (a list, a tuple, a string, a `Set`, a `Map`) read by a string key is the read of the
 * same member with a dot, and a key that is the text of a number is the read at that number. The value of each admitted read,
 * against Node: `packages/translate/test/library-member-by-key.test.ts`, whose fixture holds the pairs. */

const ADMITTED = "packages/translate/test/fixtures/library-member-by-key"
const REFUSED = "packages/front/test/fixtures/library-member-by-key"
const UNCHECKED = `${REFUSED}/unchecked`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const admitted = memoInTests(() => extractCached(`${ADMITTED}/tsconfig.json`, ROOT))
const refused = memoInTests(() => extractCached(`${REFUSED}/tsconfig.json`, ROOT))
const unchecked = memoInTests(() => extractCached(`${UNCHECKED}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof admitted>>

const functionsOf = (e: Extraction, dir: string): readonly TsirFunction[] => e.program.modules.find((m) => m.path === `${dir}/input.ts`)!.functions
const outcomes = (e: Extraction): ReadonlyMap<string, string> =>
  new Map(e.outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

/** The body of a function, without the places it was written at. */
const meaning = (f: TsirFunction): unknown => JSON.parse(JSON.stringify(f.body, (key, value: unknown) => (key === "span" ? undefined : value)))

/** The located refusals of each function, without the function's own name. */
function refusals(e: Extraction, name: string): readonly string[] {
  const decl = e.outcomes.find((o) => o.decl.endsWith(`#${name}`))!
  const all = (e.program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  return all.filter((d) => d.span.line === decl.span!.line).map((d) => `${d.code} ${d.message}`)
}

/** Each spelling of a form with the form's own: `listKey`, `listConst`, … with `listDot`, and `elementKey` with `elementAt`. */
function pairs(names: readonly string[]): readonly (readonly [form: string, spelling: string])[] {
  return names.filter((name) => /(?:Dot|At)$/.test(name)).flatMap((form) => {
    const stem = form.replace(/(?:Dot|At)$/, "")
    return names.filter((name) => name !== form && new RegExp(`^${stem}(?:Key|Const|Local|Template|Parens)$`).test(name)).map((name) => [form, name] as const)
  })
}

describe("a member of a library value read by a string key (T-P6-235)", () => {
  it("every declaration of the fixture is admitted", async () => {
    expect([...outcomes(await admitted())].filter(([, status]) => status !== "extracted")).toEqual([])
  })

  it("each spelling lowers to the read with a dot, or at the number", async () => {
    const functions = new Map(functionsOf(await admitted(), ADMITTED).map((f) => [f.name, f]))
    const compared = pairs([...functions.keys()])
    // Every function is one of a pair.
    expect(new Set(compared.flat())).toEqual(new Set(functions.keys()))
    // `x[-1]` is a negation, and its text one number.
    for (const [form, spelling] of compared.filter(([form]) => form !== "beforeAt")) expect(meaning(functions.get(spelling)!), spelling).toEqual(meaning(functions.get(form)!))
  })

  it("the text of a negative number is that number", async () => {
    const before = functionsOf(await admitted(), ADMITTED).find((f) => f.name === "beforeKey")!.body[0]!
    expect(((before as { readonly value: TsirExpr }).value as Extract<TsirExpr, { readonly k: "index" }>).index).toMatchObject({ k: "lit", value: -1, type: { k: "lit", value: -1 } })
  })
})

describe("what neither spelling admits (T-P6-235)", () => {
  it.each([
    ["method", "read as a value: a built-in method"],
    ["added", "`.isEmpty` read of a member added to a type"],
    ["textAdded", "`.added` read of a member added to a type"],
    ["setAdded", "`.extra` read of a member added to a type"],
    ["setMethod", "read as a value: a built-in method"],
    ["mapMethod", "read as a value: a built-in method"],
    ["date", "read as a value: a built-in method"],
    ["number", "read as a value: a built-in method"],
    ["match", "a read of `.index` of a match array"],
    ["pattern", "a member read (`.source`) of a regular expression"],
    ["either", "`?.length` read on an optional union of primitive members"],
  ])("%s: one refusal, with one reason", async (form, reason) => {
    const e = await refused()
    const [dot, key] = [refusals(e, `${form}Dot`), refusals(e, `${form}Key`)]
    expect(outcomes(e).get(`${form}Key`)).toBe("refused TSL-E214")
    expect(dot).toHaveLength(1)
    expect(dot[0]).toContain(reason)
    expect(key).toEqual(dot)
  })

  it.each([
    ["typedKey", "a name that is not a `const`"],
    ["typedIndex", "a name that is not a `const`"],
    ["typedIndexes", "a name that is not a `const`"],
    ["typedText", "a name that is not a `const`"],
    ["typedSet", "a name that is not a `const`"],
    ["typedMap", "read as a property of an ES `Map`"],
    ["typedTuple", "a name that is not a `const`"],
    ["typedEither", "a name that is not a `const`"],
    ["mixedKey", "a name that is not a `const`"],
    ["letKey", "a variable that is not a `const`"],
    ["claimedKey", 'whose value "size" is not its checker type\'s literal "length"'],
    ["claimedIndex", 'whose value "0" is not its checker type\'s literal "1"'],
    ["claimedGlobal", 'whose value "PI" is not its checker type\'s literal "E"'],
    ["noMember", 'names no member of it: "NaN"'],
  ])("%s: a key that names no known member is refused where it stands", async (name, reason) => {
    const e = await refused()
    expect(outcomes(e).get(name)).toBe("refused TSL-E214")
    expect(refusals(e, name)).toEqual([expect.stringContaining(reason)])
  })

  it.each([
    ["typedKey", "k"],
    ["typedEither", "k"],
    ["mixedKey", "k"],
    ["claimedKey", "k"],
    ["claimedIndex", "k"],
    ["noMember", '"NaN"'],
  ])("%s: the refusal is located at the key", async (name, key) => {
    const e = await refused()
    const line = e.outcomes.find((o) => o.decl.endsWith(`#${name}`))!.span!.line
    const source = readFileSync(`${ROOT}/${REFUSED}/input.ts`, "utf8")
    const all = (e.program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
    expect(all.filter((d) => d.span.line === line).map((d) => source.slice(d.span.start, d.span.end))).toEqual([key])
  })

  it.each([
    ["counted", { k: "index", index: { k: "var", ref: "l:k" } }],
    ["counted01", { k: "index", index: { k: "var", ref: "l:k" } }],
    ["plainAt", { k: "index", index: { k: "lit", value: "0" } }],
    ["plainByText", { k: "index", index: { k: "var", ref: "l:k" } }],
    ["recordLength", { k: "field", name: "length" }],
    ["shadowed", { k: "field", name: "PI", obj: { k: "var", ref: "l:Math" } }],
  ])("%s: a key that is a number, and a key of an object of the program, are read as before", async (name, read) => {
    const e = await refused()
    expect(outcomes(e).get(name)).toBe("extracted")
    const [body] = functionsOf(e, REFUSED).find((f) => f.name === name)!.body
    expect((body as { readonly value: TsirExpr }).value).toMatchObject(read)
  })

  it.each(["anyDot", "anyKey", "anyIndex"])("%s: a receiver or a key of a refused type is refused for the type alone", async (name) => {
    const e = await refused()
    expect(outcomes(e).get(name)).toBe("refused TSL-E100")
    expect(refusals(e, name)).toEqual([expect.stringContaining("explicit `any`")])
  })

  it("a text that is not the text of its number names a member", async () => {
    const claimed = functionsOf(await refused(), REFUSED).find((f) => f.name === "claimedMember")!
    expect(JSON.stringify(claimed.body)).toContain('"name":"01"')
    expect(JSON.stringify(claimed.body)).not.toContain('"k":"index"')
  })
})

describe("with `noUncheckedIndexedAccess` off (T-P6-235)", () => {
  it("the text of an index has the verdict of the index, and a member is read as it is", async () => {
    const e = await unchecked()
    const found = outcomes(e)
    expect([found.get("neededAt"), found.get("neededKey")]).toEqual(["refused TSL-E246", "refused TSL-E246"])
    const functions = new Map(functionsOf(e, UNCHECKED).map((f) => [f.name, f]))
    const compared = pairs([...functions.keys()])
    expect(compared.map(([, name]) => name)).toEqual(["eitherKey", "sizeKey", "takenKey"])
    for (const [form, spelling] of compared) expect(meaning(functions.get(spelling)!), spelling).toEqual(meaning(functions.get(form)!))
  })
})
