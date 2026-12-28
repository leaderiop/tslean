import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { Assumption, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { effectAssumptions } from "../src/adapters/effect.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P5-17 — the Effect adapter's sequential-only assumption (EL-COMP-011 §7, BEH-EL-027). Every extracted declaration
 * that builds or returns an Effect computation carries one located `realm` assumption `a:effect.sequential.<name>` at
 * its span, whose note is §7's statement verbatim, the way every async function carries `a:realm.4.<name>` (§11); a
 * declaration of the same module that holds no Effect, and a module without Effect, carry none. The scratch project
 * lives under the OS temp dir (never the repository) and links the repository's `effect` package as
 * `node_modules/effect` (the pinned runtime, inside the governed range). */

const REPO = resolve(import.meta.dirname, "../../..")
const EFFECT_PACKAGE = dirname(createRequire(join(REPO, "package.json")).resolve("effect/package.json"))

/** EL-COMP-011 §7, verbatim. */
const STATEMENT =
  "sequential semantics only: no fibers, no concurrency, no `Scope`/resource lifetimes, no `Stream`s — a verified function runs its `EffM` to completion on one logical thread."

const EFFECT_MODULE = "src/program.ts"
const PLAIN_MODULE = "src/plain.ts"

const SOURCES: Readonly<Record<string, string>> = {
  [EFFECT_MODULE]: [
    `import { Effect } from "effect"`,
    ``,
    `/** A gen block bound to a module constant. */`,
    `export const block = Effect.gen(function* () {`,
    `  const n = yield* Effect.succeed(1)`,
    `  return n + 1`,
    `})`,
    ``,
    `/** A row bound to a module constant. */`,
    `export const one = Effect.succeed(1)`,
    ``,
    `/** A function returning an Effect. */`,
    `export const twice = (n: number): Effect.Effect<number> => Effect.succeed(n * 2)`,
    ``,
    `/** A function of the same module that holds no Effect. */`,
    `export const bump = (n: number): number => n + 1`,
    ``,
  ].join("\n"),
  [PLAIN_MODULE]: [`export const inc = (n: number): number => n + 1`, ``, `export const label = "plain"`, ``].join("\n"),
}

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-t-p5-17-"))
  scratch.push(dir)
  mkdirSync(join(dir, "node_modules"))
  symlinkSync(EFFECT_PACKAGE, join(dir, "node_modules", "effect"))
  mkdirSync(join(dir, "src"))
  for (const [file, text] of Object.entries(SOURCES)) writeFileSync(join(dir, file), text)
  const compilerOptions = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions, include: ["./src/**/*.ts"] }))
  return dir
}

let extraction: ReturnType<typeof extractProgram> | undefined
const extracted = () => {
  extraction ??= (async () => {
    const dir = project()
    return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  })()
  return extraction
}

const moduleOf = async (path: string): Promise<TsirModule> => {
  const x = await extracted()
  const found = x.program.modules.find((m) => m.path === path)
  if (found === undefined) throw new Error(`no module ${path}: ${JSON.stringify(x.program.diagnostics)}`)
  return found
}

const sequential = (m: TsirModule): Assumption[] => m.assumptions.filter((a) => a.id.startsWith("a:effect.sequential."))

describe("T-P5-17: every extracted Effect computation states the sequential-only assumption (EL-COMP-011 §7)", () => {
  it("the fixture's declarations are all extracted", async () => {
    const effect = await moduleOf(EFFECT_MODULE)
    expect(effect.functions.map((f) => f.name).sort()).toEqual(["bump", "twice"])
    expect(effect.constants.map((c) => c.name).sort()).toEqual(["block", "one"])
    const plain = await moduleOf(PLAIN_MODULE)
    expect(plain.functions.map((f) => f.name)).toEqual(["inc"])
    expect(plain.constants.map((c) => c.name)).toEqual(["label"])
  })

  it.each([
    ["a gen block constant", "block"],
    ["a row constant", "one"],
    ["a function returning an Effect", "twice"],
  ])("%s carries one located realm assumption whose note is §7's statement verbatim", async (_label, name) => {
    const m = await moduleOf(EFFECT_MODULE)
    const decl = [...m.functions, ...m.constants].find((d) => d.name === name)!
    const mine = m.assumptions.filter((a) => a.id === `a:effect.sequential.${name}`)
    expect(mine).toEqual([{ id: `a:effect.sequential.${name}`, k: "realm", span: decl.span, note: STATEMENT }])
  })

  it("a declaration of the same module that holds no Effect carries none, and the module carries exactly the three", async () => {
    const m = await moduleOf(EFFECT_MODULE)
    expect(sequential(m).map((a) => a.id)).toEqual(["a:effect.sequential.twice", "a:effect.sequential.block", "a:effect.sequential.one"])
    expect(m.assumptions.some((a) => a.id.endsWith(".bump") || a.note === STATEMENT && a.span.line === m.functions.find((f) => f.name === "bump")!.span.line)).toBe(false)
  })

  it("a module without Effect carries none", async () => {
    const plain = await moduleOf(PLAIN_MODULE)
    expect(sequential(plain)).toEqual([])
    expect(plain.assumptions.filter((a) => a.note === STATEMENT)).toEqual([])
  })

  it("the note is EL-COMP-011 §7's quoted statement, word for word", () => {
    const spec = readFileSync(join(REPO, "spec/components/011-effect-adapter.md"), "utf8")
    const section = spec.slice(spec.indexOf("## 7. Sequential-only assumption"), spec.indexOf("## 8."))
    const quoted = section.split("\n").filter((line) => line.startsWith("> ")).map((line) => line.slice(2)).join(" ")
    expect(quoted).toBe(STATEMENT)
  })
})

describe("effectAssumptions: which declarations hold an Effect computation", () => {
  const span = { file: "m.ts", start: 0, end: 1, line: 1, column: 1 }
  const EFFECT = { k: "lib", model: "pkg:effect/Effect#Effect", args: [{ k: "num" }, { k: "lib", model: "lib:ts/never#type", args: [] }, { k: "lib", model: "lib:ts/never#type", args: [] }] }
  const OPTION = { k: "lib", model: "pkg:effect/Option#Option", args: [{ k: "num" }] }
  const fn = (name: string, extra: Record<string, unknown>) => ({ id: `v:m.ts#${name}`, name, params: [], result: { k: "num" }, body: [], span, ...extra })
  const constant = (name: string, extra: Record<string, unknown>) => ({ id: `v:m.ts#${name}`, name, type: { k: "num" }, value: { k: "num", value: 1 }, span, ...extra })
  const ids = (module: Record<string, unknown>): string[] =>
    effectAssumptions({ path: "m.ts", types: [], functions: [], constants: [], externals: [], assumptions: [], ...module } as unknown as TsirModule).map((a) => a.id)

  it("an Effect in the result, a parameter, the body, a constant's type or its value; never another lib type, a string or a null field", () => {
    expect(ids({
      functions: [
        fn("result", { result: EFFECT }),
        fn("param", { params: [{ id: "l:0", name: "e", type: EFFECT }] }),
        fn("body", { body: [{ k: "return", value: { k: "local", type: EFFECT } }] }),
        fn("option", { result: OPTION }),
        fn("text", { body: [{ k: "return", value: { k: "str", value: "pkg:effect/Effect#Effect", type: { k: "str" } } }] }),
        fn("plain", { throws: null, body: [{ k: "if", cond: { k: "bool", value: true }, then: [], else: null }] }),
      ],
      constants: [constant("typed", { type: EFFECT }), constant("valued", { value: { k: "libCall", type: EFFECT } }), constant("number", {})],
    })).toEqual(["a:effect.sequential.result", "a:effect.sequential.param", "a:effect.sequential.body", "a:effect.sequential.typed", "a:effect.sequential.valued"])
  })
})
