import { readFileSync, readdirSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { builtinRef } from "@ts-lean/tsir/builtins"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { CLAIMS, claimKey } from "../src/lower/claimed-results.ts"
import * as input from "./fixtures/claimed-element-types/input.ts"

/** T-P6-301: an ES library call no form models is an opaque constant typed by the library's declaration, and a test the type decides is
 * a constant: `Array.from<number>({ length: 1 }).every((x) => typeof x === "number")` was `true`, and Node, whose list holds
 * `undefined`, answers `false`. A call whose declared types JavaScript does not keep is refused at the argument that decides it. */

const FIXTURE = "packages/front/test/fixtures/claimed-element-types"
const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(`${FIXTURE}/tsconfig.json`, { repoRoot }))

async function outcomeOf(name: string): Promise<{ readonly status: string; readonly codes: readonly string[]; readonly at: string | undefined; readonly message: string }> {
  const result = await extracted()
  const outcome = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (outcome === undefined) throw new Error(`no outcome for ${name}`)
  const { span } = outcome
  const source = readFileSync(`${repoRoot}/${FIXTURE}/input.ts`, "utf8")
  const found = result.program.diagnostics.find((d) => outcome.codes.some((code) => code === d.code) && span !== undefined && d.span.file === span.file && d.span.start >= span.start && d.span.end <= span.end)
  return { status: outcome.status, codes: outcome.codes.map(String), at: found && source.slice(found.span.start, found.span.end).trim(), message: found?.message ?? "" }
}

const RESULT = /`ArrayConstructor\.from`: an object with a `length` need not have the elements.* which the element type of the result does not say/
const parameter = (nth: string): RegExp => new RegExp(`which the ${nth} parameter of the mapping function does not take`)
const VALUE = (key: string, type: string): RegExp => new RegExp(`the values of every key of the object are taken, and the one of \`${key}\` is no \`${type}\``)
const DEPTH = (type: string): RegExp => new RegExp(`from a whole number of 0 to 21, and \`${type}\` is not one`)
const ABSENT = (counted: string): RegExp => new RegExp(`\`Array#flat\`: a depth that is absent or \`undefined\` flattens one level, and the declared result counts ${counted}:`)
const PREDICATE = /the type the predicate claims of an element, and nothing checks the claim/
const REPLACER = (nth: string): RegExp => new RegExp(`\`String#replace(?:All)?\`: the function is called with the match .* and its ${nth} parameter does not take what it is given`)
const CAPTURE = (nth: string): RegExp => new RegExp(`\`String#replace(?:All)?\`: the search is not a text, .* and its ${nth} parameter does not take what it is given`)
const VISITED = /`JSON\.stringify`: the replacer is called on the whole value .* and its second parameter does not take each of them/

describe("a call whose declared types JavaScript does not keep is refused at the argument that decides it", () => {
  // name, the source the diagnostic is located at, its reason
  it.each<[keyof typeof input, string, RegExp]>([
    ["fromLength", "{ length: 1 }", RESULT],
    ["fromContext", "{ length: n }", RESULT],
    ["fromSome", '{ length: 2, 0: "a" }', RESULT],
    ["fromSpread", '{ length: 2, ...{ 0: "a" } }', RESULT],
    ["fromNullable", "{ length: 1 }", RESULT],
    ["fromNamedObject", "o", RESULT],
    ["fromEither", "x", RESULT],
    ["fromHuge", '{ length: 1000000, 0: "a" }', RESULT],
    ["mapTyped", '(x: number) => typeof x === "number"', parameter("first")],
    ["mapWritten", '(x) => typeof x === "number"', parameter("first")],
    ["mapNamed", "isNum", parameter("first")],
    ["mapText", '(x: string, i) => typeof x === "string" && i === 0', parameter("first")],
    ["mapRest", '(...xs: number[]) => xs.every((x) => typeof x === "number")', parameter("first")],
    ["mapBlock", '(x: number) => { if (typeof x === "number") return true; return false }', parameter("first")],
    ["valuesLength", "{ length: 1 }", VALUE("length", "boolean")],
    ["valuesBeside", '{ length: 1, 0: "a" }', VALUE("length", "string")],
    ["entriesLength", "{ length: 1 }", VALUE("length", "boolean")],
    ["valuesUndefined", "o", VALUE("a", "number")],
    ["flatNegative", "-1", DEPTH("-1")],
    ["flatNamed", "down", DEPTH("-1")],
    ["flatMaybe", "d", ABSENT("`2`")],
    ["flatUndefined", "d", ABSENT("`2`")],
    ["flatEither", "d", ABSENT("`2` \\| `3`")],
    ["flatBranch", "n > 1 ? 2 : undefined", ABSENT("`2`")],
    ["flatField", "o.d", ABSENT("`2`")],
    ["flatWritten", "undefined", ABSENT("`2`")],
    ["flatAsserted", "undefined!", /the declared result counts the depth `2`, and the depth given is `undefined`, which flattens one level/],
    ["flatLeftOut", "[[[n]]].flat<number[][][], 2>()", ABSENT("`2`")],
    ["flatChained", "xs?.flat<number[][][], 2>()", ABSENT("`2`")],
    ["lastClaimed", "(y): y is number => true", PREDICATE],
    ["lastNamed", "isNumber", PREDICATE],
    ["lastWrapped", "(y) => isNumber(y)", PREDICATE],
    ["lastField", "(y): y is Same => true", PREDICATE],
    ["lastVariant", "(y): y is A => true", PREDICATE],
    ["lastReassigned", "p", PREDICATE],
    ["lastParameter", "p", PREDICATE],
    ["findWithList", "(y, i, all): y is number => i < all.length", PREDICATE],
    ["filterWithList", "(y, i, all): y is number => i < all.length", PREDICATE],
    ["replacePosition", '(m: string, at: string) => (typeof at === "string" ? "y" : "n")', REPLACER("second")],
    ["replaceAllPosition", '(m: string, at: string) => (typeof at === "string" ? "y" : "n")', REPLACER("second")],
    ["replaceMatch", '(m: number | string, at: number, all: number) => (typeof all === "number" ? "y" : "n")', REPLACER("third")],
    ["replaceFourth", '(m: string, at: number, all: string, more: string) => (typeof more === "string" ? "y" : "n")', REPLACER("4th")],
    ["replaceRest", '(...xs: string[]) => (xs.every((x) => typeof x === "string") ? "y" : "n")', REPLACER("first")],
    ["replaceEnum", '(m: string, at: string) => (typeof at === "string" ? "y" : "n")', REPLACER("second")],
    ["replaceAllEnum", '(m: string, at: string) => (typeof at === "string" ? "y" : "n")', REPLACER("second")],
    ["replaceExpression", '(m: string, at: boolean) => (typeof at === "boolean" ? "y" : "n")', CAPTURE("second")],
    ["replaceAllExpression", '(m: string, at: boolean) => (typeof at === "boolean" ? "y" : "n")', CAPTURE("second")],
    ["replaceExpressionRest", '(...xs: string[]) => (xs.every((x) => typeof x === "string") ? "y" : "n")', CAPTURE("first")],
    ["replaceExpressionThird", '(m: string, at: unknown, all: number | undefined) => (typeof all === "string" ? "n" : "y")', CAPTURE("third")],
    ["stringifyList", '(k: string, v: number) => (typeof v === "number" ? v : 0)', VISITED],
    ["stringifyRecord", '(k: string, v: number) => (typeof v === "number" ? v : 0)', VISITED],
    ["stringifyAnswer", '(k: string, v: number): readonly boolean[] => (k !== "" && typeof v !== "number" ? [] : [true])', VISITED],
    ["assignUndefined", "o", /the result holds the value of `k` this object gives, and the declared type of that key does not take each one/],
  ])("%s", async (name, at, reason) => {
    // Node's answer, where every test the declared type decides says `true`.
    expect((input[name] as (n: number) => unknown)(1)).toBe(false)
    const { message, ...rest } = await outcomeOf(name)
    expect(rest).toEqual({ status: "refused", codes: ["TSL-E214"], at })
    expect(message).toMatch(reason)
  })

  // The declared type may be the true one of some calls: nothing in the program says of which.
  it.each<[keyof typeof input, string]>([
    ["noFlatFraction", "1.5"],
    ["noFlatDeep", "22"],
    ["noFlatMaybeZero", "d"],
    ["noFlatLeftOutZero", "xs.flat<number[][], 0>()"],
    ["noFlatTuple", "p.flat<[number[][], number[][]], 2>()"],
    ["noFlatMaybeDeep", "d"],
    ["noFlatMaybeOne", "d"],
    ["noFlatMaybeEither", "d"],
    ["noFlatDefaulted", "d"],
    ["noFlatTested", "d"],
    ["noEnumPart", '(k: string, v: "a" | "b") => v'],
    ["noEnumText", '(k: string, v: "a" | "b") => v'],
    ["noUnionList", "(k: string, v: number | string[]) => v"],
    ["noNull", "(k: string, v: number) => v"],
    ["noTupleRead", "(k: string, v: number) => v"],
    ["noKeyed", "(k: string, v: Readonly<Record<string, number>>) => Object.keys(v).length"],
    ["noInstance", "(k: string, v: number) => v"],
    ["noKindUnion", "(k: string, v: number) => v"],
    ["noEnum", "(k: string, v: number) => v"],
    ["noList", "(k: string, v: readonly number[]) => v.length"],
    ["noNullText", "(k: string, v: string | null) => v"],
    ["noAssignBeside", "o"],
    ["noLastEvery", "(x) => x.every(isNumber)"],
    ["noFindPresent", "(x): x is AddedPresent => true"],
    ["noFindOneField", "(x): x is Same => true"],
    ["noFindMap", "(x): x is ReadonlyMap<string, number> => true"],
    ["noOptionalReplacer", "f"],
    ["noFindOptional", "(x): x is { readonly v: number; readonly o: number } => true"],
    ["noFindFromUnion", '(x): x is { readonly k: "a"; readonly n: number } => x.k === "a"'],
    ["noFromLess", '{ length: 3, 0: "a", 1: "b" }'],
    ["noFromHole", '{ length: 2, 0: "a", 2: "b" }'],
    ["noFromFraction", '{ length: 1.5, 0: "a" }'],
    ["noFromNullMaybe", "(x: number | null) => x === null"],
  ])("%s", async (name, at) => {
    expect(await outcomeOf(name)).toMatchObject({ status: "refused", codes: ["TSL-E214"], at })
  })

  it("and a call that another rule refuses keeps its code", async () => {
    expect(await outcomeOf("otherSearch")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(await outcomeOf("otherMatch")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(await outcomeOf("otherType")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
  })

  it("in the instance of a generic function too", async () => {
    expect(input.fromGeneric()).toBe(false)
    expect(await outcomeOf("copied__num")).toMatchObject({ status: "refused", codes: ["TSL-E214"], at: "{ length: n }", message: expect.stringMatching(RESULT) })
    expect(await outcomeOf("fromGeneric")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    expect(input.replaceGeneric()).toBe(false)
    const search = (await extracted()).outcomes.find((o) => o.decl.includes("#searched__"))!
    expect(await outcomeOf(search.decl.split("#")[1]!)).toMatchObject({ status: "refused", codes: ["TSL-E214"], message: expect.stringMatching(REPLACER("second")) })
    expect(await outcomeOf("replaceGeneric")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })

  it("and so is a call of a generic member the table does not answer, whatever it is given", async () => {
    const table = CLAIMS as Map<string, unknown>
    const answer = table.get("Array::flat")
    table.delete("Array::flat")
    try {
      const { outcomes, program } = await extractProgram(`${FIXTURE}/tsconfig.json`, { repoRoot })
      expect(outcomes.find((o) => o.decl.endsWith("#okFlat"))).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      expect(program.diagnostics.map((d) => d.message).join("\n")).toContain("its declared type has a type parameter of its own")
    } finally {
      table.set("Array::flat", answer)
    }
  })

  it("and a call whose declared types are facts is extracted", async () => {
    const names = Object.keys(input).filter((name) => name.startsWith("ok"))
    expect(names.length).toBeGreaterThan(30)
    for (const name of names) expect(await outcomeOf(name), name).toMatchObject({ status: "extracted", codes: [] })
  })

  // The claim holds (an absent key gives no value), but the model has `{}` and `{ a: undefined }` as one value: which keys the call
  // reads is not known (T-P6-293).
  it("a call that reads which optional keys an object has, or a key that only the type of its result declares, is refused for that, not for its declared types", async () => {
    for (const name of ["keysValuesAbsent", "keysAssignExact", "keysFindOptional", "keysLastAdded"]) {
      const { status, codes, message } = await outcomeOf(name)
      expect({ status, codes }, name).toEqual({ status: "refused", codes: ["TSL-E214"] })
      expect(message, name).toContain("the model does not know which keys it has at run time nor their order")
    }
  })
})

// ---------------------------------------------------------------------------
// The library's own declarations
// ---------------------------------------------------------------------------

const typescriptRoot = path.dirname(createRequire(import.meta.url).resolve("typescript/package.json"))
const { default: getExePath } = (await import(pathToFileURL(path.join(typescriptRoot, "lib/getExePath.js")).href)) as { default: () => string }
const libDir = path.dirname(getExePath())

/** The index after the group that opens at `open`, skipping the `>` of `=>`. */
function after(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if ("(<[{".includes(text[i]!)) depth++
    else if (")>]}".includes(text[i]!) && !(text[i] === ">" && text[i - 1] === "=") && --depth === 0) return i + 1
  }
  throw new Error(`unclosed group: ${text.slice(open, open + 80)}`)
}

/** Every ES member the library declares with a signature that claims a type: a type parameter of its own, or a callback that takes `any`. */
function claimingMembers(): ReadonlySet<string> {
  const found = new Set<string>()
  // An interface may be inside a `declare global`.
  for (const file of readdirSync(libDir).filter((f) => /^lib\.es[0-9a-z.]*\.d\.ts$/.test(f))) {
    const text = readFileSync(path.join(libDir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")
    for (const block of text.matchAll(/^( *)(?:declare )?(?:interface|namespace) ([A-Za-z0-9_$]+)[^{\n]*\{\n([\s\S]*?)^\1\}/gm)) {
      const [, indent, owner, body] = block as unknown as [string, string, string, string]
      for (const member of body.matchAll(new RegExp(`^${indent} {4}(?:function )?([A-Za-z_$][\\w$]*)\\??(?=[<(])`, "gm"))) {
        let at = member.index + member[0].length
        const generics = body[at] === "<" ? body.slice(at, (at = after(body, at))) : ""
        const parameters = body.slice(at, (at = after(body, at)))
        const callbacks = [...parameters.matchAll(/:\s*(?=\()/g)].map((m) => parameters.slice(m.index + m[0].length, after(parameters, m.index + m[0].length)))
        if (member[1] === "new" || !(generics !== "" || callbacks.some((list) => /\bany\b/.test(list)))) continue
        const isStatic = /Constructor$/.test(owner) || ["JSON", "Reflect", "Math", "Atomics"].includes(owner)
        found.add(claimKey(builtinRef(`lib:es/${owner}#${isStatic ? "" : "prototype."}${member[1]!}`)!))
      }
    }
  }
  return found
}

/** The claiming members the table leaves out, so refused whatever they are given: an interface with no value of its own, and the
 * resource stacks, whose types have no TSIR form. */
const UNANSWERED = ["AsyncDisposableStack::adopt", "AsyncDisposableStack::use", "DisposableStack::adopt", "DisposableStack::use", "PromiseLike::then"]

describe("the table of the claims against the library's declarations", () => {
  it("answers every member whose signature claims a type, and no other", () => {
    const members = claimingMembers()
    expect(members.size).toBeGreaterThan(50)
    expect([...members].filter((key) => !CLAIMS.has(key)).sort()).toEqual(UNANSWERED)
    // `f.call(…)` has the origin `CallableFunction#call`, without the prototype.
    expect([...CLAIMS.keys()].filter((key) => !members.has(key)).sort()).toEqual(["Function.apply", "Function.bind", "Function.call"])
  })
})
