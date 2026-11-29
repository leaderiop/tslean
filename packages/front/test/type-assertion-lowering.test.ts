import { describe, expect, it } from "vitest"
import type { Assumption, TsirExpr, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-FLOW-23 (C01.17, D-02): the angle-bracket type assertion `<T>x` lowers through the same `lowerAsCast` as
 * `x as T`: an `assumeCast` with a recorded `cast` assumption, so it takes T-FLOW-16's unwrap over an option and every
 * other outcome of an `as` cast. Each `<T>x` probe of the fixture stands beside its `x as T` spelling, and the two
 * functions must lower to the same TSIR (spans and assumption ids aside). The `<const>` form is `as const`'s spelling:
 * it records whatever `as const` records (today a `cast` assumption with the readonly-literal tuple as the target). */

const REL = "packages/front/test/fixtures/type-assertion/input.ts"

interface Extracted {
  readonly mod: TsirModule
  readonly outcomes: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
}

let cached: Promise<Extracted> | undefined
function extracted(): Promise<Extracted> {
  cached ??= (async () => {
    const root = repositoryRoot()
    const { program, outcomes } = await extractTypeValid(`${root}/packages/front/test/fixtures/type-assertion/tsconfig.json`, { repoRoot: root })
    return {
      mod: program.modules.find((m) => m.path === REL) as TsirModule,
      outcomes: new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.split("#")[1]!, { status: o.status, codes: o.codes }])),
    }
  })()
  return cached
}

function fn(mod: TsirModule, name: string): TsirFunction {
  const found = mod.functions.find((f) => f.name === name)
  expect(found, name).toBeDefined()
  return found!
}

/** Every `assumeCast` of a function body, depth first. */
function casts(value: unknown, out: Extract<TsirExpr, { k: "assumeCast" }>[] = []): Extract<TsirExpr, { k: "assumeCast" }>[] {
  if (Array.isArray(value)) for (const v of value) casts(v, out)
  else if (value !== null && typeof value === "object") {
    if ((value as { k?: unknown }).k === "assumeCast") out.push(value as Extract<TsirExpr, { k: "assumeCast" }>)
    for (const [key, v] of Object.entries(value)) if (key !== "span" && key !== "type") casts(v, out)
  }
  return out
}

/** A function with its spans, its own id and name, and its assumption ids erased: what the two spellings share. */
function shape(f: TsirFunction): unknown {
  return JSON.parse(JSON.stringify({ ...f, id: "F", name: "F" }, (key, v: unknown) => {
    if (key === "span") return undefined
    if (key === "assumption" && typeof v === "string") return v.replace(/\.\d+$/, ".N")
    return v
  }))
}

/** The recorded assumption of a cast, without its span and id. */
function recorded(mod: TsirModule, id: string): Omit<Assumption, "id" | "span"> {
  const entry = mod.assumptions.find((a) => a.id === id)
  expect(entry, id).toBeDefined()
  const { id: _id, span: _span, ...rest } = entry!
  return rest
}

const PAIRS = [
  { angle: "angleAt", as: "asAt", what: "`<number>xs[i]` (an option to its payload)" },
  { angle: "angleRule", as: "asRule", what: "`<Rule>r` with `r: Rule | undefined`" },
  { angle: "angleArr", as: "asArr", what: "`<number[]>xs` (the same type)" },
  { angle: "angleConst", as: "asConst", what: "`<const>[1, 2]` (the const assertion)" },
] as const

describe("`<T>x` lowers like `x as T` (T-FLOW-23)", () => {
  it.each(PAIRS)("$what is extracted, one assumeCast with a recorded `cast` assumption, the TSIR of $as", async ({ angle, as }) => {
    const { mod, outcomes } = await extracted()
    expect({ fn: angle, ...outcomes.get(angle) }).toEqual({ fn: angle, status: "extracted", codes: [] })
    expect({ fn: as, ...outcomes.get(as) }).toEqual({ fn: as, status: "extracted", codes: [] })
    const angleCasts = casts(fn(mod, angle).body)
    expect(angleCasts, angle).toHaveLength(1)
    const [cast] = angleCasts
    expect(cast!.assumption, angle).toMatch(/^a:cast\.\d+$/)
    const [asCast] = casts(fn(mod, as).body)
    expect(recorded(mod, cast!.assumption)).toEqual(recorded(mod, asCast!.assumption))
    expect(recorded(mod, cast!.assumption)).toMatchObject({ k: "cast" })
    // The span of the recorded assumption is the `<T>x` expression itself.
    const span = mod.assumptions.find((a) => a.id === cast!.assumption)!.span
    expect(span.line).toBe(cast!.span.line)
    expect(shape(fn(mod, angle))).toEqual(shape(fn(mod, as)))
  })

  it("the cast targets: an option unwrapped to its payload, a record, the array, and the literal tuple of `as const`", async () => {
    const { mod } = await extracted()
    const target = (name: string): unknown => {
      const [cast] = casts(fn(mod, name).body)
      return { arg: cast!.arg.type, to: cast!.to }
    }
    expect(target("angleAt")).toEqual({ arg: { k: "option", some: { k: "num" }, none: "undef" }, to: { k: "num" } })
    expect((target("angleRule") as { to: { k: string } }).to.k).toBe("ref")
    expect(target("angleArr")).toEqual({ arg: { k: "array", elem: { k: "num" }, readonly: false }, to: { k: "array", elem: { k: "num" }, readonly: false } })
    // `<const>` is the const assertion, not a cast to the operand's own type: its target is the literal tuple.
    expect((target("angleConst") as { to: unknown }).to).toEqual({ k: "tuple", elems: [{ k: "lit", value: 1 }, { k: "lit", value: 2 }], readonly: false })
  })
})
