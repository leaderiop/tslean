import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { embedTerm } from "../src/effect.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/* T-TRK-48 (C11.3): the requirement projection of the Effect adapter (EL-COMP-011 §4) finds the records of both
 * requirements through the declaration lens, `@ts-lean/tsir`'s `recordOf`: named directly or through a chain of aliases. */

const P = "input.ts"
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${P}#${name}` })
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const NEVER: TsirType = { k: "lib", model: NEVER_MODEL, args: [] } as unknown as TsirType
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:${P}#${name}`, name, target }) as unknown as TsirTypeDecl
const record = (name: string, fields: readonly (readonly [string, TsirType])[]): TsirTypeDecl =>
  ({ k: "record", id: `t:${P}#${name}`, name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: false }) as unknown as TsirTypeDecl

const TYPES: readonly TsirTypeDecl[] = [
  record("Clock", [["now", NUM]]),
  record("Both", [["now", NUM], ["store", STR]]),
  record("Other", [["random", NUM]]),
  alias("Clock1", ref("Clock2")),
  alias("Clock2", ref("Clock")),
  alias("Both1", ref("Both2")),
  alias("Both2", ref("Both")),
  { k: "enum", id: `t:${P}#Color`, name: "Color", members: ["red", "green"] } as unknown as TsirTypeDecl,
]

const program = indexProgram([moduleOf(P, { types: TYPES, functions: [functionOf(P, "f", { result: NUM, body: [] })] })])
const scope = probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), `v:${P}#f`)
const embed = (from: TsirType, to: TsirType): string =>
  embedTerm("e", { k: "lib", model: EFFECT_MODEL, args: [NUM, STR, from] } as unknown as TsirType, STR, to, scope)

describe("an effect embeds into a wider requirement by the sub-record of its ports (T-TRK-48)", () => {
  it("both requirements named directly", () => {
    expect(embed(ref("Clock"), ref("Both"))).toMatch(/embed \(fun o => \(\{ now := o\.now \} : \S*Clock\)\) \(fun x => x\) e\)$/)
  })

  it("either requirement named through a chain of aliases", () => {
    expect(embed(ref("Clock1"), ref("Both"))).toContain("{ now := o.now }")
    expect(embed(ref("Clock"), ref("Both1"))).toContain("{ now := o.now }")
  })

  it("the same requirement and a closed effect need no record", () => {
    expect(embed(ref("Both"), ref("Both"))).toBe("e")
    expect(embed(NEVER, ref("Both"))).toContain("(fun _ => ())")
  })

  it("a port the wider requirement lacks, and a requirement that is no record, are refused", () => {
    expect(() => embed(ref("Other"), ref("Both"))).toThrow("its port `random` is not one of the enclosing requirement's")
    expect(() => embed(ref("Color"), ref("Both"))).toThrow("a requirement set embeds when it is a subset")
    expect(() => embed(ref("Clock"), ref("Color"))).toThrow("a requirement set embeds when it is a subset")
  })
})
