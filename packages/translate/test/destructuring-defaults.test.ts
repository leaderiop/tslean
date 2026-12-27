import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const codec = valueCodec(typeTable([]))

/** T-P6-86: a default value in a destructuring declaration is evaluated, and taken, exactly when the read is
 * `undefined` (ECMA-262 §14.3.3.3). Every entry point of the fixture is extracted with `noUncheckedIndexedAccess` on
 * and off, translated, and `#guard`-evaluated in the real Lean compiler against a fresh Node run of the same
 * TypeScript (this process imports the fixture). */

const DIR = "packages/translate/test/fixtures/destructuring-defaults"
const REL = `${DIR}/input.ts`
const CONFIGS = { on: `${DIR}/tsconfig.json`, off: `${DIR}/unchecked/tsconfig.json` } as const

type Fn = (...args: readonly unknown[]) => unknown
type Render = (v: unknown) => string

const num: Render = (v) => {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new Error(`no Lean number for ${String(v)}`)
  return `(TsLean.JsNum.int (${v}))`
}
/** A TypeScript string as the emitted module spells it: `TsLean.JsString` from its text (ASCII rows only). */
const str: Render = (v) => `(TsLean.JsString.ofString ${JSON.stringify(v)})`
const option = (inner: Render): Render => (v) => (v === undefined || v === null ? "none" : `(some ${inner(v)})`)
const nullish = (inner: Render): Render => (v) =>
  v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${inner(v)})`
const list = (inner: Render): Render => (v) => `[${(v as readonly unknown[]).map(inner).join(", ")}]`

interface Entry {
  readonly args: readonly Render[]
  readonly result: Render
  readonly rows: readonly (readonly unknown[])[]
}

const options: Render = (v) => {
  const o = v as { readonly k?: number; readonly nil: number | null; readonly both: number | null | undefined; readonly text: string | undefined }
  return `{ k := ${option(num)(o.k)}, nil := ${option(num)(o.nil)}, both := ${nullish(num)(o.both)}, text := ${option(str)(o.text)} }`
}
const nested: Render = (v) => {
  const o = v as { readonly q?: { readonly r: number }; readonly l?: readonly number[] }
  return `{ q := ${o.q === undefined ? "none" : `(some { r := ${num(o.q.r)} })`}, l := ${option(list(num))(o.l)} }`
}

const ARRAYS: readonly (readonly number[])[] = [[], [0], [7], [7, 8], [7, 8, 9], [1, 2, 3, 4], [1, 2, 3, 4, 5]]
const HOLED: readonly (readonly (number | undefined)[])[] = [[], [undefined], [1], [undefined, 2], [1, undefined], [3, 4]]

const ENTRIES: Readonly<Record<string, Entry>> = {
  arrayPattern: { args: [list(num)], result: num, rows: ARRAYS.map((xs) => [xs]) },
  undefinedElement: { args: [list(option(num))], result: num, rows: HOLED.map((xs) => [xs]) },
  objectPattern: {
    args: [options],
    result: str,
    rows: [undefined, 0, 3].flatMap((k) => [null, 4].flatMap((nil) => [undefined, null, 0, 5].flatMap((both) => [undefined, "", "t"].map((text) => [{ ...(k === undefined ? {} : { k }), nil, both, text }])))),
  },
  throwingDefault: { args: [list(num), num], result: num, rows: [[[], 3], [[], -3], [[4], 3], [[4], 0]] },
  throwOrder: { args: [list(option(num)), num, num], result: num, rows: HOLED.flatMap((xs) => [[1, 2], [0, 2], [1, 0], [0, 0]].map(([n, m]) => [xs, n, m])) },
  throwingBoth: { args: [(o) => `{ v := ${nullish(num)((o as { readonly v: unknown }).v)} }`, num], result: num, rows: [undefined, null, 0, 6].flatMap((v) => [[{ v }, 3], [{ v }, -3]]) },
  nestedPatterns: { args: [nested], result: num, rows: [[{}], [{ q: { r: 1 } }], [{ l: [] }], [{ l: [8] }], [{ q: { r: 2 }, l: [9, 1] }]] },
  letPattern: { args: [list(num)], result: num, rows: ARRAYS.map((xs) => [xs]) },
  widened: { args: [list(num)], result: option(num), rows: ARRAYS.map((xs) => [xs]) },
  undefinedDefault: { args: [list(num), option(num)], result: num, rows: [[], [4]].flatMap((xs) => [undefined, 0, 9].map((y) => [xs, y])) },
  deadDefault: { args: [(v) => { const [a, b] = v as readonly [unknown, unknown]; return `(${num(a)}, ${option(num)(b)})` }], result: num, rows: [[[1, 2]], [[0, null]]] },
  loopHead: { args: [list(num)], result: num, rows: [[[]], [[1]], [[1, 5]], [[4, 2]]] },
  matchGroups: { args: [str], result: str, rows: ["", "x", "1", "1-2", "1T", "1T3", "1-2T3", "1-"].map((s) => [s]) },
}

function run(f: Fn, args: readonly unknown[]): { readonly threw: boolean; readonly value: unknown } {
  try {
    return { threw: false, value: f(...args) }
  } catch (error) {
    return { threw: true, value: error }
  }
}

function guards(exports: Record<string, Fn>, generic: ReadonlySet<string>): readonly string[] {
  return Object.entries(ENTRIES).flatMap(([name, entry]) =>
    entry.rows.map((row) => {
      const call = `(${name}${generic.has(name) ? " (ε := Empty)" : ""} ${row.map((a, i) => entry.args[i]!(a)).join(" ")})`
      const outcome = run(exports[name]!, row)
      const arm = outcome.threw
        ? `some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(JSON.stringify(toJson(codec.encodeUntyped(outcome.value))))}`
        : `some (.ok v) => decide (v = ${entry.result(outcome.value)})`
      return `-- ${name}(${JSON.stringify(row)}): Node ${outcome.threw ? "throws" : "returns"} ${String(JSON.stringify(outcome.value))}\n#guard (match ${call}.run with | ${arm} | _ => false)`
    }),
  )
}

async function extracted(config: string): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(config)
  return { mod: program.modules.find((m) => m.path === REL)!, outcomes }
}

const source = (mod: TsirModule, checks: readonly string[]): string =>
  [HEADER([mod]), moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...checks].join("\n")

describe.each(Object.entries(CONFIGS))("defaults in destructuring declarations, `noUncheckedIndexedAccess` %s (T-P6-86)", (_flag, config) => {
  let mod: TsirModule
  let outcomes: readonly { readonly decl: string; readonly status: string }[]
  beforeAll(async () => {
    ;({ mod, outcomes } = await extracted(config))
  }, 120000)

  it("every declaration is extracted and emitted, and every entry point has rows", () => {
    const translation = translate([mod])
    const ours = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
    expect(ours).toHaveLength(Object.keys(ENTRIES).length + 1)
    for (const o of ours) {
      expect(o).toMatchObject({ decl: o.decl, status: "extracted" })
      expect(translation.declarations.get(o.decl)).toMatchObject({ status: "emitted" })
    }
    expect(mod.functions.filter((f) => f.exported).map((f) => f.name).sort()).toEqual(Object.keys(ENTRIES).sort())
  })

  it("every row agrees with Node, a throwing default included", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The rows separate the cases: a default that throws when selected, and is not evaluated when it is not.
    expect(run(exports.throwingDefault!, [[], 3])).toEqual({ threw: true, value: 3 })
    expect(run(exports.throwingDefault!, [[4], 3])).toEqual({ threw: false, value: 4 })
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const result = await lean(source(mod, guards(exports, generic)))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const result = await lean(source(mod, [`#guard (match (widened (ε := Empty) []).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 1)) | _ => false)`]))
    expectRejected(result, FALSE_GUARD)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
