import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-155: `void | undefined` has one absent value. The model of `void` holds `undefined` alone, so an option of it held
 * `undefined` twice, and an element read out of a `void[]` tested as present. Every row runs the fixture function in Node and
 * becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/void-element-reads"
const REL = `${DIR}/input.ts`
const codec = valueCodec(typeTable([]))

type Fn = (...args: readonly unknown[]) => unknown

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const over = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const VOIDS = [[], [undefined], [undefined, undefined]]

const ROWS: readonly Row[] = [
  ...over(["popped", "indexed", "found", "foundUndef", "foundDiscarded", "shifted", "inPlace", "differs", "destructured", "printed", "stored", "reassigned", "result", "ofResult"], VOIDS),
  ...over(["chained", "foundChained", "foundChainedUndef"], [undefined, ...VOIDS]),
  ...over(["elements", "aliased", "passed", "passedOptional", "field", "optionalField", "chainedField", "genericField"], VOIDS),
  ...over(["firstOfVoids", "firstOfUndefs", "absentOfVoids", "absentOfUndefs"], VOIDS),
  // the callee absent, run, and run to its throw
  ...over(["called", "calledInPlace"], [0, 1, 6]),
  ...["indexRuns", "callbackRuns"].flatMap((fn) => [[], [undefined]].flatMap((ys) => [0, 1, 6].map((n) => ({ fn, args: [ys, n] })))),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "bool":
      return String(v)
    case "undef":
    case "void":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some)})`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const at = (modules: readonly TsirModule[], file: string): TsirModule => modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule

async function fixture(): Promise<{ readonly modules: readonly TsirModule[]; readonly mod: TsirModule; readonly refused: Record<string, readonly string[]>; readonly exports: Record<string, Fn> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const refused = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted").map((o) => [o.decl.split("#")[1]!, (o as { readonly codes: readonly string[] }).codes]))
  return { modules: program.modules, mod: at(program.modules, "input.ts"), refused, exports: (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn> }
}

const probe = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The guard that the emitted `row.fn` returns `node`, or throws it when `threw`. The error type of a function that throws
 * nothing is generic, so it is fixed. */
function guardFor(row: Row, node: { readonly value: unknown; readonly threw?: true }, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")} : TsLean.JsResult TsLean.TslValue _)`
  const arm = node.threw ? `some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(JSON.stringify(toJson(codec.encodeUntyped(node.value))))}` : `some (.ok v) => v == ${term(node.value, fn.result)}`
  return `-- ${row.fn}(${row.args.map((a) => (Array.isArray(a) ? `[${a.join()}] of ${a.length}` : String(a))).join(", ")})\n#guard (match ${call}.run with | ${arm} | _ => false)`
}

function run(f: Fn, args: readonly unknown[]): { readonly value: unknown; readonly threw?: true } {
  try {
    return { value: f(...structuredClone(args)) }
  } catch (value) {
    return { value, threw: true }
  }
}

describe("a `void` element and the absent one are one value (T-P6-155)", () => {
  it("every row agrees with Node in the real Lean compiler, and every export of the fixture has a row", { timeout: 900000 }, async () => {
    const { mod, exports } = await fixture()
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports)))
    // The headline facts are Node's.
    expect([exports["popped"]!([undefined]), exports["indexed"]!([undefined]), exports["found"]!([undefined])]).toEqual([0, 1, 1])
    const outcomes = ROWS.map((row) => ({ row, node: run(exports[row.fn]!, row.args) }))
    expect(outcomes.filter((o) => o.node.threw).map((o) => o.row.fn)).toEqual(["called", "calledInPlace", "indexRuns", "indexRuns", "callbackRuns"])
    const outcome = await lean(probe(mod, outcomes.map((o) => guardFor(o.row, o.node, mod))), { name: "VoidElementReadsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards that read a present element, or drop a throw, are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    const wrong = [
      ...["popped", "indexed", "found"].map((fn) => guardFor({ fn, args: [[undefined]] }, { value: 9 }, mod)),
      guardFor({ fn: "indexRuns", args: [[], 6] }, { value: 1 }, mod),
    ]
    const outcome = await lean(probe(mod, wrong), { name: "VoidElementReadsControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("no option of `void` or of `undefined` is left in the TSIR", async () => {
    const { modules } = await fixture()
    const text = JSON.stringify(modules)
    expect(text).toContain('"k":"void"')
    expect(text).not.toMatch(/"k":"option","none":"undef","some":\{"k":"(void|undef)"\}|"k":"option","some":\{"k":"(void|undef)"\},"none":"undef"/)
  })

  it("an element or a map value a built-in hands out by name is one absent value too", async () => {
    const { modules } = await fixture()
    const externals = at(modules, "externals.ts")
    const text = moduleText(externals).join("\n")
    for (const name of ["last", "held"]) {
      expect(new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end ))`, "m").exec(text)![0], name).toContain("return (if true then (TsLean.JsNum.int 1) else (TsLean.JsNum.int 9))")
    }
  })

  it("a `void` beside anything but `undefined` stays refused", async () => {
    const { refused } = await fixture()
    expect(refused).toEqual({ orNull: ["TSL-E123"], orNil: ["TSL-E123"], orNumber: ["TSL-E103"] })
  })
})
