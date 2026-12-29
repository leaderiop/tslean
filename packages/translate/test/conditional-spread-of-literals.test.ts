import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm, resultGuard, throwGuard } from "./support/value-printer.ts"

/** T-P6-287: an object literal that spreads one of two literals is the record, or the member of a tagged union, its place demands.
 * Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, in
 * the real compiler. The TSIR, and what stays refused, is in `packages/front/test/conditional-spread-of-literals.test.ts`. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/conditional-spread-of-literals"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const each = (names: string, ...rows: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, rows])
const BOTH: readonly Args[] = [[true], [false]]
const FOUR: readonly Args[] = [[true, true], [true, false], [false, true], [false, false]]
const COUNTED: readonly Args[] = [[7, true], [7, false]]

/** The arguments of every function of the fixture. */
const CASES = new Map<string, readonly Args[]>([
  ...each("returned assigned reassigned argument listed held arrow satisfied cast toOptional toWide toNil toKinds parenthesized", ...BOTH),
  ...each("noPlace noPlaceTag inferred inferredFlows inferredText tagWhole tagBoolean tagEmptyList tagSidesEmpty", ...BOTH),
  ...each("branch nested addsOne twice", ...FOUR),
  ...each("overridden tagFirst tagLast tagFixed tagOver tagUnderNil tagListed tagInferred tagInferredFlows tagRecord tagHeld tagHeldListed satisfiedTag satisfiedRecord satisfiedFixed", ...COUNTED),
  ["mayFail", [...COUNTED, [0, true]]],
  ["orElse", [[undefined, true], [undefined, false], [{ a: 5, b: true }, false]]],
  ["overBase", [[{ a: 5, b: true }, true], [{ a: 5, b: true }, false], [{ a: 5, b: false }, true]]],
  ...each("tagNested tagTwice tagInBranch", ...FOUR.map((row) => [7, ...row])),
  ...each("tagOverVariant tagOfValues", [{ k: "a", n: 7 }, true], [{ k: "a", n: 7 }, false]),
  ["tagEmptyOverBase", [[{ n: 7 }, true], [{ n: 7 }, false]]],
  ["tagEmptyOverVariant", [[{ k: "a", n: 7, f: [1] }, true], [{ k: "a", n: 7, f: [1] }, false]]],
])

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const probe = (e: Emitted, guards: readonly string[]): string => {
  // The record that holds a union comes after it.
  const unions = e.mod.types.filter((each) => each.k === "union").map((each) => e.names.ref(each.id, each.k))
  const holder = e.mod.functions.find((each) => each.name === "tagHeld")!.result as Extract<TsirType, { readonly k: "ref" }>
  const compared = [...unions, e.names.ref(holder.decl, "record")]
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", compared, e.text), ...guards].join("\n")
}

type Outcome = { readonly value: unknown } | { readonly thrown: unknown }

function run(fn: (...args: Args) => unknown, args: Args): Outcome {
  try {
    return { value: fn(...args) }
  } catch (error) {
    return { thrown: error }
  }
}

function guardFor(name: string, args: Args, node: Outcome, e: Emitted): string {
  const fn = e.mod.functions.find((each) => each.name === name)!
  const error = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${error} ${fn.params.map((p, i) => leanTerm(args[i], p.type, e.mod)).join(" ")})`
  return `-- ${name}(${JSON.stringify(args)}) Node: ${"thrown" in node ? String(node.thrown) : JSON.stringify(node.value)}
${"thrown" in node ? throwGuard(call, node.thrown, fn.throws, e.mod) : resultGuard(call, node.value, fn.result, e.mod)}`
}

describe("an object literal that spreads one of two literals (T-P6-287)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guardFor(name, args, run(node[name]!, args), e)))
    const outcome = await lean(probe(e, guards), { name: "ConditionalSpreadOfLiterals", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the other side, another variant and another error are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor("returned", [true], { value: { a: 1, b: false } }, e),
      guardFor("tagLast", [7, true], { value: { k: "b", n: 7 } }, e),
      guardFor("mayFail", [0, true], { thrown: new Error("not zero") }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "ConditionalSpreadOfLiteralsControl", runTimeoutMs: 600000 })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})
