import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import { isPlainLeanIdent } from "../src/names.ts"
import { jsStringTerm } from "../src/print.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-247: a name the emission binds is made from a source name (`let 0_some_3 ← …` from the field `0`), and one that
 * started with a digit was no identifier, so Lean rejected the module. The supply of the invented names makes an identifier
 * of any base (`lean-names.ts#inventedStem`). */

const DIR = "packages/translate/test/fixtures/binder-of-a-number-field"
const CAPTURED = `${DIR}/captured.ts`
const INPUT = `${DIR}/input.ts`

describe("a name the emission binds is an identifier, whatever the source name it is made from (T-P6-247)", () => {
  it("Node and the real Lean compiler agree on every read of the fixture", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
    const { modules } = program
    expect(modules.map((m) => m.path)).toEqual([CAPTURED, INPUT])
    expect([...translate(modules).declarations].filter(([, o]) => o.status === "refused")).toEqual([])
    // What each `runs…` returns, in Node and in Lean.
    const guards: string[] = []
    for (const { path } of modules) {
      const node = (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, () => readonly string[]>
      for (const name of Object.keys(node).filter((exported) => exported.startsWith("runs"))) {
        const list = `[${node[name]!().map(jsStringTerm).join(", ")}]`
        guards.push(`#guard (match (${namespacePrefix(path, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty)).run with | some (.ok s) => s == ${list} | _ => false)`)
      }
    }
    expect(guards.length).toBe(7)
    // The locals of `captured` are read as they are written, though the emission numbers its own names from 1.
    expect(guards[0]).toContain(`s == [${jsStringTerm("bcda")}, ${jsStringTerm("b")}]`)
    const outcome = await lean(`${HEADER(modules)}\n${modules.flatMap(moduleText).join("\n")}\n${guards.join("\n")}\n`, { name: "BinderOfANumberField" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the supply returns one plain identifier for any base, and keeps the text of a base that is one", () => {
    const fresh = leanNames(indexProgram([{ path: "m.ts", types: [], constants: [], functions: [] } as unknown as TsirModule]), DEFAULT_LEAN_ROOT).moduleFresh("m.ts")
    const bases = ["add", "_", "a0", "0", "0_some", "404", "2fa", "3-d", "1.5", "", "-", "none#0", "$v", "é", "٣", "\u{1d7d8}", "\ud800", "«a»", "a b\n", "9"]
    const names = bases.map(fresh)
    expect(names).toEqual([
      "add_1", "__2", "a0_3", "_0_4", "_0_some_5", "_404_6", "_2fa_7", "_3_d_8", "_1_5_9", "_10", "__11", "none_0_12", "_v_13", "__14", "__15", "___16", "__17", "_a__18", "a_b__19", "_9_20",
    ])
    expect(names.filter((name) => !isPlainLeanIdent(name))).toEqual([])
  })
})
