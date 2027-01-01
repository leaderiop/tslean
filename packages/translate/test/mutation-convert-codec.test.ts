import { describe, expect, it } from "vitest"
import type { TsirConst, TsirModule, TsirType, TsirTypeDecl, ValueForm } from "@ts-lean/tsir"
import { FORM_REFUSALS } from "@ts-lean/tsir"
import { CodecRefused, codecBlock, codecClashProblems, codecView, declCodecRefusal, leanCodec, leanDecoder, leanEncoder, leanKeyKind } from "../src/codec.ts"
import type { CodecView } from "../src/codec.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** In-process coverage of the codec renderer (`src/codec.ts`, T-VAL-05, D-04 Decision 5, EL-COMP-009 §7.3) for the Stryker
 * run of the `convert` area (T-P2-73). `codec-block.test.ts` pins the block's placement, its order and the refusal
 * comments; this file pins what each rule renders:
 * - one `TsLean.Oracle` combinator per value form, encoder and decoder; a tuple right-nested (`encTupCons` … `encTupLast`,
 *   `decTuple n`); a key form's `KeyKind`; a union of primitive members dispatches on the value's kind;
 * - the STRUCTURAL encoder (`encS_`, the unguided capture of Node) for every union, every record with a constant and every record that holds one, through
 *   a tuple, a map, a list, an option or another record, whatever the declaration order; the typed one elsewhere;
 * - a record's pair (an optional field through `optEnc`/`optField`, an empty record's unused binders), a union's pair
 *   (`variant`, the `malformed` fallback, `encTagged` with the tag field), plain `def`s outside a recursive group and one
 *   `mutual` block of `partial def`s for a self-recursive record, a comment for a declaration with no codec;
 * - the refusals: a lone surrogate in a name, a reference to a declaration with no codec, a variant with no codec;
 * - `TSL-E510`: a module `<m>/codec.ts` whose names clash with the codecs of `<m>.ts`. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const id = (name: string, path = "p.ts"): string => `t:${path}#${name}`
const R = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType
const rec = (name: string, fields: ReadonlyArray<readonly [string, TsirType, boolean?]>, path = "p.ts"): TsirTypeDecl =>
  ({ k: "record", id: id(name, path), name, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional === true })), exact: true }) as unknown as TsirTypeDecl
const union = (name: string, tagField: string, variants: ReadonlyArray<readonly [string, string]>): TsirTypeDecl =>
  ({ k: "union", id: id(name), name, tagField, variants: variants.map(([tag, record]) => ({ tag, record: id(record) })) }) as unknown as TsirTypeDecl

/** Declared out of dependency order on purpose: Outer before Mid, Mid before U. */
const TYPES: readonly TsirTypeDecl[] = [
  rec("Leaf", [["n", NUM], ["s", STR, true]]),
  rec("Empty", []),
  rec("Outer", [["m", R("Mid")]]),
  rec("Mid", [["t", { k: "tuple", elems: [NUM, R("U")], readonly: false } as TsirType]]),
  rec("MapU", [["m", { k: "map", key: STR, value: R("U") } as TsirType]]),
  rec("UA", [["a", NUM]]),
  rec("UB", [["b", R("Leaf"), true]]),
  union("U", "kind", [["A", "UA"], ["B", "UB"]]),
  rec("Self", [["next", R("Self"), true]]),
  rec("Odd", [["\uD800", NUM]]),
  rec("OddSelf", [["o", R("Odd")], ["me", R("OddSelf"), true]]),
  { k: "enum", id: id("E"), name: "E", members: ["x", "y"] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: id("SN"), name: "SN", members: [STR, NUM, BOOL] } as unknown as TsirTypeDecl,
]

function viewOf(types: readonly TsirTypeDecl[] = TYPES, extra: readonly TsirModule[] = []): { readonly view: CodecView; readonly mod: TsirModule; readonly program: ReturnType<typeof indexProgram> } {
  const mod = moduleOf("p.ts", { types, functions: [functionOf("p.ts", "f", { result: NUM, body: [] })] })
  const program = indexProgram([mod, ...extra])
  return { view: codecView(program, leanNames(program, DEFAULT_LEAN_ROOT)), mod, program }
}

const O = "TsLean.Oracle"
const C = "TsLeanCorpus.P.Codec"

describe("the <Module>.Codec block, rule by rule (codecBlock)", () => {
  it("renders every record and union of the module: typed and structural encoders, decoders, plain and mutual groups, refusal notes", () => {
    const { view, mod } = viewOf()
    expect(codecBlock(mod, view)).toEqual([
    "namespace TsLeanCorpus.P.Codec",
    "  -- codecs of p.ts's records and unions (T-VAL-05) — do not edit",
    "  -- no codec for Odd: the name \"\\ud800\" contains a lone surrogate",
    "  -- no codec for OddSelf: type Odd has no codec: the name \"\\ud800\" contains a lone surrogate",
    "  /-- `Leaf` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_Leaf (x : TsLeanCorpus.P.Record_Leaf) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"n\", TsLean.Oracle.encNum x.n)] ++ TsLean.Oracle.optEnc \"s\" TsLean.Oracle.encStr x.s)",
    "  /-- `{rec}` → `Leaf`: declared fields only, required fields present. -/",
    "  def dec_Record_Leaf (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_Leaf := do",
    "    let fields ← TsLean.Oracle.recFields [\"n\", \"s\"] v",
    "    let f0 ← TsLean.Oracle.reqField fields \"n\" TsLean.Oracle.decNum",
    "    let f1 ← TsLean.Oracle.optField fields \"s\" TsLean.Oracle.decStr",
    "    pure ({ n := f0, s := f1 } : TsLeanCorpus.P.Record_Leaf)",
    "  /-- `Empty` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_Empty (_x : TsLeanCorpus.P.Record_Empty) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([])",
    "  /-- `{rec}` → `Empty`: declared fields only, required fields present. -/",
    "  def dec_Record_Empty (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_Empty := do",
    "    let _fields ← TsLean.Oracle.recFields [] v",
    "    pure ({  } : TsLeanCorpus.P.Record_Empty)",
    "  /-- `UA` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_UA (x : TsLeanCorpus.P.Record_UA) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"a\", TsLean.Oracle.encNum x.a)])",
    "  /-- `{rec}` → `UA`: declared fields only, required fields present. -/",
    "  def dec_Record_UA (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_UA := do",
    "    let fields ← TsLean.Oracle.recFields [\"a\"] v",
    "    let f0 ← TsLean.Oracle.reqField fields \"a\" TsLean.Oracle.decNum",
    "    pure ({ a := f0 } : TsLeanCorpus.P.Record_UA)",
    "  /-- `UA` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/",
    "  def encS_Record_UA (x : TsLeanCorpus.P.Record_UA) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"kind\", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 \"A\"))] ++ [(\"a\", TsLean.Oracle.encNum x.a)])",
    "  /-- `UB` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_UB (x : TsLeanCorpus.P.Record_UB) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV (TsLean.Oracle.optEnc \"b\" TsLeanCorpus.P.Codec.enc_Record_Leaf x.b)",
    "  /-- `{rec}` → `UB`: declared fields only, required fields present. -/",
    "  def dec_Record_UB (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_UB := do",
    "    let fields ← TsLean.Oracle.recFields [\"b\"] v",
    "    let f0 ← TsLean.Oracle.optField fields \"b\" TsLeanCorpus.P.Codec.dec_Record_Leaf",
    "    pure ({ b := f0 } : TsLeanCorpus.P.Record_UB)",
    "  /-- `UB` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/",
    "  def encS_Record_UB (x : TsLeanCorpus.P.Record_UB) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"kind\", TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 \"B\"))] ++ TsLean.Oracle.optEnc \"b\" TsLeanCorpus.P.Codec.enc_Record_Leaf x.b)",
    "  /-- `U` → `{variant: [tag, rec]}` (§4; the tag is the constructor). -/",
    "  def enc_Union_U : TsLeanCorpus.P.Union_U → TsLean.TslValue",
    "    | .A r => TsLean.TslValue.variant \"A\" (TsLeanCorpus.P.Codec.enc_Record_UA r)",
    "    | .B r => TsLean.TslValue.variant \"B\" (TsLeanCorpus.P.Codec.enc_Record_UB r)",
    "  /-- `{variant}` → `U`: an undeclared tag is malformed. -/",
    "  def dec_Union_U (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Union_U :=",
    "    match v with",
    "    | .variant \"A\" r => TsLeanCorpus.P.Union_U.A <$> TsLeanCorpus.P.Codec.dec_Record_UA r",
    "    | .variant \"B\" r => TsLeanCorpus.P.Union_U.B <$> TsLeanCorpus.P.Codec.dec_Record_UB r",
    "    | v => TsLean.Oracle.malformed \"a variant of U\" v",
    "  /-- `U` → the structural encoding an unguided capture of the value gives: that of the variant's record, its tag included, no `{variant}` wrapper. -/",
    "  def encS_Union_U : TsLeanCorpus.P.Union_U → TsLean.TslValue",
    "    | .A r => TsLeanCorpus.P.Codec.encS_Record_UA r",
    "    | .B r => TsLeanCorpus.P.Codec.encS_Record_UB r",
    "  /-- `Mid` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_Mid (x : TsLeanCorpus.P.Record_Mid) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"t\", (TsLean.Oracle.encTuple (TsLean.Oracle.encTupCons TsLean.Oracle.encNum (TsLean.Oracle.encTupLast TsLeanCorpus.P.Codec.enc_Union_U))) x.t)])",
    "  /-- `{rec}` → `Mid`: declared fields only, required fields present. -/",
    "  def dec_Record_Mid (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_Mid := do",
    "    let fields ← TsLean.Oracle.recFields [\"t\"] v",
    "    let f0 ← TsLean.Oracle.reqField fields \"t\" (TsLean.Oracle.decTuple 2 (TsLean.Oracle.decTupCons TsLean.Oracle.decNum (TsLean.Oracle.decTupLast TsLeanCorpus.P.Codec.dec_Union_U)))",
    "    pure ({ t := f0 } : TsLeanCorpus.P.Record_Mid)",
    "  /-- `Mid` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/",
    "  def encS_Record_Mid (x : TsLeanCorpus.P.Record_Mid) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"t\", (TsLean.Oracle.encTuple (TsLean.Oracle.encTupCons TsLean.Oracle.encNum (TsLean.Oracle.encTupLast TsLeanCorpus.P.Codec.encS_Union_U))) x.t)])",
    "  /-- `Outer` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_Outer (x : TsLeanCorpus.P.Record_Outer) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"m\", TsLeanCorpus.P.Codec.enc_Record_Mid x.m)])",
    "  /-- `{rec}` → `Outer`: declared fields only, required fields present. -/",
    "  def dec_Record_Outer (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_Outer := do",
    "    let fields ← TsLean.Oracle.recFields [\"m\"] v",
    "    let f0 ← TsLean.Oracle.reqField fields \"m\" TsLeanCorpus.P.Codec.dec_Record_Mid",
    "    pure ({ m := f0 } : TsLeanCorpus.P.Record_Outer)",
    "  /-- `Outer` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/",
    "  def encS_Record_Outer (x : TsLeanCorpus.P.Record_Outer) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"m\", TsLeanCorpus.P.Codec.encS_Record_Mid x.m)])",
    "  /-- `MapU` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "  def enc_Record_MapU (x : TsLeanCorpus.P.Record_MapU) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"m\", (TsLean.Oracle.encMap TsLeanCorpus.P.Codec.enc_Union_U) x.m)])",
    "  /-- `{rec}` → `MapU`: declared fields only, required fields present. -/",
    "  def dec_Record_MapU (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_MapU := do",
    "    let fields ← TsLean.Oracle.recFields [\"m\"] v",
    "    let f0 ← TsLean.Oracle.reqField fields \"m\" (TsLean.Oracle.decMap TsLean.Oracle.KeyKind.str TsLeanCorpus.P.Codec.dec_Union_U)",
    "    pure ({ m := f0 } : TsLeanCorpus.P.Record_MapU)",
    "  /-- `MapU` → the structural `{rec}` an unguided capture of the value gives: its constants too, and a union field is its variant's record. -/",
    "  def encS_Record_MapU (x : TsLeanCorpus.P.Record_MapU) : TsLean.TslValue :=",
    "    TsLean.TslValue.recV ([(\"m\", (TsLean.Oracle.encMap TsLeanCorpus.P.Codec.encS_Union_U) x.m)])",
    "  mutual",
    "    /-- `Self` → `{rec}` in declaration order (§4); an absent optional field stays absent. -/",
    "    partial def enc_Record_Self (x : TsLeanCorpus.P.Record_Self) : TsLean.TslValue :=",
    "      TsLean.TslValue.recV (TsLean.Oracle.optEnc \"next\" TsLeanCorpus.P.Codec.enc_Record_Self x.next)",
    "    /-- `{rec}` → `Self`: declared fields only, required fields present. -/",
    "    partial def dec_Record_Self (v : TsLean.TslValue) : Except TsLean.Oracle.DecodeError TsLeanCorpus.P.Record_Self := do",
    "      let fields ← TsLean.Oracle.recFields [\"next\"] v",
    "      let f0 ← TsLean.Oracle.optField fields \"next\" TsLeanCorpus.P.Codec.dec_Record_Self",
    "      pure ({ next := f0 } : TsLeanCorpus.P.Record_Self)",
    "  end",
    "end TsLeanCorpus.P.Codec",    ])
  })

  it("the structural set: every union, its variants, and every record that holds one through a tuple, a map or another record, in any order", () => {
    const { view } = viewOf()
    expect([...view.structural].sort()).toEqual([id("MapU"), id("Mid"), id("Outer"), id("U"), id("UA"), id("UB")])
    expect(view.refused.get(id("Odd"))).toBe('the name "\\ud800" contains a lone surrogate')
    expect(view.refused.get(id("OddSelf"))).toBe('type Odd has no codec: the name "\\ud800" contains a lone surrogate')
    expect([...view.refused.keys()].sort()).toEqual([id("Odd"), id("OddSelf")])
  })

  it("a record that holds a union through a list or an option is structural too; a refused union is not", () => {
    const types = [
      rec("UA", [["a", NUM]]),
      union("U", "kind", [["A", "UA"]]),
      rec("Lst", [["xs", { k: "array", elem: R("U"), readonly: false } as TsirType]]),
      rec("Opt", [["o", { k: "option", some: R("U"), none: "undef" } as TsirType]]),
      rec("Plain", [["n", NUM]]),
      rec("Odd", [["\uD800", NUM]]),
      union("Bad", "kind", [["O", "Odd"]]),
      rec("HoldBad", [["b", R("Bad")]]),
    ]
    const { view } = viewOf(types)
    expect([...view.structural].sort()).toEqual([id("Lst"), id("Opt"), id("U"), id("UA")])
  })

  it("is memoised per program: one program, one view", () => {
    const { program } = viewOf()
    const names = leanNames(program, DEFAULT_LEAN_ROOT)
    expect(codecView(program, names)).toBe(codecView(program, names))
  })

  it("a module with only declarations that have no codec still opens the namespace with their notes", () => {
    const types = [rec("Odd", [["\uD800", NUM]])]
    const { view, mod } = viewOf(types)
    expect(codecBlock(mod, view)).toEqual([`namespace ${C}`, "  -- codecs of p.ts's records and unions (T-VAL-05) — do not edit", '  -- no codec for Odd: the name "\\ud800" contains a lone surrogate', `end ${C}`])
  })

  it("a union whose variant record has no codec, or whose tag holds a lone surrogate, has none", () => {
    const types = [rec("Odd", [["\uD800", NUM]]), rec("Ok", [["n", NUM]]), union("V", "kind", [["G", "Ok"], ["O", "Odd"]]), union("W", "kind", [["\uDC00", "Ok"]])]
    const { view } = viewOf(types)
    expect(declCodecRefusal(types[2]!, view)).toBe('variant O of V has no codec: the name "\\ud800" contains a lone surrogate')
    expect(declCodecRefusal(types[3]!, view)).toBe('the name "\\udc00" contains a lone surrogate')
    expect(declCodecRefusal(types[1]!, view)).toBeNull()
  })

  it("declCodecRefusal: the codec's own reason first, the Lean spelling's next, null for a kind with no codec", () => {
    const types = [rec("Big", [["x", { k: "bigint" } as TsirType]]), ...TYPES]
    const { view } = viewOf(types)
    expect(declCodecRefusal(types[0]!, view)).toBe(`field x: ${FORM_REFUSALS.bigint}`)
    expect(declCodecRefusal(TYPES.find((d) => d.name === "E")!, view)).toBeNull()
    expect(declCodecRefusal(TYPES.find((d) => d.name === "SN")!, view)).toBeNull()
    expect(declCodecRefusal(TYPES.find((d) => d.name === "Odd")!, view)).toBe('the name "\\ud800" contains a lone surrogate')
  })
})

/** The type of a tuple form whose tuple is a product: no codec reads more of it. */
const NO_TYPE: TsirType = { k: "tuple", elems: [], readonly: true }

describe("the encoder and decoder of each value form (leanEncoder, leanDecoder)", () => {
  const ROWS: readonly (readonly [string, ValueForm, string, string])[] = [
    ["num", { k: "num" }, `${O}.encNum`, `${O}.decNum`],
    ["a number literal", { k: "numLit", value: 2 }, `${O}.encNum`, `(${O}.decLitNum (TsLean.JsNum.int 2))`],
    ["str", { k: "str" }, `${O}.encStr`, `${O}.decStr`],
    ["one string literal", { k: "strIn", members: ["a"] }, `${O}.encStr`, `(${O}.decLitStr "a")`],
    ["a string enum", { k: "strIn", members: ["a", "b"] }, `${O}.encStr`, `(${O}.decEnum ["a", "b"])`],
    ["bool", { k: "bool" }, `${O}.encBool`, `${O}.decBool`],
    ["true", { k: "boolLit", value: true }, `${O}.encBool`, `(${O}.decLitBool true)`],
    ["false", { k: "boolLit", value: false }, `${O}.encBool`, `(${O}.decLitBool false)`],
    ["undefined", { k: "undef" }, `${O}.encUnit`, `${O}.decUnit`],
    ["a list", { k: "list", elem: { k: "num" } }, `(${O}.encList ${O}.encNum)`, `(${O}.decList ${O}.decNum)`],
    ["an option", { k: "option", some: { k: "str" } }, `(${O}.encOption ${O}.encStr)`, `(${O}.decOption ${O}.decStr)`],
    ["a map", { k: "map", key: { k: "str" }, value: { k: "num" } }, `(${O}.encMap ${O}.encNum)`, `(${O}.decMap ${O}.KeyKind.str ${O}.decNum)`],
    ["a set", { k: "set", key: { k: "num" } }, `${O}.encSet`, `(${O}.decSet ${O}.KeyKind.num)`],
    ["the empty tuple", { k: "tuple", elems: [], type: NO_TYPE }, `${O}.encTuple0`, `${O}.decTuple0`],
    ["a one-element tuple", { k: "tuple", elems: [{ k: "num" }], type: NO_TYPE }, `(${O}.encTuple (${O}.encTupLast ${O}.encNum))`, `(${O}.decTuple 1 (${O}.decTupLast ${O}.decNum))`],
    [
      "a three-element tuple",
      { k: "tuple", elems: [{ k: "num" }, { k: "str" }, { k: "bool" }], type: NO_TYPE },
      `(${O}.encTuple (${O}.encTupCons ${O}.encNum (${O}.encTupCons ${O}.encStr (${O}.encTupLast ${O}.encBool))))`,
      `(${O}.decTuple 3 (${O}.decTupCons ${O}.decNum (${O}.decTupCons ${O}.decStr (${O}.decTupLast ${O}.decBool))))`,
    ],
    ["a record", { k: "record", decl: id("Leaf") } as ValueForm, `${C}.enc_Record_Leaf`, `${C}.dec_Record_Leaf`],
    ["a union", { k: "union", decl: id("U") } as ValueForm, `${C}.enc_Union_U`, `${C}.dec_Union_U`],
    ["a library or opaque value", { k: "raw" }, `${O}.encRaw`, `${O}.decRaw`],
  ]

  it.each(ROWS)("%s", (_name, form, enc, dec) => {
    const { view } = viewOf()
    expect(leanEncoder(form, view)).toBe(enc)
    expect(leanDecoder(form, view)).toBe(dec)
    expect(leanCodec(form, view)).toEqual({ enc, dec })
  })

  it("the structural encoder of a union or a structural record is its encS, inside every container; a plain record keeps enc", () => {
    const { view } = viewOf()
    const U: ValueForm = { k: "union", decl: id("U") } as ValueForm
    const mid: ValueForm = { k: "record", decl: id("Mid") } as ValueForm
    const leaf: ValueForm = { k: "record", decl: id("Leaf") } as ValueForm
    expect(leanEncoder(U, view, "structural")).toBe(`${C}.encS_Union_U`)
    expect(leanEncoder(mid, view, "structural")).toBe(`${C}.encS_Record_Mid`)
    expect(leanEncoder(mid, view, "typed")).toBe(`${C}.enc_Record_Mid`)
    expect(leanEncoder(leaf, view, "structural")).toBe(`${C}.enc_Record_Leaf`)
    expect(leanEncoder({ k: "list", elem: U }, view, "structural")).toBe(`(${O}.encList ${C}.encS_Union_U)`)
    expect(leanEncoder({ k: "option", some: mid }, view, "structural")).toBe(`(${O}.encOption ${C}.encS_Record_Mid)`)
    expect(leanEncoder({ k: "map", key: { k: "str" }, value: U }, view, "structural")).toBe(`(${O}.encMap ${C}.encS_Union_U)`)
    expect(leanEncoder({ k: "tuple", elems: [U], type: NO_TYPE }, view, "structural")).toBe(`(${O}.encTuple (${O}.encTupLast ${C}.encS_Union_U))`)
    expect(leanEncoder({ k: "list", elem: U }, view)).toBe(`(${O}.encList ${C}.enc_Union_U)`)
  })

  it("a union of primitive members: the member's own encoder by constructor; the decoder dispatches on the value's kind", () => {
    const { view, program } = viewOf()
    const form = (program.facts.codec.form(R("SN")) as { readonly form: ValueForm }).form
    const SN = "TsLeanCorpus.P.Sum_SN"
    const enc = `(fun (x : ${SN}) => match x with | ${SN}.string v => ${O}.encStr v | ${SN}.number v => ${O}.encNum v | ${SN}.boolean v => ${O}.encBool v)`
    expect(leanEncoder(form, view)).toBe(enc)
    expect(leanEncoder(form, view, "structural")).toBe(enc)
    expect(leanDecoder(form, view)).toBe(
      `(fun (v : TsLean.TslValue) => match v with | TsLean.TslValue.str _ => ${SN}.string <$> ${O}.decStr v | TsLean.TslValue.int _ | TsLean.TslValue.negZero | TsLean.TslValue.frac _ | TsLean.TslValue.nan | TsLean.TslValue.posInf | TsLean.TslValue.negInf => ${SN}.number <$> ${O}.decNum v | TsLean.TslValue.bool _ => ${SN}.boolean <$> ${O}.decBool v | _ => ${O}.malformed "a string or number or boolean (SN)" v)`,
    )
  })

  it("a typeofUnion form naming another kind of declaration is an internal error", () => {
    const { view } = viewOf()
    const form = { k: "typeofUnion", decl: id("Leaf"), members: [] } as unknown as ValueForm
    expect(() => leanEncoder(form, view)).toThrow(`ts-lean internal error: ${id("Leaf")} is not a typeofUnion declaration`)
    expect(() => leanDecoder(form, view)).toThrow(`ts-lean internal error: ${id("Leaf")} is not a typeofUnion declaration`)
  })

  it("a reference to a declaration with no codec is refused with the codec's text, in both directions", () => {
    const { view } = viewOf()
    const odd: ValueForm = { k: "record", decl: id("Odd") } as ValueForm
    const text = FORM_REFUSALS.noCodec("Odd", 'the name "\\ud800" contains a lone surrogate')
    expect(() => leanEncoder(odd, view)).toThrow(CodecRefused)
    expect(() => leanEncoder({ k: "list", elem: odd }, view)).toThrow(text)
    expect(() => leanDecoder(odd, view)).toThrow(text)
    // a refused id the view has no declaration of is named by its id
    const ghost = { ...view, refused: new Map([[id("Ghost"), "why"]]) }
    expect(() => leanDecoder({ k: "record", decl: id("Ghost") } as ValueForm, ghost)).toThrow(FORM_REFUSALS.noCodec(id("Ghost"), "why"))
  })

  it("a lone surrogate in a literal has no Lean String: the decoder and the key kind are refused", () => {
    const { view } = viewOf()
    expect(() => leanDecoder({ k: "strIn", members: ["\uD800"] }, view)).toThrow(CodecRefused)
    expect(() => leanDecoder({ k: "strIn", members: ["ok", "\uDC00x"] }, view)).toThrow('the name "\\udc00x" contains a lone surrogate')
    expect(() => leanKeyKind({ k: "strIn", members: ["\uD800"] })).toThrow(CodecRefused)
    // a well-formed pair is fine
    expect(leanDecoder({ k: "strIn", members: ["😀"] }, view)).toBe(`(${O}.decLitStr "😀")`)
  })

  it("a record or union form whose id names no module is an internal error", () => {
    const { view } = viewOf()
    expect(() => leanEncoder({ k: "record", decl: "bogus" } as unknown as ValueForm, view)).toThrow("ts-lean internal error: bogus is not a declaration id")
  })
})

describe("the KeyKind of each key form (leanKeyKind)", () => {
  it.each([
    [{ k: "num" }, `${O}.KeyKind.num`],
    [{ k: "str" }, `${O}.KeyKind.str`],
    [{ k: "bool" }, `${O}.KeyKind.bool`],
    [{ k: "any" }, `${O}.KeyKind.any`],
    [{ k: "strIn", members: ["x", "y"] }, `(${O}.KeyKind.strIn ["x", "y"])`],
    [{ k: "numIn", members: [1, -2] }, `(${O}.KeyKind.numIn [(TsLean.JsNum.int 1), (TsLean.JsNum.int (-2))])`],
    [{ k: "boolIn", members: [true, false] }, `(${O}.KeyKind.boolIn [true, false])`],
  ] as const)("%j", (key, text) => {
    expect(leanKeyKind(key as never)).toBe(text)
  })
})

describe("a module whose Lean module is another module's codec namespace (codecClashProblems, TSL-E510)", () => {
  const SPAN = { file: "p/codec.ts", start: 0, end: 0, line: 1, column: 1 }
  const constant = (path: string, name: string): TsirConst => ({ id: `v:${path}#${name}`, name, exported: true, type: NUM, value: { k: "lit", value: 1, type: NUM, span: SPAN }, span: SPAN }) as unknown as TsirConst
  const holder = moduleOf("p.ts", { types: [rec("R", [["n", NUM]]), rec("S", [["n", NUM]])] })
  const problemsOf = (modules: readonly TsirModule[], skip: ReadonlySet<string> = new Set()) => {
    const program = indexProgram(modules)
    return codecClashProblems(program, codecView(program, leanNames(program, DEFAULT_LEAN_ROOT)), skip)
  }

  it("a function and a constant that define a codec name of the holder clash, listed sorted, once per module", () => {
    const clashing = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "enc_Record_S", { result: NUM, body: [] }), functionOf("p/codec.ts", "fine", { result: NUM, body: [] })], constants: [constant("p/codec.ts", "dec_Record_R")] })
    expect(problemsOf([holder, clashing])).toEqual([
      { code: "TSL-E510", module: "p/codec.ts", message: "module p/codec.ts maps to the Lean module <Root>.P.Codec, the namespace of the codecs of module p.ts, and both define dec_Record_R, enc_Record_S: rename the file" },
    ])
  })

  it("no clash: names the codecs do not define, a codec module with no holder, a namespace of another case, a skipped module", () => {
    const fine = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "enc_Record_T", { result: NUM, body: [] })] })
    expect(problemsOf([holder, fine])).toEqual([])
    const orphan = moduleOf("q/codec.ts", { functions: [functionOf("q/codec.ts", "enc_Record_R", { result: NUM, body: [] })] })
    expect(problemsOf([holder, orphan])).toEqual([])
    const upper = moduleOf("p/CODEC.ts", { functions: [functionOf("p/CODEC.ts", "enc_Record_R", { result: NUM, body: [] })] })
    expect(problemsOf([holder, upper])).toEqual([])
    const clashing = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "enc_Record_R", { result: NUM, body: [] })] })
    expect(problemsOf([holder, clashing], new Set(["p/codec.ts"]))).toEqual([])
    expect(problemsOf([holder, clashing], new Set(["p.ts"]))).toEqual([])
    expect(problemsOf([holder, clashing])).toHaveLength(1)
  })

  it("the codec names a holder defines are read from its block: a partial def of a recursive group clashes too", () => {
    const recursive = moduleOf("p.ts", { types: [rec("T", [["next", { k: "ref", decl: id("T") } as TsirType, true]])] })
    const clashing = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "dec_Record_T", { result: NUM, body: [] }), functionOf("p/codec.ts", "mutual", { result: NUM, body: [] })] })
    expect(problemsOf([recursive, clashing]).map((p) => p.message)).toEqual([
      "module p/codec.ts maps to the Lean module <Root>.P.Codec, the namespace of the codecs of module p.ts, and both define dec_Record_T: rename the file",
    ])
  })

  it("two codec modules of two holders are each judged against their own holder, in path order", () => {
    const other = moduleOf("a.ts", { types: [rec("R", [["n", NUM]], "a.ts")] })
    const aCodec = moduleOf("a/codec.ts", { functions: [functionOf("a/codec.ts", "enc_Record_R", { result: NUM, body: [] })] })
    const pCodec = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "enc_Record_R", { result: NUM, body: [] })] })
    expect(problemsOf([pCodec, holder, aCodec, other]).map((p) => p.module)).toEqual(["a/codec.ts", "p/codec.ts"])
  })
})

describe("the block's structure on further shapes (codecBlock)", () => {
  const encLines = (block: readonly string[]): readonly string[] => block.filter((l) => /^\s*(partial )?def /.test(l)).map((l) => l.trim())

  it("a module that declares no record or union has no block at all", () => {
    const types = [{ k: "enum", id: id("E"), name: "E", members: ["x"] } as unknown as TsirTypeDecl]
    const { view, mod } = viewOf(types)
    expect(codecBlock(mod, view)).toEqual([])
  })

  it("two records that refer to each other are one mutual block of partial defs, listed in declaration order", () => {
    for (const types of [
      [rec("A", [["b", R("B"), true]]), rec("B", [["a", R("A"), true]])],
      [rec("B", [["a", R("A"), true]]), rec("A", [["b", R("B"), true]])],
    ]) {
      const { view, mod } = viewOf(types)
      const block = codecBlock(mod, view)
      const first = types[0]!.name
      const second = types[1]!.name
      expect(block.filter((l) => l.trim() === "mutual")).toHaveLength(1)
      expect(block.filter((l) => l.trim() === "end")).toHaveLength(1)
      expect(encLines(block).map((l) => l.split(" ").slice(0, 3).join(" "))).toEqual([
        `partial def enc_Record_${first}`,
        `partial def dec_Record_${first}`,
        `partial def enc_Record_${second}`,
        `partial def dec_Record_${second}`,
      ])
    }
  })

  it("a reference to a declaration the program does not have is skipped, and the record that holds it is a note", () => {
    const types = [rec("Dangling", [["x", R("Missing")]]), rec("Ok", [["n", NUM]])]
    const { view, mod } = viewOf(types)
    const block = codecBlock(mod, view)
    expect(block.filter((l) => l.startsWith("  -- no codec for ")).map((l) => l.split(":")[0])).toEqual(["  -- no codec for Dangling"])
    expect(encLines(block).map((l) => l.split(" ")[1])).toEqual(["enc_Record_Ok", "dec_Record_Ok"])
  })

  it("a union whose variant record is structural uses that record's structural encoder in its own", () => {
    const types = [rec("WA", [["n", NUM]]), union("W", "kind", [["A", "WA"]]), rec("VB", [["w", R("W")]]), union("V", "type", [["B", "VB"]])]
    const { view, mod } = viewOf(types)
    const block = codecBlock(mod, view)
    expect(block).toContain(`    | .B r => ${C}.encS_Record_VB r`)
    expect(block).toContain(`    | .B r => TsLean.TslValue.variant "B" (${C}.enc_Record_VB r)`)
  })

  it("the structural encoder of a record writes its constants, and a union the tag that its variant does not say (T-P6-279)", () => {
    const constants = [{ name: "live", value: false }, { name: "type", value: "\uD800" }]
    const types = [{ ...rec("Own", [["n", NUM]]), constants }, rec("Shared", [["n", NUM]]), union("V", "t", [["a", "Shared"], ["b", "Own"]]), union("W", "t", [["z", "Shared"]]), rec("Kept", [["t", STR]]), union("K", "t", [["k", "Kept"]])] as unknown as TsirTypeDecl[]
    const { view, mod } = viewOf(types)
    const block = codecBlock(mod, view)
    expect([...view.structural].sort()).toEqual([id("K"), id("Own"), id("V"), id("W")])
    expect(block).toContain(`    TsLean.TslValue.recV ([("live", ${O}.encBool _root_.Bool.false), ("type", ${O}.encStr (TsLean.JsString.ofUnits #[55296])), ("t", ${O}.encStr (TsLean.JsString.ofUtf16 "b"))] ++ [("n", ${O}.encNum x.n)])`)
    // The typed encoder and the decoder have the fields only: the type says the rest.
    expect(block).toContain(`    TsLean.TslValue.recV ([("n", ${O}.encNum x.n)])`)
    // A record with two tags in one field says neither, and one that keeps the tag as a field has it.
    expect(block).toContain(`    | .a r => ${O}.encTagged "t" "a" (${C}.enc_Record_Shared r)`)
    expect(block).toContain(`    | .z r => ${O}.encTagged "t" "z" (${C}.enc_Record_Shared r)`)
    expect(block).toContain(`    | .b r => ${C}.encS_Record_Own r`)
    expect(block).toContain(`    | .k r => ${C}.enc_Record_Kept r`)
  })

  it("a record with a constant whose name no codec can write has none, and the program is translated (T-P6-279)", () => {
    const types = [{ ...rec("Own", [["n", NUM]]), constants: [{ name: "\uDC04", value: "a" }] }, rec("Holds", [["o", R("Own")]]), rec("Ok", [["n", NUM]])] as unknown as TsirTypeDecl[]
    const { view, mod } = viewOf(types)
    expect(view.refused.get(id("Own"))).toBe('the name "\\udc04" contains a lone surrogate')
    expect([...view.structural]).toEqual([])
    expect(encLines(codecBlock(mod, view)).map((l) => l.split(" ")[1])).toEqual(["enc_Record_Ok", "dec_Record_Ok"])
  })

  it("a refused record that holds a union is not structural (it has no encoder at all)", () => {
    const types = [rec("UA", [["a", NUM]]), union("U", "kind", [["A", "UA"]]), rec("OddU", [["\uD800", NUM], ["u", R("U")]])]
    const { view } = viewOf(types)
    expect(view.refused.has(id("OddU"))).toBe(true)
    expect([...view.structural].sort()).toEqual([id("U"), id("UA")])
  })

  it("a typeofUnion form whose declaration is unknown is an internal error", () => {
    const { view } = viewOf()
    expect(() => leanEncoder({ k: "typeofUnion", decl: id("Nope"), members: [] } as unknown as ValueForm, view)).toThrow(`ts-lean internal error: ${id("Nope")} is not a typeofUnion declaration`)
  })

  it("the codec names a block defines are its def lines, never a word inside a line (a union tag spelled `q def zz r`)", () => {
    const holder = moduleOf("p.ts", { types: [rec("UA", [["a", NUM]]), union("U", "kind", [["q def zz r", "UA"]])] })
    const codecModule = moduleOf("p/codec.ts", { functions: [functionOf("p/codec.ts", "zz", { result: NUM, body: [] })] })
    const program = indexProgram([holder, codecModule])
    const view = codecView(program, leanNames(program, DEFAULT_LEAN_ROOT))
    expect(codecBlock(holder, view).some((l) => l.includes('"q def zz r"'))).toBe(true)
    expect(codecClashProblems(program, view, new Set())).toEqual([])
  })
})

/** The codec the renderer reads is `ValueCodec` (`@ts-lean/tsir`); these cases hand it a codec that answers differently from
 * the declarations, to pin what the renderer does with each answer rather than what today's codec happens to give. */
describe("the renderer reads the codec's forms, never re-derives them", () => {
  function withCodec(types: readonly TsirTypeDecl[], patch: (codec: CodecView["codec"]) => Partial<CodecView["codec"]>): CodecView {
    const mod = moduleOf("p.ts", { types })
    const program = indexProgram([mod])
    const codec = program.facts.codec
    const patched = Object.assign(Object.create(codec) as object, patch(codec)) as CodecView["codec"]
    const fake = { ...program, facts: { ...program.facts, codec: patched } } as typeof program
    return codecView(fake, leanNames(program, DEFAULT_LEAN_ROOT))
  }

  it("an error that is not a codec refusal is not swallowed into a refusal", () => {
    const types = [rec("R", [["n", NUM]])]
    expect(() => withCodec(types, (codec) => ({ recordForm: (decl) => (decl === id("R") ? { form: { k: "record", decl }, fields: [{ name: "n", optional: false, form: { k: "record", decl: "bogus" } as never }] } : codec.recordForm(decl)) }))).toThrow(
      "ts-lean internal error: bogus is not a declaration id",
    )
  })

  it("a union form whose variant names no declaration, or a declaration that is not a record, is refused", () => {
    const types = [rec("UA", [["a", NUM]]), union("U", "kind", [["A", "UA"]]), { k: "enum", id: id("E"), name: "E", members: ["x"] } as unknown as TsirTypeDecl]
    for (const record of [id("Missing"), id("E")]) {
      const view = withCodec(types, (codec) => ({ unionForm: (decl) => (decl === id("U") ? { form: { k: "union", decl }, tagField: "kind", variants: [{ tag: "A", record: record as never }] } : codec.unionForm(decl)) }))
      expect(view.refused.get(id("U"))).toBe(FORM_REFUSALS.noDeclaration(record))
    }
  })

  it("the structural encoder's tag field is the union form's, the declaration's only when the form names none", () => {
    const types = [rec("UA", [["a", NUM]]), union("U", "kind", [["A", "UA"]])]
    const mod = moduleOf("p.ts", { types })
    for (const [tagField, expected] of [["shape", `${O}.encTagged "shape" "A" (${C}.encS_Record_UA r)`], [undefined, `${C}.encS_Record_UA r`]] as const) {
      const view = withCodec(types, (codec) => ({ unionForm: (decl) => ({ ...codec.unionForm(decl), tagField }) as ReturnType<typeof codec.unionForm> }))
      expect(codecBlock(mod, view)).toContain(`    | .A r => ${expected}`)
    }
  })
})
