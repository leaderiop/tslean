import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { leanNum, leanStr, leanUnknown } from "../../drt/test/unknown-lean.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-188: the payload of a `match` on an `unknown` local (`unknown-match.ts`) is named after the local. A local that
 * shadows another is `«x#2»` in Lean, and `x#2_kind_6` was written without the guillemets, which Lean does not parse.
 * Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/shadowed-unknown-narrowing"
const REL = `${DIR}/input.ts`

const VALUES: readonly unknown[] = [null, undefined, true, false, 0, 7, "", "ab", [], [1, "a"], { a: 1 }]
const LIST: readonly unknown[] = [VALUES, [], "ab", null]

const str = (v: unknown): string => leanStr(v as string)
const num = (v: unknown): string => leanNum(v as number)
const bool = (v: unknown): string => String(v)
const list = (elem: (v: unknown) => string) => (v: unknown): string => `[${(v as readonly unknown[]).map(elem).join(", ")}]`

interface Case {
  readonly rows: readonly (readonly unknown[])[]
  readonly result: (v: unknown) => string
  /** The Lean of each argument (default: the `unknown` carrier). */
  readonly args?: readonly ((v: unknown) => string)[]
}

const one = (values: readonly unknown[], result: Case["result"]): Case => ({ rows: values.map((v) => [v]), result })

const CASES: Readonly<Record<string, Case>> = {
  strCond: one(LIST, list(str)),
  numCond: one(LIST, list(num)),
  boolCond: one(LIST, list(bool)),
  arrCond: one(LIST, list(num)),
  strIf: one(LIST, list(str)),
  numIf: one(LIST, list(num)),
  boolIf: one(LIST, list(bool)),
  arrIf: one(LIST, list(num)),
  nested: one([[[1, 2], [1, "a"], ["a", "b", null], [], 3], ...LIST], list(bool)),
  outer: { rows: [["o", VALUES], ["", []], [1, VALUES]], result: list(str), args: [leanUnknown, list(leanUnknown)] },
  block: { rows: [["o", "i"], ["o", 1], [1, "i"]], result: str },
  dollar: one(VALUES, str),
  sameStem: { rows: [[VALUES, "z"], [VALUES, 1], ["ab", "z"]], result: list(str) },
}

describe("a narrowed `unknown` local whose Lean name needs guillemets (T-P6-188)", () => {
  it("elaborates and gives Node's values in the real Lean compiler", { timeout: 300_000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const status = new Map(outcomes.map((o) => [o.decl.slice(`v:${REL}#`.length), o.status]))
    for (const fn of Object.keys(CASES)) expect(status.get(fn), fn).toBe("extracted")
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const text = moduleText(mod).join("\n")

    // Every function matches on its local, so that the row tests the payload's name and not the extraction's.
    for (const local of ["«x#2»", "«x#3»", "«$v$»"]) expect(text).toContain(`match ${local} with`)
    expect(text).not.toMatch(/TsLean\.Unknown\.as\w+ «/)

    const input = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    const ns = namespacePrefix(REL, DEFAULT_LEAN_ROOT)
    const guards = Object.entries(CASES).flatMap(([fn, c]) =>
      c.rows.map((row) => {
        const args = row.map((v, k) => (c.args?.[k] ?? leanUnknown)(v)).join(" ")
        const expected = c.result((input[fn] as (...args: readonly unknown[]) => unknown)(...row))
        return `#guard (match (${ns}.${fn} (ε := Empty) ${args}).run with | some (.ok v) => v == ${expected} | _ => false)`
      }),
    )
    const run = await lean([HEADER([mod]), text, ...guards, ""].join("\n"), { name: "ShadowedUnknownNarrowingProbe" })
    expect(run.output).not.toContain("error")
    expect(run.status).toBe(0)
  })
})
