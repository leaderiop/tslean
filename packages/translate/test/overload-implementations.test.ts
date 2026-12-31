import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm } from "./support/value-printer.ts"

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

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
const term = (v: unknown, type: TsirType, e: Emitted): string => leanTerm(v, type, e.mod)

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

/** T-P6-669: the signatures of the default function of `other.ts` have no name, and its implementation has one. */
describe("an overload set whose signatures have no name agrees with Node, called in its file and from another one (T-P6-669)", () => {
  const UNNAMED = "packages/translate/test/fixtures/overload-without-a-name"
  const CALLS = ["", "a", "abcdefg"].flatMap((s) => ["far", "both", "here"].map((name) => [name, s] as const))

  it("every caller has the value of Node, and a guard of another value is rejected", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${UNNAMED}/tsconfig.json`)
    expect(outcomes.map((o) => `${o.decl.split("#")[1]} ${o.status}`).sort()).toEqual(["both extracted", "far extracted", "here extracted", "measure extracted"])
    const paths = [`${UNNAMED}/other.ts`, `${UNNAMED}/input.ts`]
    const translation = translate(program.modules)
    expect(translation.projectRefusals).toEqual([])
    expect([...translation.declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const texts = paths.map((path) => translation.files[translation.modules.get(path)!.file]!.split("\n").filter((l) => !l.startsWith("import ")).join("\n"))
    const node: Record<string, Fn> = Object.assign({}, ...(await Promise.all(paths.map((path) => import(pathToFileURL(join(REPO, path)).href)))))
    const guard = (name: string, s: string, value: number) =>
      `#guard (match (${namespacePrefix(name === "here" ? paths[0]! : paths[1]!, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty) (TsLean.JsString.ofUtf16 ${JSON.stringify(s)})).run with | some (.ok v) => v == (TsLean.JsNum.int (${value})) | _ => false)`
    // The two signatures are both called, and the implementation calls itself.
    expect(CALLS.map(([name, s]) => node[name]!(s))).toEqual([-1000, -98, -97, 8001, 811, 803, 4007, 407, 403])
    const outcome = await lean([HEADER(program.modules), ...texts, ...CALLS.map(([name, s]) => guard(name, s, node[name]!(s) as number)), guard("far", "a", 1)].join("\n"), { name: "OverloadWithoutAName" })
    // The false guard is the only error, so every other one holds.
    expectRejected(outcome, FALSE_GUARD, { times: 1 })
  })
})
