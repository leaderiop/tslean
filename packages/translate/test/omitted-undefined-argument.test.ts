import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-165, T-P6-199: a call that omits a trailing parameter whose type holds only `undefined` (an optional one, or a
 * required `void`) passes the value `undefined`. Such a parameter is no option (T-P6-155), so it has no `none` to pass,
 * and the call was refused. Every row
 * runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/omitted-undefined-argument"
const REL = `${DIR}/input.ts`
const codec = valueCodec(typeTable([]))

type Fn = (...args: readonly unknown[]) => unknown

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const ROWS: readonly Row[] = [
  ...["omitted", "given", "undef", "genericVoid", "genericUndef", "genericNumber", "returned", "omittedVoid", "givenVoid", "onlyVoid", "givenNull", "givenNumber"].map((fn) => ({ fn, args: [] })),
  ...["aliased", "afterBoth", "afterOne", "beforeBoth", "beforeOne", "inner", "parameter", "optional", "aliasedVoid", "bothVoid", "lastVoid", "voidThenOptional", "innerVoid", "parameterVoid"].flatMap((fn) => [0, 3, -7].map((n) => ({ fn, args: [n] }))),
  // (an entry point called from Lean passes every parameter)
  ...["countdown", "countdownVoid"].flatMap((fn) => [0, 1, 3].map((n) => ({ fn, args: [n, undefined] }))),
  // the callee run, and run to its throw
  ...["throwing", "throwingVoid"].flatMap((fn) => [2, 6].map((n) => ({ fn, args: [n] }))),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  if (type.k === "num") return `(TsLean.JsNum.int (${v as number}))`
  if (type.k === "bool") return String(v)
  if (type.k === "undef" || type.k === "void") return "()"
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** Every call in `node`, its arguments writable. */
function callsIn(node: unknown): readonly { readonly args: unknown[] }[] {
  if (typeof node !== "object" || node === null) return []
  const own = (node as { readonly k?: unknown }).k === "call" ? [node as { readonly args: unknown[] }] : []
  return [...own, ...Object.values(node).flatMap(callsIn)]
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly unextracted: readonly string[]; readonly exports: Record<string, Fn> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const unextracted = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted").map((o) => o.decl)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, unextracted, exports: (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn> }
}

const probe = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The guard that the emitted `row.fn` returns `node.value`, or throws it when `threw`. The error type of a
 * function that throws nothing is generic, so it is fixed. */
function guardFor(row: Row, node: { readonly value: unknown; readonly threw?: true }, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")} : TsLean.JsResult TsLean.TslValue _)`
  const arm = node.threw ? `some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(JSON.stringify(toJson(codec.encodeUntyped(node.value))))}` : `some (.ok v) => v == ${term(node.value, fn.result)}`
  return `-- ${row.fn}(${row.args.map(String).join(", ")})\n#guard (match ${call}.run with | ${arm} | _ => false)`
}

function run(f: Fn, args: readonly unknown[]): { readonly value: unknown; readonly threw?: true } {
  try {
    return { value: f(...args) }
  } catch (value) {
    return { value, threw: true }
  }
}

describe("a call that omits a parameter which holds only `undefined` passes `undefined` (T-P6-165, T-P6-199)", () => {
  it("every declaration of the fixture is extracted and emitted, and every export has a row", async () => {
    const { mod, unextracted, exports } = await fixture()
    expect(unextracted).toEqual([])
    expect(mod.functions.map((f) => [f.name, translate([mod]).declarations.get(f.id as string)?.status]).filter(([, status]) => status !== "emitted")).toEqual([])
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports)))
  })

  it("every row agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, exports } = await fixture()
    // The headline facts are Node's.
    expect(["omitted", "genericUndef", "undef", "omittedVoid", "onlyVoid"].map((fn) => exports[fn]!())).toEqual([4, 1, 1, 5, 1])
    const outcomes = ROWS.map((row) => ({ row, node: run(exports[row.fn]!, row.args) }))
    expect(outcomes.filter((o) => o.node.threw).map((o) => o.row)).toEqual([{ fn: "throwing", args: [6] }, { fn: "throwingVoid", args: [6] }])
    const outcome = await lean(probe(mod, outcomes.map((o) => guardFor(o.row, o.node, mod))), { name: "OmittedUndefinedArgumentProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with another value, or without the throw, are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    const wrong = [...["omitted", "genericUndef", "undef", "omittedVoid"].map((fn) => guardFor({ fn, args: [] }, { value: 9 }, mod)), guardFor({ fn: "throwing", args: [6] }, { value: 6 }, mod)]
    const outcome = await lean(probe(mod, wrong), { name: "OmittedUndefinedArgumentControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("a function that reads its `void` parameter is refused, and each caller of it (T-P6-262)", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === `${DIR}/void-read.ts`) as TsirModule
    const { declarations } = translate([mod])
    // `f` and the literal of `parameterVoid` are read inside their function.
    const own = ["innerVoid", "parameterVoid", "countdownVoid"]
    expect(mod.functions).toHaveLength(23)
    for (const f of mod.functions.filter((one) => one.name !== "appliedVoid")) {
      const cascade = f.exported && !own.includes(f.name)
      expect(declarations.get(f.id as string), f.name).toMatchObject({ status: "refused", code: cascade ? "TSL-E507" : "TSL-E500", detail: expect.stringContaining(cascade ? "TSL-E500" : "a value of type `void` is read") })
    }
  })

  // Hand-built TSIR: type-checked TypeScript omits no such argument.
  it.each(["givenNull", "givenNumber"])("an omitted parameter of any other type that is no option is refused: %s", async (fn) => {
    const { mod } = await fixture()
    const cut = structuredClone(mod)
    const calls = callsIn(cut.functions.find((f) => f.name === fn)!.body)
    expect(calls.map((c) => c.args.length)).toEqual([2])
    calls[0]!.args.pop()
    const outcome = translate([cut]).declarations.get(`v:${REL}#${fn}`)
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(JSON.stringify(outcome)).toContain("omits its parameter 2 of 2, which is not optional")
  })
})
