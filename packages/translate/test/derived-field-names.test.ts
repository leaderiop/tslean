import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { runDrt } from "../../drt/src/index.ts"
import type { Place, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../../cli/src/lean/index.ts"
import { corpusFunctions } from "../../cli/src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../../cli/src/pipeline/oracle-build.ts"
import { extractTypeValid } from "../../front/src/extract.ts"
import { isLeanDerivedName, projName } from "../src/names.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { assignPlace } from "../src/stmt.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { ONE_PATH, moduleOf } from "./support/translate-one.ts"

/** T-P6-254: Lean declares `R.rec`, `R.casesOn`, `R.mk` and others with every structure `R`, so the projection of a field
 * of that name was a second declaration, and Lean rejected the module. Such a field, and one named `_root_`, is now
 * spelled with a prime, by one function that every place that writes a field asks (`names.ts#projName`).
 *
 * The names are read from Lean's environment, not from a list: the second test asks Lean what it declares under each kind
 * of structure the emission writes. The first runs every function of the fixture in Node and in the compiled oracle. */

const DIR = "packages/translate/test/fixtures/derived-field-names"
const SEED = 0x254

async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
  return program.modules
}

describe("a field that has the name of a constant Lean derives (T-P6-254)", () => {
  it("every function of the fixture answers in Lean what it answers in Node, its records and ports passed in and out", { timeout: 1800000 }, async () => {
    const modules = await fixture()
    const translation = translate(modules)
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const dir = mkdtempSync(join(tmpdir(), "tsl-derived-field-names-"))
    try {
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: [...modules], repository: REPO }, dir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const { functions, codec, literals } = corpusFunctions([...modules], REPO, { effects: "run" })
      expect(functions.map((f) => f.name).sort()).toEqual(modules.flatMap((m) => [...m.functions, ...m.constants.filter((c) => c.exported)].map((f) => f.name)).sort())
      const report = await runDrt({
        functions, codec, literals, oracle, modules: modules.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
        seed: SEED, casesPerFunction: 40, timeoutMs: 20000, profile: "test", maxShrinks: 30,
      })
      // The rest is reached through these: a helper that is not exported, a constructor.
      expect(report.notRun.filter((f) => !/^(?:not exported: |a class member )/.test(f.reason))).toEqual([])
      expect(report.divergences).toEqual([])
      expect(report.totals.harness).toBe(0)
      expect(report.verdict).toBe("pass")
      // Each function returned a value on both sides, it did not only fail alike.
      for (const f of report.functions) expect(f.ok, f.key).toBeGreaterThan(f.key.endsWith("#FIXED") ? 0 : 4)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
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
    const structures = [...text.matchAll(/^\s*structure (\S+) where$/gm)].map((m) => m[1]!).filter((name) => /^(?:Shape|Record)_/.test(name))
    expect(structures.filter((name) => name.startsWith("Record_")).sort()).toEqual(["Record_Even", "Record_Holds", "Record_Odd", "Record_Self"])
    expect(structures.filter((name) => name.startsWith("Shape_"))).toHaveLength(3)
    const result = await lean(`import Lean\n${text}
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
