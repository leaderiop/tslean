import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, isEmitterVocabulary, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { withEmissionNames } from "../src/scoped-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const vocabulary = (name: string): boolean => isEmitterVocabulary(name, DEFAULT_LEAN_ROOT)

/** T-P0-58: a binding that shadows an outer one of the same name — in a bare
 * block, nested blocks, `if`/`else` branches, loop bodies and heads, `switch`
 * cases, `catch` handlers and lambdas — in the real Lean compiler against a
 * FRESH Node run of the same TypeScript.
 *
 * Before T-P0-58 a bare block was spliced into its parent and a local id was
 * one per NAME, so the inner binding outlived the block: `bareConst(3)` was 6
 * in Lean (5 in Node), silently; the `let` variants failed to elaborate
 * ("mutable variable cannot be shadowed"). Every binding now has its own id
 * (EL-COMP-005 §5.1), and the translator names a binding apart from every
 * binding of the same name visible where it is declared. */

const REL = "packages/translate/test/fixtures/shadowing/input.ts"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** Node's documented answer (checked against the fresh run). */
  readonly node: unknown
}

const ROWS: readonly Row[] = [
  // bare blocks: the inner binding ends with the block.
  { fn: "bareConst", args: [3], node: 5 },
  { fn: "bareConst", args: [60], node: 120 },
  { fn: "bareLet", args: [2], node: 5 },
  { fn: "bareLet", args: [200], node: 201 },
  { fn: "nestedBare", args: [1], node: 1 },
  { fn: "nestedBare", args: [2000], node: 2100 },
  { fn: "blockThenOuter", args: [4], node: 12 },
  { fn: "blockThenOuter", args: [150], node: 151 },
  { fn: "siblings", args: [3], node: 13 },
  { fn: "siblings", args: [0], node: 1 },
  { fn: "siblings", args: [60], node: 120 },
  // if / else branches.
  { fn: "ifShadow", args: [5], node: 6 },
  { fn: "ifShadow", args: [500], node: 101 },
  { fn: "ifShadow", args: [-5], node: -1 },
  { fn: "ifShadow", args: [0], node: 1 },
  { fn: "ifInit", args: [1], node: 2 },
  { fn: "ifInit", args: [3], node: 30 },
  // loop heads and bodies.
  { fn: "forShadow", args: [4], node: 1006 },
  { fn: "forShadow", args: [0], node: 1000 },
  { fn: "whileBody", args: [3], node: 3 },
  { fn: "whileBody", args: [200], node: 1010 },
  { fn: "whileBodyMut", args: [5], node: 8 },
  { fn: "whileBodyMut", args: [0], node: 1 },
  { fn: "forOfBinding", args: [[1, 2, 3]], node: 13 },
  { fn: "forOfBinding", args: [[]], node: 7 },
  { fn: "forOfBody", args: [[1, 2, 3]], node: 0 },
  { fn: "forOfBody", args: [[1, 60]], node: 120 },
  // switch cases.
  { fn: "switchShadow", args: [0], node: 10 },
  { fn: "switchShadow", args: [1], node: 21 },
  { fn: "switchShadow", args: [7], node: 2 },
  { fn: "switchShadow", args: [40], node: 30 },
  // catch handler and catch binding.
  { fn: "catchShadow", args: [0], node: 7 },
  { fn: "catchShadow", args: [50], node: 40 },
  { fn: "catchShadow", args: [5], node: 7 },
  // lambdas.
  { fn: "lambdaShadow", args: [[1, 2]], node: 109 },
  { fn: "lambdaShadow", args: [[]], node: 101 },
  { fn: "lambdaParam", args: [2], node: 11 },
  { fn: "lambdaCaptureAndLocal", args: [[1, 2]], node: 33 },
  { fn: "lambdaCaptureAndLocal", args: [[995]], node: 1016 },
  // a block-level record shadowing a parameter.
  { fn: "innerOwned", args: [{ n: 7 }, 3], node: 7 },
  { fn: "innerOwned", args: [{ n: 7 }, 60], node: 120 },
]

/** A JS value as a Lean term of the model. */
function term(v: unknown): string {
  if (typeof v === "number") {
    if (!Number.isInteger(v)) throw new Error(`no exact Lean term for ${v}`)
    return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
  }
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (v !== null && typeof v === "object") return `({ ${Object.entries(v).map(([k, x]) => `${k} := ${term(x)}`).join(", ")} } : Record_Box)`
  throw new Error(`no Lean term for ${String(v)}`)
}

function guardFor(row: Row, node: unknown, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/shadowing/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("shadowing bindings in the real Lean compiler against fresh Node runs (T-P0-58)", () => {
  it("every shadowing shape agrees with Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const guards = ROWS.map((row) => {
      const node = (exports[row.fn] as (...xs: unknown[]) => unknown)(...row.args)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      return guardFor(row, node, generic)
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the pre-fix answer bareConst(3) = 6 is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const wrong = "#guard (match (bareConst (ε := Empty) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 6) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})

/** The naming pass itself (`scoped-names.ts`), on hand-built bodies. */
describe("emitted names of TSIR locals (T-P0-58)", () => {
  const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
  const NUM = { k: "num" } as const
  const v = (ref: string): TsirExpr => ({ k: "var", ref, type: NUM, span: SPAN }) as unknown as TsirExpr
  const letS = (id: string, init: TsirExpr | null): TsirStmt => ({ k: "let", id, name: id.slice(2).replace(/#.*/, ""), type: NUM, mutable: false, init }) as unknown as TsirStmt
  const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
  const iff = (then: TsirStmt[], els: TsirStmt[] = []): TsirStmt => ({ k: "if", cond: v("l:a"), then, else: els }) as unknown as TsirStmt
  const fn = (body: readonly TsirStmt[]): TsirFunction =>
    ({ id: "v:p.ts#f", name: "f", exported: true, typeParams: [], params: [{ id: "l:a", name: "a", type: NUM }], result: NUM, throws: null, effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body, span: SPAN, specs: null }) as unknown as TsirFunction
  const ids = (value: unknown): string[] => JSON.stringify(value).match(/"l:[^"]*"/g)?.map((m) => m.slice(1, -1)) ?? []

  it("a shadowing binding keeps its unique id, so its Lean name differs from the visible one", () => {
    const out = withEmissionNames(fn([letS("l:x", v("l:a")), letS("l:x#2", v("l:x")), ret(v("l:x#2")), ret(v("l:x"))]), vocabulary)
    expect(ids(out.body)).toEqual(["l:x", "l:a", "l:x#2", "l:x", "l:x#2", "l:x"])
  })

  it("a binding in a sibling scope takes the source name back: the emitted Lean is unchanged", () => {
    const out = withEmissionNames(fn([iff([letS("l:t", v("l:a")), ret(v("l:t"))], [letS("l:t#2", v("l:a")), ret(v("l:t#2"))])]), vocabulary)
    expect(ids(out.body)).toEqual(["l:a", "l:t", "l:a", "l:t", "l:t", "l:a", "l:t"])
  })

  it("a later-issued id visible over an earlier one gets a name no source spells", () => {
    // `l:x#2` bound first (outer), `l:x` nested inside it: `l:x` is taken.
    const out = withEmissionNames(fn([letS("l:x#2", v("l:a")), iff([letS("l:x", v("l:x#2")), ret(v("l:x"))])]), vocabulary)
    expect(ids(out.body)).toEqual(["l:x", "l:a", "l:a", "l:x#0", "l:x", "l:x#0"])
  })

  it("a repeated id of an earlier spelling (tsir/0.1: one id per name) keeps its meaning: the inner binding shadows, named apart", () => {
    // `let l:x = a; let l:x = a; return l:x`: the second binding shadows the
    // first for the rest of the list, as the tsir/0.1 document states.
    const out = withEmissionNames(fn([letS("l:x", v("l:a")), letS("l:x", v("l:x")), ret(v("l:x"))]), vocabulary)
    expect(ids(out.body)).toEqual(["l:x", "l:a", "l:x#0", "l:x", "l:x#0"])
    // In a nested scope the outer binding is visible again after it.
    const nested = withEmissionNames(fn([letS("l:x", v("l:a")), iff([letS("l:x", v("l:x")), ret(v("l:x"))]), ret(v("l:x"))]), vocabulary)
    expect(ids(nested.body)).toEqual(["l:x", "l:a", "l:a", "l:x#0", "l:x", "l:x#0", "l:x"])
  })

  it("a third binding of a repeated id never takes back a Lean name still in scope (reviewer, T-P0-58)", () => {
    // tsir/0.1 `nestedBare`: `let l:s = 0; let l:s = 10; let l:s = 100; …`.
    // Both earlier Lean bindings are still in scope, so the third needs a
    // third name (it was `s` again: "mutable variable `s` cannot be shadowed").
    const out = withEmissionNames(fn([letS("l:x", v("l:a")), letS("l:x", v("l:x")), letS("l:x", v("l:x")), ret(v("l:x"))]), vocabulary)
    expect(ids(out.body)).toEqual(["l:x", "l:a", "l:x#0", "l:x", "l:x#00", "l:x#0", "l:x#00"])
  })
})
