import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-165: a call that omits a trailing optional parameter whose type holds only `undefined` passes the value
 * `undefined`. Such a parameter is no option (T-P6-155), so it has no `none` to pass, and the call was refused. Every row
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
  ...["omitted", "given", "undef", "generic", "genericUndef", "genericNumber", "returned"].map((fn) => ({ fn, args: [] })),
  ...["aliased", "afterBoth", "afterOne", "beforeBoth", "beforeOne", "inner", "parameter", "optional"].flatMap((fn) => [0, 3, -7].map((n) => ({ fn, args: [n] }))),
  // (an entry point called from Lean passes every parameter)
  ...[0, 1, 3].map((n) => ({ fn: "countdown", args: [n, undefined] })),
  // the callee run, and run to its throw
  ...[2, 6].map((n) => ({ fn: "throwing", args: [n] })),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  if (type.k === "num") return `(TsLean.JsNum.int (${v as number}))`
  if (type.k === "bool") return String(v)
  if (type.k === "undef") return "()"
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const at = (modules: readonly TsirModule[], file: string): TsirModule => modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule

async function fixture(): Promise<{ readonly mod: TsirModule; readonly refused: TsirModule; readonly unextracted: readonly string[]; readonly exports: Record<string, Fn> }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const unextracted = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted").map((o) => o.decl)
  return { mod: at(program.modules, "input.ts"), refused: at(program.modules, "refused.ts"), unextracted, exports: (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn> }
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

describe("a call that omits a parameter which holds only `undefined` passes `undefined` (T-P6-165)", () => {
  it("every declaration of the fixture is extracted and emitted, and every export has a row", async () => {
    const { mod, unextracted, exports } = await fixture()
    expect(unextracted).toEqual([])
    expect(mod.functions.map((f) => [f.name, translate([mod]).declarations.get(f.id as string)?.status]).filter(([, status]) => status !== "emitted")).toEqual([])
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports)))
  })

  it("every row agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod, exports } = await fixture()
    // The headline facts are Node's.
    expect([exports["omitted"]!(), exports["generic"]!(), exports["undef"]!()]).toEqual([4, 1, 1])
    const outcomes = ROWS.map((row) => ({ row, node: run(exports[row.fn]!, row.args) }))
    expect(outcomes.filter((o) => o.node.threw).map((o) => o.row)).toEqual([{ fn: "throwing", args: [6] }])
    const outcome = await lean(probe(mod, outcomes.map((o) => guardFor(o.row, o.node, mod))), { name: "OmittedUndefinedArgumentProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with another value, or without the throw, are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    const wrong = [...["omitted", "generic", "undef"].map((fn) => guardFor({ fn, args: [] }, { value: 9 }, mod)), guardFor({ fn: "throwing", args: [6] }, { value: 6 }, mod)]
    const outcome = await lean(probe(mod, wrong), { name: "OmittedUndefinedArgumentControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("a parameter of any other type that is no option stays refused", async () => {
    const { refused } = await fixture()
    const outcome = translate([refused]).declarations.get(`v:${DIR}/refused.ts#omittedVoid`)
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(JSON.stringify(outcome)).toContain("omits its parameter 2 of 2, which is not optional")
  })
})
