import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-166: a tuple whose members are narrower than the declared tuple's (one variant of a tagged union, alone or beside
 * a nil) lands at the declared tuple, member by member. Every row runs the fixture function in Node (this process
 * imports the fixture) and becomes a `#guard` on the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/variant-in-tuple"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

/** Positive (a variant), zero (one nil) and negative (the other). */
const NS = [2, 0, -1]
const FNS = [
  "one", "last", "middle", "two", "single",
  "withUndefined", "withNull", "withBoth", "presentBoth", "oneNilOfBoth", "onlyUndefined", "onlyNull", "onlyNullOfBoth", "onlyNils",
  "returned", "annotated", "annotatedNil", "assigned", "argument", "alias", "field", "element", "optional", "nested", "mapped", "listMember", "nilList", "optionalField", "callback", "readBesideNil", "readBesideNull", "singleNil", "nilOfOption",
  "called", "bothVariants",
]

const ROWS: readonly Row[] = [
  ...FNS.flatMap((fn) => NS.map((n) => ({ fn, args: [n] }))),
  { fn: "passed", args: [[{ _tag: "A", a: 1 }, 5]] },
  { fn: "widened", args: [[3, "s"]] },
  { fn: "whole", args: [{ _tag: "B", b: "bee" }, 4] },
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
const term = (v: unknown, type: TsirType, e: Emitted): string => leanTerm(v, type, e.mod)

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

/** The unions derive no `BEq`, nor a record that holds one: the guards compare them with one derived here. */
const probe = (e: Emitted, guards: readonly string[]): string => {
  const compared = e.mod.types.flatMap((t) => (t.k === "union" || t.name === "Holder" ? [e.names.ref(t.id, t.k)] : []))
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", compared, e.text), ...guards].join("\n")
}

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

describe("a variant of a tagged union in a tuple (T-P6-166)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports)))
    // The headline facts are Node's: the variant beside the number, and each nil as itself.
    expect([exports["one"]!(2), exports["withBoth"]!(0), exports["withBoth"]!(-1)]).toEqual([[{ _tag: "A", a: 2 }, 2], [null, 0], [undefined, -1]])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "VariantInTupleProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that gives another variant, and one that gives one nil for the other, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    for (const guard of [guardFor({ fn: "one", args: [2] }, [{ _tag: "B", b: "bee" }, 2], e), guardFor({ fn: "withBoth", args: [0] }, [undefined, 0], e)]) {
      const outcome = await lean(probe(e, [guard]), { name: "VariantInTupleControl" })
      expectRejected(outcome, FALSE_GUARD)
      expect(outcome.output).toContain("did not evaluate to `true`")
    }
  })

  it("a member without a conversion refuses the whole tuple, in any place", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate(program.modules)
    for (const fn of ["tupleAsList", "lastMember", "wholeTuple"]) {
      expect(translation.declarations.get(`v:${DIR}/refused.ts#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E512", detail: expect.stringContaining("has no conversion") })
    }
  })
})
