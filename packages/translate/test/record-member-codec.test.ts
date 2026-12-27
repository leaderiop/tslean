import { describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TslValue } from "@ts-lean/tsir"
import { codecView, leanDecoder, leanEncoder } from "../src/codec.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-135: the Lean codec of a union of primitives and one record (`string | Options`, `tsir/0.18`) reads a `{rec}` with
 * the record's own decoder into the `.record` constructor and writes it back. Each value is encoded by the TypeScript
 * codec, and decoded and encoded again in the real Lean compiler; the malformed ones are refused by both. */

const DIR = "packages/drt/test/fixtures/record-member-union"
const REL = `${DIR}/input.ts`

/** The Lean term of a tsl-value. */
function term(v: TslValue): string {
  const T = "TsLean.TslValue"
  const text = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
  switch (v.k) {
    case "int": return `(${T}.int (${v.digits}))`
    case "undef": return `${T}.undef`
    case "bool": return `(${T}.bool ${v.value})`
    case "str": return `(${T}.str ${text(v.value)})`
    case "arr": return `(${T}.arr [${v.items.map(term).join(", ")}])`
    case "rec": return `(${T}.recV [${v.fields.map(([k, x]) => `(${JSON.stringify(k)}, ${term(x)})`).join(", ")}])`
    case "variant": return `(${T}.variant ${JSON.stringify(v.tag)} ${term(v.value)})`
    default: throw new Error(`no term for ${v.k}`)
  }
}

/** Does `y`, encoded by the Lean term `enc`, have the wire text of `v`? */
const writes = (enc: string, v: TslValue): string => `(TsLean.TslValue.toJson ((${enc}) y)).compress == ${JSON.stringify(JSON.stringify(toJson(v)))}`

const int = (n: number): TslValue => ({ k: "int", digits: String(n) })
const rec = (...fields: (readonly [string, TslValue])[]): TslValue => ({ k: "rec", fields })

async function fixture() {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const view = codecView(index, leanNames(index, DEFAULT_LEAN_ROOT))
  const codec = valueCodec(typeTable(mod.types))
  const param = (fn: string): TsirType => mod.functions.find((f) => f.name === fn)!.params[0]!.type
  const formOf = (type: TsirType) => {
    const formed = codec.form(type)
    if ("refused" in formed) throw new Error(formed.refused)
    return formed.form
  }
  return { mod, view, codec, param, formOf }
}

/** Per function whose first parameter gives the type: values of it, and values of no member. */
const VALUES: Readonly<Record<string, { readonly good: readonly unknown[]; readonly bad: readonly TslValue[] }>> = {
  textOf: { good: ["", "a", { text: "t" }, { text: "", size: 3 }], bad: [int(1), { k: "undef" }, { k: "arr", items: [] }, rec(), rec(["text", int(1)]), rec(["text", { k: "str", value: "a" }], ["more", int(1)])] },
  fourKinds: { good: ["", 4, true, { text: "t", size: 0 }], bad: [{ k: "undef" }, rec(["size", int(1)])] },
  held: { good: [{ of: "a" }, { of: { text: "t" }, also: "b" }, { of: "", also: { text: "u", size: 1 } }], bad: [rec(["of", int(1)])] },
  leftOf: { good: [{ left: "l" }, { left: { left: { left: "m" }, right: 3 }, right: { up: [1, { up: [] }] } }], bad: [rec(["left", rec(["left", int(1)])])] },
  leafSize: { good: [0, { up: [] }, { up: [2, { up: [{ up: [] }] }] }], bad: [rec(["up", { k: "arr", items: [{ k: "str", value: "a" }] }])] },
  shapeOf: { good: [1, { shape: { kind: "dot", at: 2 } }, { shape: { kind: "line", from: 1, to: 2 } }], bad: [rec(["shape", rec(["at", int(1)])])] },
}

describe("the Lean codec of a union with a record member (T-P6-135)", () => {
  it("every value round-trips through Lean, and every malformed one is refused there as by the TypeScript codec", { timeout: 900000 }, async () => {
    const { mod, view, codec, param, formOf } = await fixture()
    const guards: string[] = []
    for (const [fn, { good, bad }] of Object.entries(VALUES)) {
      const type = param(fn)
      const [enc, dec] = [leanEncoder(formOf(type), view), leanDecoder(formOf(type), view)]
      for (const x of good) {
        const v = codec.encode(x, type)
        guards.push(`-- ${fn} ${JSON.stringify(x)}\n#guard (match (${dec}) ${term(v)} with | .ok y => ${writes(enc, v)} | _ => false)`)
      }
      for (const v of bad) {
        expect(codec.inhabits(v, type), JSON.stringify(toJson(v))).not.toBeNull()
        guards.push(`#guard (match (${dec}) ${term(v)} with | .ok _ => false | _ => true)`)
      }
    }
    // The structural encoder, of a value nothing types on the Node side: the variant below the record has no wrapper.
    const drawn = param("shapeOf")
    const structural = leanEncoder(formOf(drawn), view, "structural")
    const line = { shape: { kind: "line", from: 1, to: 2 } }
    guards.push(`#guard (match (${leanDecoder(formOf(drawn), view)}) ${term(codec.encode(line, drawn))} with | .ok y => ${writes(structural, codec.encodeUntyped(line))} | _ => false)`)
    const text = (gs: readonly string[]): string => `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${gs.join("\n")}\n`
    const outcome = await lean(text(guards), { name: "RecordMemberCodec" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: a value of the other member is not what the record decodes to.
    const wrong = await lean(text([`#guard (match (${leanDecoder(formOf(param("textOf")), view)}) ${term(rec(["text", { k: "str", value: "a" }]))} with | .ok y => ${writes(leanEncoder(formOf(param("textOf")), view), { k: "str", value: "a" })} | _ => false)`]), { name: "RecordMemberCodecControl" })
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output).toContain("did not evaluate to `true`")
  })

  it("a value of no member is refused with the `typeof` names the TypeScript codec uses, not the kind `record`", async () => {
    const { view, codec, param, formOf } = await fixture()
    const type = param("textOf")
    const expected = /expected (a string or object \(\w+\))/.exec(codec.inhabits(int(1), type)!)![1]!
    expect(leanDecoder(formOf(type), view)).toContain(`malformed "${expected}" v`)
  })

  it("a record that holds such a union has a codec, one `mutual` block for a family; a record above a union has a structural encoder", async () => {
    const { mod } = await fixture()
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toMatch(/\n {2}def enc_Record_Holder /)
    expect(emitted).toMatch(/\n {2}mutual\n(?: {4}[^\n]*\n)*? {4}partial def enc_Record_Tree /)
    expect(emitted).toMatch(/def encS_Record_Drawn /)
    expect(emitted).not.toMatch(/def encS_Record_(?:Holder|Tree|Options) /)
    expect(emitted).not.toContain("no codec for")
  })

  it("a structural encoder is found through the union: a record above the record member of one that holds a variant", async () => {
    const { mod } = await fixture()
    const drawn = mod.types.find((t) => t.name === "Drawn")!
    const sum = mod.types.find((t) => t.k === "typeofUnion" && t.members.some((m) => m.k === "ref" && m.decl === drawn.id))!
    const above = { k: "record", id: `t:${REL}#Above`, name: "Above", fields: [{ name: "of", type: { k: "ref", decl: sum.id }, optional: false }], exact: true } as unknown as (typeof mod.types)[number]
    const index = indexProgram([{ ...mod, types: [...mod.types, above] }])
    const { structural } = codecView(index, leanNames(index, DEFAULT_LEAN_ROOT))
    expect(structural.has(above.id)).toBe(true)
    expect(structural.has(mod.types.find((t) => t.name === "Holder")!.id)).toBe(false)
  })

  it("the oracle runs every function of the fixture", async () => {
    const { mod } = await fixture()
    const entries = translate([mod]).oracle
    expect(entries.map((e) => e.name).sort()).toEqual(mod.functions.map((f) => f.name).sort())
    for (const e of entries) expect(e.refused, e.name).toBeNull()
  })
})
