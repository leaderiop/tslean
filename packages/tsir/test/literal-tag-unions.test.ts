import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "../src/index.ts"
import { variantName } from "../src/index.ts"
import { typeTable } from "../src/decls.ts"
import { valueCodec } from "../src/value.ts"

/** T-P6-14 (`tsir/0.8`, CCR-EL-277): a union may be discriminated by a boolean literal property (`success: true | false`).
 * Its variants carry the boolean as their `tag`; the tsl-value/0 `{variant}` names the variant by `variantName` (`"true"`,
 * `"false"`), and the JavaScript value is rebuilt with the boolean itself in the tag field. A string-tagged union is
 * unchanged. */

const T = (name: string): `t:${string}#${string}` => `t:src/u.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: T(name) })

const decls: TsirTypeDecl[] = [
  { k: "record", id: T("Ok"), name: "Ok", fields: [{ name: "data", type: { k: "num" }, optional: false }], exact: true },
  { k: "record", id: T("Err"), name: "Err", fields: [{ name: "error", type: { k: "str" }, optional: false }], exact: true },
  // Records of their own: a record that two unions tell by two tags has both, and the values below have one (T-P6-352).
  { k: "record", id: T("Valid"), name: "Valid", fields: [{ name: "data", type: { k: "num" }, optional: false }], exact: true },
  { k: "record", id: T("Aborted"), name: "Aborted", fields: [{ name: "error", type: { k: "str" }, optional: false }], exact: true },
  { k: "union", id: T("Safe"), name: "Safe", tagField: "success", variants: [{ tag: true, record: T("Ok") }, { tag: false, record: T("Err") }] },
  { k: "union", id: T("Status"), name: "Status", tagField: "status", variants: [{ tag: "valid", record: T("Valid") }, { tag: "aborted", record: T("Aborted") }] },
]
const codec = valueCodec(typeTable(new Map(decls.map((d) => [d.id, d]))))

describe("boolean variant tags in the value codec (T-P6-14)", () => {
  it("variantName is the tag as a string", () => {
    expect([true, false, "valid"].map(variantName)).toEqual(["true", "false", "valid"])
  })

  it("the union form lists the boolean tags", () => {
    expect(codec.unionForm(T("Safe"))).toMatchObject({ tagField: "success", variants: [{ tag: true }, { tag: false }] })
  })

  it("a value encodes as the variant named by its boolean tag, and decodes back with the boolean in the tag field", () => {
    const ok = { success: true, data: 3 }
    const err = { success: false, error: "e" }
    expect(codec.encode(ok, ref("Safe"))).toEqual({ k: "variant", tag: "true", value: { k: "rec", fields: [["data", { k: "int", digits: "3" }]] } })
    expect(codec.encode(err, ref("Safe"))).toMatchObject({ k: "variant", tag: "false" })
    for (const x of [ok, err]) {
      const encoded = codec.encode(x, ref("Safe"))
      expect(codec.inhabits(encoded, ref("Safe"))).toBeNull()
      expect(codec.decode(encoded, ref("Safe"))).toEqual(x)
    }
  })

  it("a string where the boolean tag belongs, or a missing tag, is no value of the union", () => {
    expect(codec.encodeAt({ success: "true", data: 3 }, ref("Safe"))).toEqual({ ok: false, path: "$.success", reason: "union Safe value is missing its boolean tag field success" })
    expect(codec.encodeAt({ data: 3 }, ref("Safe"))).toMatchObject({ ok: false, path: "$.success" })
  })

  it("an undeclared variant name does not inhabit the union", () => {
    expect(codec.inhabits({ k: "variant", tag: "maybe", value: { k: "rec", fields: [] } }, ref("Safe"))).toBe('$: unknown tag "maybe" of union Safe')
  })

  it("a string-tagged union is unchanged: a boolean in its tag field is refused", () => {
    expect(codec.encode({ status: "valid", data: 1 }, ref("Status"))).toMatchObject({ k: "variant", tag: "valid" })
    expect(codec.encodeAt({ status: true, data: 1 }, ref("Status"))).toEqual({ ok: false, path: "$.status", reason: "union Status value is missing its string tag field status" })
  })
})
