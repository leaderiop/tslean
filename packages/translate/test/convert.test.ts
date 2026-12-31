import { describe, expect, it } from "vitest"
import { FLOW_RULES } from "@ts-lean/tsir"
import type { DeclFlows, FlowSite, TsirExpr, TsirType } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"
import { applyConversion, conversion, declaredIndexKeepsOption, siteOf, spreadReadAt } from "../src/convert.ts"
import type { Conversion, ConversionSite } from "../src/convert.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { emitExpr } from "../src/expr.ts"
import { ident } from "../src/leandoc.ts"
import { print } from "../src/print.ts"
import { indexProgram } from "../src/program.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { BOOL, IDENTITIES, NIL, NOTE_NONE, NUM, R, STR, TERMS, TYPES, VOID, array, fn, mapOf, option, plainOf, tuple } from "./support/conversion-rows.ts"
import type { Row } from "./support/conversion-rows.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import type { TsirConst } from "@ts-lean/tsir"

/** T-FLOW-05 (D-02 Decision 6): the conversion catalogue of `convert.ts`, one row per (rule, from, to), with the Lean
 * term the conversion applies to a value `v` (or the refusal). The rows with a term and the identities are in
 * `support/conversion-rows.ts`: `convert-parity-end-to-end.test.ts` holds the front end's `missingOnWidening` to the same
 * rows, so what a conversion fills with `none` here is what exactness sees missing there. */

const PROBE = "v:input.ts#probe"

/** A scope the conversion reads: the program's types and the names of the probe declaration. No emission happens. */
function scope(): DeclarationScope {
  const module = moduleOf("input.ts", { types: TYPES, functions: [functionOf("input.ts", "probe", { result: NUM, body: [] })] })
  const program = indexProgram([module])
  return probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), PROBE)
}

const SITE: ConversionSite = { rule: "declared", path: "body[0].init" }

function convert(row: Row, s: DeclarationScope): Conversion | TranslatorRefusal {
  return conversion(row.from, row.to, row.site ?? SITE, s)
}

/** The Lean text of the conversion applied to a value `v`: its bindings, then the term. */
function applied(c: Conversion, s: DeclarationScope): string {
  const e = applyConversion({ bindings: [], doc: ident("v") }, c, s)
  return [...e.bindings, print(e.doc)].join("\n")
}

describe("the conversion catalogue (convert.ts#conversion)", () => {
  it.each(TERMS)("$name", (row) => {
    const s = scope()
    const c = convert(row, s)
    expect(c).not.toBeInstanceOf(TranslatorRefusal)
    expect(c).toMatchObject({ k: "term", absent: row.absent })
    expect(applied(c as Conversion, s)).toBe(row.lean)
  })

  describe("a function value at the Lean type of the place it lands in (site.calling): adapted to the target's arity", () => {
    const CALLING: ConversionSite = { ...SITE, calling: true }
    it("a 1-parameter value at a 3-parameter calling type: the extra parameters are bound and dropped", () => {
      const s = scope()
      const c = conversion(fn([R("Dst")], NUM), fn([R("Src"), NUM, array(R("Src"))], NUM), CALLING, s)
      expect(c).toMatchObject({ k: "term", absent: ["(param 1).note"] })
      expect(applied(c as Conversion, s)).toBe(`(fun (p_1 : TsLeanCorpus.Input.Record_Src) (p_2 : TsLean.JsNum) (p_3 : (List TsLeanCorpus.Input.Record_Src)) => v (let x := p_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst)))`)
    })

    it("a value that converts nothing is still adapted when its arity is shorter", () => {
      const s = scope()
      const c = conversion(fn([NUM], NUM), fn([NUM, NUM], NUM), CALLING, s)
      expect(applied(c as Conversion, s)).toBe("(fun (p_1 : TsLean.JsNum) (p_2 : TsLean.JsNum) => v p_1)")
    })

    it("a thunk (no parameter) at a 2-parameter calling type is applied to unit", () => {
      const s = scope()
      const c = conversion(fn([], NUM), fn([NUM, NUM], NUM), CALLING, s)
      expect(applied(c as Conversion, s)).toBe("(fun (p_1 : TsLean.JsNum) (p_2 : TsLean.JsNum) => v ())")
    })

    it("equal arities are the identity, as without the flag", () => {
      expect(conversion(fn([NUM], NUM), fn([NUM], NUM), CALLING, scope())).toEqual({ k: "identity" })
    })

    it("a value with more parameters than the calling type is still refused", () => {
      expect(conversion(fn([NUM, NUM], NUM), fn([NUM], NUM), CALLING, scope())).toBeInstanceOf(TranslatorRefusal)
    })
  })

  it.each(IDENTITIES)("identity: $name", (row) => {
    const s = scope()
    expect(convert(row, s)).toEqual({ k: "identity" })
  })

  const REFUSALS: readonly (Row & { readonly detail: RegExp })[] = [
    { name: "a string into a record", from: STR, to: R("Src"), detail: /^declared at body\[0\]\.init: str → Src has no conversion$/ },
    { name: "a record into a number", from: R("Src"), to: NUM, detail: /Src → num has no conversion/ },
    { name: "a record whose discriminant names no variant", from: R("RC"), to: R("Tag"), detail: /RC → Tag has no conversion/ },
    { name: "a record with a non-literal discriminant", from: R("RPlain"), to: R("Tag"), detail: /RPlain → Tag has no conversion/ },
    { name: "a union into another union", from: R("Tag"), to: R("OtherTag"), detail: /Tag → OtherTag has no conversion/ },
    { name: "a required slot the source lacks", from: R("Src"), to: R("Strict"), detail: /Src → Strict has no conversion/ },
    { name: "a tuple with one member that has no conversion", from: tuple(R("VarA"), R("Src")), to: tuple(R("Tag"), R("Strict")), detail: /\[VarA, Src\] → \[Tag, Strict\] has no conversion/ },
    { name: "a tuple into a shorter tuple", from: tuple(R("VarA"), NUM, NUM), to: tuple(R("Tag"), NUM), detail: /\[VarA, num, num\] → \[Tag, num\] has no conversion/ },
    { name: "a tuple into a longer tuple", from: tuple(R("VarA"), NUM), to: tuple(R("Tag"), NUM, NUM), detail: /\[VarA, num\] → \[Tag, num, num\] has no conversion/ },
    { name: "a tuple into an array", from: tuple(NUM, NUM), to: array(NUM), detail: /\[num, num\] → num\[\] has no conversion/ },
    { name: "a map whose values have no conversion", from: mapOf(R("Src")), to: mapOf(R("Strict")), detail: /Map<str, Src> → Map<str, Strict> has no conversion/ },
    { name: "a map whose values would gain a field (no exactness check reads a map's values)", from: mapOf(R("Src")), to: mapOf(R("Dst")), detail: /Map<str, Src> → Map<str, Dst> has no conversion/ },
    { name: "a map whose values would gain a field below them", from: mapOf(array(R("Src"))), to: mapOf(array(R("Dst"))), detail: /Map<str, Src\[\]> → Map<str, Dst\[\]> has no conversion/ },
    { name: "a map into a map of other keys", from: mapOf(R("VarA"), NUM), to: mapOf(R("Tag")), detail: /Map<num, VarA> → Map<str, Tag> has no conversion/ },
    { name: "a map into a map whose keys need a conversion", from: mapOf(R("VarA")), to: mapOf(R("Tag"), option(STR)), detail: /Map<str, VarA> → Map<str \| undefined, Tag> has no conversion/ },
    { name: "an ES map into a plain object", from: mapOf(R("VarA")), to: plainOf(R("Tag")), detail: /Map<str, VarA> → Record<str, Tag> has no conversion/ },
    // One Lean type each (T-P6-740).
    { name: "a plain object into an ES map of the same values", from: plainOf(NUM), to: mapOf(NUM), detail: /Record<str, num> → Map<str, num> has no conversion/ },
    { name: "an ES map into a plain object of the same values, in a list", from: array(mapOf(NUM)), to: array(plainOf(NUM)), detail: /Map<str, num>\[\] → Record<str, num>\[\] has no conversion/ },
    { name: "a map into a map of keys of another kind, with the same values", from: mapOf(NUM, NUM), to: mapOf(NUM), detail: /Map<num, num> → Map<str, num> has no conversion/ },
    { name: "a set into a set of keys of another kind", from: { k: "set", elem: NUM }, to: { k: "set", elem: STR }, detail: /Set<num> → Set<str> has no conversion/ },
    { name: "a set of booleans into a set of numbers, in a list", from: array({ k: "set", elem: BOOL }), to: array({ k: "set", elem: NUM }), detail: /Set<bool>\[\] → Set<num>\[\] has no conversion/ },
    { name: "maps nested deeper than the catalogue looks", from: Array.from({ length: 17 }).reduce<TsirType>((t) => mapOf(t), R("VarA")), to: Array.from({ length: 17 }).reduce<TsirType>((t) => mapOf(t), R("Tag")), detail: /has no conversion/ },
    { name: "a function value that declares more parameters than its calling type", from: fn([NUM, NUM], NUM), to: fn([NUM], NUM), detail: /\(num, num\) => num → \(num\) => num has no conversion/ },
    { name: "an option into its payload where no assertion unwraps it", from: option(R("Src")), to: R("Src"), detail: /Src \| undefined → Src has no conversion/ },
    { name: "a boolean into a number", from: BOOL, to: NUM, detail: /bool → num has no conversion/ },
    // T-FLOW-28: `void | undefined` → `void` is for a `void` target only
    { name: "void | undefined into a number", from: option(VOID), to: NUM, detail: /void \| undefined → num has no conversion/ },
    { name: "void | undefined into a string", from: option(VOID), to: STR, detail: /void \| undefined → str has no conversion/ },
    { name: "void | undefined into an option of a number", from: option(VOID), to: option(NUM), detail: /void \| undefined → num \| undefined has no conversion/ },
    { name: "fn: a result void | undefined at a number calling result", from: fn([], option(VOID)), to: fn([], NUM), detail: /\(\) => void \| undefined → \(\) => num has no conversion/ },
  ]

  it.each(REFUSALS)("refuses: $name (TSL-E512)", (row) => {
    const refusal = convert(row, scope())
    expect(refusal).toBeInstanceOf(TranslatorRefusal)
    const { code, detail } = refusal as TranslatorRefusal
    expect(code).toBe("TSL-E512")
    expect(detail).toMatch(row.detail)
    // (The front may refuse more than the translator converts, never the other way: a refusal row has no term to pair.)
  })

  // `x!` (`a:nonNull.N`) and `x as T` (`a:cast.N`) are one construct in the model (T-FLOW-16, CCR-EL-225): the same unwrap.
  describe.each([
    { assertion: "x!", id: "a:nonNull.1" },
    { assertion: "x as T", id: "a:cast.1" },
  ])("the unwrap at an assumeCast: $assertion (C01.10, C01.12)", ({ id }) => {
    const ASSUMED_SITE: ConversionSite = { rule: "self", path: "body[0].value.arg", assumed: id }

    it("Option T → T binds the payload through getDM (a model failure on none)", () => {
      const s = scope()
      const c = conversion(option(NUM), NUM, ASSUMED_SITE, s)
      expect(c).toMatchObject({ k: "unwrap", absent: [] })
      expect(applied(c as Conversion, s)).toBe("let nonNull_1 ← v.getDM (TsLean.failModel TsLean.ModelError.unsupported)\nnonNull_1")
    })

    it("converts the payload after the unwrap, and parity holds", () => {
      const s = scope()
      const c = conversion(option(R("Src")), R("Dst"), ASSUMED_SITE, s)
      expect(c).toMatchObject({ k: "unwrap", absent: ["note"] })
      expect(applied(c as Conversion, s)).toBe(`let nonNull_1 ← v.getDM (TsLean.failModel TsLean.ModelError.unsupported)\n(let x := nonNull_1; ({ a := x.a, ${NOTE_NONE} } : TsLeanCorpus.Input.Record_Dst))`)
    })

    it("an optional record and an optional array unwrap to the record and the array", () => {
      const s = scope()
      expect(applied(conversion(option(R("Dst")), R("Dst"), ASSUMED_SITE, s) as Conversion, s)).toBe("let nonNull_1 ← v.getDM (TsLean.failModel TsLean.ModelError.unsupported)\nnonNull_1")
      const c = conversion(option(array(NUM)), array(NUM), ASSUMED_SITE, s)
      expect(c).toMatchObject({ k: "unwrap", absent: [] })
      expect(applied(c as Conversion, scope())).toBe("let nonNull_1 ← v.getDM (TsLean.failModel TsLean.ModelError.unsupported)\nnonNull_1")
    })

    it("an optional function value unwraps, then is adapted to the arity of the place it lands in (site.calling reaches the payload)", () => {
      const s = scope()
      const c = conversion(option(fn([NUM], NUM)), fn([NUM, NUM], NUM), { ...ASSUMED_SITE, calling: true }, s)
      expect(c).toMatchObject({ k: "unwrap", absent: [] })
      expect(applied(c as Conversion, s)).toBe("let nonNull_1 ← v.getDM (TsLean.failModel TsLean.ModelError.unsupported)\n(fun (p_2 : TsLean.JsNum) (p_3 : TsLean.JsNum) => nonNull_1 p_2)")
    })

    it("a value that is already a T is the identity: `x!` / `x as T` on a non-option is a comment only", () => {
      expect(conversion(NUM, NUM, ASSUMED_SITE, scope())).toEqual({ k: "identity" })
    })

    it("an option stays an option: the assertion at an optional target is not unwrapped", () => {
      expect(conversion(option(NUM), option(NUM), ASSUMED_SITE, scope())).toEqual({ k: "identity" })
      const widen = conversion(NUM, option(NUM), ASSUMED_SITE, scope())
      expect(widen).toMatchObject({ k: "term", absent: [] })
      expect(applied(widen as Conversion, scope())).toBe("(some v)")
    })

    it("an unwrap whose payload has no conversion is refused", () => {
      expect(conversion(option(STR), NUM, ASSUMED_SITE, scope())).toBeInstanceOf(TranslatorRefusal)
      expect(conversion(option(NUM), NIL, ASSUMED_SITE, scope())).toBeInstanceOf(TranslatorRefusal)
    })
  })

  it("without an assertion nothing unwraps: the same pair at the same site is refused", () => {
    for (const to of [NUM, R("Src")]) {
      const refusal = conversion(option(to), to, { rule: "self", path: "body[0].value.arg" }, scope())
      expect(refusal).toBeInstanceOf(TranslatorRefusal)
      expect((refusal as TranslatorRefusal).code).toBe("TSL-E512")
    }
  })

  // T-FLOW-24 (CCR-EL-245): `s as V` from a union to one of its arms is the projection through `tsAs_<V>`, the same
  // total unwrap as `x!` (a model failure where the value is another variant), only at an `assumeCast`.
  describe("the union-arm projection at an assumeCast `s as V` (C01.18)", () => {
    const CAST: ConversionSite = { rule: "self", path: "body[0].value.arg", assumed: "a:cast.1" }
    const GETDM = ".getDM (TsLean.failModel TsLean.ModelError.unsupported)"

    it("union → its own arm record: the projection, then the identity", () => {
      const s = scope()
      const c = conversion(R("Tag"), R("VarB"), CAST, s)
      expect(c).toMatchObject({ k: "project", absent: [] })
      expect(applied(c as Conversion, s)).toBe(`let nonNull_1 ← (TsLeanCorpus.Input.Union_Tag.tsAs_B v)${GETDM}\nnonNull_1`)
    })

    it("union (through an alias) → a separately declared record of the arm's shape: the projection, then the record rebuild with the arm's tag", () => {
      const s = scope()
      const c = conversion(R("TagAlias"), R("RWithTag"), CAST, s)
      expect(c).toMatchObject({ k: "project", absent: [] })
      expect(applied(c as Conversion, s)).toBe(`let nonNull_1 ← (TsLeanCorpus.Input.Union_Tag.tsAs_A v)${GETDM}\n(let x := nonNull_1; ({ _tag := (TsLean.JsString.ofUtf16 "A"), note := x.note } : TsLeanCorpus.Input.Record_RWithTag))`)
    })

    it("an optional union → an arm: the option unwrap, then the projection (two bindings, two model failures)", () => {
      const s = scope()
      const c = conversion(option(R("Tag")), R("VarA"), CAST, s)
      expect(c).toMatchObject({ k: "unwrap", then: { k: "project" } })
      expect(applied(c as Conversion, s)).toBe(`let nonNull_1 ← v${GETDM}\nlet nonNull_2 ← (TsLeanCorpus.Input.Union_Tag.tsAs_A nonNull_1)${GETDM}\nnonNull_2`)
    })

    const STAYS: readonly (Row & { readonly detail: RegExp })[] = [
      { name: "the arm without an assertion (a bare union-to-arm flow)", from: R("Tag"), to: R("VarA"), site: { rule: "self", path: "body[0].value.arg" }, detail: /Tag → VarA has no conversion$/ },
      { name: "a separately declared arm record without an assertion", from: R("Tag"), to: R("RA"), site: { rule: "declared", path: "body[0].init" }, detail: /Tag → RA has no conversion$/ },
      { name: "an optional union without an assertion", from: option(R("Tag")), to: R("VarA"), site: { rule: "self", path: "body[0].value.arg" }, detail: /Tag \| undefined → VarA has no conversion$/ },
      { name: "a non-member record", from: R("Tag"), to: R("RC"), site: CAST, detail: /Tag → RC has no conversion$/ },
      { name: "a record with no discriminant", from: R("Tag"), to: R("Src"), site: CAST, detail: /Tag → Src has no conversion$/ },
      { name: "the arm record of ANOTHER union of the same tag whose field the arm holds as optional", from: R("Tag"), to: R("OtherVarA"), site: CAST, detail: /Tag → OtherVarA has no conversion$/ },
      { name: "a union cast to another union", from: R("Tag"), to: R("OtherTag"), site: CAST, detail: /Tag → OtherTag has no conversion$/ },
      { name: "an arm record whose required field the arm lacks", from: R("Tag"), to: R("RB"), site: CAST, detail: /Tag → RB has no conversion$/ },
      { name: "an arm record that would fill an optional field with none (no exactness check reads a union-to-record path)", from: R("Tag"), to: R("RAExtra"), site: CAST, detail: /Tag → RAExtra has no conversion$/ },
    ]

    it.each(STAYS)("refuses: $name (TSL-E512)", (row) => {
      const refusal = convert(row, scope())
      expect(refusal).toBeInstanceOf(TranslatorRefusal)
      expect((refusal as TranslatorRefusal).code).toBe("TSL-E512")
      expect((refusal as TranslatorRefusal).detail).toMatch(row.detail)
    })
  })

  describe("a required field of a spread source read into the merged record's slot (spreadReadAt)", () => {
    const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
    it("the same type is the read; a required field into an optional slot is some", () => {
      const s = scope()
      expect(spreadReadAt("src.n", field("n", NUM), field("n", NUM), s)).toBe("src.n")
      expect(spreadReadAt("src.n", field("n", NUM), field("n", NUM, true), s)).toBe("(some src.n)")
    })

    it("a required nested record into an optional slot of another declaration is rebuilt, then `some` (T-FLOW-20)", () => {
      expect(spreadReadAt("src.inner", field("inner", R("Dst")), field("inner", R("Src"), true), scope())).toBe("(some (let x := src.inner; ({ a := x.a } : TsLeanCorpus.Input.Record_Src)))")
      expect(spreadReadAt("src.inner", field("inner", R("Src")), field("inner", R("Src"), true), scope())).toBe("(some src.inner)")
      // an alias or a twin declaration of the same shape is the read itself
      expect(spreadReadAt("src.inner", field("inner", R("SrcTwin")), field("inner", R("Src")), scope())).toBe("src.inner")
    })

    it("a nested record rebuilt without filling a field converts", () => {
      expect(spreadReadAt("src.inner", field("inner", R("Dst")), field("inner", R("Src")), scope())).toBe("(let x := src.inner; ({ a := x.a } : TsLeanCorpus.Input.Record_Src))")
    })

    it("a nested record rebuilt with a field filled by none is refused: the spread's key set is checked at the spread, not at the field", () => {
      expect(() => spreadReadAt("src.inner", field("inner", R("Src")), field("inner", R("Dst")), scope())).toThrow(/TSL-E512: slot at sources\.spread\.inner: the spread's field converts through a position nothing checks for an excess key \(note\)/)
    })

    it("a field with no conversion is refused", () => {
      expect(() => spreadReadAt("src.n", field("n", STR), field("n", NUM), scope())).toThrow(/TSL-E512: slot at sources\.spread\.n: str → num has no conversion/)
    })
  })

  describe("an OPTIONAL field of a spread source read into the merged record's slot: its payload converts under `some v` (spreadReadAt, T-FLOW-26)", () => {
    // An optional field's type is held either bare or as the `option` itself (`fieldValueType` accepts both): each row reads both.
    const optional = (name: string, type: TsirType) => [{ name, type, optional: true }, { name, type: option(type), optional: true }] as const
    const required = (name: string, type: TsirType) => ({ name, type, optional: false })
    // T-P2-116: the binder is a fresh `present_<n>` of the declaration's supply; its number is normalised.
    const fresh = (t: string): string => t.replace(/\bpresent_\d+\b/g, "present_N")
    const REBUILD = "(let x := present_N; ({ a := x.a } : TsLeanCorpus.Input.Record_Src))"

    it("the same type is the payload itself: `some present_N => present_N` at a required slot, `some present_N => some present_N` at an optional one, the read with nothing earlier", () => {
      const s = scope()
      for (const src of optional("n", NUM)) {
        expect(fresh(spreadReadAt("o.n", src, required("n", NUM), s, "a.n"))).toBe("(match o.n with | some present_N => present_N | none => a.n)")
        for (const slot of optional("n", NUM)) {
          expect(fresh(spreadReadAt("o.n", src, slot, s, "a.n"))).toBe("(match o.n with | some present_N => some present_N | none => a.n)")
          expect(fresh(spreadReadAt("o.n", src, slot, s))).toBe("o.n")
        }
      }
    })

    it("a payload of another record declaration is rebuilt at the slot: under `some` at an optional slot, and `none => none` with nothing earlier", () => {
      const s = scope()
      for (const src of optional("inner", R("Dst"))) {
        expect(fresh(spreadReadAt("o.inner", src, required("inner", R("Src")), s, "a.inner"))).toBe(`(match o.inner with | some present_N => ${REBUILD} | none => a.inner)`)
        for (const slot of optional("inner", R("Src"))) {
          expect(fresh(spreadReadAt("o.inner", src, slot, s, "a.inner"))).toBe(`(match o.inner with | some present_N => some ${REBUILD} | none => a.inner)`)
          expect(fresh(spreadReadAt("o.inner", src, slot, s))).toBe(`(match o.inner with | some present_N => some ${REBUILD} | none => none)`)
        }
      }
    })

    it("a required slot whose type is an option takes the payload under `some`", () => {
      for (const src of optional("n", NUM)) expect(fresh(spreadReadAt("o.n", src, required("n", option(NUM)), scope(), "a.n"))).toBe("(match o.n with | some present_N => (some present_N) | none => a.n)")
    })

    it("a payload rebuilt with a field filled by none is refused, as for a required source: the spread's key set is checked at the spread", () => {
      for (const src of optional("inner", R("Src"))) {
        expect(() => spreadReadAt("o.inner", src, required("inner", R("Dst")), scope(), "a.inner")).toThrow(/TSL-E512: slot at sources\.spread\.inner: the spread's field converts through a position nothing checks for an excess key \(note\)/)
        for (const slot of optional("inner", R("Dst"))) {
          expect(() => spreadReadAt("o.inner", src, slot, scope(), "a.inner")).toThrow(/TSL-E512: slot at sources\.spread\.inner: the spread's field converts through a position nothing checks for an excess key \(note\)/)
          expect(() => spreadReadAt("o.inner", src, slot, scope())).toThrow(/TSL-E512/)
        }
      }
    })

    it("a payload with no conversion is refused", () => {
      for (const src of optional("n", STR)) expect(() => spreadReadAt("o.n", src, required("n", NUM), scope(), "a.n")).toThrow(/TSL-E512: slot at sources\.spread\.n: str → num has no conversion/)
    })

    it("a required slot with nothing earlier is an internal error (the checker rejects a required slot no source always supplies)", () => {
      for (const src of optional("n", NUM)) expect(() => spreadReadAt("o.n", src, required("n", NUM), scope())).toThrow(/internal error: spreadMerge required field n has only optional sources/)
    })
  })

  describe("siteOf: the site that converts a value (T-FLOW-20)", () => {
    const value = { k: "lit", value: 0, type: NUM } as unknown as TsirExpr
    const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const site = (rule: FlowSite["rule"], to: TsirType, checkOnly: boolean): FlowSite => ({ value, to, rule, path: "body[0]", span, checkOnly })
    const flowsOf = (sites: readonly FlowSite[]): DeclFlows => ({ sites, opaque: [], targetOf: () => undefined })

    it("is the non-check-only site, whichever order the value's sites are enumerated in", () => {
      const self = site("self", NUM, false)
      const castTo = site("castTo", STR, true)
      expect(siteOf(flowsOf([self, castTo]), value)).toBe(self)
      expect(siteOf(flowsOf([castTo, self]), value)).toBe(self)
    })

    it("is undefined for a value whose only site is check-only", () => {
      expect(siteOf(flowsOf([site("castTo", STR, true)]), value)).toBeUndefined()
      expect(siteOf(flowsOf([]), value)).toBeUndefined()
    })

    // `emitExpr` decides by `checkOnly`, never by the rule's name. No extracted program holds a non-check-only `castTo` site
    // (`programFlows` makes every one check-only), so hand-built flows pin that a skip of any single rule in `emitExpr`
    // is a defect, `castTo` included.
    it("emitExpr converts at a non-check-only site of every rule, and at no check-only site", () => {
      const s = scope()
      const at = (sites: readonly FlowSite[]): string => print(emitExpr(value, { ...s, flows: flowsOf(sites) }).doc)
      const plain = at([])
      expect(plain).toBe("(TsLean.JsNum.int 0)")
      for (const rule of FLOW_RULES) {
        expect(at([site(rule, option(NUM), false)]), `rule ${rule}`).toBe(`(some ${plain})`)
        expect(at([site(rule, option(NUM), true)]), `rule ${rule}, check-only`).toBe(plain)
      }
    })
  })

  it("an index read initialising a `let` keeps its Option (the named identity case)", () => {
    const index = { k: "index", arr: { k: "var", ref: "l:xs", type: array(NUM) }, index: { k: "lit", value: 0, type: NUM }, type: NUM } as never
    const optional = { k: "index", arr: { k: "var", ref: "l:xs", type: array(NUM) }, index: { k: "lit", value: 0, type: NUM }, type: option(NUM) } as never
    expect(declaredIndexKeepsOption(index)).toBe(true)
    expect(declaredIndexKeepsOption(optional)).toBe(false)
    expect(declaredIndexKeepsOption({ k: "lit", value: 0, type: NUM } as never)).toBe(false)
  })
})

/** T-FLOW-06 (extended under PROTOCOL 6.5): `calling` is a property of the CALLEE of the site. A same-program callee's
 * declared parameter type is its own Lean parameter type (a function value is adapted to its arity); a library
 * callee's parameter type is the calling type the member passes, and the facade applies the callback to what the chosen
 * form passes (`mapM` or `mapIdxM`): the callback keeps its own arity. */
describe("a library callback argument keeps its arity (libCall / extCall `parameter` sites)", () => {
  const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  const variable = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SPAN }) as unknown as TsirExpr
  // The form is the front end's recorded decision (`libCall.form`), which the translator reads.
  const call = (model: string, form: FormId, args: readonly TsirExpr[], type: TsirType, receiver: TsirExpr | null): TsirExpr => ({ k: "libCall", model, form, receiver, args, type, span: SPAN }) as unknown as TsirExpr
  const extCall = (ext: string, args: readonly TsirExpr[], type: TsirType, receiver: TsirExpr): TsirExpr => ({ k: "extCall", ext, receiver, args, type, span: SPAN }) as unknown as TsirExpr
  /** Dst elements, so a callback declared at `Src` converts without an absent slot. */
  const DST_XS = array(R("Dst"))
  const map = (callback: TsirType, model = "lib:es/Array#prototype.map") => translateOne({ expr: call(model, callback.k === "fn" && callback.params.length === 2 ? "Array.map:idx" : "Array.map", [variable("f", callback)], array(NUM), variable("xs", DST_XS)) }, { types: TYPES, params: { xs: DST_XS, f: callback } })

  it("a 1-parameter function value is converted over ONE parameter: calling is false at a library parameter site", () => {
    const { outcome, declarationText } = map(fn([R("Src")], NUM))
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/TsLean\.Array\.mapM \(fun p_(\d+) => f \(let x := p_\1; \(\{ a := x\.a \} : TsLeanCorpus\.Input\.Record_Src\)\)\) xs/)
    expect(declarationText).not.toMatch(/fun p_\d+ p_\d+/)
  })

  it("a 1-parameter function value that needs no conversion is passed as it is (identity, never expanded to the 3-parameter calling type)", () => {
    const { outcome, declarationText } = map(fn([R("Dst")], NUM))
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toContain("TsLean.Array.mapM f xs")
    expect(declarationText).not.toContain("fun p_")
  })

  it("a 2-parameter function value keeps its 2 binders (the index form), the parameter converted", () => {
    const { outcome, declarationText } = map(fn([R("Src"), NUM], NUM))
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/TsLean\.Array\.mapIdxM \(fun p_(\d+) p_(\d+) => f \(let x := p_\1; \(\{ a := x\.a \} : TsLeanCorpus\.Input\.Record_Src\)\) p_\2\) xs/)
    expect(declarationText).not.toMatch(/fun p_\d+ p_\d+ p_\d+/)
  })

  it("an external call (extCall) argument keeps its arity too", () => {
    const callback = fn([R("Src")], BOOL)
    const { outcome, declarationText, translation } = translateOne(
      { expr: extCall("x:es/Array#prototype.findLast", [variable("f", callback)], option(R("Dst")), variable("xs", DST_XS)) },
      { types: TYPES, params: { xs: DST_XS, f: callback } },
    )
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/\(fun p_(\d+) => f \(let x := p_\1; /)
    expect(declarationText).not.toMatch(/fun p_\d+ p_\d+/)
    // The external is declared from the call site as emitted: the converted callback has ONE parameter (the value's own),
    // not the three of the calling type, and the converted parameter is the element's record (its own variable).
    const external = Object.values(translation.files).join("\n").split("\n").find((l) => l.startsWith("opaque ext_es_Array_prototype_findLast_"))
    expect(external).toMatch(/\(p1 : \(α\d+ → TsLean\.JsResult ε Bool\)\)/)
  })

  it("a function that an external call stores is adapted to the type of its place, and the external is declared at that type (T-P6-698)", () => {
    const [thunk, FNS] = [fn([], NUM), array(fn([NUM], NUM))]
    const { outcome, declarationText, translation } = translateOne(
      { expr: extCall("x:es/ReadonlyArray#prototype.concat", [variable("f", thunk)], FNS, variable("fs", FNS)) },
      { types: TYPES, params: { fs: FNS, f: thunk } },
    )
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/fs \(fun \(p_\d+ : TsLean\.JsNum\) => f \(\)\)/)
    const external = Object.values(translation.files).join("\n").split("\n").find((l) => l.startsWith("opaque ext_es_ReadonlyArray_prototype_concat_"))
    expect(external).toMatch(/\(p1 : \(TsLean\.JsNum → TsLean\.JsResult ε TsLean\.JsNum\)\)/)
  })

  it("of a call that stores one argument and runs a later one, the later one keeps its arity (`Array.from`, T-P6-698)", () => {
    const callback = fn([R("Src")], NUM)
    const { outcome, declarationText } = translateOne(
      { expr: { k: "extCall", ext: "x:es/ArrayConstructor#from", args: [variable("xs", DST_XS), variable("f", callback)], type: array(NUM), span: SPAN } as unknown as TsirExpr },
      { types: TYPES, params: { xs: DST_XS, f: callback } },
    )
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/\(fun p_(\d+) => f \(let x := p_\1; /)
  })

  it("a function value with MORE parameters than the library slot is refused TSL-E512 at the argument (never padded)", () => {
    const { outcome, text } = map(fn([R("Dst"), NUM, DST_XS, NUM], NUM))
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E512" })
    expect((outcome as { detail: string }).detail).toBe("parameter at body[0].value.args[0]: (Dst, num, Dst[], num) => num → (Dst, num, Dst[]) => num has no conversion")
    expect(text).toContain("-- TSL-E512: function probe: parameter at body[0].value.args[0]")
  })

  it("a same-program callee is the contrast: its parameter type is the callee's own Lean type, so the function value IS adapted to its arity", () => {
    const g = functionOf("input.ts", "g", { params: { h: fn([NUM, NUM, NUM], NUM) }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span: SPAN } } as never] })
    const callback = fn([NUM], NUM)
    const sameProgram = { k: "call", callee: "v:input.ts#g", args: [variable("f", callback)], type: NUM, span: SPAN } as unknown as TsirExpr
    const { outcome, declarationText } = translateOne({ expr: sameProgram }, { types: TYPES, params: { f: callback }, functions: [g] })
    expect(outcome.status, declarationText).toBe("emitted")
    expect(declarationText).toMatch(/g \(fun \(p_(\d+) : [^)]+\) \(p_\d+ : [^)]+\) \(p_\d+ : .+\) => f p_\1\)/)
  })

  it("a module constant's library argument is a flow site of the constant's flows too (constantFlows reads the same facts)", () => {
    const items = (type: TsirType): TsirExpr => ({ k: "array", items: [], type, span: SPAN }) as unknown as TsirExpr
    // `[].concat([])`: a pure row; the argument (`Dst[]`) lands in the result (`Src[]`) element-wise.
    const value = call("lib:es/Array#prototype.concat", "Array.concat", [items(array(R("Dst")))], array(R("Src")), items(array(R("Src"))))
    const constant = { id: "v:input.ts#K", name: "K", exported: true, type: array(R("Src")), value, span: SPAN } as unknown as TsirConst
    const { outcome, text } = translateOne({ module: moduleOf("input.ts", { types: TYPES, constants: [constant] }) })
    expect(outcome.status, text).toBe("emitted")
    expect(text).toMatch(/def K : [^\n]*:= \(TsLean\.Array\.concat [^\n]*\(_root_\.List\.map \(fun x => \(let x := x; /)
  })
})
