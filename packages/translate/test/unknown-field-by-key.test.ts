import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { unknownTerm } from "./support/scalar-terms.ts"
import { ENDS, leanTerm, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-214: a field declared `unknown` read by a literal key (`e["v"]`, `e?.["v"]`, a constant key) is the carrier, as `e.v` is,
 * wherever a test narrowed it. Every function is run in Node (this process imports the fixture) at every nil its parameter
 * admits and at values, and each run becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/unknown-field-by-key"
const REL = `${DIR}/input.ts`

const PAYLOADS = [undefined, null, "s", "", 7, false, [], ["x", 1, null], { k: "v", w: 1 }, {}]
const record = (v: unknown): object => ({ v, n: 7 })
const RECORDS = PAYLOADS.map(record)
const STYLES = [{ date: "d" }, { time: "t" }]

/** The present first arguments of each function. */
interface Rows {
  readonly fns: readonly string[]
  readonly values: readonly unknown[]
}

const ROWS: readonly Rows[] = [
  { fns: ["notUndefined", "notNull", "neither", "present", "size", "mapped", "each", "text", "double", "isUndefined", "isNull", "values", "wrapped"], values: RECORDS },
  { fns: ["byTemplate", "byConstant", "mappedByConstant", "testedByName", "readByName"], values: RECORDS },
  { fns: ["chainUndefined", "chainNull", "chainNotUndefined", "chainNotNull", "chainPresent", "chainSize", "chainMapped", "chainText", "chainAbsent"], values: RECORDS },
  { fns: ["nested", "nestedChain"], values: [...RECORDS.map((inner) => ({ inner })), ...RECORDS.map((maybe) => ({ inner: record("i"), maybe }))] },
  { fns: ["ofElement"], values: [[], ...RECORDS.map((r) => [r])] },
  { fns: ["styled", "styledByKeys", "styledWhole"], values: STYLES.map((style) => ({ style })) },
]
/** Functions that only show a value. */
const HELPERS = ["show", "dated"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
const term = (v: unknown, type: TsirType, mod: TsirModule): string => leanTerm(v, type, mod)

/** The nils a parameter's type admits. */
const nilsOf = (type: TsirType): readonly unknown[] => (type.k !== "option" ? [] : type.none === "both" ? [undefined, null] : [type.none === "undef" ? undefined : null])

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x)) ?? "undefined"
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

type Outcome = { readonly value: unknown } | { readonly thrown: unknown }

function nodeRun(exports: Record<string, unknown>, fn: string, args: readonly unknown[]): Outcome {
  try {
    return { value: (exports[fn] as (...args: readonly unknown[]) => unknown)(...args) }
  } catch (thrown) {
    return { thrown }
  }
}

function guard(e: Emitted, name: string, args: readonly unknown[], node: Outcome): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = defOf(e, name).includes("{ε : Type}") ? "(ε := Empty) " : ""
  const call = `(${defOf(e, name).split(" ")[1]} ${err}${fn.params.map((p, i) => term(args[i], p.type, e.mod)).join(" ")})`
  const expected = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, fn.throws, e.mod))}` : `| some (.ok v) => v == ${term(node.value, fn.result, e.mod)}`
  return `-- ${name}(${args.map(shown).join(", ")}) Node: ${"thrown" in node ? "throws" : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** A guard per function, per nil its parameter admits and per value. */
function guards(e: Emitted, exports: Record<string, unknown>): readonly string[] {
  return ROWS.flatMap(({ fns, values }) =>
    fns.flatMap((name) => {
      const first = e.mod.functions.find((f) => f.name === name)!.params[0]!.type
      return [...nilsOf(first), ...values].map((v) => guard(e, name, [v], nodeRun(exports, name, [v])))
    }),
  )
}

const load = async (): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>

describe("a field declared `unknown` read by a literal key (T-P6-214)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = await load()
    expect(new Set([...ROWS.flatMap((r) => r.fns), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: a nil field, or a nil receiver under `?.`, is not the value `"absent"` reads.
    expect([["notUndefined", { v: null }], ["notUndefined", {}], ["size", { v: [1] }], ["chainNotNull", null], ["chainSize", undefined]].map(([fn, arg]) => nodeRun(exports, fn as string, [arg]))).toEqual([
      { value: "null" }, { value: "absent" }, { value: 1 }, { value: "undefined" }, { value: -1 },
    ])
    const constants = e.mod.constants.filter((c) => c.name.startsWith("OF_")).map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e.mod)}`)
    expect(constants).toHaveLength(3)
    const outcome = await lean(probe(e, [...guards(e, exports), ...constants]), { name: "UnknownFieldByKeyProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that reads a nil field as another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [guard(e, "notUndefined", [{ v: null, n: 0 }], { value: "absent" }), guard(e, "chainNotNull", [null], { value: "is null" })]
    const outcome = await lean(probe(e, wrong), { name: "UnknownFieldByKeyControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })
})
