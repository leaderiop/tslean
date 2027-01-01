import { Checker } from "typescript/unstable/sync"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { SyntaxKind, probeNativeReads } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/sibling-declarators"

type Result = Awaited<ReturnType<typeof extractProgram>>

/** Every outcome of one module as `name -> status:codes`, in order. */
function rows(result: Result, dir: string): Record<string, string> {
  const prefix = `v:${dir}/input.ts#`
  return Object.fromEntries(result.outcomes.filter((o) => o.decl.startsWith(prefix)).map((o) => [o.decl.slice(prefix.length), `${o.status}:${o.codes.join("+")}`]))
}

function constants(result: Result): string[] {
  return result.program.modules.flatMap((m) => m.constants.map((c) => c.name))
}

/** Runs one extraction; when `at` is a number, the `at`-th native read made from `trust.ts` panics (the lowering's reads never do). The scan asks for many
 * nodes at once; that request panics every time here and is not counted, so each node is asked alone, and the `at`-th is about one node (T-P6-829). */
async function extract(dir: string, at?: number): Promise<Result & { readonly trustReads: number }> {
  let trustReads = 0
  probeNativeReads(
    at === undefined
      ? undefined
      : () => {
          const frames = (new Error().stack ?? "").split("\n").slice(1)
          if (!frames.some((frame) => frame.includes("/src/trust.ts"))) return
          if (frames.some((frame) => /\btypesAt\b/.test(frame))) throw new Error("injected checker panic")
          if (trustReads++ === at) throw new Error("injected checker panic")
        },
  )
  try {
    return { ...(await onKeptChecker(() => extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() }))), trustReads }
  } finally {
    probeNativeReads(undefined)
  }
}

/** Runs one extraction in which the checker panics on the type of every array literal, for a cause the adapter does not know. */
async function extractWithPanic(dir: string): Promise<Result> {
  const checker = Checker.prototype as unknown as { getTypeAtLocation: (nodes: Node | readonly Node[]) => unknown }
  const original = checker.getTypeAtLocation
  checker.getTypeAtLocation = function (nodes) {
    if ([nodes].flat().some((node) => (node as Node).kind === SyntaxKind.ArrayLiteralExpression)) throw new Error("injected checker panic")
    return original.call(this, nodes)
  }
  try {
    return await extract(dir)
  } finally {
    checker.getTypeAtLocation = original
  }
}

/** Every extracted function and constant of the program, by name. */
function declared(result: Result): string[] {
  return result.program.modules.flatMap((m) => [...m.functions.map((f) => f.name), ...m.constants.map((c) => c.name)]).sort()
}

/** What a fault never changes: `fixed` rows (a declarator refused whatever the scan sees, e.g. a binding pattern), and
 * `dependents`, a declaration refused with `code` exactly when the declaration it calls (`on`) is refused. */
interface Around {
  readonly fixed?: Readonly<Record<string, string>>
  readonly dependents?: Readonly<Record<string, { readonly on: string; readonly code: string }>>
}

/** For each `trust.ts` read index of a fixture (`expected[at]` lists the declarations a fault at read `at` refuses), the
 * exact outcome rows of `names` (plus `around`), the declarations left in the program, and the declaration each TSL-E241
 * names. */
function faultEveryRead(fixture: string, names: readonly string[], expected: readonly (readonly string[])[], around: Around = {}): void {
  const dir = `${DIR}/${fixture}`
  it(`${fixture}: the fixture makes exactly the ${expected.length} trust.ts reads the table describes`, async () => {
    const result = await extract(dir, Number.POSITIVE_INFINITY)
    expect(result.trustReads).toBe(expected.length)
  })
  for (const [at, refused] of expected.entries()) {
    it(`${fixture}: trust scan, fault at read ${at}: refuses ${refused.length === 0 ? "nothing" : refused.join(" and ")}`, async () => {
      const result = await extract(dir, at)
      expect(result.trustReads).toBe(expected.length)
      const row = (name: string): string => {
        const dependent = around.dependents?.[name]
        if (refused.includes(name)) return "refused:TSL-E241"
        if (dependent !== undefined && refused.includes(dependent.on)) return `refused:${dependent.code}`
        return "extracted:"
      }
      expect(rows(result, dir)).toEqual({ ...Object.fromEntries(names.map((name) => [name, row(name)])), ...around.fixed })
      expect(declared(result)).toEqual(names.filter((name) => row(name) === "extracted:").sort())
      const messages = result.program.diagnostics.filter((d) => d.code === "TSL-E241").map((d) => /so (\S+) is not trusted/.exec(d.message)?.[1])
      expect(messages.sort()).toEqual([...refused].sort())
    })
  }
}

const repeat = (names: readonly string[], times: number): (readonly string[])[] => Array.from({ length: times }, () => names)

/** A statement with several declarators has one span and, before T-CHK-37 (C09.38), one contained-failure boundary: a
 * panic while lowering one declarator rolled the whole statement back and refused only the FIRST declarator's name (the
 * others had no outcome row at all), and a trust-scan unknown in one declarator refused every sibling (they all carry the
 * statement's span). Each declarator is now its own boundary on both sides. */
describe("a sibling declarator is not collateral (T-CHK-37)", () => {
  /** The panic of the checker on `[]` typed `[]` was the real input here; the adapter answers it since T-P6-326 (the last test). */
  it("panic in the middle declarator: m and n are extracted, e alone is refused, located at e and naming it", async () => {
    const dir = `${DIR}/panic-middle`
    const result = await extractWithPanic(dir)
    expect(rows(result, dir)).toEqual({ m: "extracted:", e: "refused:TSL-E241", n: "extracted:", after: "extracted:" })
    expect(constants(result)).toEqual(["m", "n", "after"])
    const refusals = result.program.diagnostics.filter((d) => d.code === "TSL-E241")
    expect(refusals).toHaveLength(1)
    const [refusal] = refusals
    // `export const m = 1, ` is 20 characters; the declarator `e: [] = []` is the next 10.
    expect([refusal?.span.start, refusal?.span.end]).toEqual([20, 30])
    expect(refusal?.message).toContain("the lowering of e failed")
    expect(refusal?.message).not.toMatch(/\bm\b/)
  })

  it("panic in the first declarator: e is refused, k is extracted", async () => {
    const dir = `${DIR}/panic-first`
    const result = await extractWithPanic(dir)
    expect(rows(result, dir)).toEqual({ e: "refused:TSL-E241", k: "extracted:", after: "extracted:" })
    expect(constants(result)).toEqual(["k", "after"])
    const refusals = result.program.diagnostics.filter((d) => d.code === "TSL-E241")
    expect(refusals.map((d) => [d.span.start, d.span.end])).toEqual([[13, 23]])
    expect(refusals[0]?.message).toContain("the lowering of e failed")
  })

  it("with no panic, the empty tuple is refused for its type, and alone", async () => {
    const dir = `${DIR}/panic-middle`
    expect(rows(await extract(dir), dir)).toEqual({ m: "extracted:", e: "refused:TSL-E115", n: "extracted:", after: "extracted:" })
  })

  it("control: an ordinary refusal of one declarator was already per declarator, and stays so", async () => {
    const dir = `${DIR}/control`
    const result = await extract(dir)
    expect(rows(result, dir)).toEqual({ t1: "extracted:", bad: "refused:TSL-E214", t2: "extracted:", after: "extracted:" })
    expect(constants(result)).toEqual(["t1", "t2", "after"])
  })

  it("a destructuring declarator between two clean ones is refused alone (TSL-E230)", async () => {
    const dir = `${DIR}/pattern`
    const result = await extract(dir)
    expect(rows(result, dir)).toEqual({ p: "extracted:", "{q}@1:21": "refused:TSL-E230", r: "extracted:", after: "extracted:" })
    expect(constants(result)).toEqual(["p", "r", "after"])
  })

  it("a constant whose type the checker cannot map keeps the outcome rows of the declarators before and after it", async () => {
    const dir = `${DIR}/unmapped`
    const result = await extract(dir)
    const outcomes = rows(result, dir)
    expect(Object.keys(outcomes)).toEqual(["a", "sym", "c", "after"])
    expect(outcomes.a).toBe("extracted:")
    expect(outcomes.sym).toMatch(/^refused:TSL-E/)
    expect(outcomes.c).toBe("extracted:")
    expect(constants(result)).toEqual(["a", "c", "after"])
  })

  /** The 16 native reads `trust.ts` makes over `export const ok1 = 1, ok2 = 2` + `export const z = 9`, in walk order:
   * the first statement (0), its `export` (1), its declaration list (2), ok1's declarator, name and initializer (3-5),
   * ok2's (6-8), then the same for `z` (9-14) and the end-of-file token (15). A fault on a declarator's node refuses that
   * declarator alone; a fault on the statement, its modifier or its list (no declarator's node) refuses each declarator
   * of the statement; the innocent `z` is refused only by a fault in its own statement. */
  faultEveryRead("scan", ["ok1", "ok2", "z"], [...repeat(["ok1", "ok2"], 3), ...repeat(["ok1"], 3), ...repeat(["ok2"], 3), ...repeat(["z"], 6), []])

  /** An unknown DEEP in a declarator's subtree holds that declarator: over
   * `export const f = (): number => { const y = 1; return y }, k = 2` + `export const z = 9`, the 26 reads are the
   * statement, `export` and list (0-2), f's declarator and everything under it (3-15, the nested `const y = 1` included:
   * a nested variable declaration is not a new top-level declarator, else the unknown would be charged to a `y` that is
   * no extracted declaration and f would be trusted), k's declarator (16-18), z's statement (19-24) and end of file (25). */
  faultEveryRead("nested", ["f", "k", "z"], [...repeat(["f", "k"], 3), ...repeat(["f"], 13), ...repeat(["k"], 3), ...repeat(["z"], 6), []])

  /** A sibling whose name extends another's is its own declarator, not collateral: `ab` is not held by `a`, and `g__x`
   * (spelled like an instance of `g`) is not held by `g`, nor `g` by `g__x`. */
  faultEveryRead("prefix", ["a", "ab", "g", "g__x", "z"], [
    ...repeat(["a", "ab", "g", "g__x"], 3),
    ...repeat(["a"], 3),
    ...repeat(["ab"], 3),
    ...repeat(["g"], 3),
    ...repeat(["g__x"], 3),
    ...repeat(["z"], 6),
    [],
  ])

  /** A generic arrow declarator yields instances named `g__<key>`, not `g`: an unknown on g's declarator node (read 3:
   * statement, `export`, list, then the declarator) holds every instance of g, and not the sibling h. */
  it("trust scan, fault on a generic declarator: its instances are refused, the sibling is not", async () => {
    const dir = `${DIR}/generic`
    const clean = rows(await extract(dir), dir)
    const instances = Object.keys(clean).filter((name) => name.startsWith("g__"))
    expect(instances.length).toBeGreaterThan(0)
    expect(instances.every((name) => clean[name] === "extracted:")).toBe(true)
    expect(clean.h).toBe("extracted:")
    const result = await extract(dir, 3)
    const faulted = rows(result, dir)
    for (const name of instances) expect(faulted[name]).toBe("refused:TSL-E241")
    expect(faulted.h).toBe("extracted:")
    const messages = result.program.diagnostics.filter((d) => d.code === "TSL-E241").map((d) => /so (\S+) is not trusted/.exec(d.message)?.[1])
    expect(messages.sort()).toEqual([...instances].sort())
  })

  /** The owner of an instance is the declarator whose name it equals or extends by `__`, never by a bare prefix: over
   * `export const g = <T,>(x: T): T => x, g_ = 2` + `export const use = (): number => g(1)`, the 31 reads are the
   * statement, `export` and list (0-2), g's declarator and its subtree (3-15), g_'s declarator (16-18), use's statement
   * (19-29) and end of file (30). A fault in g's declarator refuses the instance `g__lit(1)` (and `use`, which calls it,
   * TSL-E217), and not `g_`, although `g__lit(1)` starts with `g_` and `g_` is the longer name; a fault in g_'s declarator
   * refuses g_ alone. Kills mutant V1 (the owner filter `startsWith(name)` without the `__` boundary). */
  faultEveryRead("generic-sibling", ["g__lit(1)", "g_", "use"], [...repeat(["g__lit(1)", "g_"], 3), ...repeat(["g__lit(1)"], 13), ...repeat(["g_"], 3), ...repeat(["use"], 11), []], {
    dependents: { use: { on: "g__lit(1)", code: "TSL-E217" } },
  })

  /** A binding-pattern declarator yields no extracted declaration, so an unknown inside it holds nobody: over
   * `export const p = 1, { q } = { q: 2 }, r = 3` + `export const after = 4`, the 24 reads are the statement, `export` and
   * list (0-2), p's declarator (3-5), the pattern declarator `{ q } = { q: 2 }` (6-13), r's (14-16), after's statement
   * (17-22) and end of file (23). A fault inside the pattern refuses neither p nor r (the pattern itself stays refused
   * TSL-E230 by the lowering). Kills mutant V4 (`ownsDeclaration` true for an unnamed declarator). */
  faultEveryRead("pattern", ["p", "r", "after"], [...repeat(["p", "r"], 3), ...repeat(["p"], 3), ...repeat([], 8), ...repeat(["r"], 3), ...repeat(["after"], 6), []], {
    fixed: { "{q}@1:21": "refused:TSL-E230" },
  })

  /** After the lowering fix, the `[]` of `e` reaches the scan as an unknown inside the statement that also holds `m` and
   * `n`: the scan must not refuse them (it compares by declarator, not by the shared statement span). */
  it("natural []: the scan's unknown in e does not refuse m or n", async () => {
    const dir = `${DIR}/panic-middle`
    const result = await extractWithPanic(dir)
    expect(result.program.diagnostics.filter((d) => /is not trusted/.test(d.message))).toEqual([])
    expect(rows(result, dir).m).toBe("extracted:")
    expect(rows(result, dir).n).toBe("extracted:")
  })
})
