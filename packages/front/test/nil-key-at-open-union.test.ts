import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { describe, expect, it } from "vitest"
import { relateArgument, type Relation } from "../src/lower/call-flows.ts"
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
  optional: "`b`", optionalOfMember: "`c`", cast: "`b`", element: "`[].b`", inList: "`[].b`", fieldOfField: "`u.b`", inVariant: "`u.b`", mapValue: "`(value).b`",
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
}
const KEPT = [
  "hasB", "valued", "every", "leftOut", "leftOutInArm", "leftOutOrNone", "leftOutBesideText", "leftOutNested", "overridden", "present",
  "leftOutInArms", "overriddenInside", "leftOutTagged", "copiedUnion", "builtCommon", "common", "wide", "wider", "closed", "closedMerge", "widerInList",
  "fullBelow", "ownBelow",
  "fieldBelow", "argumentBelow", "variantBelow", "elementBuilt", "updatedBelow", "mergedBelow", "builtTwice", "recursiveFull", "defaultFull",
  "memberBuilt", "membersApart", "elementsOfBuilt", "fieldOfSpread", "writtenOver", "writtenOverInBoth", "writtenOverBelow", "textBelow",
  "optionalBelow", "armsBelow", "returnedBuild", "returnedBelow", "pushedFull", "pushedFullBelow", "joinedFull", "joinedBelow", "stored",
  "forced", "castBuild", "variantsApart", "variantsByType", "writtenOverByArms", "updatedOver", "tuplesApart", "valuesFull", "generated",
  "writtenOverByArmsBelow", "castOption", "eitherSpread", "generatedFrom", "frozen",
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
