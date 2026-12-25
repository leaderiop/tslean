import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { fieldValueType } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { translateOne } from "./support/translate-one.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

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
])

/** What each refusal says, by what the function reads. */
const lacks = (field: string, record: string): string => `the field \`.${field}\` has no emission here: the value is a \`${record}\` where it is stored, and that record declares no \`${field}\``
const ANOTHER = "a value stored as a `S` that a type predicate claims is another record has no emission as that record"
const MIXED = "a value that is a `B` in one branch and another record in the other has no emission"
const OF_KIND = (kind: string): string => `the field \`.z\` has no emission here: the value is a \`${kind}\`, which has no such field`
const said = (names: string, detail: string): readonly (readonly [string, string])[] => names.split(" ").map((name) => [name, detail])
const REFUSALS = new Map<string, string>([
  ...said("parameter namedRecord local nested nestedClaim element member loop chain asserted unknownField optionalField besideAnother byKey destructured closure", lacks("z", "B")),
  ...said("named namedElement assigned orNull either ofConstant", lacks("z", "B")),
  ...said("passed returned retyped retypedElement intoLocal intoField intoList intoKinds thrown spread constantRecord", lacks("z", "B")),
  ...said("mixed mixedLeft", MIXED),
  ...said("tag tagTest tagPassed tagWidened unionTag unionTagTest unionReturned", lacks("_tag", "B")),
  ...said("eitherTag", "the field `._tag` has no emission here"),
  ...said("otherPassed otherWidened otherUnion", ANOTHER),
  ...said("ofText", OF_KIND("str")),
  ...said("ofList", OF_KIND("array")),
  ...said("ofOpen ofOpenBranch", "and that record declares no `z`"),
])

const fixture = async (path: string): Promise<TsirModule> => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as Args).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "typeofUnion") return typeof v === "boolean" ? `(.boolean ${v})` : `(.record ${term(v, decl.members.find((m) => m.k === "ref")!, mod)})`
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

function guard(name: string, args: Args, value: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const call = `(${name} (ε := TsLean.TslValue) ${fn.params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  return `#guard (match ${name === "assignedTry" ? call.replace(" (ε := TsLean.TslValue)", "") : call}.run with | some (.ok v) => v == (${term(value, fn.result, mod)} : type_of% v) | _ => false)`
}

describe("a field that a type predicate adds to a record (T-P6-223)", () => {
  it("is no obstacle to a use of what the stored record declares: Node's value, in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guard(name, args, node[name]!(...args), mod)))
    const control = guard("tag", [{ _tag: "Q", v: 1 }], "A", mod)
    const text = [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards]
    const outcome = await lean(text.join("\n"), { name: "FieldAdded", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the tag the claim names is not the answer.
    const rejected = await lean([...text.slice(0, 3), control].join("\n"), { name: "FieldAddedControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused at the function that uses it, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = await fixture(REFUSED)
    const refused = [...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")
    expect(refused.map(([id]) => id.split("#")[1]).sort()).toEqual([...REFUSALS.keys()].sort())
    for (const [id, d] of refused) expect(d, id).toMatchObject({ code: "TSL-E500", detail: expect.stringContaining(REFUSALS.get(id.split("#")[1]!)!) })
    const outcome = await lean([HEADER([mod]), moduleText(mod).join("\n")].join("\n"), { name: "FieldAddedRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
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
    expect(merged(given("w"), b("Extra"))).toContain(lacks("z", "B"))
    expect(merged(given("w"), given("z"), b("Maybe"))).toContain(lacks("z", "B"))
    expect(merged(given("w"), b("Extra"), given("z"))).toContain("{ v := spread_1.v, w := (TsLean.JsNum.int 1), z := (TsLean.JsNum.int 1) }")
  })
})
