import { describe, expect, it, vi } from "vitest"
import type { DeclId, TsirProgram } from "@ts-lean/tsir"
import { assertUniqueDeclIds, extractProgram } from "../src/extract.ts"
import * as lowering from "../src/lower/module.ts"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-35: a monomorphic instance is named `<generic>__<key>` with the id `v:<rel>#<generic>__<key>`. A user declaration
 * of the same module may already carry that name (`g__num` beside a generic `g` called at `number`). Before the fix the
 * two shared one declaration id: the TSIR held two functions `v:<rel>#g__num`, the instance's call resolved to the
 * user's function, and under the instance cap a call silently became a call of the user's declaration. The plan now
 * refuses such a generic (TSL-E122 at its declaration, naming the clash), and extraction asserts that declaration ids
 * are unique program-wide. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/instance-id-user-collision"
const TSCONFIG = `${DIR}/tsconfig.json`
const id = (file: string, name: string): string => `v:${DIR}/${file}#${name}`

async function extracted() {
  return extractCached(TSCONFIG, repositoryRoot())
}

function declIds(program: TsirProgram): string[] {
  return program.modules.flatMap((m) => [...m.functions.map((f) => f.id as string), ...m.constants.map((c) => c.id as string)])
}

function calleesOf(program: TsirProgram, decl: string): string[] {
  const fn = program.modules.flatMap((m) => m.functions).find((f) => f.id === decl)
  return [...JSON.stringify(fn?.body ?? null).matchAll(/"callee":"([^"]*)"/g)].map((m) => m[1] as string)
}

describe("an instance never takes the id of a user declaration (T-P6-35)", () => {
  it("a generic whose instance name is a declaration of its module is refused TSL-E122 at its declaration, naming the clash", async () => {
    const { program, outcomes } = await extracted()
    const refusal = program.diagnostics.find((d) => d.code === "TSL-E122" && d.span?.file === `${DIR}/input.ts`)
    expect(refusal?.span?.line).toBe(2)
    expect(refusal?.message).toContain("g is generic")
    expect(refusal?.message).toContain(`g__num`)
    expect(refusal?.message).toContain("declaration of this module")
    expect(outcomes.find((o) => o.decl === id("input.ts", "g"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
  })

  it("declaration ids stay unique, and the user's declaration keeps its id and its callers", async () => {
    const { program, outcomes } = await extracted()
    const ids = declIds(program)
    expect(ids.length).toBe(new Set(ids).size)
    const decls = outcomes.map((o) => o.decl)
    expect(decls.length).toBe(new Set(decls).size)
    // The one `g__num` is the user's (no parameter), still called by its own caller.
    const user = program.modules.flatMap((m) => m.functions).filter((f) => f.id === id("input.ts", "g__num"))
    expect(user.map((f) => f.params.length)).toEqual([0])
    expect(calleesOf(program, id("input.ts", "useUser"))).toEqual([id("input.ts", "g__num")])
    expect(outcomes.find((o) => o.decl === id("input.ts", "useUser"))?.status).toBe("extracted")
  })

  it("the instance's call site does not resolve to the user's declaration: its caller is refused", async () => {
    const { program, outcomes } = await extracted()
    expect(declIds(program)).not.toContain(id("input.ts", "useInstance"))
    // Refused at its own call for the refused generic (TSL-E217), not as a call of a generic with instances (TSL-E122).
    expect(outcomes.find((o) => o.decl === id("input.ts", "useInstance"))).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })

  it("a generic refused for its instance cap never lends a call site the user's id", async () => {
    const { program, outcomes } = await extracted()
    expect(declIds(program)).not.toContain(id("capped.ts", "useCapped"))
    expect(outcomes.find((o) => o.decl === id("capped.ts", "useCapped"))).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    // The user's `k__num` is untouched.
    expect(outcomes.find((o) => o.decl === id("capped.ts", "k__num"))?.status).toBe("extracted")
  })

  it("a name bound by a destructuring declaration counts as a declaration of the module", async () => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === id("destructured.ts", "d"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(declIds(program)).not.toContain(id("destructured.ts", "d__str"))
    expect(declIds(program)).not.toContain(id("destructured.ts", "useDestructured"))
    // A name bound inside a nested pattern (`const { a: { p__str } } = …`) counts too.
    expect(outcomes.find((o) => o.decl === id("nested.ts", "p"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(declIds(program)).not.toContain(id("nested.ts", "useNested"))
  })

  it("the clash is judged in the generic's module, not the caller's: a call from another module is refused too", async () => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === id("cross-decl.ts", "m"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(outcomes.find((o) => o.decl === id("cross-decl.ts", "m__num"))?.status).toBe("extracted")
    expect(declIds(program)).not.toContain(id("cross-use.ts", "useCross"))
    expect(outcomes.find((o) => o.decl === id("cross-use.ts", "useCross"))).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })

  it("a capped generic called from another module never lends that call the user's id of the generic's module", async () => {
    const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.cross-capped.json`, { repoRoot: repositoryRoot() })
    expect(outcomes.find((o) => o.decl === id("cross-capped-decl.ts", "q"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(outcomes.find((o) => o.decl === id("cross-capped-decl.ts", "q__num"))?.status).toBe("extracted")
    expect(declIds(program)).not.toContain(id("cross-capped-use.ts", "useCrossCapped"))
    expect(outcomes.find((o) => o.decl === id("cross-capped-use.ts", "useCrossCapped"))).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })

  it("a class or an enum named like an instance reserves its name too", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === id("kinds.ts", "c"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(outcomes.find((o) => o.decl === id("kinds.ts", "e"))).toMatchObject({ status: "refused", codes: ["TSL-E122"] })
    expect(outcomes.find((o) => o.decl === id("kinds.ts", "useClass"))?.status).toBe("refused")
    expect(outcomes.find((o) => o.decl === id("kinds.ts", "useEnum"))?.status).toBe("refused")
  })

  it("a generic whose instance names clash with nothing keeps its instance", async () => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === id("input.ts", "h__str"))?.status).toBe("extracted")
    expect(calleesOf(program, id("input.ts", "useOther"))).toEqual([id("input.ts", "h__str")])
  })
})

describe("assertUniqueDeclIds: a duplicate declaration id is an internal error (T-P6-35)", () => {
  const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
  const fn = (decl: string) => ({ id: decl as DeclId, name: decl.split("#")[1] ?? "", span })
  const module = (path: string, functions: object[], constants: object[] = [], types: object[] = []) =>
    ({ path, functions, constants, types, externals: [], assumptions: [] }) as unknown as TsirProgram["modules"][number]
  const program = (modules: TsirProgram["modules"]) => ({ modules }) as unknown as TsirProgram

  it("accepts distinct ids", () => {
    expect(() => assertUniqueDeclIds(program([module("a.ts", [fn("v:a.ts#f"), fn("v:a.ts#g")], [fn("v:a.ts#c")])]))).not.toThrow()
  })

  it("throws on two functions with one id", () => {
    expect(() => assertUniqueDeclIds(program([module("a.ts", [fn("v:a.ts#g__num"), fn("v:a.ts#g__num")])]))).toThrow(/v:a\.ts#g__num/)
  })

  it("throws on a function and a constant with one id, and across modules", () => {
    expect(() => assertUniqueDeclIds(program([module("a.ts", [fn("v:a.ts#x")], [fn("v:a.ts#x")])]))).toThrow(/v:a\.ts#x/)
    expect(() => assertUniqueDeclIds(program([module("a.ts", [fn("v:a.ts#x")]), module("b.ts", [fn("v:a.ts#x")])]))).toThrow(/v:a\.ts#x/)
  })

  it("extraction runs it: a lowering that lists a declaration twice is an internal error", async () => {
    // The lowering hands `annotate` a program whose first function is listed twice, the shape a lowering defect would
    // produce. A spy, not a hoisted `vi.mock`: the test projects run with `isolate: false`, so `extract.ts` may already
    // be bound to the real module; the spy patches the shared module namespace and is restored before the next test.
    const real = lowering.extractProgram
    const spy = vi.spyOn(lowering, "extractProgram").mockImplementation((path, options) =>
      real(path, {
        ...(options as NonNullable<typeof options>),
        annotate: (program, project, outcomes) => {
          const module = program.modules.find((m) => m.functions.length > 0)
          const first = module?.functions[0]
          if (module !== undefined && first !== undefined) (module.functions as unknown as unknown[]).push(first)
          options?.annotate?.(program, project, outcomes)
        },
      }),
    )
    try {
      await expect(extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })).rejects.toThrow(/internal error: the declaration id v:.* names two declarations/)
      expect(spy).toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it("throws on two type declarations with one id", () => {
    expect(() => assertUniqueDeclIds(program([module("a.ts", [], [], [fn("t:a.ts#T"), fn("t:a.ts#T")])]))).toThrow(/t:a\.ts#T/)
  })
})
