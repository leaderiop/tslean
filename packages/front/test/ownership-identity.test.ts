import { describe, expect, it } from "vitest"

import type { TsirType } from "@ts-lean/tsir"
import { checkIdentityEquality, checkIdentityKey, isPrimitiveIdentityType } from "../src/ownership/identity.ts"

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const BIGINT: TsirType = { k: "bigint" }
const UNDEF: TsirType = { k: "undef" }
const NULL: TsirType = { k: "null" }
const RECORD: TsirType = { k: "ref", decl: "t:input.ts#Config" }
const ARRAY: TsirType = { k: "array", elem: NUM, readonly: false }
const MAP: TsirType = { k: "map", key: STR, value: NUM }
const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
const OPTION_NUM: TsirType = { k: "option", some: NUM, none: "undef" }
const OPTION_RECORD: TsirType = { k: "option", some: RECORD, none: "undef" }
const LIT_STR: TsirType = { k: "lit", value: "a" }
const ENUM_REF: TsirType = { k: "ref", decl: "t:input.ts#Color" }

describe("isPrimitiveIdentityType", () => {
  it("accepts scalars and literals", () => {
    for (const t of [NUM, STR, BOOL, BIGINT, UNDEF, NULL, LIT_STR]) {
      expect(isPrimitiveIdentityType(t)).toBe(true)
    }
  })

  it("accepts an option of a primitive", () => {
    expect(isPrimitiveIdentityType(OPTION_NUM)).toBe(true)
  })

  it("rejects object kinds", () => {
    for (const t of [RECORD, ARRAY, MAP, FN, OPTION_RECORD]) {
      expect(isPrimitiveIdentityType(t)).toBe(false)
    }
  })

  it("accepts a ref only when the resolver says it is an enum", () => {
    expect(isPrimitiveIdentityType(ENUM_REF)).toBe(false)
    expect(isPrimitiveIdentityType(ENUM_REF, { isEnumDecl: (decl) => decl === "t:input.ts#Color" })).toBe(true)
  })
})

describe("checkIdentityEquality (===/!==, TSL-E303)", () => {
  it("accepts two primitives", () => {
    expect(checkIdentityEquality(NUM, NUM)).toEqual({ ok: true })
    expect(checkIdentityEquality(STR, LIT_STR)).toEqual({ ok: true })
  })

  it("refuses a record operand with TSL-E303", () => {
    const verdict = checkIdentityEquality(RECORD, RECORD)
    expect(verdict).toMatchObject({ ok: false, code: "TSL-E303" })
  })

  it("refuses a mixed primitive/record comparison", () => {
    const verdict = checkIdentityEquality(NUM, RECORD)
    expect(verdict).toMatchObject({ ok: false, code: "TSL-E303" })
  })

  it("refuses arrays and maps as identity operands", () => {
    expect(checkIdentityEquality(ARRAY, ARRAY)).toMatchObject({ ok: false, code: "TSL-E303" })
    expect(checkIdentityEquality(MAP, MAP)).toMatchObject({ ok: false, code: "TSL-E303" })
  })

  it("allows the record-or-undefined nullness test (the pitfall case)", () => {
    expect(checkIdentityEquality(OPTION_RECORD, UNDEF)).toEqual({ ok: true })
    expect(checkIdentityEquality(UNDEF, OPTION_RECORD)).toEqual({ ok: true })
    expect(checkIdentityEquality(OPTION_RECORD, NULL)).toEqual({ ok: true })
  })

  it("refuses an option of an object against an object or another option (reference identity of the payload)", () => {
    const OPTION_ARRAY: TsirType = { k: "option", some: ARRAY, none: "undef" }
    expect(checkIdentityEquality(OPTION_RECORD, RECORD)).toMatchObject({ ok: false, code: "TSL-E303" })
    expect(checkIdentityEquality(RECORD, OPTION_RECORD)).toMatchObject({ ok: false, code: "TSL-E303" })
    expect(checkIdentityEquality(OPTION_RECORD, OPTION_RECORD)).toMatchObject({ ok: false, code: "TSL-E303" })
    expect(checkIdentityEquality(OPTION_ARRAY, OPTION_ARRAY)).toMatchObject({ ok: false, code: "TSL-E303" })
  })

  it("allows option-of-primitive comparisons", () => {
    expect(checkIdentityEquality(OPTION_NUM, OPTION_NUM)).toEqual({ ok: true })
  })

  it("accepts an enum ref through the resolver", () => {
    const opts = { isEnumDecl: (decl: string) => decl === "t:input.ts#Color" }
    expect(checkIdentityEquality(ENUM_REF, STR, opts)).toEqual({ ok: true })
    expect(checkIdentityEquality(ENUM_REF, STR)).toMatchObject({ ok: false, code: "TSL-E303" })
  })
})

describe("checkIdentityKey (Map/Set keys, includes/indexOf, TSL-E304)", () => {
  it("accepts primitive keys", () => {
    expect(checkIdentityKey(STR)).toEqual({ ok: true })
    expect(checkIdentityKey(NUM)).toEqual({ ok: true })
  })

  it("refuses a record as a Map/Set key with TSL-E304", () => {
    const verdict = checkIdentityKey(RECORD)
    expect(verdict).toMatchObject({ ok: false, code: "TSL-E304" })
  })

  it("refuses records as includes/indexOf arguments", () => {
    expect(checkIdentityKey(OPTION_RECORD)).toMatchObject({ ok: false, code: "TSL-E304" })
    expect(checkIdentityKey(ARRAY)).toMatchObject({ ok: false, code: "TSL-E304" })
  })

  it("accepts enum keys through the resolver", () => {
    const opts = { isEnumDecl: (decl: string) => decl === "t:input.ts#Color" }
    expect(checkIdentityKey(ENUM_REF, opts)).toEqual({ ok: true })
  })
})

describe("the spec's soundness counterexample", () => {
  it("is refused: two structurally equal records must not lower to =", () => {
    // spec 007 §5: JS prints false for `a === b` on structurally equal
    // distinct records; a structural `=` would print true — unsound.
    const verdict = checkIdentityEquality(RECORD, RECORD)
    expect(verdict.ok).toBe(false)
    expect((verdict as { code: string }).code).toBe("TSL-E303")
  })
})
