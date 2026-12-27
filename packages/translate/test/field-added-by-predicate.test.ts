import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { translateOne } from "./support/translate-one.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-223: a type predicate adds a field to a record (`b is B & { z: number }`), and the Lean value is still the record its place
 * is declared at. One rule over what that record declares: a use of a field it lacks is refused where it is made, and every other
 * use gives Node's value. Each module is elaborated by the real compiler. */

const DIR = "packages/translate/test/fixtures/field-added-by-predicate"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Args = readonly unknown[]
const product = (...lists: readonly (readonly unknown[])[]): readonly Args[] => lists.reduce<readonly Args[]>((rows, list) => rows.flatMap((r) => list.map((v) => [...r, v])), [[]])

// 5 is the value the predicates answer `false` for.
const RECORDS = [{ v: undefined }, { v: 1 }, { v: 5 }]
const TAGGED = ["A", "B", "Q"].flatMap((_tag) => [1, 5].map((v) => ({ _tag, v })))
const VARIANTS = [undefined, 1, 5].map((v) => ({ _tag: "A", v }))
const KINDS = [true, false, ...TAGGED]
const MIXED_VALUES = [...TAGGED, { _tag: "B", v: undefined }]
const each = (names: string, ...lists: readonly (readonly unknown[])[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, product(...lists)])
const CASES = new Map<string, readonly Args[]>([
  ...each("field passed returned branch named annotated namedBack orNull orUndefined spread spreadName unionName", RECORDS),
  ...each("kind", RECORDS, [true, false]),
  ...each("kindReturned", RECORDS),
  ...each("either eitherField assignedClaim assignedTry", RECORDS, RECORDS),
  ...each("nullish either2", [undefined, ...RECORDS], RECORDS),
  ...each("both asserted chain", [undefined, ...RECORDS]),
  ...each("nilable", [null, undefined, ...RECORDS]),
  ...each("element loop", [[], ...RECORDS.map((b) => [b]), RECORDS]),
  ...each("nested", RECORDS.map((b) => ({ i: { b } }))),
  ...each("assigned", RECORDS, [0, 2]),
  ...each("tag tagTest tagName tagOfUnion tagOfUnionTest tagSwitch besideTag unionBack", TAGGED),
  ...each("optionalTagTest optionalTagTestBoth", [{ v: 1 }, ...TAGGED]),
  ...each("optionalTag", TAGGED),
  ...each("tagChain tagChainTest", [undefined, ...TAGGED]),
  ...each("variantTag variantTagTest variantPassed variantWidened", VARIANTS),
  ...each("length", ["", "ab"]),
  // F1: the record is rebuilt as the variant claimed.
  ...each("spreadTag spreadTagTest spreadNamed spreadGiven", TAGGED),
  ...each("filterTag filterTagTest findTag everyTag elementTag passedList literalFilter", [[], TAGGED, ...TAGGED.map((s) => [s])]),
  ...each("memberTag memberTagTest", TAGGED.map((s) => [s, 1])),
  ...each("fieldTag fieldTagTest fieldNamed fieldPassed", TAGGED.map((s) => ({ s }))),
  ...each("tagPassed tagWidened untaggedPassed changedTag changedTagTest changedPassed changedNamed changedNamedTest literalPassed literalNamed", TAGGED),
  ...each("eitherTag eitherTagTest eitherPassed changedEither literalOr literalOrRight testedOr", TAGGED, TAGGED),
  ...each("changedChain changedChainTest", [undefined, ...TAGGED]),
  ...each("deepTag", [[], ...TAGGED.map((s) => [s])].map((list) => ({ h: { list } }))),
  ...each("kindTagPassed", [true, ...TAGGED]),
  ...each("booleanTag", [true, false].flatMap((ok) => [1, 5].map((v) => ({ ok, v })))),
  ...each("sumTagPassed", [...TAGGED, { _tag: 3, v: 1 }]),
  ...each("optionalPassed optionalSpread", [{ v: 1 }, ...TAGGED]),
  ...each("untaggedList", [[], ...RECORDS.map((b) => [b])]),
  // F2: the place holds a union of kinds.
  ...each("kindField kindNamed kindPassed kindReturnedB kindSpread kindSame", [true, ...RECORDS]),
  ...each("kindNumber", [true, { v: 1 }, { v: 5 }]),
  ...each("kindText", ["", ...RECORDS]),
  ...each("kindAssigned", [true, ...RECORDS], [1, 2]),
  ...each("kindOption kindOptionTest", [undefined, true, ...RECORDS]),
  ...each("kindInField", [true, ...RECORDS].map((x) => ({ x }))),
  ...each("kindTag kindTagTest kindTagNamed kindChangedTag kindUnionTag", [true, ...TAGGED]),
  ...each("kindFilter", [[], [true, ...TAGGED], [TAGGED[0]]]),
  ...each("kindsField kindsNamed kindsAll", ["", true, ...RECORDS]),
  ...each("kindsAssigned", ["", true, ...RECORDS], [1, 2]),
  // F3: a tagged union claimed with another type of a shared field.
  ...each("changedUnionTag changedUnionTagTest changedUnionNamed changedUnionNamedTest", MIXED_VALUES),
  ...each("testedMaybe", [undefined, ...TAGGED], TAGGED),
  ...each("plainLiteral", [["on", "off"].flatMap((mode) => [1, 5].map((v) => ({ mode, v })))]),
  ...each("castPassed", TAGGED),
  ...each("castList", [[], ...TAGGED.map((s) => [s])]),
  ...each("castMaybe castPresent", [undefined, ...TAGGED]),
  ...each("castTrue", VARIANTS),
  // F4: a union of kinds claimed to be one whose record is a variant.
  ...each("kaPassed kaPassedOr kaThrough kaField kaOptionalField kaList kaTuple kaMapSet kaLambda kaAssigned kaAnnotated kaNamed kaBranchTest kaBranchReturned kaCast kaCastNamed kaRead kaReturned kaUntagged kaBack", KINDS),
  ...each("kaMaybe kaMaybeTested", [undefined, ...KINDS]),
  ...each("kaNilable", [undefined, null, ...KINDS]),
  ...each("kaBranch kaTested", KINDS, [true, false]),
  ...each("kaSubset kaFalseKind", ["", ...KINDS]),
  ...each("kaHeld kaHeldNamed", KINDS.map((q) => ({ q }))),
  ...each("kaHeldOptional", [{}, ...KINDS.map((q) => ({ q }))]),
  ...each("kaMember", KINDS.map((x) => [x, 1])),
  ...each("kaMap", [new Map(), ...KINDS.map((x) => new Map([["k", x]]))]),
  ...each("kaFilter kaCastList", [[], KINDS, ...KINDS.map((x) => [x])]),
  ...each("kaDeep", [true, ...TAGGED.map((s) => ({ s }))]),
  ...each("kaCastRecord", TAGGED),
  ...each("kaCastTrue", VARIANTS),
  ...each("kaCastWider", ["", ...TAGGED]),
  ...each("kaCastBeside", ["", VARIANTS[1]].flatMap((x) => TAGGED.map((s) => [x, s]))),
  ...each("kaCastNoRecord", ["", true].flatMap((x) => TAGGED.map((s) => [x, s]))),
  // F5: a function claimed to take more than it does.
  ...each("takesMore takesRest takesFewer", TAGGED),
  ...each("takesMaybe", TAGGED, [true, false]),
  ...each("takesList", [[], TAGGED, ...TAGGED.map((s) => [s])]),
  ...each("takesKinds givesKinds", KINDS),
  // F6 and F7: an argument at no flow site.
  ...each("succeedMapped succeedTest succeedYielded succeedInCallback succeedNamed succeedAll failCaught failYielded portPassed ofTagged ofSecond", TAGGED),
  ...each("succeedField", TAGGED.map((q) => ({ q }))),
  ...each("succeedMaybe ofMaybe", [undefined, ...TAGGED]),
  ...each("succeedKinds ofKinds switched", KINDS),
  ...each("succeedShared succeedList succeedChained succeedBound", RECORDS),
  ...each("succeedMember", [true, ...RECORDS]),
  ...each("dropped", RECORDS),
  ...each("nilTested", [undefined, ...RECORDS]),
  // F8: the left operand of a `&&`.
  ...each("andKinds andThrice andPassed andReturned andReturnedBranch andSucceed andDropped andTested", KINDS),
  ...each("andText", ["", "ab", ...TAGGED]),
  ...each("andNumber", [0, NaN, 1, ...TAGGED]),
  ...each("andMaybe", [undefined, ...KINDS]),
  ...each("andFallible", KINDS, KINDS, [0, 1]),
  ...each("andFalseKind", ["", "ab", false, ...TAGGED]),
  ...each("andLackedKind", ["", "ab", false, ...TAGGED], ["cd", ...VARIANTS]),
  ...each("andAfter", [undefined, ...TAGGED]),
  ...each("andLeftFallible", [undefined, ...TAGGED], [0, 1]),
  ...each("andBefore", [undefined, ...VARIANTS], TAGGED),
  ...each("andBeforeAdded", [undefined, { v: 1, z: 2 }], RECORDS),
  ...each("andAlways", TAGGED),
  // F9: a dropped value.
  ...each("droppedPure", TAGGED, [0, 1]),
  ...each("droppedOne", [undefined, ...TAGGED], TAGGED),
  // T-P6-244: the one property of a value that is no record.
  ...each("litLength litLengthClaimed levelLength levelLengthClaimed", ["a", "bcd"]),
  ...each("litLengthChain", [undefined, "a", "bcd"]),
  ...each("oneLength", ["bcd"]),
  ...each("textLengthClaimed textElementClaimed", ["", "ab"]),
  ...each("textLengthChain", [undefined, "", "ab"]),
  ...each("listLengthClaimed listElementClaimed", [[], [4, 5]]),
  ...each("setSizeClaimed", [new Set(), new Set(["a", "b"])]),
  ...each("setSizeChain", [undefined, new Set(["a", "b"])]),
  ...each("mapSizeClaimed", [new Map(), new Map([["a", 4], ["b", 5]])]),
  ...each("mapSizeChain", [undefined, new Map([["a", 4]])]),
])

/** The rows where the claim is false of a value that is rebuilt: a model failure, by what the claim says of the arguments. Every
 * other row is Node's value. */
type Fields = { readonly _tag?: unknown; readonly ok?: unknown; readonly v?: unknown }
const claimed = (x: unknown): boolean => typeof x === "object" && x !== null && (x as Fields).v !== 5
const wrongTag = (x: unknown): boolean => claimed(x) && (x as Fields)._tag !== "A"
const claims = (x: unknown): boolean => typeof x === "boolean" || claimed(x)
const noNumber = (x: unknown): boolean => claimed(x) && (x as Fields).v === undefined
const notA1 = (x: unknown): boolean => wrongTag(x) || noNumber(x)
const untagged = (x: unknown): boolean => typeof x === "object" && x !== null && (x as Fields)._tag !== "A"
const some = (test: (x: unknown) => boolean) => ([xs]: Args): boolean => (xs as Args).some(test)
const FAILS = new Map<string, (args: Args) => boolean>([
  ...["spreadTag", "spreadTagTest", "spreadNamed", "tagPassed", "tagWidened", "literalPassed", "literalNamed", "kindTagPassed", "optionalPassed", "optionalSpread", "sumTagPassed"].map((name) => [name, ([s]: Args) => wrongTag(s)] as const),
  ...["filterTag", "filterTagTest", "literalFilter"].map((name) => [name, some(wrongTag)] as const),
  // `mode: "on"` of a record of no union is a constant of its type as a tag is.
  ["plainLiteral", ([xs]: Args) => (xs as readonly { readonly mode: string; readonly v: number }[]).some((x) => x.v !== 5 && x.mode !== "on")],
  ["everyTag", ([xs]) => (xs as Args).every(claimed) && (xs as Args).some(wrongTag)],
  ...["elementTag", "passedList", "castList"].map((name) => [name, ([xs]: Args) => (xs as readonly Fields[]).some((x) => x._tag !== "A")] as const),
  ...["memberTag", "memberTagTest"].map((name) => [name, ([p]: Args) => ((p as Args)[0] as Fields)._tag !== "A"] as const),
  ...["fieldNamed", "fieldPassed"].map((name) => [name, ([h]: Args) => (h as { readonly s: Fields }).s._tag !== "A"] as const),
  ...["changedPassed", "changedNamed", "changedNamedTest"].map((name) => [name, ([s]: Args) => notA1(s)] as const),
  ["findTag", ([xs]) => wrongTag((xs as Args).find(claimed))],
  ["changedChain", ([s]) => s !== undefined && (s as Fields)._tag !== "A"],
  ["changedChainTest", ([s]) => s !== undefined && (s as Fields)._tag !== "A"],
  ["eitherPassed", ([s, d]) => claimed(s) && claimed(d) && wrongTag((s as Fields).v === 1 ? s : d)],
  ["literalOr", ([s]) => wrongTag(s)],
  // The operand of the `||` lands at the record claimed, although only its truth is asked.
  ["testedMaybe", ([s]) => s !== undefined && (s as Fields)._tag !== "A"],
  ["literalOrRight", ([s]) => wrongTag(s)],
  ["changedEither", ([s, d]) => claimed(s) && claimed(d) && notA1((s as Fields).v === 1 ? s : d)],
  ["castPassed", ([s]) => (s as Fields)._tag !== "A"],
  ["castMaybe", ([s]) => s !== undefined && (s as Fields)._tag !== "A"],
  ["castPresent", ([s]) => (s as Fields | undefined)?._tag !== "A"],
  ["deepTag", ([m]) => (m as { readonly h: { readonly list: readonly Fields[] } }).h.list.some((x) => x._tag !== "A")],
  ["booleanTag", ([s]) => claimed(s) && (s as Fields).ok !== true],
  ["kindNumber", ([x]) => noNumber(x)],
  ["kindSame", ([x]) => x === true],
  ["kindOption", ([x]) => x === true],
  ["kindFilter", some(untagged)],
  ...["kaPassed", "kaPassedOr", "kaMaybe", "kaThrough", "kaField", "kaOptionalField", "kaList", "kaTuple", "kaMapSet", "kaLambda", "kaAssigned", "kaAnnotated", "kaNamed", "kaBranchTest", "kaBranchReturned"].map((name) => [name, ([x]: Args) => wrongTag(x)] as const),
  ["kaBranch", ([x, t]) => t === true && wrongTag(x)],
  // The claim is true of every value, or the value is cast.
  ...["kaNilable", "kaCast", "kaCastNamed", "kaCastRecord", "kaCastWider", "takesMore", "takesRest", "takesKinds", "givesKinds", "kaSubset"].map((name) => [name, ([x]: Args) => untagged(x)] as const),
  ["kaFalseKind", ([x]) => typeof x === "boolean" || untagged(x)],
  ...["kaHeld", "kaHeldNamed", "kaHeldOptional"].map((name) => [name, ([h]: Args) => untagged((h as { readonly q?: unknown }).q)] as const),
  ["kaMember", ([p]) => untagged((p as Args)[0])],
  ...["kaCastBeside", "kaCastNoRecord"].map((name) => [name, ([p]: Args) => untagged((p as Args)[1])] as const),
  ["kaMap", ([m]) => untagged((m as ReadonlyMap<string, unknown>).get("k"))],
  ["kaFilter", some(wrongTag)],
  ...["kaCastList", "takesList"].map((name) => [name, some(untagged)] as const),
  ["kaDeep", ([x]) => x !== true && untagged((x as { readonly s: unknown }).s)],
  ["takesMaybe", ([s, t]) => t === true && untagged(s)],
  ...["succeedMapped", "succeedTest", "succeedYielded", "succeedInCallback", "succeedNamed", "succeedMaybe", "succeedKinds", "succeedAll", "failCaught", "failYielded", "portPassed", "ofTagged", "ofSecond", "ofMaybe", "ofKinds", "switched"].map((name) => [name, ([x]: Args) => wrongTag(x)] as const),
  // The right operand lands at the union claimed.
  ...["andKinds", "andText", "andNumber", "andMaybe", "andThrice", "andPassed", "andReturned", "andReturnedBranch", "andSucceed", "andDropped"].map((name) => [name, ([x]: Args) => wrongTag(x)] as const),
  ["andFallible", ([x, y, n]) => claims(x) && claims(y) && x !== false && wrongTag(n === 1 ? y : x)],
  ["andFalseKind", ([x]) => x === false || untagged(x)],
  // A kind the union claimed lacks. The tag of a record is asked of no value: it is not yielded.
  ["andLackedKind", ([x]) => x === false],
  ["succeedField", ([h]) => wrongTag((h as { readonly q: unknown }).q)],
])

/** What each refusal says, by what the function reads. */
const lacks = (field: string, record: string): string => `the field \`.${field}\` has no emission here: the value is a \`${record}\` where it is stored, and that record declares no \`${field}\``
const ANOTHER = "a value stored as a `S` that a type predicate claims is of the union `U` has no emission as that union"
const UNCONVERTED = "has no conversion"
const OF_KIND = (kind: string, read = ".z"): string => `the field \`${read}\` has no emission here: the value is a \`${kind}\`, which has no such field`
const AT_INDEX = (kind: string, index: number): string => `the read \`[${index}]\` of a \`${kind}\` has no emission`
const said = (names: string, detail: string): readonly (readonly [string, string])[] => names.split(" ").map((name) => [name, detail])
const REFUSALS = new Map<string, string>([
  ...said("parameter namedRecord local nested nestedClaim element member loop chain asserted unknownField optionalField besideAnother byKey destructured closure", lacks("z", "B")),
  ...said("named namedElement assigned orNull either ofConstant", lacks("z", "B")),
  ...said("passed returned retyped retypedElement intoLocal intoKinds thrown constantRecord", lacks("z", "B")),
  ...said("tag tagTest tagPassed tagWidened unionTag unionTagTest unionReturned", lacks("_tag", "B")),
  ...said("otherUnion", ANOTHER),
  ...said("spreadTag spreadTagTest filterTag findTag everyTag listNamed listPassed memberTag fieldTag fieldTagTest fieldNamed fieldPassed resultTag resultNamed mapTag", lacks("_tag", "B")),
  ...said("changedTag changedTagTest deepTag", lacks("_tag", "B")),
  ...said("memberInside", "holds no field `b` of the narrowed record's optionality and type"),
  ...said("unionInside", "with the same Lean record"),
  ...said("unionInsideNamed variantInside variantInsideNamed", "an intersection of its `X` member with a record the union does not hold"),
  // The claim changes the type of `v` too, so the value is one of a record with `v` alone.
  ...said("changedPassed changedNamed", "that record declares no `_tag`"),
  ...said("eitherLess droppedBranch droppedOr droppedNested testedBranch comparedBranch andLeftBranch", "a value that is a `S` in one branch and another record in the other has no emission"),
  ...said("kindField kindNamed kindPassed kindLanded", lacks("z", "B")),
  ...said("kindsPassed kindsOptional", lacks("z", "B")),
  ...said("kaPassed kaNamed kaAnnotated kaAssigned kaInField kaHeld kaMember kaCast kaCastNamed kaCastRecord kaFilter andUntagged fnClaimed", lacks("_tag", "B")),
  ...said("succeedAdded failAdded portAdded ofAdded", lacks("z", "B")),
  ...said("succeedTag succeedYielded succeedInCallback succeedNamed succeedEither succeedKinds failTag portTag ofTag", lacks("_tag", "B")),
  ...said("fnCast fnCastTagged fnNamed fnSecond fnKinds fnMapped fnResult fnRest fnRestInto fnRestFixed", "a function that a type predicate or a cast takes to a type the model has no narrowing to"),
  ...said("armCast", "an intersection of its `X` member with a record the union does not hold"),
  ...said("variantCast effectCast effectClaimed", "to a type the model has no narrowing to"),
  ...said("castRecursive unionCast", UNCONVERTED),
  ...said("ofText", OF_KIND("str")),
  ...said("ofList", OF_KIND("array")),
  ...said("ofOpen ofOpenBranch", "and that record declares no `z`"),
  // T-P6-244: a value that is no record.
  ...said("litTruth litChain litNull litBothNils litTested litEither litClosure litAsserted levelChain", OF_KIND("EnumAB", ".toBool")),
  ...said("litOther", OF_KIND("EnumAB")),
  ...said("litSize", OF_KIND("EnumAB", ".size")),
  ...said("litOfText", OF_KIND("str", ".toBool")),
  ...said("oneTruth", OF_KIND("lit", ".toBool")),
  ...said("oneNumberLength", OF_KIND("lit", ".length")),
  ...said("levelTruth", OF_KIND("Level", ".toBool")),
  ...said("levelOther", OF_KIND("Level")),
  ...said("fixedTruth", OF_KIND("Fixed", ".toBool")),
  ...said("dateOther dateChain dateLoop dateLater", OF_KIND("es/Date")),
  ...said("dateLength", OF_KIND("es/Date", ".length")),
  ...said("dateSize", OF_KIND("es/Date", ".size")),
  ...said("dateKey", OF_KIND("es/Date")),
  ...said("setOther setChain setNamed", OF_KIND("set")),
  ...said("setLength", OF_KIND("set", ".length")),
  ...said("setKey setKeyChain", OF_KIND("set")),
  ...said("setMember setMemberChain", AT_INDEX("set", 0)),
  ...said("listKey", OF_KIND("array")),
  ...said("textKey", OF_KIND("str")),
  ...said("numberLength numberLengthChain", OF_KIND("num", ".length")),
  ...said("bigintLength", OF_KIND("bigint", ".length")),
  ...said("booleanLength", OF_KIND("bool", ".length")),
])

const fixture = async (path: string): Promise<TsirModule> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted" && !o.decl.endsWith("#LabelsTag"))).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${(v as Args).map((x, i) => term(x, type.elems[i]!, mod)).join(", ")})`
    case "lit":
      return term(v, { k: "str" }, mod)
    case "set":
      return `(TsLean.JsSet.mk [${[...(v as ReadonlySet<unknown>)].map((x) => `TsLean.JsKey.str ${term(x, type.elem, mod)}`).join(", ")}])`
    case "map":
      return `(TsLean.JsMap.mk [${[...(v as ReadonlyMap<string, unknown>)].map(([k, x]) => `(TsLean.JsKey.str ${term(k, type.key, mod)}, ${term(x, type.value, mod)})`).join(", ")}])`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return typeof v !== "object" ? `(.${typeof v} ${term(v, { k: typeof v === "boolean" ? "bool" : typeof v === "string" ? "str" : "num" }, mod)})` : `(.record ${term(v, decl.members.find((m) => m.k === "ref")!, mod)})`
      if (decl?.k === "enum") return term(v, { k: "str" }, mod)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The outcome of a run, against `expected`: the value, the typed failure of a computation, or the model failure of a false claim. */
type Expected = { readonly ok: string } | { readonly failed: string } | "model failure"
const outcomeIs = (run: string, expected: Expected): string => {
  const arm = expected === "model failure" ? "some (.error (.model .unsupported)) => true" : "ok" in expected ? `some (.ok v) => v == (${expected.ok} : type_of% v)` : `some (.error (.thrown (.fail e))) => e == (${expected.failed} : type_of% e)`
  return `(match ${run}.run with | ${arm} | _ => false)`
}

/** The port of `portPassed`, which answers with the tag it is given: always "A" for a value of the type its parameter has. */
const SERVICES = '{ «test/Labels» := { label := fun _ => pure (TsLean.Lib.Effect.succeed (TsLean.JsString.ofUtf16 "A")) } }'
const provided = (node: Readonly<Record<string, unknown>>, computation: unknown): unknown => Effect.provideService(computation as Effect.Effect<unknown, unknown, unknown>, node["LabelsTag"] as never, { label: (a: { readonly _tag: string }) => Effect.succeed(a._tag) } as never)

/** A row as a `#guard`: `value` is Node's answer. A computation is run in both, and a false claim fails its construction or its run. */
function guard(name: string, args: Args, node: () => unknown, mod: TsirModule, text: string): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const fails = FAILS.get(name)?.(args) === true
  // A function whose own body fixes its error type has no `ε`.
  const call = `(${name}${text.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${fn.params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  if (fn.result.k !== "lib") return `#guard ${outcomeIs(call, fails ? "model failure" : { ok: term(node(), fn.result, mod) })}`
  const [success, failure] = fn.result.args as readonly [TsirType, TsirType]
  const exit = fails ? undefined : Effect.runSyncExit(node() as Effect.Effect<unknown, unknown>)
  const expected: Expected = exit === undefined ? "model failure" : exit._tag === "Success" ? { ok: term(exit.value, success, mod) } : { failed: term((exit.cause.reasons[0] as { readonly error?: unknown }).error, failure, mod) }
  return `#guard (match ${call}.run with | some (.ok computation) => ${outcomeIs(`(computation ${name === "portPassed" ? SERVICES : "()"})`, expected)} | some (.error (.model .unsupported)) => ${fails} | _ => false)`
}

/** The externals the module calls, each on the values it is given: `Array.of` is the list of its arguments. */
function externals(mod: TsirModule): string {
  const listed = collectExternalSignatures([mod]).map(({ id, decl }) => {
    if (!id.endsWith("ArrayConstructor#of")) throw new Error(`no stand-in for the external ${id}`)
    return `${decl.replace(/^opaque /, "def ")} := pure [${[...decl.matchAll(/\((p\d+) :/g)].map(([, p]) => p).join(", ")}]`
  })
  return ["namespace TsLeanCorpus.External", ...listed, "end TsLeanCorpus.External"].join("\n")
}

/** The header without the externals of the corpus: the probe declares the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

describe("a field that a type predicate adds to a record (T-P6-223)", () => {
  it("is no obstacle to a use of what the stored record declares: Node's value, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node).filter((name) => name !== "LabelsTag")))
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guard(name, args, () => (name === "portPassed" ? provided(node, node[name]!(...args)) : node[name]!(...args)), mod, emitted)))
    const control = guard("tag", [{ _tag: "Q", v: 1 }], () => "A", mod, emitted)
    const text = [header(mod), externals(mod), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards]
    const outcome = await lean(text.join("\n"), { name: "FieldAdded", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // The arm of a kind that is always truthy names nothing.
    expect(outcome.output).not.toContain("`falsy")
    // Control: the tag the claim names is not the answer.
    const rejected = await lean([...text.slice(0, 4), control].join("\n"), { name: "FieldAddedControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at the function that uses it, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = await fixture(REFUSED)
    const refused = [...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")
    expect(refused.map(([id]) => id.split("#")[1]).sort()).toEqual([...REFUSALS.keys()].sort())
    for (const [id, d] of refused) expect(d, id).toMatchObject({ code: REFUSALS.get(id.split("#")[1]!) === UNCONVERTED ? "TSL-E512" : "TSL-E500", detail: expect.stringContaining(REFUSALS.get(id.split("#")[1]!)!) })
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n")].join("\n"), { name: "FieldAddedRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // T-P6-244: the front-end resolves an alias, and gives no name of a package to a value a predicate is asked of, so these are TSIR.
  it("reads the property of the type an alias names, and names the type of a package that has none", () => {
    const [span, num] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const]
    const list = { k: "ref", decl: "t:input.ts#L" } as TsirType
    const at = { k: "ref", decl: "t:input.ts#At" } as TsirType
    const types = [{ k: "alias", id: "t:input.ts#L", name: "L", target: { k: "array", elem: num, readonly: true } }, { k: "alias", id: "t:input.ts#At", name: "At", target: num }, { k: "typeofUnion", id: "t:input.ts#Kinds", name: "Kinds", members: [{ k: "str" }, num] }] as unknown as readonly TsirTypeDecl[]
    const emit = (expr: unknown, params: Readonly<Record<string, TsirType>>): string => {
      const { outcome, bodyLines } = translateOne({ expr: expr as TsirExpr }, { params, types })
      return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
    }
    const local = (name: string, type: TsirType): unknown => ({ k: "var", ref: `l:${name}`, type, span })
    const read = (type: TsirType, name: string, result: TsirType = num): string => emit({ k: "field", obj: local("x", type), name, optionalChain: type.k === "option", type: result, span }, { x: type })
    const optional = { k: "option", some: list, none: "undef" } as const
    expect(read(list, "length")).toContain("(TsLean.Array.length x)")
    expect(read(optional, "length", { k: "option", some: num, none: "undef" })).toContain("(_root_.Option.map TsLean.Array.length x)")
    expect(read(list, "isEmpty")).toContain(OF_KIND("array", ".isEmpty"))
    expect(read({ k: "ref", decl: "t:input.ts#Kinds" } as TsirType, "length")).toContain(OF_KIND("Kinds", ".length"))
    expect(emit({ k: "index", arr: local("x", list), index: local("i", at), type: { k: "option", some: num, none: "undef" }, span }, { x: list, i: at })).toContain("return TsLean.Array.getIndex x i")
    expect(read({ k: "opaque", origin: { k: "package", pkg: "p", module: "p", export: "Token" } }, "z")).toContain(OF_KIND("Token"))
  })

  // The front-end refuses the spread of a claimed value beside a source of its own (TSL-E305), so the merge is written in TSIR.
  it("is refused in a merge of spreads that takes the field from the record, and not where a later source gives it", () => {
    const [span, num] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const]
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
    const rec = (name: string, fields: string, optional = ""): TsirTypeDecl => ({ k: "record", id: `t:input.ts#${name}`, name, exact: true, fields: [...fields].map((f) => ({ name: f, type: num, optional: optional.includes(f) })) }) as unknown as TsirTypeDecl
    const b = (type: string): ObjectSource => ({ k: "spread", value: { k: "var", ref: "l:b", type: ref(type), span } as unknown as TsirExpr })
    const given = (name: string): ObjectSource => ({ k: "props", fields: [{ name, value: { k: "lit", value: 1, type: num, span } }] }) as unknown as ObjectSource
    const merged = (...sources: readonly ObjectSource[]): string => {
      const { outcome, bodyLines } = translateOne({ expr: { k: "spreadMerge", sources, type: ref("M"), span } }, { params: { b: ref("B") }, types: [rec("B", "v"), rec("Extra", "vz"), rec("Maybe", "vz", "z"), rec("M", "vwz")] })
      return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
    }
    // The record merged holds no `z`, not even an earlier one: the value may have its own (T-P6-225).
    expect(merged(given("w"), b("Extra"))).toContain("that record declares no `z`")
    expect(merged(given("w"), given("z"), b("Maybe"))).toContain("that record declares no `z`")
    expect(merged(given("w"), b("Extra"), given("z"))).toContain("{ v := spread_1.v, w := (TsLean.JsNum.int 1), z := (TsLean.JsNum.int 1) }")
  })

  it("checks the tag a merge of spreads takes from a record claimed to be a variant, and not where a later source gives it", () => {
    const [span, num, str] = [{ file: "input.ts", start: 0, end: 0, line: 1, column: 1 }, { k: "num" } as const, { k: "str" } as const]
    const id = (name: string): string => `t:input.ts#${name}`
    const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType
    const rec = (name: string, fields: Readonly<Record<string, TsirType>>): TsirTypeDecl => ({ k: "record", id: id(name), name, exact: true, fields: Object.entries(fields).map(([f, type]) => ({ name: f, type, optional: false })) }) as unknown as TsirTypeDecl
    const union = (name: string, a: string, b: string): TsirTypeDecl => ({ k: "union", id: id(name), name, tagField: "_tag", variants: [{ tag: "A", record: id(a) }, { tag: "B", record: id(b) }] }) as unknown as TsirTypeDecl
    const types = [rec("B", { v: num }), rec("S", { _tag: str, v: num }), rec("A", { v: num }), rec("C", { n: num }), rec("Q", { v: num, q: num }), union("U", "A", "C"), rec("MA", { v: num, w: num }), rec("MC", { m: num }), union("M", "MA", "MC")]
    const spread = (type: string, name = "b"): ObjectSource => ({ k: "spread", value: { k: "var", ref: `l:${name}`, type: ref(type), span } }) as unknown as ObjectSource
    const merged = (stored: string, ...after: readonly ObjectSource[]): string => mergedOf(stored, spread("A"), ...after)
    const mergedOf = (stored: string, ...sources: readonly ObjectSource[]): string => {
      const w = { k: "props", fields: [{ name: "w", value: { k: "lit", value: 1, type: num, span } }] } as unknown as ObjectSource
      const { outcome, bodyLines } = translateOne({ expr: { k: "spreadMerge", sources: [w, ...sources], type: ref("MA"), span } }, { params: { b: ref(stored), d: ref("MA") }, types })
      return outcome.status === "emitted" ? bodyLines.join("\n") : outcome.detail
    }
    const given = { k: "props", fields: [{ name: "_tag", value: { k: "lit", value: "A", type: str, span } }] } as unknown as ObjectSource
    const check = 'if b._tag != (TsLean.JsString.ofUtf16 "A") then TsLean.failModel TsLean.ModelError.unsupported'
    expect(merged("S")).toContain(check)
    expect(merged("S", given)).not.toContain("failModel")
    expect(merged("B")).toContain(lacks("_tag", "B"))
    expect(merged("B", given)).toContain("v := ")
    // A later spread gives its own tag, and one that claims no tag decides none.
    expect(merged("S", spread("MA", "d"))).toContain("v := spread_2.v")
    expect(merged("S", spread("MA", "d"))).not.toContain("failModel")
    expect(mergedOf("B", given, spread("Q"))).toContain("v := ")
  })
})
