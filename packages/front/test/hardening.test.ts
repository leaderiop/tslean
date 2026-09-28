import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const HARDENING_TSCONFIG = "packages/front/test/fixtures/hardening/tsconfig.json"
const UNION_TSCONFIG = "packages/front/test/fixtures/union-capability/tsconfig.json"

/** Regression battery for T-P1-14 (native-checker lowering hardening).
 *
 * Each test reproduces a checker-fault class found by the qadi census's
 * per-file isolation, where the fault killed a whole module:
 *  - class 1: the trust scanner's any-walk queried the type of a type-only
 *    import clause — the checker nil-derefs on its symbol (no value
 *    declared type). The walk now skips import declarations.
 *  - class 1b: `extractProgram`'s wrapper dropped the `onlyModule`/`onLoaded`
 *    forwarding — per-file census workers lowered their whole import
 *    closure and misattributed faults. Forwarding is pinned here.
 *  - class 2: the monomorphization unifier walked structurally recursive
 *    types (Effect-style `Self` references) without a depth bound —
 *    minutes-long spins. Bounded at depth 16; beyond it the tuple is
 *    honestly unresolvable (TSL-E122 at the declaration), never a hang. */

describe("native-checker hardening (T-P1-14)", () => {
  it("a type-only import does not fault the checker (class 1)", async () => {
    const { program } = await extractProgram(HARDENING_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("hardening/input.ts"))
    // This test completing IS the class-1 assertion: before the trust-walk
    // guard the whole module died in a native nil deref.
    expect(module).toBeDefined()
    expect((module?.functions ?? []).map((f) => f.name)).toEqual(["useFoo"])
    expect(module?.functions[0]?.throws).toBeNull()
  })

  it("onlyModule and onLoaded survive the extractProgram wrapper (class 1b)", async () => {
    let loaded = false
    const { program } = await extractProgram(HARDENING_TSCONFIG, {
      repoRoot: repositoryRoot(),
      onlyModule: "packages/front/test/fixtures/hardening/input.ts",
      onLoaded: () => {
        loaded = true
      },
    })
    expect(loaded).toBe(true)
    expect(program.modules).toHaveLength(1)
    expect(program.modules[0]?.path.endsWith("input.ts")).toBe(true)
  })

  it("function-refusal diagnostics surface with their sharp detail (T-P1-17)", async () => {
    const { program } = await extractProgram(UNION_TSCONFIG, { repoRoot: repositoryRoot() })
    // badUse references the non-discriminated union; before the surfacing
    // fix the refusal diagnostic was dropped (only the outcome code
    // survived), leaving census E103 rows unattributable.
    const e103 = program.diagnostics.filter((d) => d.code === "TSL-E103")
    expect(e103.length).toBeGreaterThanOrEqual(1)
    expect(e103.some((d) => d.message.includes("not discriminated"))).toBe(true)
  })

  it("a structurally recursive generic terminates with an honest refusal (class 2)", async () => {
    const { program } = await extractProgram(HARDENING_TSCONFIG, { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("hardening/input.ts"))
    // Before the depth/cycle guards this shape spun the unifier for minutes
    // (700k+ checker relations in 120 s and climbing). Now it completes and
    // the recursive-type instances refuse with the registered generic code.
    const e122 = program.diagnostics.filter((d) => d.code === "TSL-E122")
    expect(e122.length).toBeGreaterThanOrEqual(2)
    expect(e122.every((d) => d.message.includes("pickStep"))).toBe(true)
    expect(module?.functions.find((f) => f.name.startsWith("pickStep__"))).toBeUndefined()
  })
})
