import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { GoldenManifest, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { accountsOf, corpusGoldens, type CorpusGoldens } from "./support/corpus-goldens.ts"

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** What is wrong with the account of `fixtures/apps`, a line each. Every exported function or constant is in its module's TSIR, or refused
 * with an error at its site, or a constant that only stands for a type. Every callee of a `call` is a declaration of the program, and no
 * diagnostic stands where a type belongs. */
function corpusProblems(corpus: CorpusGoldens, exported: readonly string[]): readonly string[] {
  const problems: string[] = []
  const errors = new Set(corpus.manifest.errorDiagnostics.map((d) => d.code))
  const refused = new Map(corpus.manifest.refused.map((r) => [r.decl, r.codes]))
  for (const id of exported) {
    const status = corpus.statusOf(id)
    if (status === undefined) problems.push(`${id} vanished`)
    if (status === "named" && !STANDS_FOR_A_TYPE.includes(id)) problems.push(`${id} has no value in the TSIR`)
  }
  for (const [id, codes] of refused) {
    if (codes.length === 0) problems.push(`${id} is refused without a code`)
    for (const code of codes) if (!errors.has(code)) problems.push(`${id}: ${code} is no error of the program`)
  }
  const lowered = new Set<string>(corpus.modules.flatMap((module) => [...module.functions, ...module.constants].map((decl) => decl.id)))
  const walk = (value: unknown, owner: string): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) return value.forEach((v) => walk(v, owner))
    const node = value as Record<string, unknown>
    if (node["k"] === "call" && typeof node["callee"] === "string" && node["callee"].startsWith("v:") && !lowered.has(node["callee"])) problems.push(`${owner} -> ${node["callee"]}`)
    if (node["category"] === "error" && typeof node["code"] === "string") problems.push(`${owner}: diagnostic-shaped type ${node["code"]}`)
    for (const key of Object.keys(node)) walk(node[key], owner)
  }
  for (const module of corpus.modules) for (const decl of [...module.functions, ...module.constants]) walk(decl, decl.id)
  return problems
}

/** The exported constants that only stand for a type: schemas and the tags of services. */
const STANDS_FOR_A_TYPE = [
  "v:apps/identity-schema.ts#SubjectIdSchema",
  "v:apps/payment-port.ts#Gateway",
  "v:apps/schema-alias-widening.ts#RoleName",
  "v:apps/service-port.ts#Audit",
  "v:apps/service-port.ts#Database",
]

/** T-P0-24: the front-end never loses a declaration silently (KPI TSL-S1). Read from the goldens (T-P6-865), which two checks hold
 * against a fresh extraction. */
describe("corpus accounting (T-P0-24)", () => {
  const appsDir = join(repositoryRoot(), "fixtures/apps")
  const exported = readdirSync(appsDir).filter((f) => f.endsWith(".ts")).sort().flatMap((file) =>
    [...readFileSync(join(appsDir, file), "utf8").matchAll(/^export (?:async )?(?:const|function) ([A-Za-z_$][\w$]*)/gm)].map((match) => `v:apps/${file}#${match[1]}`))

  it("accounts for every exported declaration and every callee of fixtures/apps", () => {
    expect(exported.length).toBeGreaterThan(200)
    expect(corpusProblems(corpusGoldens(), exported)).toEqual([])
    expect(exported.filter((id) => corpusGoldens().statusOf(id) === "named").sort()).toEqual(STANDS_FOR_A_TYPE)
  })

  // What the row above must find, each put into a copy of the goldens.
  const broken = (change: (corpus: { manifest: Mutable<GoldenManifest>; modules: Mutable<TsirModule>[] }) => void): readonly string[] => {
    const copy = structuredClone({ manifest: corpusGoldens().manifest, modules: corpusGoldens().modules }) as never
    change(copy)
    return corpusProblems(accountsOf(copy), exported)
  }
  const HELPER = "v:apps/role-permissions.ts#flattenPermissions"
  const GENERIC = "v:apps/permission-support.ts#permissionKey"
  const without = (id: string) => (corpus: { modules: Mutable<TsirModule>[] }) => {
    for (const module of corpus.modules) module.functions = module.functions.filter((fn) => !fn.id.startsWith(id))
  }

  it("finds a function, and the only instance of a generic one, that is not in the TSIR", () => {
    expect(broken(without(HELPER))).toContain(`${HELPER} vanished`)
    expect(broken(without(GENERIC))).toContain(`${GENERIC} vanished`)
  })

  it("finds a callee that is not in the program", () => {
    expect(broken(without(GENERIC)).filter((line) => line.endsWith(`-> ${GENERIC}__str_str`)).length).toBeGreaterThan(0)
  })

  it("finds a function that is only named", () => {
    const only = broken((corpus) => {
      without(HELPER)(corpus)
      corpus.manifest.typeSpans = [...corpus.manifest.typeSpans, { decl: HELPER, span: corpus.manifest.typeSpans[0]!.span }]
    })
    expect(only).toContain(`${HELPER} has no value in the TSIR`)
  })

  it("finds a refusal without a code, and one whose code is no error of the program", () => {
    const refused = corpusGoldens().manifest.refused[0]!
    expect(broken(({ manifest }) => void (manifest.refused = [{ ...refused, codes: [] }]))).toContain(`${refused.decl} is refused without a code`)
    expect(broken(({ manifest }) => void (manifest.errorDiagnostics = []))).toContain(`${refused.decl}: ${refused.codes[0]} is no error of the program`)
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
    expect(messages.some((m) => m.includes("a method in an object literal"))).toBe(true)
  })
})
