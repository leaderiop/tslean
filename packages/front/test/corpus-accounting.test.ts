import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P0-24: the front-end never loses a declaration silently (KPI TSL-S1).
 * Every exported function/const of `fixtures/apps` is either in its module's
 * golden IR or refused with an error diagnostic at its site; every `call`
 * callee resolves to a lowered function in the program; no unmappable-type
 * diagnostic rides inside the IR as a type. */
describe("corpus accounting (T-P0-24)", () => {
  // T-M0-21: full fixtures/apps extraction, measured 2.7 s wall at load 95
  // (the extraction itself is memoized via extractCached).
  it("accounts for every exported declaration and every callee of fixtures/apps", { timeout: 30000 }, async () => {
    const root = repositoryRoot()
    const { program, outcomes } = await extractCached("tsconfig.json", resolve(root, "fixtures"))

    const lowered = new Set<string>()
    for (const module of program.modules) {
      for (const fn of module.functions) lowered.add(fn.id)
      for (const constant of module.constants) lowered.add(constant.id)
    }
    const outcomeById = new Map(outcomes.map((o) => [o.decl as string, o]))
    const errorCodes = new Set(program.diagnostics.map((d) => d.code as string))

    const appsDir = join(root, "fixtures/apps")
    let exportedCount = 0
    for (const file of readdirSync(appsDir).filter((f) => f.endsWith(".ts")).sort()) {
      const text = readFileSync(join(appsDir, file), "utf8")
      for (const match of text.matchAll(/^export (?:async )?(?:const|function) ([A-Za-z_$][\w$]*)/gm)) {
        exportedCount += 1
        const id = `v:apps/${file}#${match[1]}`
        // A generic declaration is lowered as monomorphic instances (`id__…`).
        const outcome = outcomeById.get(id) ?? outcomes.find((o) => (o.decl as string).startsWith(`${id}__`))
        expect(outcome, `${id} has no outcome: it vanished`).toBeDefined()
        if (outcome?.status === "refused") {
          expect(outcome.codes.length, `${id} refused without a code`).toBeGreaterThan(0)
          for (const code of outcome.codes) expect(errorCodes.has(code), `${id}: ${code} is not a program diagnostic`).toBe(true)
        } else if (outcome?.status === "extracted") {
          // The outcome's own id: the declaration's, or its instance's (T-P0-74: `permissionKey` is extracted as
          // `permissionKey__str_str`, the first extracted function instance of the corpus).
          expect(lowered.has(outcome.decl), `${outcome.decl} is extracted but absent from its module`).toBe(true)
        }
      }
    }
    expect(exportedCount).toBeGreaterThan(50)

    const dangling: string[] = []
    const walk = (value: unknown, owner: string): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach((v) => walk(v, owner))
      const node = value as Record<string, unknown>
      if (node["k"] === "call" && typeof node["callee"] === "string" && (node["callee"] as string).startsWith("v:")) {
        if (!lowered.has(node["callee"] as string)) dangling.push(`${owner} -> ${node["callee"] as string}`)
      }
      if (node["category"] === "error" && typeof node["code"] === "string") dangling.push(`${owner}: diagnostic-shaped type ${node["code"] as string}`)
      for (const key of Object.keys(node)) walk(node[key], owner)
    }
    for (const module of program.modules) {
      for (const fn of module.functions) walk(fn as unknown as TsirExpr, fn.id)
      for (const constant of module.constants) walk(constant as unknown as TsirExpr, constant.id)
    }
    expect(dangling).toEqual([])
  })
})

/** The whole-pipeline shapes of the object-literal fixes (the expression
 * harness in lower-expr.test.ts has no module-level type registry). */
describe("record literals through the whole pipeline (T-P0-24)", () => {
  it("lowers `c ? {} : { f }` and `{ xs: [] }` with mapped record types and no diagnostic-shaped type", async () => {
    // The lowered shapes, before the ownership passes: since T-P3-11 R-Exact
    // refuses the spreads of a parameter that are not in first position
    // (`spread-merge.test.ts` pins which), so the test-only
    // `reportOwnershipOnly` keeps them.
    const { program } = await extractProgram("packages/front/test/fixtures/expr/tsconfig.json", { repoRoot: repositoryRoot(), reportOwnershipOnly: true })
    const module = program.modules.find((m) => m.path.endsWith("expr/input.ts"))
    const byName = (name: string) => module?.functions.find((f) => f.name === name)
    for (const name of ["emptyOrRecord", "emptyBag", "shortA", "shortMixed", "shortSpread"]) {
      const fn = byName(name)
      expect(fn, `${name} was lowered`).toBeDefined()
      expect(JSON.stringify(fn), `${name} carries a diagnostic-shaped type`).not.toContain('"category":"error"')
    }
    const cond = (byName("emptyOrRecord")?.body[0] as unknown as { value: { k: string; then: { k: string; decl: string; fields: unknown[] }; else: { decl: string }; type: { k: string; decl: string } } }).value
    expect(cond.k).toBe("cond")
    // T-P0-29: the declared result type is the collected interface `OptFields`
    // (named types are registered before any signature maps), `{}` is a value of
    // it, and `{ fields: f }` is an anonymous record with a REQUIRED `fields`, a
    // different shape that the translator converts field by field.
    expect(cond.type).toEqual({ k: "ref", decl: "t:packages/front/test/fixtures/expr/input.ts#OptFields" })
    expect(cond.then).toMatchObject({ k: "object", decl: cond.type.decl, fields: [] })
    expect(cond.else.decl).not.toBe(cond.type.decl)
    const bag = (byName("emptyBag")?.body[0] as unknown as { value: { fields: { value: { k: string; items: unknown[]; type: unknown } }[] } }).value
    expect(bag.fields[0]?.value).toMatchObject({ k: "array", items: [], type: { k: "array", elem: { k: "num" } } })
    // The unlowerable shapes are refused with a located error, never dropped.
    expect(byName("withMethod")).toBeUndefined()
    // Several spreads and `{ a, ...s }` keep every source in order (T-P0-25); a source the model
    // cannot merge exactly is refused, not approximated.
    for (const name of ["twoSpreads", "propBeforeSpread", "optMerge", "condSpread"]) expect(byName(name), `${name} was lowered`).toBeDefined()
    expect(byName("undefSpread")).toBeUndefined()
    expect(byName("maybeSpread")).toBeUndefined()
    // A local of an unmappable declared type (`Array<string | number[]>`) is refused by the
    // embedded-diagnostic net; it was previously lowered with a diagnostic-shaped type in the IR
    // (this is why `ownership-local`'s `buildTails` fixture was narrowed to `Array<number>`).
    expect(byName("mixedLocal")).toBeUndefined()
    const messages = program.diagnostics.filter((d) => d.span.file.endsWith("expr/input.ts")).map((d) => d.message)
    expect(messages.some((m) => m.includes("may hold an explicit undefined"))).toBe(true)
    expect(messages.some((m) => m.includes("unsupported object literal member"))).toBe(true)
  })
})
