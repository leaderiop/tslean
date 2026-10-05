import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/lower/module.ts"
import { withoutComments } from "../../tsir/test/walk-guard.test.ts"

/** T-FLOW-08 (D-02 Decision 7): `lowerOpaqueCall` (`lower/call-flows.ts`) is the
 * only constructor of `libCall` / `extCall` nodes, and it always runs the
 * resolved-signature relation (T-P3-15) before it returns one. So a new lowering
 * path cannot build the node and skip the relation.
 *
 *  (a) a source guard: the value form of the two node literals appears only in
 *      `lower/call-flows.ts`;
 *  (b) behaviour: the T-P3-15 probes through each construction path are still
 *      refused with a located TSL-E305, and the paths that must lower
 *      (`Effect.gen`'s block owner, a synthesized `yield* Tag` port read) carry
 *      no relation finding;
 *  (c) non-vacuity: the detector flags a synthetic second construction. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const CONSTRUCTOR_HOME = "packages/front/src/lower/call-flows.ts"

function listing(target: string): string[] | undefined {
  try {
    return readdirSync(target)
  } catch {
    return undefined
  }
}

function sourceFiles(directory: string): string[] {
  const out: string[] = []
  for (const name of (listing(directory) ?? []).sort()) {
    const target = path.join(directory, name)
    if (listing(target) !== undefined) out.push(...sourceFiles(target))
    else if (/\.[cm]?tsx?$/.test(name)) out.push(target)
  }
  return out
}

/** The value form `{ k: "libCall", … }` / `{ k: "extCall", … }` (or `k: "libCall" as const`). A type position
 * (`{ k: "libCall" | "extCall" }`, `Extract<TsirExpr, { k: "libCall" }>`) is followed by `|` or `}`, not a comma. */
const CONSTRUCTION = /\bk\s*:\s*["'`](libCall|extCall)["'`]\s*(?:,|as\b)/g

export function constructionsIn(file: string, source: string): string[] {
  const stripped = withoutComments(source)
  const found: string[] = []
  for (const match of stripped.matchAll(CONSTRUCTION)) {
    found.push(`${file}:${stripped.slice(0, match.index ?? 0).split("\n").length}: ${match[0]}`)
  }
  return found
}

describe("(a) one constructor of opaque call nodes (T-FLOW-08)", () => {
  const files = sourceFiles(path.join(repoRoot, "packages/front/src"))

  it("scans the front end", () => {
    expect(files.length).toBeGreaterThan(30)
    expect(files.some((file) => file.endsWith(path.join("lower", "call-flows.ts")))).toBe(true)
  })

  it("`k: \"libCall\"` / `k: \"extCall\"` literals appear only in lower/call-flows.ts", () => {
    const outside = files.flatMap((file) => {
      const relative = file.slice(repoRoot.length + 1)
      return relative === CONSTRUCTOR_HOME ? [] : constructionsIn(relative, readFileSync(file, "utf8"))
    })
    expect(outside).toEqual([])
  })

  it("`libraryCallFlowRefusal` is private to lower/call-flows.ts", () => {
    const users = files.filter((file) => /libraryCallFlowRefusal/.test(withoutComments(readFileSync(file, "utf8")))).map((file) => file.slice(repoRoot.length + 1))
    expect(users).toEqual([CONSTRUCTOR_HOME])
    expect(readFileSync(path.join(repoRoot, CONSTRUCTOR_HOME), "utf8")).not.toMatch(/export function libraryCallFlowRefusal/)
  })
})

describe("(b) every construction path runs the relation (T-FLOW-08)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const EFFECT_REL = "packages/front/test/fixtures/ownership-exact/effect/input.ts"
  let exact: ReturnType<typeof extractProgram> | undefined
  const exactResult = () => (exact ??= extractProgram("packages/front/test/fixtures/ownership-exact/tsconfig.json", { repoRoot }))

  it.each([
    // a library method, an external, a library `new`, a package-free ES static
    ["nrExtFill", 517, "argument 1 of es/Array#prototype.fill"],
    ["nrExtMapSet", 518, "argument 2 of es/Map#prototype.set"],
    ["nrExtArrayFrom", 513, "argument 1 of es/ArrayConstructor#from"],
    ["nrExtMapFromMap", 537, "at `[].[]`: the value there is an array"],
    ["nrExtSetConstructor", 521, "at `[]`: the value there is an array"],
    ["nrExtReplaceCallback", 545, "argument 2 of es/String#prototype.replace"],
  ])("%s is refused with a located TSL-E305 (line %i)", async (name, line, why) => {
    const result = await exactResult()
    expect(result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.file === REL && d.span.line === line)?.message).toContain(why)
  }, 60_000)

  it("a modelled (facade) library method is refused at its argument; a record argument is not a flow", async () => {
    const rel = "packages/front/test/fixtures/opaque-call/input.ts"
    const result = await extractProgram("packages/front/test/fixtures/opaque-call/tsconfig.json", { repoRoot })
    const outcome = (name: string) => result.outcomes.find((o) => o.decl === `v:${rel}#${name}`)
    expect(outcome("facadePush")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(outcome("facadeIncludes")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.map((d) => d.message).join("\n")).toContain("argument 1 of es/ReadonlyArray#prototype.includes (number[])")
    expect(outcome("facadeFilter")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.map((d) => d.message).join("\n")).toContain("argument 1 of es/ReadonlyArray#prototype.filter ((Len) => boolean) into its parameter type Len at `(param 1)`")
    for (const name of ["facadeIncludesRecord", "facadeFilterRecord"]) expect(outcome(name), name).toMatchObject({ status: "extracted", codes: [] })
  }, 60_000)

  it("an adapter call is refused at its argument, through the same constructor", async () => {
    const effect = await extractProgram("packages/front/test/fixtures/ownership-exact/effect/tsconfig.json", { repoRoot })
    expect(effect.outcomes.find((o) => o.decl === `v:${EFFECT_REL}#nrEffectSucceed`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.outcomes.find((o) => o.decl === `v:${EFFECT_REL}#nrEffectMapCallback`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.line === 9)?.message).toContain("argument 2 of Effect.map")
  }, 60_000)

  it("the block owner (Effect.gen) and a synthesized `yield* Tag` port read lower with no relation finding", async () => {
    const services = "packages/front/test/fixtures/effect-adapter/services.ts"
    const kept = await extractProgram("packages/front/test/fixtures/effect-adapter/tsconfig.json", { repoRoot, keepEffectComputations: true })
    expect(kept.program.diagnostics.filter((d) => d.code === "TSL-E305")).toEqual([])
    const models: string[] = []
    const visit = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return void value.forEach(visit)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" && typeof node["model"] === "string") models.push(node["model"])
      for (const child of Object.values(node)) visit(child)
    }
    visit(kept.program.modules.find((m) => m.path === services)?.functions)
    expect(models).toContain("pkg:effect/Context#Service")
    expect(models.some((m) => m.startsWith("pkg:effect/Effect#gen"))).toBe(true)
  }, 60_000)
})

describe("(c) the detector is live (T-FLOW-08)", () => {
  it("flags a second construction and ignores type positions and comments", () => {
    expect(constructionsIn("x.ts", `const a = { k: "libCall", model, receiver: null, args, type, span }`)).toHaveLength(1)
    expect(constructionsIn("x.ts", `return {\n  k: "extCall",\n  ext }`)).toHaveLength(1)
    expect(constructionsIn("x.ts", `const b = { k: "libCall" as const, model }`)).toHaveLength(1)
    expect(constructionsIn("x.ts", `type T = Extract<TsirExpr, { k: "libCall" | "extCall" }>\ntype U = Extract<TsirExpr, { readonly k: "extCall" }>`)).toEqual([])
    expect(constructionsIn("x.ts", `// { k: "libCall", model }\n/* { k: "extCall", ext } */`)).toEqual([])
  })
})
