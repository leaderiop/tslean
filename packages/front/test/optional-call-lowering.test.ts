import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-FLOW-17 (C01.13, D-02): `g?.(x)` at the interface of the lowering. TSIR has no optional-call marker, so the front
 * lowers it to the node the model already has for the same program, `g === <absent> ? undefined : g(x)`: a `cond`
 * whose present arm holds the call (and so its arguments: they are evaluated only there). A callee that cannot be
 * nullish makes the `?.` the plain call. A built-in instance method read as a value (`const p = xs.indexOf`) is refused,
 * located at the read, where the model has no receiver to bind. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

interface Extracted {
  readonly outcomes: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
  readonly functions: ReadonlyMap<string, TsirFunction>
  /** The diagnostics of the module: the code, the message and the line the refusal is located at. */
  readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly line: number }[]
}

async function extractSource(source: string): Promise<Extracted> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-optional-call-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  const typeErrors: string[] = []
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir, onLoaded: (project) => typeErrors.push(...project.errors.map((e) => `${e.code}: ${e.message}`)) })
  expect(typeErrors).toEqual([])
  return {
    outcomes: new Map(outcomes.map((o) => [o.decl.split("#")[1]!, { status: o.status, codes: o.codes }])),
    functions: new Map(program.modules.flatMap((m) => m.functions).map((f) => [f.name, f])),
    diagnostics: program.diagnostics.map((d) => ({ code: d.code, message: d.message, line: d.span.line })),
  }
}

/** The value a function returns, when its body is one `return`. */
function returned(extracted: Extracted, name: string): TsirExpr {
  const fn = extracted.functions.get(name)
  expect(fn, name).toBeDefined()
  const [only] = fn!.body
  expect(only?.k, `${name} body`).toBe("return")
  return (only as { value: TsirExpr }).value
}

/** Every node of an expression tree, depth first. */
function nodes(expr: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(expr)) for (const e of expr) nodes(e, out)
  else if (expr !== null && typeof expr === "object") {
    if ("k" in expr) out.push(expr as Record<string, unknown>)
    for (const [key, value] of Object.entries(expr)) if (key !== "span" && key !== "type") nodes(value, out)
  }
  return out
}

const SOURCE = `
type Fn = (n: number) => number
const thrower = (n: number): number => { if (n < 0) throw 7; return n }
export const onUndefined = (f: Fn | undefined, x: number): number | undefined => f?.(x)
export const onNull = (f: Fn | null, x: number): number | undefined => f?.(x)
export const onNonOptional = (f: Fn, x: number): number | undefined => f?.(x)
export const onNarrowed = (f: Fn | undefined, x: number): number => (f === undefined ? -1 : f?.(x))
export const onOptionalResult = (f: ((n: number) => number | undefined) | undefined, x: number): number | undefined => f?.(x)
export const lazyArgument = (f: Fn | undefined, n: number): number | undefined => f?.(thrower(n))
export const twoArguments = (f: ((a: number, b: number) => number) | undefined, a: number, b: number): number | undefined => f?.(a, b + 1)
const FLAG: boolean = true
const MAYBE: Fn | undefined = FLAG ? (n: number): number => n + 1 : undefined
export const onConstant = (x: number): number | undefined => MAYBE?.(x)
export const onAlias = (f: Fn | undefined, x: number): number | undefined => f?.(x)
export const plain = (f: Fn | undefined, x: number): number => (f === undefined ? -1 : f(x))
export const memberOptional = (o: { readonly g?: Fn }, x: number): number | undefined => o.g?.(x)
export const chainOptional = (o: { readonly a?: { readonly b?: Fn } }, x: number): number | undefined => o.a?.b?.(x)
export const getOptional = (m: ReadonlyMap<string, Fn>, x: number): number | undefined => m.get("k")?.(x)
export const voidResult = (f: (() => void) | undefined): void => {
  f?.()
}
`

describe("`g?.(x)` is `g === undefined ? undefined : g(x)` in TSIR (T-FLOW-17)", () => {
  it("an `F | undefined` callee: the test is the comparison with `undefined`, the absent arm is `undefined`, the present arm is the call", async () => {
    const e = await extractSource(SOURCE)
    expect(e.outcomes.get("onUndefined")).toMatchObject({ status: "extracted" })
    const value = returned(e, "onUndefined")
    expect(value).toMatchObject({
      k: "cond",
      type: { k: "option", some: { k: "num" }, none: "undef" },
      test: { k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:f", type: { k: "option", none: "undef" } }, r: { k: "libConst", model: "lib:es/undefined#value" } },
      then: { k: "libConst", model: "lib:es/undefined#value", type: { k: "undef" } },
      else: { k: "call", callee: "l:f", type: { k: "num" } },
    })
  })

  it("an `F | null` callee compares with `null` (an option's `none` is exactly one of them); the result is still `R | undefined`", async () => {
    const value = returned(await extractSource(SOURCE), "onNull")
    expect(value).toMatchObject({
      k: "cond",
      type: { k: "option", some: { k: "num" }, none: "undef" },
      test: { k: "eq", l: { k: "var", ref: "l:f", type: { k: "option", none: "null" } }, r: { k: "lit", value: null, type: { k: "null" } } },
      then: { k: "libConst", model: "lib:es/undefined#value" },
      else: { k: "call", callee: "l:f", type: { k: "num" } },
    })
  })

  it("a callee that returns an option itself: the present arm keeps the callee's own result type (one `undefined` value)", async () => {
    const value = returned(await extractSource(SOURCE), "onOptionalResult")
    expect(value).toMatchObject({ k: "cond", type: { k: "option", none: "undef" }, else: { k: "call", type: { k: "option", some: { k: "num" }, none: "undef" } } })
  })

  it("the arguments are inside the present arm and nowhere else: the test and the absent arm hold no call and no argument", async () => {
    const e = await extractSource(SOURCE)
    const cond = returned(e, "lazyArgument") as unknown as { test: unknown; then: unknown; else: { k: string; callee: string; args: unknown[] } }
    expect(cond.else.k).toBe("call")
    expect(cond.else.callee).toBe("l:f")
    expect(nodes(cond.else.args).some((n) => n.k === "call" && String(n.callee).endsWith("#thrower"))).toBe(true)
    for (const outside of [cond.test, cond.then]) {
      expect(nodes(outside).filter((n) => n.k === "call"), "no call outside the present arm").toEqual([])
      expect(nodes(outside).filter((n) => n.k === "var" && n.ref !== "l:f"), "no argument outside the present arm").toEqual([])
    }
    // Several arguments keep their order inside the arm.
    const two = returned(e, "twoArguments") as unknown as { else: { args: { k: string }[] } }
    expect(two.else.args.map((a) => a.k)).toEqual(["var", "num"])
  })

  it("a module constant and an alias of the option are optional callees too", async () => {
    const e = await extractSource(SOURCE)
    expect(returned(e, "onConstant")).toMatchObject({ k: "cond", test: { k: "eq", l: { k: "var" } }, else: { k: "call" } })
    expect(returned(e, "onAlias")).toMatchObject({ k: "cond", else: { k: "call", callee: "l:f" } })
  })

  it("a `?.` on a callee that cannot be nullish here (a function, an already narrowed one) is the plain call, and a plain call is unchanged", async () => {
    const e = await extractSource(SOURCE)
    expect(returned(e, "onNonOptional")).toMatchObject({ k: "call", callee: "l:f", type: { k: "num" } })
    const narrowed = returned(e, "onNarrowed") as unknown as { else: unknown }
    expect(narrowed.else).toMatchObject({ k: "call", callee: "l:f" })
    expect((returned(e, "plain") as unknown as { else: unknown }).else).toMatchObject({ k: "call", callee: "l:f" })
  })

  it("an optional call whose value is discarded is the same node in statement position", async () => {
    const e = await extractSource(SOURCE)
    expect(e.outcomes.get("voidResult")).toMatchObject({ status: "extracted" })
    const [stmt] = e.functions.get("voidResult")!.body
    expect(stmt).toMatchObject({ k: "expr", expr: { k: "cond", test: { k: "eq" }, else: { k: "call", callee: "l:f" } } })
  })

  it("a callee that is not a name stays refused: `o.g?.(x)`, `o.a?.b?.(x)` (a function-typed field, TSL-E214, T-CHK-42), `m.get(k)?.(x)` (TSL-E213) never become an ill-typed call", async () => {
    const e = await extractSource(SOURCE)
    for (const [name, code] of [["memberOptional", "TSL-E214"], ["chainOptional", "TSL-E214"], ["getOptional", "TSL-E213"]] as const) {
      expect({ name, status: e.outcomes.get(name)?.status, codes: e.outcomes.get(name)?.codes }).toEqual({ name, status: "refused", codes: [code] })
    }
  })
})

const DETACHED = `
export const detachedIndexOf = (xs: ReadonlyArray<number>): number => {
  const p = xs.indexOf
  return p(1)
}
export const detachedString = (s: string): string => {
  const m = s.toUpperCase
  return m()
}
export const detachedArgument = (xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): ReadonlyArray<number> => ys.map(xs.indexOf)
export const detachedSet = (s: ReadonlySet<number>): boolean => {
  const h = s.has
  return h(1)
}
export const detachedMap = (m: ReadonlyMap<string, number>): number | undefined => {
  const g = m.get
  return g("k")
}
export const detachedOptional = (xs: ReadonlyArray<number> | undefined): number => {
  const p = xs?.indexOf
  return p === undefined ? -1 : 0
}
export const lengthRead = (xs: ReadonlyArray<number>): number => xs.length
export const methodCall = (xs: ReadonlyArray<number>): number => xs.indexOf(1)
export const recordFieldValue = (o: { readonly g: (n: number) => number }, n: number): number => {
  const g = o.g
  return g(n)
}
export const staticMethodValue = (): number => {
  const m = Math.max
  return m(1, 2)
}
`

describe("a built-in instance method read as a value is refused where it is read (T-FLOW-17)", () => {
  it("`const p = xs.indexOf`, `s.toUpperCase`, `ys.map(xs.indexOf)`, `s.has`, `m.get` and `xs?.indexOf` are TSL-E214, located at the read, naming the method", async () => {
    const e = await extractSource(DETACHED)
    const rows: readonly (readonly [string, string, number])[] = [
      ["detachedIndexOf", "indexOf", 3],
      ["detachedString", "toUpperCase", 7],
      ["detachedArgument", "indexOf", 10],
      ["detachedSet", "has", 12],
      ["detachedMap", "get", 16],
      ["detachedOptional", "indexOf", 20],
    ]
    for (const [name, member, line] of rows) {
      const o = e.outcomes.get(name)
      expect({ name, status: o?.status, codes: o?.codes }).toEqual({ name, status: "refused", codes: ["TSL-E214"] })
      const located = e.diagnostics.filter((d) => d.line === line)
      expect(located.map((d) => d.code), `${name} at line ${line}`).toEqual(["TSL-E214"])
      expect(located[0]!.message, name).toContain(`.${member}\` read as a value`)
    }
  })

  it("a library property (`length`), a called method, a record field of function type and a static member keep the outcome they had", async () => {
    const e = await extractSource(DETACHED)
    for (const name of ["lengthRead", "methodCall", "recordFieldValue"]) {
      expect({ name, status: e.outcomes.get(name)?.status }).toEqual({ name, status: "extracted" })
    }
    // `Math.max` read as a value is not an instance method: the refusal it had (the library object is no value) is unchanged.
    expect(e.outcomes.get("staticMethodValue")?.codes).not.toContain("TSL-E214")
  })
})
