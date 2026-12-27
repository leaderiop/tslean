import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-93: an overload implementation with defaulted or destructuring parameters, or an inferred result, is one Lean
 * function at the implementation's own parameters. Each row runs an exported function of the front fixture in Node (this
 * process imports it) and becomes a `#guard` on the emitted Lean, through the real compiler: the functions called at every
 * arity their overloads allow, and callers that resolve to each overload. */

const DIR = "packages/front/test/fixtures/overload-implementations"
const INPUT = `${DIR}/input.ts`

type Row = readonly [fn: string, ...args: unknown[]]

const ROWS: readonly Row[] = [
  ["format", "a"],
  ["format", "a", undefined, undefined, undefined],
  ["format", "a", "short", "fr", true],
  ["format", "", "", "", false],
  ["format", ["a"]],
  ["format", ["a", "short", "genitive"], "ignored", "fr"],
  ...["", "a", "b"].flatMap((d): Row[] => [["formats", d], ["formatOptions", d, "short"], ["parses", d]]),
  ["parse", "a"],
  ["parse", "a", undefined, "fr"],
  ["parse", "a", "", ""],
  ["parse", []],
  ["parse", ["a", "de"], "f"],
  ...["", "abc"].flatMap((x): Row[] => [["pad", x], ["pad", x, 0], ["pad", x, undefined, ""], ["pads", x], ["single", x], ["singleValue", x], ["inferred", x]]),
  ["single"],
  ["orNull"],
  ["orNull", null],
  ["orNull", undefined, 2],
  ["orNull", null, 2],
  ["orNull", "", 0],
  ["sum", [5, 3]],
  ["sum", [5, 3], 0],
  ["sum", [3, 5], 4],
  ["sums", 5, 3],
  ["area"],
  ["area", undefined, 5],
  ["area", { width: 4, height: 5 }],
  ["area", { width: 4, height: 5 }, 0],
  ["areas", 3],
  ["inferred", 41],
  ["tally", 7],
  ["tally", 7, 10],
  ["tally", 0, undefined],
  ["tally", 100],
]

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v)
    case "str":
      return str(v as string)
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((elem, i) => term((v as unknown[])[i], elem, e)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "typeofUnion") {
        const tag = typeof v as "string" | "number" | "object"
        const member = decl.members.find((m) => (tag === "string" ? m.k === "str" : tag === "number" ? m.k === "num" : m.k !== "str" && m.k !== "num"))!
        return `(${typeofCtorName(e.names, decl, tag)} ${term(v, member, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const mod = program.modules.find((m) => m.path === INPUT)!
  return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

type Fn = (...args: unknown[]) => unknown

function guardFor([name, ...args]: Row, node: unknown, e: Emitted): string {
  const fn: TsirFunction = e.mod.functions.find((f) => f.name === name) ?? expect.fail(`no function ${name}`)
  const call = `(${namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty) ${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  return `-- ${name}(${args.map((a) => JSON.stringify(a) ?? "undefined").join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

function probe(e: Emitted, guards: readonly string[]): string {
  const translation = translate([e.mod])
  expect(translation.projectRefusals).toEqual([])
  expect([...translation.declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
  const lines = translation.files[translation.modules.get(INPUT)!.file]!.split("\n")
  return `${HEADER([e.mod])}\n${lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).join("\n")}\n${guards.join("\n")}\n`
}

describe("an overload implementation read from its own signature agrees with Node in the real Lean compiler (T-P6-93)", () => {
  it("every row agrees with Node, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const module = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, Fn>
    const node = ([name, ...args]: Row): unknown => module[name]!(...args)
    expect(new Set(ROWS.map(([name]) => name))).toEqual(new Set(e.mod.functions.filter((f) => f.exported).map((f) => f.name)))
    // The headline rows are real in Node: a default is taken for an omitted argument and for `undefined`, not for `null`.
    expect([node(["orNull"]), node(["orNull", null]), node(["area"]), node(["pad", "abc"])]).toEqual(["default0", "null0", 6, 32])
    expect([node(["formats", "a"]), node(["parses", "a"])]).toEqual([
      "a|long|device|plain a|short|device|plain a|long|fr|genitive a|x|device|plain",
      "a|ISO8601|device a|YYYY|device a|ISO8601|fr a|ISO8601|device a|ISO8601|de",
    ])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, node(row), e))), { name: "OverloadImplementationsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming `null` selects the default is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor(["orNull", null], "default0", e)]), { name: "OverloadImplementationsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
