import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { ConversionSite } from "../../src/convert.ts"

/** The rows of the conversion catalogue (T-FLOW-05), read by two tests: `convert.test.ts` holds the translator to them,
 * and `convert-parity-end-to-end.test.ts` the front end's `missingOnWidening`. A row added here is checked on both sides. */

export const NUM: TsirType = { k: "num" }
export const STR: TsirType = { k: "str" }
export const BOOL: TsirType = { k: "bool" }
export const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
export const lit = (value: string): TsirType => ({ k: "lit", value })
export const array = (elem: TsirType, readonly = false): TsirType => ({ k: "array", elem, readonly })
export const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
export const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
export const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })
export const NIL: TsirType = { k: "undef" }
export const VOID: TsirType = { k: "void" }

export const id = (name: string): string => `t:input.ts#${name}`
const rec = (name: string, fields: ReadonlyArray<readonly [string, TsirType, boolean?]>, tag?: string): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional === true })), exact: false, ...(tag === undefined ? {} : { constants: [{ name: "_tag", value: tag }] }) }) as unknown as TsirTypeDecl
export const R = (name: string): TsirType => ref(id(name))

export const TYPES: readonly TsirTypeDecl[] = [
  rec("Src", [["a", NUM]]),
  rec("Dst", [["a", NUM], ["note", STR, true]]),
  rec("SrcTwin", [["a", NUM]]),
  rec("Strict", [["a", NUM], ["b", NUM]]),
  rec("HoldSrc", [["inner", R("Src")]]),
  rec("HoldDst", [["inner", R("Dst")]]),
  { k: "alias", id: id("AliasDst"), name: "AliasDst", target: R("Dst") },
  { k: "enum", id: id("Color"), name: "Color", members: ["red", "green"] },
  // A union and its variant records (a variant record says its tag among its constants), and separately declared records.
  rec("VarA", [["note", STR, true]], "A"),
  rec("VarB", [["other", NUM, true]], "B"),
  { k: "union", id: id("Tag"), name: "Tag", tagField: "_tag", variants: [{ tag: "A", record: id("VarA") }, { tag: "B", record: id("VarB") }] },
  rec("RA", [["_tag", lit("A")]]),
  rec("RB", [["_tag", lit("B")], ["other", NUM]]),
  rec("RC", [["_tag", lit("C")]]),
  rec("RPlain", [["_tag", STR]]),
  rec("RWithTag", [["_tag", lit("A")], ["note", STR, true]]),
  rec("OtherVarA", [["note", STR]], "A"),
  { k: "union", id: id("OtherTag"), name: "OtherTag", tagField: "_tag", variants: [{ tag: "A", record: id("OtherVarA") }] },
  // T-FLOW-24: a record of the `A` arm's shape with an optional field the arm lacks (a projection would fill it with none).
  rec("RAExtra", [["_tag", lit("A")], ["extra", STR, true]]),
  { k: "alias", id: id("TagAlias"), name: "TagAlias", target: R("Tag") },
  { k: "alias", id: id("MaybeStr"), name: "MaybeStr", target: option(STR) },
] as unknown as TsirTypeDecl[]
export const DECLS = new Map<string, TsirTypeDecl>(TYPES.map((d) => [d.id as string, d]))

export interface Row {
  readonly name: string
  readonly from: TsirType
  readonly to: TsirType
  readonly site?: ConversionSite
}

export const NOTE_NONE = "note := none"
export const mapOf = (value: TsirType, key: TsirType = STR): TsirType => ({ k: "map", key, value }) as TsirType
/** `Record<string, value>`: a string-keyed plain object. */
export const plainOf = (value: TsirType): TsirType => ({ k: "map", key: STR, value, plain: true }) as TsirType
/** `Result<number, never>`, whose Lean term may leave the error type open. */
const RESULT = { k: "lib", model: "pkg:effect/Result#Result", args: [NUM, { k: "lib", model: "lib:ts/never#type", args: [] }] } as TsirType
/** The Lean type of `(n: number) => number` in the probe's scope. */
const FN = "(TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum)"

/** The pairs with a term: its Lean text on a value `v`, and the paths of the fields it fills with `none`. */
export const TERMS: ReadonlyArray<Row & { readonly lean: string; readonly absent: readonly string[] }> = [
  // records of different declarations
  { name: "record → record, an optional slot the source lacks is none", from: R("Src"), to: R("Dst"), lean: `(let x := v; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))`, absent: ["note"] },
  { name: "record → record, a slot the target lacks is dropped", from: R("Dst"), to: R("Src"), lean: "(let x := v; ({ a := x.a } : TsLeanCorpus.Input.Record_Src))", absent: [] },
  { name: "nested record field", from: R("HoldSrc"), to: R("HoldDst"), lean: `(let x := v; ({ inner := (let x := x.inner; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)) } : TsLeanCorpus.Input.Record_HoldDst))`, absent: ["inner.note"] },
  { name: "alias on the target resolves", from: R("Src"), to: R("AliasDst"), lean: `(let x := v; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Alias_AliasDst))`, absent: ["note"] },
  // variant injection
  { name: "the variant record of the union itself is only wrapped in its constructor", from: R("VarA"), to: R("Tag"), lean: "(TsLeanCorpus.Input.Union_Tag.A v)", absent: [] },
  { name: "a separately declared record is rebuilt as the variant its discriminant names (note absent)", from: R("RA"), to: R("Tag"), lean: `(TsLeanCorpus.Input.Union_Tag.A (let x := v; ({ ${NOTE_NONE} } : TsLeanCorpus.Input.Record_VarA)))`, absent: ["note"] },
  { name: "a separately declared record, every variant field present", from: R("RB"), to: R("Tag"), lean: "(TsLeanCorpus.Input.Union_Tag.B (let x := v; ({ other := (some x.other) } : TsLeanCorpus.Input.Record_VarB)))", absent: [] },
  { name: "the variant record of ANOTHER union is rebuilt as the variant of the same tag", from: R("OtherVarA"), to: R("Tag"), lean: `(TsLeanCorpus.Input.Union_Tag.A (let x := v; ({ note := (some x.note) } : TsLeanCorpus.Input.Record_VarA)))`, absent: [] },
  { name: "a variant record into a record that holds the tag: the tag is the variant's own", from: R("VarA"), to: R("RWithTag"), lean: `(let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "A"), note := x.note } : TsLeanCorpus.Input.Record_RWithTag))`, absent: [] },
  // options
  { name: "a value into an option is some", from: NUM, to: option(NUM), lean: "(some v)", absent: [] },
  { name: "undefined into an option is none", from: NIL, to: option(R("Dst")), lean: "none", absent: [] },
  { name: "a record into an option of another declaration is some of the rebuilt record", from: R("Src"), to: option(R("Dst")), lean: `(some (let x := v; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["note"] },
  { name: "option → option of another declaration maps the payload", from: option(R("Src")), to: option(R("Dst")), lean: `(_root_.Option.map (fun x => (let x := x; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))) v)`, absent: ["note"] },
  { name: "an optional slot (target Option T) takes some", from: STR, to: option(STR), lean: "(some v)", absent: [] },
  // T-FLOW-28: the value of an optional void call (`void | undefined`) at a `void` target is discarded
  { name: "void | undefined into void is discarded", from: option(VOID), to: VOID, lean: "(_root_.Function.const _ TsLean.JsVoid.dropped v)", absent: [] },
  // T-P6-262: no reader takes a `void` for `undefined`, so any value is discarded there.
  { name: "number | undefined into void is discarded", from: option(NUM), to: VOID, lean: "(_root_.Function.const _ TsLean.JsVoid.dropped v)", absent: [] },
  { name: "void | null into void is discarded", from: { k: "option", some: VOID, none: "null" }, to: VOID, lean: "(_root_.Function.const _ TsLean.JsVoid.dropped v)", absent: [] },
  { name: "fn: a result number at a void calling result is discarded", from: fn([], NUM), to: fn([], VOID), lean: "(fun () => v () >>= fun r_1 => pure (_root_.Function.const _ TsLean.JsVoid.dropped r_1))", absent: [] },
  { name: "fn: a result void | undefined at a void calling result is discarded", from: fn([], option(VOID)), to: fn([], VOID), lean: "(fun () => v () >>= fun r_1 => pure (_root_.Function.const _ TsLean.JsVoid.dropped r_1))", absent: [] },
  // arrays
  { name: "array → array element-wise", from: array(R("Src")), to: array(R("Dst")), lean: `(_root_.List.map (fun x => (let x := x; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))) v)`, absent: ["[].note"] },
  { name: "array of variants into an array of the union", from: array(R("VarA")), to: array(R("Tag")), lean: "(_root_.List.map (fun x => (TsLeanCorpus.Input.Union_Tag.A x)) v)", absent: [] },
  // tuples (T-P6-166): one match, a member that lands as it is kept, one that is only a nil not read
  { name: "tuple → tuple member by member, every absent path under its member", from: tuple(R("Src"), NUM, array(R("Src"))), to: tuple(R("Dst"), NUM, array(R("Dst"))), lean: `(match v with | (e_1, e_2, e_3) => ((let x := e_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)), e_2, (_root_.List.map (fun x => (let x := x; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))) e_3)))`, absent: ["[].note", "[].[].note"] },
  { name: "a tuple of a nil and a variant: the tuple built is typed, for no member names the payload", from: tuple(NIL, R("VarA")), to: tuple(option(R("Tag")), R("Tag")), lean: "(match v with | (_, e_2) => ((none, (TsLeanCorpus.Input.Union_Tag.A e_2)) : ((Option TsLeanCorpus.Input.Union_Tag) × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple with an option: the tuple matched is typed too", from: tuple(option(STR), R("VarA")), to: tuple(option(STR), R("Tag")), lean: "(match (v : ((Option TsLean.JsString) × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : ((Option TsLean.JsString) × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple with an alias of an option", from: tuple(R("MaybeStr"), R("VarA")), to: tuple(R("MaybeStr"), R("Tag")), lean: "(match (v : (TsLeanCorpus.Input.Alias_MaybeStr × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : (TsLeanCorpus.Input.Alias_MaybeStr × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple with an option inside an array, a tuple", from: tuple(tuple(NUM, array(option(STR))), R("VarA")), to: tuple(tuple(NUM, array(option(STR))), R("Tag")), lean: "(match (v : ((TsLean.JsNum × (List (Option TsLean.JsString))) × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : ((TsLean.JsNum × (List (Option TsLean.JsString))) × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple with a map of options", from: tuple(mapOf(option(NUM)), R("VarA")), to: tuple(mapOf(option(NUM)), R("Tag")), lean: "(match (v : ((TsLean.JsMap (Option TsLean.JsNum)) × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : ((TsLean.JsMap (Option TsLean.JsNum)) × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple of members that name their types, a map and a value of unknown among them, is not typed", from: tuple(mapOf(UNKNOWN_TYPE), tuple(BOOL, STR), R("VarA")), to: tuple(mapOf(UNKNOWN_TYPE), tuple(BOOL, STR), R("Tag")), lean: "(match v with | (e_1, e_2, e_3) => (e_1, e_2, (TsLeanCorpus.Input.Union_Tag.A e_3)))", absent: [] },
  { name: "a tuple with a library value", from: tuple(RESULT, R("VarA")), to: tuple(RESULT, R("Tag")), lean: "(match (v : ((TsLean.Lib.Effect.Either _root_.Empty TsLean.JsNum) × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : ((TsLean.Lib.Effect.Either _root_.Empty TsLean.JsNum) × TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple with a function", from: tuple(fn([NUM], NUM), R("VarA")), to: tuple(fn([NUM], NUM), R("Tag")), lean: `(match (v : (${FN} × TsLeanCorpus.Input.Record_VarA)) with | (e_1, e_2) => ((e_1, (TsLeanCorpus.Input.Union_Tag.A e_2)) : (${FN} × TsLeanCorpus.Input.Union_Tag)))`, absent: [] },
  { name: "a tuple of one nil is typed", from: tuple(NIL), to: tuple(option(R("Tag"))), lean: "(none : ((Option TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a tuple of one member is its member", from: tuple(R("Src")), to: tuple(R("Dst")), lean: `(let x := v; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))`, absent: ["[].note"] },
  // maps (T-P6-176): value by value, the keys and their order kept, typed where no value names the whole type
  { name: "map → map value by value", from: mapOf(R("VarA"), NUM), to: mapOf(R("Tag"), NUM), lean: "(TsLean.JsMap.mk (_root_.List.map (fun p_1 => (p_1.1, (TsLeanCorpus.Input.Union_Tag.A p_1.2))) (TsLean.JsMap.entriesOf v)))", absent: [] },
  { name: "a string-keyed plain object into another", from: plainOf(R("VarA")), to: plainOf(R("Tag")), lean: "(TsLean.JsMap.mk (_root_.List.map (fun p_1 => (p_1.1, (TsLeanCorpus.Input.Union_Tag.A p_1.2))) (TsLean.JsMap.entriesOf v)))", absent: [] },
  { name: "a map of options: the map read and the map built are typed", from: mapOf(option(R("VarA"))), to: mapOf(option(R("Tag"))), lean: "((TsLean.JsMap.mk (_root_.List.map (fun p_1 => (p_1.1, (_root_.Option.map (fun x => (TsLeanCorpus.Input.Union_Tag.A x)) p_1.2))) (TsLean.JsMap.entriesOf (v : (TsLean.JsMap (Option TsLeanCorpus.Input.Record_VarA)))))) : (TsLean.JsMap (Option TsLeanCorpus.Input.Union_Tag)))", absent: [] },
  { name: "a map of maps", from: mapOf(mapOf(R("VarA"))), to: mapOf(mapOf(R("Tag"))), lean: "(TsLean.JsMap.mk (_root_.List.map (fun p_1 => (p_1.1, (TsLean.JsMap.mk (_root_.List.map (fun p_2 => (p_2.1, (TsLeanCorpus.Input.Union_Tag.A p_2.2))) (TsLean.JsMap.entriesOf p_1.2))))) (TsLean.JsMap.entriesOf v)))", absent: [] },
  // functions
  { name: "fn: a 1-parameter value at a 1-parameter calling type, parameter contravariant", from: fn([R("Dst")], NUM), to: fn([R("Src")], NUM), lean: `(fun p_1 => v (let x := p_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(param 1).note"] },
  { name: "fn: the result is covariant", from: fn([], R("Src")), to: fn([], R("Dst")), lean: `(fun () => v () >>= fun r_1 => pure (let x := r_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(result).note"] },
  { name: "fn: two parameters, the second converts", from: fn([NUM, R("Dst")], NUM), to: fn([NUM, R("Src")], NUM), lean: `(fun p_1 p_2 => v p_1 (let x := p_2; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(param 2).note"] },
  { name: "fn: a 1-parameter value at a 3-parameter calling type is converted over ONE parameter (never expanded to 3)", from: fn([R("Dst")], NUM), to: fn([R("Src"), NUM, array(R("Src"))], NUM), lean: `(fun p_1 => v (let x := p_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(param 1).note"] },
  // T-FLOW-06: the calling types the catalogue gives library callbacks (`BUILTIN_FLOW_FACTS`), with the parity of the front
  { name: "library map: the callback's result lands in the result's element (Src → Dst fills note)", from: fn([R("Src")], R("Src")), to: fn([R("Src"), NUM, array(R("Src"))], R("Dst")), lean: `(fun p_1 => v p_1 >>= fun r_2 => pure (let x := r_2; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(result).note"] },
  { name: "library reduce: the accumulator parameter narrows, the result widens to the accumulator", from: fn([R("Src"), R("Src")], R("Src")), to: fn([R("Dst"), R("Src"), NUM, array(R("Src"))], R("Dst")), lean: `(fun p_1 p_2 => v (let x := p_1; ({ a := x.a } : TsLeanCorpus.Input.Record_Src)) p_2 >>= fun r_3 => pure (let x := r_3; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`, absent: ["(result).note"] },
  { name: "library forEach over a Map: the value parameter is converted, key and map are the callback's own or absent", from: fn([R("Dst"), STR], NUM), to: fn([R("Src"), STR, array(R("Src"))], NUM), lean: `(fun p_1 p_2 => v (let x := p_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)) p_2)`, absent: ["(param 1).note"] },
  { name: "fn: three parameters, the third is an array", from: fn([NUM, NUM, array(R("Dst"))], NUM), to: fn([NUM, NUM, array(R("Src"))], NUM), lean: `(fun p_1 p_2 p_3 => v p_1 p_2 (_root_.List.map (fun x => (let x := x; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))) p_3))`, absent: ["(param 3).[].note"] },
]

/** The pairs that need no term. */
export const IDENTITIES: readonly Row[] = [
  { name: "the same type", from: R("Src"), to: R("Src") },
  { name: "readonly and mutable arrays", from: array(NUM, true), to: array(NUM) },
  { name: "a literal and its carrier", from: lit("x"), to: STR },
  { name: "an enum and a string", from: R("Color"), to: STR },
  { name: "two declarations of one record shape", from: R("Src"), to: R("SrcTwin") },
  { name: "an alias and its target", from: R("AliasDst"), to: R("Dst") },
  { name: "a union into itself", from: R("Tag"), to: R("Tag") },
  { name: "a tuple and a readonly tuple of members of one Lean type", from: tuple(lit("x"), R("Src")), to: { k: "tuple", elems: [STR, R("SrcTwin")], readonly: true } },
  { name: "a tuple whose only other member type is a function of fewer parameters", from: tuple(fn([NUM], NUM), STR), to: tuple(fn([NUM, NUM], NUM), STR) },
  { name: "a map whose value type is a function of fewer parameters", from: mapOf(fn([NUM], NUM)), to: mapOf(fn([NUM, NUM], NUM)) },
  { name: "option → option of the same payload", from: option(R("Src")), to: option(R("Src")) },
  { name: "fn → fn of the same types", from: fn([R("Src")], NUM), to: fn([R("Src")], NUM) },
  { name: "fn: a value of fewer parameters than its calling type, nothing to convert", from: fn([NUM], NUM), to: fn([NUM, NUM, NUM], NUM) },
]

/** T-P6-108: two sources for the record member of `StringOrOptions` in `mod`, the module of the `primitive-or-record-union`
 * fixture: a record that lacks its optional field `size`, and another union with that record. `module` is `mod` with both. */
export function recordMemberSources(mod: TsirModule): { readonly sources: readonly TsirTypeDecl[]; readonly to: TsirType; readonly module: TsirModule } {
  const at = (name: string): string => `t:${mod.path}#${name}`
  const plain = { k: "record", id: at("Plain"), name: "Plain", fields: [{ name: "text", type: STR, optional: false }], exact: false } as unknown as TsirTypeDecl
  const from = { k: "typeofUnion", id: at("StringOrPlain"), name: "StringOrPlain", members: [STR, ref(at("Plain"))] } as unknown as TsirTypeDecl
  return { sources: [plain, from], to: ref(at("StringOrOptions")), module: { ...mod, types: [...mod.types, plain, from], functions: [mod.functions[0]!], constants: [] } }
}
