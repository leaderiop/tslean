import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { afterEach, describe, expect, it, vi } from "vitest"
import { relateArgument, type Relation } from "../src/lower/call-flows.ts"
import { fieldOrigins, nonRecordFlow, RelatedPairs, type Origin } from "../src/ownership/exact.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, type Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, withDetachedMapper } from "../src/types.ts"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-297: the open record of a union of records with no tag (T-P6-160) has a key only with a value, so `"b" in u` (T-P6-178) is
 * `u.b !== undefined`. A record that may hold the key with `undefined` or `null` is refused where it flows into the union, or is
 * built at it: the key would be lost. The Node agreement of what is admitted is
 * `packages/translate/test/nil-key-at-open-union.test.ts`. */

const DIR = "packages/front/test/fixtures/nil-key-at-open-union"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REASON = "the key may be there and hold `undefined` or `null`"

/** The refused functions, with the path the finding names. */
const LOST: Readonly<Record<string, string>> = {
  local: "`b`", literal: "`b`", shorthand: "`b`", param: "`b`", nullKey: "`b`", maybe: "`b`", maybeBoth: "`b`", aliased: "`b`", maybeRecord: "`b`",
  optional: "`b`", cast: "`b`", element: "`[].b`", inList: "`[].b`", fieldOfField: "`u.b`", inVariant: "`u.b`", mapValue: "`(value).b`",
  ofResult: "`b`", functionResult: "`(result).b`", assigned: "`b`", besideText: "`b`", arm: "`b`", copied: "`b`", merged: "`b`", mergedAtUnion: "`b`", copiedAtUnion: "`b`",
  mergedElse: "`b`", firstArm: "`b`", lastArm: "`b`", taggedArm: "`b`", copiedOrNone: "`b`", requiredElsewhere: "`n`", sameNameBelow: "`u.b`", copiedRequired: "`n`",
  instance: "`b`", ofConstant: "`b`", pushed: "`b`",
  sameBelow: "`h.v.b`", sameBelowOrNone: "`h.v.b`", sameBelowBesideText: "`h.v.b`", sameBelowInList: "`h.vs.[].b`",
  writtenBelow: "`u.b`", secondWriterAlike: "`u.b`", firstWriterAlike: "`u.b`", elseWriterAlike: "`u.b`", copiedAlike: "`u.b`", choiceBelow: "`u.b`",
  defaultBelow: "`u.b`", armBelow: "`u.b`", copiedBelow: "`u.b`", secondWriter: "`b`", firstWriter: "`b`", secondElement: "`b`", writtenOverOnce: "`b`",
  besideTextBelow: "`b`", pushedBuild: "`b`", secondElementAlike: "`[].b`", firstElementAlike: "`[].b`", secondMember: "`[].b`", elementsSpread: "`[].b`",
  memberSpread: "`[].b`", joined: "`[].b`", elementsSpreadAlike: "`us.[].b`", pushedBelow: "`us.[].b`", returned: "`(result).b`", returnedInBody: "`(result).b`",
  recursiveBelow: "`l.v.l.v.b`",
  twoFields: "`v.b`", secondDefault: "`u.b`", textAlike: "`u.b`", memberAfterSpread: "`[].b`", firstReturn: "`(result).b`", lastReturn: "`(result).b`", castBelow: "`u.b`",
  castName: "`u.b`", variantsAlike: "`u.b`", variantByType: "`u.b`", storedAlike: "`b`", valuesOf: "`y.b`",
  pushedNameInParens: "`b`", pushedSatisfies: "`b`", tagUnknown: "`v.u.b`", narrowedAlike: "`v.u.b`", booleansAlike: "`u.b`",
}
const KEPT = [
  "hasB", "valued", "every", "leftOut", "leftOutInArm", "leftOutOrNone", "leftOutBesideText", "leftOutNested", "overridden", "present",
  "leftOutInArms", "overriddenInside", "leftOutTagged", "copiedUnion", "builtCommon", "common", "wide", "wider", "closed", "closedMerge", "widerInList",
  "fullBelow", "ownBelow",
  "fieldBelow", "argumentBelow", "variantBelow", "elementBuilt", "updatedBelow", "mergedBelow", "builtTwice", "recursiveFull", "defaultFull",
  "memberBuilt", "membersApart", "elementsOfBuilt", "fieldOfSpread", "writtenOver", "writtenOverInBoth", "writtenOverBelow", "textBelow",
  "optionalBelow", "armsBelow", "returnedBuild", "returnedBelow", "pushedFull", "pushedFullBelow", "joinedFull", "joinedBelow", "stored",
  // The slot is the same optional field, so it says what the key may hold (T-P6-298).
  "optionalOfMember",
  "forced", "castBuild", "variantsApart", "variantsByType", "writtenOverByArms", "updatedOver", "tuplesApart", "valuesFull", "generated",
  "writtenOverByArmsBelow", "castOption", "eitherSpread", "generatedFrom", "frozen",
  "pushedFullInParens", "pushedFullSatisfies", "pushedChoiceInParens", "joinedInParens", "pushedInBoth", "narrowedApart", "booleansApart",
]

describe.each([
  ["with the two optional flags on", `${DIR}/tsconfig.json`],
  ["with the two optional flags off", `${DIR}/loose/tsconfig.json`],
])("a key that may hold no value, at a union of records with no tag, %s (T-P6-297)", (_, tsconfig) => {
  const extracted = memoInTests(() => extractCached(tsconfig, ROOT))
  type Extraction = Awaited<ReturnType<typeof extracted>>
  const outcome = (e: Extraction, name: string) => e.outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)
  const messages = (e: Extraction, name: string): readonly string[] => {
    const span = outcome(e, name)!.span!
    return e.program.diagnostics.filter((d) => d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message)
  }

  it.each(Object.entries(LOST))("%s is refused TSL-E305, at %s", async (name, path) => {
    const e = await extracted()
    expect(outcome(e, name)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const found = messages(e, name).filter((message) => message.includes(REASON))
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`${path}: ${REASON}`)
  })

  it.each(KEPT)("%s is extracted", async (name) => {
    expect(outcome(await extracted(), name)).toMatchObject({ status: "extracted" })
  })
})

/** What is known of a value goes down recursive tagged unions with its type. It is a set, and each part of it is asked of a pair of types
 * once: a list with repetitions grows by the number of variants at each step, and the walk of `large` took all memory. The visits are
 * counted, not timed. */
describe("the walk of a flow between recursive tagged unions (T-P6-297)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/recursive/tsconfig.json`, ROOT))
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const program = async () => {
    const { program: { modules } } = await extracted()
    const decls = new Map<string, TsirTypeDecl>(modules.flatMap((module) => module.types.map((decl) => [decl.id, decl] as const)))
    const named = (name: string): TsirType => ({ k: "ref", decl: [...decls.values()].find((decl) => decl.name === name)!.id })
    return { decls, named }
  }

  /** The pairs of types one walk meets, and the visits: each origin asked of a pair. */
  const visitsOf = (from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, origins?: readonly Origin[]) => {
    const asked = vi.spyOn(RelatedPairs.prototype, "firstVisit")
    expect(nonRecordFlow(from, to, decls, origins)).toBeUndefined()
    const first = asked.mock.calls.filter((_, i) => asked.mock.results[i]!.value === true)
    return { asked: asked.mock.calls.length, pairs: first.filter((call) => call[2] === undefined).length, visits: first.filter((call) => call[2] !== undefined).length }
  }

  it.each(["small", "medium", "large", "linked"])("%s is extracted", async (name) => {
    expect((await extracted()).outcomes.find((o) => o.decl.endsWith(`#${name}`))).toMatchObject({ status: "extracted" })
  })

  it.each([["A0", "B0", 9], ["C0", "D0", 16], ["E0", "F0", 36], ["G0", "Link", 4]] as const)("%s into %s: a value nothing is known of is asked once for each pair of types", async (from, to, least) => {
    const { decls, named } = await program()
    const { pairs, visits } = visitsOf(named(from), named(to), decls)
    expect(pairs).toBeGreaterThan(least)
    expect(visits).toBe(pairs)
  })

  it("a value of many origins is asked with each one, not with each set of them", async () => {
    const { decls, named } = await program()
    const origins = ["C0", "C1", "C2", "C3", "A0", "A1", "A2"].map((name): Origin => ({ type: named(name) }))
    const { asked, pairs, visits } = visitsOf(named("C0"), named("D0"), decls, origins)
    expect(visits).toBeGreaterThan(pairs)
    // A pair of two unions is asked with a union, a pair of two variants with a variant.
    expect(visits).toBeLessThanOrEqual(pairs * origins.length)
    // An origin that was asked is not followed again: with every origin followed at each visit, the walk asks 980 times for 206 visits.
    expect(asked).toBeLessThan(visits * 4)
  })

  it("a variant of a union with another discriminant is known by what its record says of this one", () => {
    const record = (id: string, fields: Readonly<Record<string, TsirType>>, optional = "", exact = true): readonly [string, TsirTypeDecl] =>
      [id, { k: "record", id: id as never, name: id, exact, fields: Object.entries(fields).map(([name, type]) => ({ name, type, optional: name === optional })) }]
    const union = (id: string, tagField: string, variants: Readonly<Record<string, string>>): readonly [string, TsirTypeDecl] =>
      [id, { k: "union", id: id as never, name: id, tagField, variants: Object.entries(variants).map(([tag, of]) => ({ tag, record: of as never })) }]
    const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
    const string: TsirType = { k: "str" }
    const lit = (value: string): TsirType => ({ k: "lit", value })
    const decls = new Map([
      record("Closed", { b: string }, "b"), record("Open", { b: string }, "b", false), record("Full", { b: string }),
      union("From", "k", { x: "FromX", y: "FromY" }), record("FromX", { u: ref("Full") }), record("FromY", { u: ref("Closed") }),
      union("To", "k", { x: "ToX", y: "ToY" }), record("ToX", { u: ref("Closed") }), record("ToY", { u: ref("Open") }),
      union("Held", "t", { p: "HeldP", q: "HeldQ" }), record("HeldP", { k: lit("x"), u: ref("Closed") }), record("HeldQ", { k: lit("y"), u: ref("Full") }),
      union("Lost", "t", { p: "LostP", q: "LostQ" }), record("LostP", { k: lit("x"), u: ref("Full") }), record("LostQ", { k: lit("y"), u: ref("Closed") }),
    ])
    expect(nonRecordFlow(ref("From"), ref("To"), decls, [{ type: ref("Held") }])).toBeUndefined()
    expect(nonRecordFlow(ref("From"), ref("To"), decls, [{ type: ref("Lost") }])).toMatchObject({ path: "u.b" })
  })

  it("what a value is not decides about its keys only: a place no origin shows is still related by the types", () => {
    const record = (id: string, name: string, type: TsirType): readonly [string, TsirTypeDecl] => [id, { k: "record", id: id as never, name: id, exact: true, fields: [{ name, type, optional: false }] }]
    const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
    const decls = new Map([record("From", "v", { k: "array", elem: { k: "str" }, readonly: true }), record("To", "v", ref("Length")), record("Length", "length", { k: "num" })])
    expect(nonRecordFlow(ref("From"), ref("To"), decls, [])).toMatchObject({ path: "v" })
  })

  it("what a field may be is a set", async () => {
    const { decls, named } = await program()
    const union: Origin = { type: named("A0") }
    const names = (origins: readonly Origin[]) => origins.map(({ type }) => (type.k === "ref" ? decls.get(type.decl)!.name : type.k === "lit" ? type.value : type.k)).sort()
    expect(names(fieldOrigins([union], "right", decls))).toEqual(["A0", "A1"])
    expect(names(fieldOrigins([union, { type: named("A2") }, union], "right", decls))).toEqual(["A0", "A1"])
    // The record of a variant leaves its tag out.
    expect(names(fieldOrigins([union], "k", decls))).toEqual(["v0", "v1", "v2", "v3"])
  })
})

/** The argument of a library call, related by the rule table of spec 007 §6. What the program writes in the argument is known at each
 * step a rule takes, as it is where the mapper takes the parameter type whole. The library declares no parameter of these shapes with
 * records in it, so the relation is asked itself, with an argument lowered by hand. */
describe("the argument of a library call, by each rule that takes its parameter type apart (T-P6-297)", () => {
  const CALLS = `${DIR}/calls/input.ts`
  const type: TsirType = { k: "str" }
  const span = { file: CALLS, start: 0, end: 0, line: 1, column: 0 }
  const string: TsirExpr = { k: "lit", value: "s", type, span }
  const nil: TsirExpr = { k: "libConst", model: "lib:es/undefined#value" as never, type: { k: "undef" }, span }
  const object = (fields: Readonly<Record<string, TsirExpr>>): TsirExpr => ({ k: "object", decl: "t:x#X" as never, fields: Object.entries(fields).map(([name, value]) => ({ name, value })), type, span })
  const list = (...values: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: values.map((value) => ({ k: "item", value })), type, span })
  const lambda = (body: TsirExpr): TsirExpr => ({ k: "lambda", params: [], body, captures: [], type, span })
  const choice = (one: TsirExpr, two: TsirExpr): TsirExpr => ({ k: "cond", test: nil, then: one, else: two, type, span })

  const relationsOf = (name: string, values: readonly (TsirExpr | undefined)[]): readonly Relation[] =>
    withProject({ repoRoot: ROOT, tsconfig: `${DIR}/calls/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith(CALLS))!
      const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: ROOT })
      collectTypeDecls(types, sourceFiles)
      let call: Node | undefined
      sourceFile.forEachChild(function visit(node: Node): void {
        if (node.kind === SyntaxKind.CallExpression && (node as unknown as { expression: { text?: string } }).expression.text === name) call = node
        else node.forEachChild(visit)
      })
      const at = (call as unknown as { arguments: readonly Node[] }).arguments[0]!
      return withDetachedMapper(types, (scratch) => {
        const given = adapter.typeAt(at)!
        const resolved = adapter.resolvedSignature(call!)!
        const declared = adapter.declaredSignature(resolved)!
        const own = adapter.signatureShape(declared).typeParameters
        // As the call reads a parameter that mentions a constrained type parameter of the callee: declared, at the constraint.
        const constraint = own.map((parameter) => [adapter.typeId(parameter), { k: "constraint", parameter, type: adapter.baseConstraint(parameter)!, name: "T" }] as const)
        const param = adapter.parameterType(own.length === 0 ? resolved : declared, 0)!
        return values.map((value) => relateArgument(adapter, types, scratch, given, scratch.map(given, at), param, at, own.length === 0 ? undefined : new Map(constraint), value))
      })
    })

  it.each<readonly [callee: string, path: string, argument: (build: TsirExpr) => TsirExpr]>([
    ["takesPair", "[].u.b", (build) => list(string, build)],
    ["takesPairOfList", "[].u.b", (build) => list(build)],
    ["takesCallback", "(result).u.b", (build) => lambda(build)],
    ["takesProperty", "v.u.b", (build) => object({ v: build })],
    ["takesIndexed", "v.u.b", (build) => object({ v: build })],
    ["takesList", "[].u.b", (build) => list(build)],
    ["takesListOfPair", "[].u.b", (build) => list(string, build)],
    ["takesEither", "u.b", (build) => choice(build, nil)],
    ["takesDeclared", "v.u.b", (build) => object({ v: build })],
  ])("%s: a key with a value is related, one without it is a flow at %s, and so is one nothing shows", (callee, path, argument) => {
    const [full, empty, unknown] = relationsOf(callee, [argument(object({ u: object({ a: string, b: string }) })), argument(object({ u: object({ a: string, b: nil }) })), undefined])
    expect(full).toMatchObject({ k: "related" })
    expect(empty).toMatchObject({ k: "flow", path })
    expect(unknown).toMatchObject({ k: "flow", path })
  })

  it("takesIterable: what no list shows of its elements is known by their type", () => {
    const set: TsirExpr = { k: "var", ref: "l:held" as never, type: { k: "set", elem: { k: "num" } }, span }
    expect(relationsOf("takesIterable", [set])).toMatchObject([{ k: "flow", path: "[].u.b" }])
  })
})
