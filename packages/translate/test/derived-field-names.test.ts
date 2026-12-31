import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { Place, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isLeanDerivedName, projName } from "../src/names.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { assignPlace } from "../src/stmt.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { ONE_PATH, moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-254: Lean declares `R.rec`, `R.casesOn`, `R.mk` and others with every structure `R`, so the projection of a field
 * of that name was a second declaration, and Lean rejected the module. Such a field, and one named `_root_`, is now
 * spelled with a prime, by one function that every place that writes a field asks (`names.ts#projName`).
 *
 * The names are read from Lean's environment, not from a list: the second test asks Lean what it declares under each kind
 * of structure the emission writes. Every function of the fixture, with its codecs and ports, is run in Node and in the
 * compiled oracle by `packages/cli/test/drt-derived-field-names.test.ts`: only a test of `packages/cli` builds one. */

const DIR = "packages/translate/test/fixtures/derived-field-names"
const RECORDS = `${DIR}/records.ts`

/** Functions of a number, each at -2 and at 3. */
const OF_A_NUMBER: readonly (readonly [string, number, number])[] = [
  ["grown", 214, 219],
  ["merged", -18, 51],
  ["fixed", 1, 6],
  ["sideFrom", -4, 3],
]

describe("a field that has the name of a constant Lean derives (T-P6-254)", () => {
  it("Node and the real Lean compiler agree on records that are written, read, updated, converted and narrowed", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
    const translation = translate(program.modules)
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, RECORDS)).href)) as Record<string, (...args: unknown[]) => unknown>
    const guard = (name: string, arg: unknown, term: string, expected: number): string => {
      expect(node[name]!(arg), `${name} in Node`).toBe(expected)
      const { lean: ref } = translation.declarations.get(`v:${RECORDS}#${name}`) as { readonly lean: string }
      return `#guard (match (${ref} (ε := Empty) ${term}).run with | some (.ok v) => decide (v = ${num(expected)}) | _ => false)`
    }
    const guards = [
      ...OF_A_NUMBER.flatMap(([name, low, high]) => [guard(name, -2, num(-2), low), guard(name, 3, num(3), high)]),
      guard("untied", { TsLeanCorpus: 5, Record_Knot: 1, List: 2, _root_: [] }, `{ TsLeanCorpus := ${num(5)}, Record_Knot := ${num(1)}, List := ${num(2)}, _root_' := [] }`, 6),
      guard("picked", [{ mk: 4, rec: 1 }, { mk: 5 }], `[{ mk' := ${num(4)}, rec' := some ${num(1)}, below' := none }, { mk' := ${num(5)}, rec' := none, below' := none }]`, 10),
    ]
    const file = translation.files[translation.modules.get(RECORDS)!.file]!
    const result = await lean(`${HEADER(program.modules)}\n${file.slice(file.indexOf("namespace "))}\n${guards.join("\n")}\n`, { name: "DerivedFieldRecords" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("what Lean declares under a structure is what the rule spells apart, for every kind of structure the emission writes", { timeout: 600000 }, async () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${ONE_PATH}#${name}` }) as TsirType
    const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
    const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    const decl = (k: TsirTypeDecl["k"], name: string, parts: object): TsirTypeDecl => ({ k, id: `t:${ONE_PATH}#${name}`, name, ...parts }) as unknown as TsirTypeDecl
    const record = (name: string, ...fields: readonly TsirType[]): TsirTypeDecl => decl("record", name, { exact: true, fields: fields.map((type, i) => ({ name: `f${i}`, type, optional: i === 1 })) })
    const str: TsirType = { k: "str" }
    const types = [
      record("Plain", str, { k: "num" }),
      record("Empty"),
      record("Runs", { k: "fn", params: [str], result: str, throws: null } as TsirType),
      record("Self", list(ref("Self")), option(ref("Self")), { k: "tuple", elems: [ref("Self"), list(list(ref("Self")))], readonly: true }),
      record("Even", option(ref("Odd")), ref("Pick")),
      record("Odd", ref("Even"), str),
      decl("union", "Pick", { tagField: "_tag", variants: [{ tag: "A", record: `t:${ONE_PATH}#Even` }, { tag: "B", record: `t:${ONE_PATH}#Plain` }] }),
      record("Holds", ref("Pick")),
    ]
    const one = moduleOf(ONE_PATH, { types })
    const text = `${HEADER([one])}\n${moduleText(one).join("\n")}`
    const bodies = new Map([...text.matchAll(/^ *structure (Shape_\S+) where\n((?: +f\d.*\n)*)/gm)].map((m) => [m[1]!, m[2]!] as const))
    const structures = [...bodies.keys()]
    // Every record is a name for one shape of its own, also one that holds itself (T-P6-458).
    const shapes = new Map([...text.matchAll(/^abbrev Record_(\S+) := TsLeanCorpus\.Shapes\.(\S+)$/gm)].map((m) => [m[1]!, m[2]!] as const))
    expect([...shapes.keys()].sort()).toEqual(["Empty", "Even", "Holds", "Odd", "Plain", "Runs", "Self"])
    expect([...shapes.values()].sort()).toEqual([...structures].sort())
    const pick = /^abbrev Union_Pick := TsLeanCorpus\.Shapes\.(\S+)$/m.exec(text)![1]!
    const named = new Map([...shapes, ["Pick", pick] as const])
    /** The declarations whose types the fields of `name` hold. */
    const holds = (name: string): string[] => [...named].filter(([, type]) => bodies.get(shapes.get(name)!)!.includes(type)).map(([other]) => other).sort()
    expect(Object.fromEntries([...shapes.keys()].sort().map((name) => [name, holds(name)]))).toEqual({ Empty: [], Even: ["Odd", "Pick"], Holds: ["Pick"], Odd: ["Even"], Plain: [], Runs: [], Self: ["Self"] })
    expect(new RegExp(`inductive ${pick} where\\n((?: +\\| .*\\n)*)`).exec(text)?.[1]).toContain(shapes.get("Even")!)
    const result = await lean(`import Lean.Elab.Command\n${text}
open Lean Elab Command in
run_cmd do
  for (c, _) in (← getEnv).constants.toList do
    match (privateToUserName? c).getD c with
    | .str (.str _ s) f => if [${structures.map((s) => `"${s}"`).join(", ")}].contains s then IO.println s!"NAME {s} {f}"
    | _ => pure ()
`, { name: "DerivedFieldNames" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    const found = [...result.output.matchAll(/^NAME (\S+) (.+)$/gm)].map((m) => [m[1]!, m[2]!] as const)
    for (const s of structures) expect(found.filter(([of]) => of === s).map(([, name]) => name), s).toContain("mk")
    const names = [...new Set(found.map(([, name]) => name))].filter((name) => !/^(?:f\d|unit)$/.test(name)).sort()
    for (const name of ["rec", "recOn", "casesOn", "noConfusion", "noConfusionType", "ctorIdx", "mk", "below", "brecOn", "rec_1", "below_1", "brecOn_1", "_sizeOf_1", "_sizeOf_2_eq", "_sizeOf_inst"]) expect(names).toContain(name)
    expect(names.filter((name) => projName(name) !== `${name}'`)).toEqual([])
  })

  it("two fields never get one spelling, and a field of another name keeps its text", () => {
    const taken = ["rec", "mk", "_root_", "ctorElim", "below_12", "_sizeOf_3_eq"]
    const fields = [...taken.flatMap((name) => [name, `${name}'`, `${name}''`]), "rec'x", "'rec", "rec_0", "mk_1", "root", "x'", "x", "«rec»", "at", "a.rec", "'"]
    expect(new Set(fields.map(projName)).size).toBe(fields.length)
    expect(fields.map(projName)).toEqual([...taken.flatMap((name) => [`${name}'`, `${name}''`, `${name}'''`]), "rec'x", "«'rec»", "rec_0", "mk_1", "root", "x'", "x", "«⟪00AB⟫rec⟪00BB⟫»", "«at»", "«a.rec»", "«'»"])
    // The constructor of a union may be named `mk`: an inductive of several constructors has none of its own.
    expect(isLeanDerivedName("mk")).toBe(false)
  })

  // The front end refuses a write below two fields (TSL-E314), so the place is written in TSIR.
  it("an assignment below several fields spells each of them", () => {
    const ctx = { lean: { local: (id: string) => id.slice(2) } } as unknown as DeclarationScope
    const place = { k: "field", base: { k: "field", base: { k: "local", local: "l:o" }, name: "rec" }, name: "mk" } as unknown as Place
    expect(assignPlace(place, "v", ctx)).toBe("o := { o with rec' := { o.rec' with mk' := v } }")
  })
})
