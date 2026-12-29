import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "../../packages/tsir/src/index.ts"
import { extractTypeValid } from "../../packages/front/src/extract.ts"
import { translate } from "../../packages/translate/src/index.ts"
import { HEADER, REPO, lean, moduleText } from "../../packages/translate/test/support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "../../packages/translate/test/support/rejected.ts"

/** T-CHK-10 (C09.8): a `for (let x of xs)` head whose body assigns `x` is
 * extracted, so the emitted Lean must agree with a FRESH Node run of the same
 * TypeScript on the real Lean compiler. This is the differential case that
 * decides modelled-vs-refused for the mutated head: it agrees, so it stays
 * modelled (the translator copies the binder into a `let mut`). */

const REL = "packages/front/test/fixtures/for-of-head/differential/input.ts"

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly node: unknown
}

const ROWS: readonly Row[] = [
  { fn: "bumpEach", args: [[1, 2, 3]], node: 9 },
  { fn: "bumpEach", args: [[]], node: 0 },
  { fn: "stepEach", args: [[1, 2, 3]], node: 18 },
  { fn: "arrayUntouched", args: [[1, 2, 3]], node: 306 },
  { fn: "shadowsOuter", args: [[1, 2]], node: 1005 },
  { fn: "shadowsOuter", args: [[]], node: 1000 },
  { fn: "jumps", args: [[1, 2, 3]], node: 24 },
  { fn: "jumps", args: [[1, 12, 3]], node: 11 },
  { fn: "jumps", args: [[5, 6]], node: 31 },
  { fn: "jumps", args: [[2, 1]], node: 11 },
  { fn: "branchOnly", args: [[1, 2, 3, 4]], node: 3 },
  { fn: "labelled", args: [[1, 2, 3]], node: 27 },
  { fn: "labelled", args: [[4, 1]], node: 10 },
  { fn: "unmutated", args: [[4, 5]], node: 9 },
]

function term(v: unknown): string {
  if (typeof v === "number") return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string>; readonly namespace: string }> {
  const { program, outcomes } = await extractTypeValid("packages/front/test/fixtures/for-of-head/differential/tsconfig.json", { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const outcome = translation.declarations.get(f.id as string)
    return outcome?.status === "emitted" && outcome.errorType === "generic"
  }).map((f) => f.name))
  return { mod, generic, namespace: translation.modules.get(mod.path)!.lean }
}

const callOf = (row: Row, generic: ReadonlySet<string>): string => `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`

describe("a mutated `let` for…of head agrees with Node on the real Lean compiler (T-CHK-10)", () => {
  it("every row equals the fresh Node answer", { timeout: 600000 }, async () => {
    const { mod, generic, namespace } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const guards = ROWS.map((row) => {
      const node = (exports[row.fn] as (...xs: unknown[]) => unknown)(...row.args)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toEqual(row.node)
      return `#guard (match ${callOf(row, generic)}.run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- (TSL-E5|loop:)/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespace}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong expectation (the write-back answer) is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic, namespace } = await fixture()
    const wrong = `#guard (match ${callOf({ fn: "arrayUntouched", args: [[1, 2, 3]], node: 0 }, generic)}.run with | some (.ok v) => decide (v = ${term(600)}) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespace}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})
