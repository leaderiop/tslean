import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { planMonomorphization, type MonoPlan } from "../src/mono.ts"
import { withProject, type LoadedProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind, type CheckerAdapter, type Node, type SourceFile, type TypeRef } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, mapType } from "../src/types.ts"
import { throughSubstitution, unionMembers } from "../src/types/substitution.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/substitution-base"
const INPUT = `${DIR}/input.ts`
const UNBOUND = `${DIR}/unbound.ts`
const CONCRETE = `${DIR}/concrete.ts`
const ERASED = `${DIR}/erased.ts`
const num: TsirType = { k: "num" }
const UNKNOWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

/** T-P6-65: a substitution type (`NoInfer<T>`) maps as its base type under the bindings in force, never through its constraint, and
 * the monomorphizer unifies it as its base. On `main` 63578baa8 `keep` had an instance refused TSL-E111 and `second` none (TSL-E122). */
describe("a substitution type maps through its base (T-P6-65)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: root }))
  let outcomes!: Extraction["outcomes"]
  let program!: Extraction["program"]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
  })
  const outcome = (rel: string, name: string) => outcomes.find((o) => o.decl === `v:${rel}#${name}`)
  const moduleOf = (rel: string) => program.modules.find((m) => m.path === rel)
  const fn = (name: string) => moduleOf(INPUT)?.functions.find((f) => f.name === name)
  const messages = (rel: string, code: string) =>
    ((program as unknown as { diagnostics?: readonly { code: string; message: string; span?: { file: string; line: number } }[] }).diagnostics ?? [])
      .filter((d) => d.code === code && d.span?.file === rel)
      .map((d) => ({ line: d.span?.line, message: d.message }))

  it("in a generic function's body, `NoInfer<T>` is the instance's binding", () => {
    expect(outcome(INPUT, "keep__num")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(INPUT, "keepNumber")).toMatchObject({ status: "extracted", codes: [] })
    expect(fn("keep__num")?.body[0]).toMatchObject({ k: "let", type: num })
  })

  it("a generic with a `NoInfer<T>` parameter has an instance, `T` bound by the parameter it is inferred from", () => {
    expect(outcome(INPUT, "second__num")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(INPUT, "secondNumber")).toMatchObject({ status: "extracted", codes: [] })
    expect(fn("second__num")?.params.map((p) => p.type)).toEqual([num, num])
  })

  it("`NoInfer` in a union, in a field and around an array of `T` unifies and maps as its base", () => {
    for (const name of ["orElse__num", "orElseNumber", "unbox__num", "unboxNumber", "lastOf__num", "lastNumber"]) {
      expect(outcome(INPUT, name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(fn("orElse__num")?.params[1]?.type).toEqual({ k: "option", some: num, none: "undef" })
    expect(fn("lastOf__num")?.params[0]?.type).toEqual({ k: "array", elem: num, readonly: true })
  })

  it("a `NoInfer` position adds no inference: `T` is its default, or `unknown`, as TypeScript infers it", () => {
    expect(outcome(INPUT, "defaulted__num")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(INPUT, "defaulted__lit(3)")).toBeUndefined()
    // The formal and the actual are both substitutions here, over `readonly T[]` and `readonly number[]`.
    expect(outcome(INPUT, "defaultedList__num")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(INPUT, "defaultedListOf")).toMatchObject({ status: "extracted", codes: [] })
    expect(fn("alone__opaque(lib;unknown)")?.params[0]?.type).toEqual(UNKNOWN)
    expect(outcome(INPUT, "aloneThree")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("a `NoInfer` member the two unions share is matched, and `T` is what is left", () => {
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#either__`)).map((o) => o.decl)).toEqual([`v:${INPUT}#either__num`])
  })

  it("over a constrained base the binding is kept, not the constraint", () => {
    const instance = moduleOf(INPUT)?.functions.find((f) => f.name.startsWith("withRest__"))
    const [first, other] = instance?.params.map((p) => p.type) ?? []
    expect(first?.k).toBe("ref")
    expect(other).toEqual(first)
    const record = moduleOf(INPUT)?.types.find((d) => first?.k === "ref" && d.id === first.decl)
    expect(record?.k === "record" ? record.fields.map((f) => f.name) : undefined).toEqual(["a", "b"])
    expect(outcome(INPUT, "restOf")).toMatchObject({ status: "extracted", codes: [] })
  })

  it("over an unbound base it refuses TSL-E111, naming the base `T` and its generic, constrained or not", () => {
    expect(outcome(UNBOUND, "applyAny")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    expect(outcome(UNBOUND, "applyHeld")).toMatchObject({ status: "refused", codes: ["TSL-E111"] })
    const prefix = "This type parameter is not instantiated: type parameter `T` of function type"
    expect(messages(UNBOUND, "TSL-E111")).toEqual([
      { line: 2, message: `${prefix} \`<T>(a: T, b: NoInfer<T>) => number\` is not bound here` },
      { line: 5, message: `${prefix} \`<T extends string>(b: NoInfer<T>) => number\` is not bound here` },
    ])
  })

  it("over a concrete type the TSIR and the refusals are those of the source with `NoInfer` erased", () => {
    // The fixtures stay one program: `erased.ts` is `concrete.ts` with each `NoInfer<X>` written `X` (its first line names itself).
    const body = (rel: string) => readFileSync(`${root}/${rel}`, "utf8").split("\n").slice(1).join("\n")
    const erase = (text: string): string => text.replace(/NoInfer<((?:[^<>]|<[^<>]*>)*)>/g, "$1")
    expect(body(CONCRETE)).toContain("NoInfer<")
    expect(body(ERASED)).toBe(erase(body(CONCRETE)))
    const read = (rel: string): unknown => {
      const module = moduleOf(rel)
      const text = JSON.stringify(
        {
          types: module?.types,
          functions: module?.functions,
          outcomes: outcomes.filter((o) => o.decl.includes(`${rel}#`)),
        },
        // Positions differ by the erased text, and so do the hashes over them.
        (key, value: unknown) => (key === "span" || key === "loc" ? undefined : value),
      )
      return JSON.parse(text.replaceAll(rel, "FILE"))
    }
    expect(read(CONCRETE)).toEqual(read(ERASED))
    for (const name of ["held", "area", "maybe", "field", "total", "tag", "bump", "absent", "defaulted", "texts", "wideMake"]) expect(outcome(CONCRETE, name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(CONCRETE, "alias")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(outcome(CONCRETE, "narrow")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(outcome(CONCRETE, "same")).toMatchObject({ status: "refused", codes: ["TSL-E303"] })
    expect(moduleOf(CONCRETE)?.functions.find((f) => f.name === "absent")?.params[0]?.type).toMatchObject({ k: "option", some: { k: "ref" }, none: "undef" })
  })

  it.each(["litResult", "litConst", "litInner", "litOuter", "litAsync", "litMethod"])("a literal at a substitution over a record class that gives a member the record drops is refused TSL-E214: %s", (name) => {
    expect(outcome(CONCRETE, name)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })

  it.each(["wideTarget", "wideValue"])("a value with a key beyond the record class, its type or the position's a substitution over a union, is refused TSL-E214: %s", (name) => {
    expect(outcome(CONCRETE, name)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })

  it("the argument at `NoInfer<T>` of a generic call is judged at the record class `T` stands for", () => {
    expect(outcome(INPUT, "takeLiteral")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome(INPUT, "takeFields")).toMatchObject({ status: "extracted", codes: [] })
    expect(messages(INPUT, "TSL-E214").map((d) => d.message)).toEqual([expect.stringContaining("object literal of class type Rect with its own property `area`, a get accessor of the class")])
  })

  it("an optional field whose `NoInfer` type admits `undefined` or `null` has it as a value (T-P6-265), and a merge that a key with `undefined` would change is refused", () => {
    expect(outcome(INPUT, "mergeUndef")).toMatchObject({ status: "refused", codes: ["TSL-E216"] })
    expect(outcome(INPUT, "isAbsent")).toMatchObject({ status: "extracted", codes: [] })
  })
})

describe("the readers of a checker type outside the mapper see through a substitution (T-P6-65)", () => {
  it("key presence of a value typed `NoInfer` of a union with an optional property is refused TSL-E246 (exactOptionalPropertyTypes off)", async () => {
    const { outcomes } = await extractProgram(`${DIR}/loose/tsconfig.json`, { repoRoot: root })
    const found = Object.fromEntries(outcomes.map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
    expect(found).toMatchObject({ make: "extracted:", keysOf: "refused:TSL-E246" })
  })

  it("a package callee's `NoInfer` parameter is related through the constraint of its type parameter", async () => {
    const source = `${root}/${DIR}/package`
    const dir = mkdtempSync(join(tmpdir(), "tsl-substitution-"))
    try {
      mkdirSync(join(dir, "node_modules/tsl-shapes"), { recursive: true })
      writeFileSync(join(dir, "node_modules/tsl-shapes/package.json"), JSON.stringify({ name: "tsl-shapes", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
      writeFileSync(join(dir, "node_modules/tsl-shapes/index.d.ts"), readFileSync(`${source}/index.d.ts`, "utf8"))
      for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(`${source}/${file}`, "utf8"))
      const { outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      const found = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith("v:")).map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
      // `either` is accepted by the relation, then refused as an external of unknown result (T-P6-89)
      expect(found).toEqual({ direct: "refused:TSL-E305", orNone: "refused:TSL-E305", lazy: "refused:TSL-E305", lazySymbol: "refused:TSL-E305", either: "refused:TSL-E214" })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("the checker adapter's read, and an unread base (T-P6-65)", () => {
  const inProject = <A>(use: (project: LoadedProject, file: SourceFile, typeOf: (declaration: string) => { type: TypeRef; at: Node }) => A): A =>
    withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, (project) => {
      expect(project.errors).toEqual([])
      const file = project.sourceFiles.find(({ fileName }) => fileName.endsWith("/substitution-base/input.ts"))!
      /** The type of the first parameter or variable whose source starts with `declaration`. */
      const typeOf = (declaration: string): { type: TypeRef; at: Node } => {
        let hit: Node | undefined
        file.forEachChild(function visit(node) {
          if (hit !== undefined) return
          if ((node.kind === SyntaxKind.Parameter || node.kind === SyntaxKind.VariableDeclaration) && node.getText(file).startsWith(declaration)) hit = (node as unknown as { name: Node }).name
          else node.forEachChild(visit)
        })
        return { type: project.adapter.typeAt(hit!)!, at: hit! }
      }
      return use(project, file, typeOf)
    })

  /** The plan with the lowering's mapper over `adapter` (one type context, for the one file planned). */
  const planWith = (project: LoadedProject, file: SourceFile, adapter: CheckerAdapter): MonoPlan => {
    const types = createTypeMapContext({ adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: root })
    collectTypeDecls(types, [file])
    return planMonomorphization({
      adapter,
      sourceFiles: [file],
      cap: 16,
      relOf: () => INPUT,
      mapArg: (_file, type, at) => {
        const mapped = mapType(types, type, at)
        return "code" in mapped ? null : mapped
      },
    })
  }
  const planned = (plan: MonoPlan): readonly string[] =>
    [...new Set([...plan.instanceByCall.values()].map((instance) => instance.name.replace(/__.*/, "")))].sort()

  it("`substitutionBase` is the base of a substitution type, and `undefined` for any other type", () => {
    inProject(({ adapter }, _file, typeOf) => {
      const { type: kept } = typeOf("kept: NoInfer<T>")
      expect(adapter.typeFacts(kept).has("substitution")).toBe(true)
      const base = adapter.substitutionBase(kept)
      expect(base).toBeDefined()
      expect(adapter.typeFacts(base!).has("typeParameter")).toBe(true)
      expect(adapter.typeText(base!)).toBe("T")
      expect(adapter.substitutionBase(base!)).toBeUndefined()
      expect(adapter.substitutionBase(typeOf("ns: readonly number[]").type)).toBeUndefined()
      expect(adapter.substitutionBase(typeOf("n: number").type)).toBeUndefined()
    })
  })

  it("an unread base is refused TSL-E111, even where its parameter is bound", () => {
    inProject((project, file, typeOf) => {
      const { type, at } = typeOf("kept: NoInfer<T>")
      const symbol = project.adapter.typeSymbol(project.adapter.substitutionBase(type)!)!
      const mapWith = (adapter: CheckerAdapter) => {
        const types = createTypeMapContext({ adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: root })
        types.typeBindings = new Map([[adapter.symbolId(symbol), num]])
        return mapType(types, type, at)
      }
      expect(mapWith(project.adapter)).toEqual(num)
      expect(mapWith({ ...project.adapter, substitutionBase: () => undefined })).toMatchObject({
        code: "TSL-E111",
        message: expect.stringContaining("the base type of a substitution type is unreadable"),
      })
    })
  })

  it("a reader outside the mapper sees the base and the members of both sides, and throws on an unread base", () => {
    inProject((project, _file, typeOf) => {
      const { adapter } = project
      const texts = (declaration: string) => unionMembers(adapter, typeOf(declaration).type).map((type) => adapter.typeText(type)).sort()
      expect(adapter.typeText(throughSubstitution(adapter, typeOf("kept: NoInfer<T>").type))).toBe("T")
      expect(texts("other: NoInfer<T> | undefined")).toEqual(["T", "undefined"])
      expect(texts("n: number")).toEqual(["number"])
      const unread: CheckerAdapter = { ...adapter, substitutionBase: () => undefined }
      expect(() => throughSubstitution(unread, typeOf("kept: NoInfer<T>").type)).toThrow(CheckerPanicError)
      expect(() => unionMembers(unread, typeOf("other: NoInfer<T> | undefined").type)).toThrow(CheckerPanicError)
      expect(throughSubstitution(unread, typeOf("n: number").type)).toBe(typeOf("n: number").type)
    })
  })

  it("a type parameter the checker gives no symbol is refused TSL-E111", () => {
    inProject((project, file, typeOf) => {
      const { type, at } = typeOf("value: T")
      const types = createTypeMapContext({ adapter: { ...project.adapter, typeSymbol: () => undefined }, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: root })
      expect(mapType(types, type, at)).toMatchObject({ code: "TSL-E111", message: expect.stringContaining("a type parameter without a symbol is not bound here") })
    })
  })

  it("the monomorphizer gives no instance to a call whose formal or actual has an unread base", () => {
    inProject((project, file) => {
      const { adapter } = project
      expect(planned(planWith(project, file, adapter))).toEqual(["alone", "defaulted", "defaultedList", "either", "keep", "lastOf", "orElse", "second", "take", "unbox", "withRest"])
      // No base at all: `keep` meets no substitution, and `either` and `orElse` bind `T` from the rest of the union or call.
      expect(planned(planWith(project, file, { ...adapter, substitutionBase: () => undefined }))).toEqual(["either", "keep", "orElse"])
      // The formal's base (`T`) is read, the actual's (a record) is not.
      const parametersOnly: CheckerAdapter = {
        ...adapter,
        substitutionBase: (type) => {
          const base = adapter.substitutionBase(type)
          return base !== undefined && adapter.typeFacts(base).has("typeParameter") ? base : undefined
        },
      }
      expect(planned(planWith(project, file, parametersOnly))).not.toContain("withRest")
      expect(planned(planWith(project, file, parametersOnly))).toContain("second")
    })
  })
})
