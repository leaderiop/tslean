import { describe, expect, it } from "vitest"
import { builtinRef, builtinRow, selectForm } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { libraryRegistry } from "../../front/src/registry/index.ts"
import { externalSignature } from "../src/externals.ts"
import { facadeNames } from "../src/facade.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { lean } from "./support/lean-probe.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

/** T-BLT-21 (C03.19): the built-ins `libcall-rows.test.ts` pinned as `opaque` stay opaque. T-BLT-07 deleted that file;
 * status now derives from the catalogue (D-03: `opaque` iff the row has no form), so giving one of these entries a form
 * by accident would move its calls from the ASSUMED register to a modelled translation with no test failing. Per entry:
 * the catalogue row has no form, the lowering's form selection finds none (so it lowers an `extCall`), and the
 * translator emits that `extCall` as the signature-keyed opaque external, never a facade name. `Array#prototype.join`
 * is elaborated by real Lean, beside a modelled control of the same member-call shape. */

/** The opaque list of the deleted file, verbatim (`git show 891e1d1e^:packages/translate/test/libcall-rows.test.ts`,
 * "an entry the facade has no faithful row for is opaque"): 13 ids. */
const RECOVERED = [
  "lib:es/Array#prototype.join",
  "lib:es/Number#isFinite",
  "lib:es/Number#isInteger",
  "lib:es/Number#isNaN",
  "lib:es/Object#entries",
  "lib:es/Object#hasOwn",
  "lib:es/Object#keys",
  "lib:es/String#prototype.endsWith",
  "lib:es/String#prototype.includes",
  "lib:es/String#prototype.indexOf",
  "lib:es/String#prototype.slice",
  "lib:es/String#prototype.startsWith",
  "lib:es/String#prototype.trim",
] as const

/** The entries of that list a task modelled ON PURPOSE, each with its one form and the task that did: `Number.isFinite` /
 * `isInteger` / `isNaN` over a number are the `Number.*` forms onto the `TsLean.JsNum` predicates (T-P2-26); a string
 * needle in a string value is the `String.includes` form onto `TsLean.JsString.includes` (T-P0-78), and `trim` of a string
 * value the `String.trim` form onto `TsLean.JsString.trim` (T-P6-99). Every other entry stays opaque. */
const INTERPRETED = ["lib:es/Number#isFinite", "lib:es/Number#isInteger", "lib:es/Number#isNaN", "lib:es/String#prototype.includes", "lib:es/String#prototype.trim"] as const
const INTERPRETED_FORM: Readonly<Record<(typeof INTERPRETED)[number], string>> = {
  "lib:es/Number#isFinite": "Number.isFinite",
  "lib:es/Number#isInteger": "Number.isInteger",
  "lib:es/Number#isNaN": "Number.isNaN",
  "lib:es/String#prototype.includes": "String.includes",
  "lib:es/String#prototype.trim": "String.trim",
}

/** The entries T-P0-45 gave a form over an `unknown` value ONLY (`Object.hasOwn` / `keys` of the carrier, onto
 * `TsLean.Unknown`), and the one T-P6-46 gave a form over a string-keyed plain object ONLY (`Object.entries` of a
 * `Record<string, V>`, onto `TsLean.JsMap.ownEntries`): over a record (this table's calls) form selection still finds
 * none, so those calls stay opaque. */
const UNKNOWN_ONLY: Readonly<Record<string, string>> = { "lib:es/Object#hasOwn": "Object.hasOwn:unknown", "lib:es/Object#keys": "Object.keys:unknown", "lib:es/Object#entries": "Object.entries:record" }

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const PATH = "input.ts"
const REC: TsirType = { k: "ref", decl: `t:${PATH}#R` } as TsirType
const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
const RECORD = { k: "record", id: `t:${PATH}#R`, name: "R", exact: true, fields: [{ name: "n", type: NUM, optional: false }] } as never
const SPAN = { file: PATH, start: 0, end: 0, line: 1, column: 1 }

/** One formerly pinned entry: its registry id, the `x:` id the lowering gives its opaque external (the SPELLED owner:
 * `Number.isFinite` resolves to `NumberConstructor`, `lower-expr.test.ts`), and a typical call's types. */
interface Entry {
  readonly lib: Exclude<(typeof RECOVERED)[number], (typeof INTERPRETED)[number]>
  readonly ext: string
  readonly receiver: TsirType | null
  readonly args: readonly TsirType[]
  readonly result: TsirType
}

const TABLE: readonly Entry[] = [
  { lib: "lib:es/Array#prototype.join", ext: "x:es/Array#prototype.join", receiver: arrayOf(STR), args: [STR], result: STR },
  { lib: "lib:es/Object#entries", ext: "x:es/ObjectConstructor#entries", receiver: null, args: [REC], result: arrayOf({ k: "tuple", elems: [STR, NUM], readonly: false } as TsirType) },
  { lib: "lib:es/Object#hasOwn", ext: "x:es/ObjectConstructor#hasOwn", receiver: null, args: [REC, STR], result: BOOL },
  { lib: "lib:es/Object#keys", ext: "x:es/ObjectConstructor#keys", receiver: null, args: [REC], result: arrayOf(STR) },
  { lib: "lib:es/String#prototype.endsWith", ext: "x:es/String#prototype.endsWith", receiver: STR, args: [STR], result: BOOL },
  { lib: "lib:es/String#prototype.indexOf", ext: "x:es/String#prototype.indexOf", receiver: STR, args: [STR], result: NUM },
  { lib: "lib:es/String#prototype.slice", ext: "x:es/String#prototype.slice", receiver: STR, args: [NUM], result: STR },
  { lib: "lib:es/String#prototype.startsWith", ext: "x:es/String#prototype.startsWith", receiver: STR, args: [STR], result: BOOL },
]

const ARG_NAMES = ["a", "b", "c"]
const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SPAN }) as unknown as TsirExpr

/** The hand-built `extCall` the lowering produces for `entry` (operands `xs` and `a`, `b`, … as parameters). */
function extCallOf(entry: Entry): { readonly expr: TsirExpr; readonly params: Record<string, TsirType> } {
  const params: Record<string, TsirType> = {}
  if (entry.receiver !== null) params["xs"] = entry.receiver
  entry.args.forEach((t, i) => { params[ARG_NAMES[i]!] = t })
  const expr = {
    k: "extCall",
    ext: entry.ext,
    ...(entry.receiver === null ? {} : { receiver: v("xs", entry.receiver) }),
    args: entry.args.map((t, i) => v(ARG_NAMES[i]!, t)),
    type: entry.result,
    span: SPAN,
  } as unknown as TsirExpr
  return { expr, params }
}

/** Every facade name in `text` (a facade name is a dotted `TsLean.…` constant the FACADE rows declare). */
const facadeNamesIn = (text: string): string[] => facadeNames().filter((name) => new RegExp(`(^|[^\\w.])${name.replaceAll(".", "\\.")}($|[^\\w.])`).test(text))

const EXTERNAL = `${DEFAULT_LEAN_ROOT}.External`

describe("the formerly pinned opaque built-ins stay opaque (T-BLT-21, C03.19)", () => {
  it("the table is the deleted file's opaque list (13) minus the 5 entries T-P2-26, T-P0-78 and T-P6-99 modelled: every other entry, once (8)", () => {
    expect(RECOVERED).toHaveLength(13)
    expect(TABLE.map((e) => e.lib)).toEqual(RECOVERED.filter((id) => !(INTERPRETED as readonly string[]).includes(id)))
    expect(new Set(TABLE.map((e) => e.lib)).size).toBe(8)
    expect(TABLE).toHaveLength(8)
  })

  it("the 5 modelled entries have exactly their own form (T-P2-26, T-P0-78, T-P6-99), so their removal from the table is deliberate", () => {
    for (const id of INTERPRETED) {
      const row = builtinRow(builtinRef(id)!)
      expect(row.forms.map((f) => f.id), id).toEqual([INTERPRETED_FORM[id]])
    }
  })

  describe.each(TABLE.map((entry) => [entry.lib, entry] as const))("%s", (_id, entry) => {
    it("the catalogue row has no form, under its registry id and its lowered external id alike", () => {
      const ref = builtinRef(entry.lib)!
      expect(ref).toBeDefined()
      const forms = UNKNOWN_ONLY[entry.lib] === undefined ? [] : [UNKNOWN_ONLY[entry.lib]]
      expect(builtinRow(ref).forms.map((f) => f.id)).toEqual(forms)
      const extRef = builtinRef(entry.ext)!
      expect({ owner: extRef.owner, member: extRef.member, placement: extRef.placement }).toEqual({ owner: ref.owner, member: ref.member, placement: ref.placement })
      expect(builtinRow(extRef).forms.map((f) => f.id)).toEqual(forms)
    })

    it("the lowering's decision: the registry entry is opaque and form selection finds no form", async () => {
      const registry = await libraryRegistry
      expect(registry.entries().find((e) => e.id === entry.lib)?.status).toBe(UNKNOWN_ONLY[entry.lib] === undefined ? "opaque" : "modelled")
      const selected = selectForm(builtinRow(builtinRef(entry.ext)!), { receiver: entry.receiver, args: entry.args, result: entry.result }, { resolve: (t) => t })
      expect(selected.k).not.toBe("form")
      if (UNKNOWN_ONLY[entry.lib] === undefined) expect(selected.k).toBe("unmodelled")
    })

    it("the translator emits the extCall as the signature-keyed opaque external, never a facade name", () => {
      const { expr, params } = extCallOf(entry)
      const { bodyLines, translation, outcome } = translateOne({ expr }, { params, types: [RECORD] })
      expect(outcome.status).toBe("emitted")
      const body = bodyLines.join("\n")
      const sig = externalSignature(entry.ext, entry.args, entry.result, entry.receiver ?? undefined)
      expect(sig.name).toMatch(/^ext_es_/)
      expect(body).toContain(`${EXTERNAL}.${sig.name}`)
      expect(facadeNamesIn(body)).toEqual([])
      expect(translation.files[`${DEFAULT_LEAN_ROOT}/External.lean`]).toContain(`opaque ${sig.name} `)
    })
  })
})

/** `Array#prototype.join` beside a modelled control of the same member-call shape (array receiver, one argument):
 * `Array#prototype.includes` over numbers, which has the `Array.includes:num` form. */
describe("Array#prototype.join elaborates as an opaque external with real Lean (T-BLT-21)", () => {
  const join = TABLE[0]!
  const control = { model: "lib:es/Array#prototype.includes", form: "Array.includes:num", receiver: arrayOf(NUM), args: [NUM], result: BOOL } as const

  const controlCall = {
    k: "libCall",
    model: control.model,
    form: control.form,
    receiver: v("xs", control.receiver),
    args: [v("a", NUM)],
    type: control.result,
    span: SPAN,
  } as unknown as TsirExpr

  function probeModule(): TsirModule {
    const ret = (value: TsirExpr) => [{ k: "return", value } as never]
    return moduleOf(PATH, {
      functions: [
        functionOf(PATH, "joinProbe", { params: { xs: join.receiver!, a: STR }, result: join.result, body: ret(extCallOf(join).expr) }),
        functionOf(PATH, "includesControl", { params: { xs: control.receiver, a: NUM }, result: control.result, body: ret(controlCall) }),
      ],
    })
  }

  /** The program's own External and Shapes declarations, then the module's namespace blocks, under `import TsLean`. */
  function leanText(withExternals: boolean): { readonly text: string; readonly moduleBody: string } {
    const mod = probeModule()
    const translation = translate([mod])
    expect(translation.projectRefusals).toEqual([])
    const strip = (file: string): string => file.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    const moduleFile = translation.files[translation.modules.get(mod.path)!.file]!
    const lines = moduleFile.split("\n")
    const moduleBody = lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).join("\n")
    const externals = withExternals ? strip(translation.files[`${DEFAULT_LEAN_ROOT}/External.lean`]!) : ""
    const shapes = strip(translation.files[`${DEFAULT_LEAN_ROOT}/Shapes.lean`] ?? "")
    return { text: `import TsLean\nimport TsLean.Value\nopen TsLean\n${shapes}\n${externals}\n${moduleBody}\n`, moduleBody }
  }

  it("the control is modelled: the lowering selects its form, and it is emitted as a facade name, not an external", () => {
    expect(builtinRow(builtinRef(control.model)!).forms.map((f) => f.id)).toContain(control.form)
    const selected = selectForm(builtinRow(builtinRef(control.model)!), { receiver: control.receiver, args: control.args, result: control.result }, { resolve: (t) => t })
    expect(selected).toMatchObject({ k: "form", form: { id: control.form } })
    const { moduleBody } = leanText(true)
    const sig = externalSignature(join.ext, join.args, join.result, join.receiver!)
    const joinDef = moduleBody.slice(moduleBody.indexOf("joinProbe"), moduleBody.indexOf("includesControl"))
    const controlDef = moduleBody.slice(moduleBody.indexOf("includesControl"))
    expect(joinDef).toContain(`${EXTERNAL}.${sig.name}`)
    expect(facadeNamesIn(joinDef)).toEqual([])
    expect(controlDef).not.toContain(EXTERNAL)
    expect(facadeNamesIn(controlDef).length).toBeGreaterThan(0)
  })

  it("the module elaborates: the join call resolves to the program's opaque declaration", { timeout: 400000 }, async () => {
    const { text } = leanText(true)
    const result = await lean(`${text}\nopen ${DEFAULT_LEAN_ROOT}\n#check @${EXTERNAL}.${externalSignature(join.ext, join.args, join.result, join.receiver!).name}\n`, { name: "OpaqueEntriesProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: without the External declarations the same module is rejected (the join call needs the opaque, not the facade)", { timeout: 400000 }, async () => {
    const { text } = leanText(false)
    const result = await lean(text, { name: "OpaqueEntriesProbeNoExt" })
    expect(result.status).not.toBe(0)
    expect(result.output).toContain("ext_es_Array_prototype_join_")
  })
})
