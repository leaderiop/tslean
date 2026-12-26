import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { withProject, type LoadedProject } from "../src/project.ts"
import type { CheckerAdapter, Node, TypeRef as CheckerType } from "../src/tsapi.ts"
import { checkpointTypeMap, collectTypeDecls, createTypeMapContext, declarations, declarationSpan, mapType, registerDeclaration, rollbackTypeMap, type TypeMapContext } from "../src/types.ts"
import { caches, mappedOnce, noteDeclSite } from "../src/types/context.ts"

/** T-P6-380: a type is mapped once, however many paths lead to it. The bound is on how often the mapper reads a type, never on the
 * time: read once per path, the types of these chains take a time exponential in the depth of the chain. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** What separates the file `input.ts` of a source from the file `types.ts` before it. */
const INPUT = "\n// input.ts\n"

/** `use` of the project of the file `source`, or of the two it holds. */
function withSource<T>(source: string, use: (project: LoadedProject) => T): T {
  mkdirSync(join(root, ".tmp"), { recursive: true })
  const dir = mkdtempSync(join(root, ".tmp/mapped-once-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, types: [] }, include: ["input.ts"] }))
    const [types, input] = source.includes(INPUT) ? source.split(INPUT) : [undefined, source]
    if (types !== undefined) writeFileSync(join(dir, "types.ts"), types)
    writeFileSync(join(dir, "input.ts"), input!)
    return withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, use)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** `adapter`, and how often each type was read through it. */
function counted(adapter: CheckerAdapter): { readonly adapter: CheckerAdapter; readonly most: () => number } {
  const reads = new Map<number, number>()
  return {
    adapter: new Proxy(adapter, {
      get(target, property, receiver) {
        if (property !== "typeFacts") return Reflect.get(target, property, receiver)
        return (type: CheckerType) => {
          const id = target.typeId(type)
          const n = (reads.get(id) ?? 0) + 1
          // Stops a walk that reads once per path before it takes hours.
          if (n > 5000) throw new Error(`a type was read more than 5000 times: ${target.typeText(type)}`)
          reads.set(id, n)
          return target.typeFacts(type)
        }
      },
    }),
    most: () => Math.max(...reads.values()),
  }
}

interface Mapped {
  readonly type: ReturnType<typeof mapType>
  readonly most: number
  readonly ctx: TypeMapContext
}

/** The type of the parameter of the last function of `source`, mapped after the collection of the declarations. */
const mapParameter = (source: string, maxDepth?: number): Mapped =>
  withSource(source, (project) => {
    const { adapter, most } = counted(project.adapter)
    const file = project.sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
    const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: root, ...(maxDepth === undefined ? {} : { maxDepth }) })
    collectTypeDecls(ctx, [file])
    const statements = (file as unknown as { readonly statements: readonly Node[] }).statements
    const { parameters } = statements.at(-1) as unknown as { readonly parameters: readonly Node[] }
    const at = parameters[0]!
    return { type: mapType(ctx, project.adapter.typeAt(at)!, at), most: most(), ctx }
  })

const range = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i)
/** `n` declarations, each of which mentions the next twice or more, the last one `end`, and a function that takes the first. */
const chain = (n: number, level: (name: string, next: string) => string, end: (name: string) => string, use: string): string =>
  [...range(n).map((i) => level(`N${i}`, `N${i + 1}`)), end(`N${n}`), `export function f(x: ${use}): void {}`].join("\n")

const END = (name: string): string => `interface ${name} { readonly z: number }`
const GENERIC_END = (name: string): string => `type ${name}<T> = { readonly k: "a"; readonly n: T } | { readonly k: "b" }`
const generic = (fields: (next: string) => string) => (name: string, next: string): string =>
  `type ${name}<T> = ${["a", "b", "c"].map((k) => `{ readonly k: "${k}"; readonly n: T; ${fields(`${next}<T>`)} }`).join(" | ")}`

const CHAINS: readonly (readonly [string, (n: number) => string])[] = [
  ["generic tagged unions", (n) => chain(n, generic((x) => `readonly l: ${x} | undefined; readonly r: ${x} | undefined`), GENERIC_END, "N0<number>")],
  ["generic tagged unions behind an alias", (n) => chain(n, generic((x) => `readonly l: ${x}; readonly r: ${x}`), (e) => `${GENERIC_END(e)}\ntype A = N0<number>`, "A")],
  ["generic tagged unions of two parameters", (n) => chain(n, (name, x) => `type ${name}<T, U> = { readonly k: "a"; readonly l: ${x}<T, U>; readonly r: ${x}<T, U> } | { readonly k: "b"; readonly n: U }`, (e) => `type ${e}<T, U> = { readonly k: "a"; readonly n: T } | { readonly k: "b"; readonly n: U }`, "N0<number, string>")],
  ["generic tagged unions with lists that may be the empty tuple", (n) => chain(n, generic((x) => `readonly l: readonly ${x}[] | []; readonly r: readonly ${x}[] | []`), GENERIC_END, "N0<number>")],
  ["aliases of a record", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ${x}; readonly b: ${x} }`, END, "N0")],
  ["records in maps", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ReadonlyMap<string, ${x}>; readonly b: ReadonlyMap<string, ${x}> }`, END, "N0")],
  ["unions of a string and a record", (n) => chain(n, (name, x) => `type ${name} = string | { readonly a: ${x}; readonly b: ${x} }`, END, "N0")],
  ["unions with no tag", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ${x}; readonly b: ${x} } | { readonly c: ${x} }`, END, "N0")],
  ["intersections", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ${x} } & { readonly b: ${x} }`, END, "N0")],
  ["generic interfaces of another module", (n) => `${range(n).map((i) => `export interface N${i}<T> { readonly a: N${i + 1}<T>; readonly b: N${i + 1}<T> }`).join("\n")}
export interface N${n}<T> { readonly z: T }${INPUT}import type { N0 } from "./types.js"\nexport function f(x: N0<number>): void {}`],
  ["tuples", (n) => chain(n, (name, x) => `type ${name} = readonly [${x}, ${x}]`, END, "N0")],
  ["types of effect", (n) => `import type { Result } from "effect"\n${chain(n, (name, x) => `type ${name} = Result.Result<${x}, ${x}>`, END, "N0")}`],
  ["function types", (n) => chain(n, (name, x) => `type ${name} = (a: ${x}) => ${x}`, END, "N0")],
]

describe("a type is mapped once, however many paths lead to it (T-P6-380)", () => {
  // A declaration that is registered can change what any type maps to, so a type is read again after it, and in each pass of the
  // collection: at most the square of the depth. One read per path is 32 times as many for 5 levels more.
  it.each(CHAINS)("a chain of %s: no type is read more than 4 times as often in a chain twice as deep", (_, source) => {
    const [short, long] = [mapParameter(source(5)), mapParameter(source(10))]
    expect(short.type).not.toHaveProperty("code")
    expect(long.type).not.toHaveProperty("code")
    expect(long.most).toBeLessThanOrEqual(4 * short.most)
  })

  it("a recursive generic union is refused, and registers nothing", () => {
    const { type, ctx } = mapParameter(`type Tree<T> = { readonly k: "leaf"; readonly n: T } | { readonly k: "node"; readonly l: Tree<T>; readonly r: Tree<T> }
export function f(x: Tree<number>): void {}`)
    // A generic union has no declaration to refer to: it is refused where it holds itself, as before.
    expect(type).toMatchObject({ code: "TSL-E118" })
    expect([...declarations(ctx).keys()]).toEqual([])
  })

  it("a generic union that is refused is refused at each use, and registers nothing", () => {
    const { type, ctx } = mapParameter(`type Bad<T> = { readonly k: "a"; readonly n: T; readonly s: symbol } | { readonly k: "b" }
export function f(x: { readonly l: Bad<number>; readonly r: Bad<number> }): void {}`)
    expect(type).toMatchObject({ code: "TSL-E102" })
    expect([...declarations(ctx).keys()]).toEqual([])
  })

  it("a union with the empty tuple whose list is refused registers nothing of the list", () => {
    const { type, ctx } = mapParameter("export function f(x: readonly { readonly a: { readonly b: number }; readonly s: symbol }[] | []): void {}")
    expect(type).toHaveProperty("code")
    expect([...declarations(ctx).keys()]).toEqual([])
  })

  it("the depth bound refuses a type at the depth it refused it before, also where a shallower use was mapped", () => {
    const nested = (n: number): string => `${"{ readonly a: ".repeat(n)}N0${" }".repeat(n)}`
    const source = (n: number): string => `${chain(3, (name, x) => `type ${name} = readonly [${x}, ${x}]`, END, `readonly [N0, ${nested(n)}]`)}`
    // N0 is 3 tuples over an interface, one level each: 1 + n + 3 levels below the parameter.
    expect(mapParameter(source(4), 8).type).not.toHaveProperty("code")
    expect(mapParameter(source(5), 8).type).toMatchObject({ code: "TSL-E118" })
  })
})

const SITE_NODES = `export function f(a: number, b: string): void {}`
const R = "t:input.ts#R"
const ANSWER: TsirType = { k: "ref", decl: R }

/** `use` of a context with no declaration, the types of `number` and `string`, and the nodes they are at. */
const withContext = (use: (ctx: TypeMapContext, at: readonly Node[], types: readonly CheckerType[]) => void): void =>
  withSource(SITE_NODES, ({ adapter, sourceFiles }) => {
    const file = sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
    const { parameters } = (file as unknown as { readonly statements: readonly { readonly parameters: readonly Node[] }[] }).statements[0]!
    use(createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: root }), parameters, parameters.map((p) => adapter.typeAt(p)!))
  })

const record = (id: string) => ({ k: "record", id, name: "R", fields: [], exact: true }) as never

describe("when the answer of a type is taken again (mappedOnce)", () => {
  /** How often the type is mapped when `between` happens after its first mapping. */
  const timesMapped = (between: (ctx: TypeMapContext, at: Node) => void, { map = () => ANSWER as ReturnType<typeof mapType>, depth = 0 } = {}): number => {
    let times = 0
    withContext((ctx, [at], [type]) => {
      const ask = (d: number) => mappedOnce(ctx, "structural", type!, at!, d, 3, () => (times++, map()))
      expect(ask(0)).toEqual(map())
      between(ctx, at!)
      expect(ask(depth)).toEqual(map())
    })
    return times
  }

  it("in the same state of the caches, under the same bindings, where the bound leaves the levels it needs", () => {
    expect(timesMapped(() => {})).toBe(1)
    expect(timesMapped(() => {}, { depth: 3 })).toBe(1)
    // No mapping reads where a declaration is.
    expect(timesMapped((ctx, at) => noteDeclSite(ctx, R, at))).toBe(1)
  })

  it("not after a declaration was registered, but again once it is rolled back", () => {
    expect(timesMapped((ctx) => registerDeclaration(ctx, record(R)))).toBe(2)
    expect(timesMapped((ctx) => {
      const checkpoint = checkpointTypeMap(ctx)
      registerDeclaration(ctx, record(R))
      rollbackTypeMap(ctx, checkpoint)
    })).toBe(1)
  })

  // Every cache a mapping reads, by its name: a write to one that kept the state would leave an answer of before it in force.
  it.each([
    "decls", "ids", "aliases", "namedAliases", "refusedEnums", "unreadable", "reservedNames", "recordClasses", "classMembers", "recursiveInstances", "instances",
    "chosenVariants", "refusedUnions", "shapeRecords", "claimedUnions", "memberUnions", "variantRecords",
  ] as const)("not after a write to `%s`, but again once it is rolled back", (name) => {
    const write = (ctx: TypeMapContext): void => {
      const cache = caches(ctx)[name] as unknown as Map<unknown, unknown> | Set<unknown>
      if (cache instanceof Map) cache.set("key", name === "decls" ? record(R) : "value")
      else cache.add("key")
    }
    expect(timesMapped(write)).toBe(2)
    expect(timesMapped((ctx) => {
      const checkpoint = checkpointTypeMap(ctx)
      write(ctx)
      rollbackTypeMap(ctx, checkpoint)
    })).toBe(1)
  })

  it("not a state that has the number of writes of another", () => {
    let times = 0
    withContext((ctx, [at], [type]) => {
      const checkpoint = checkpointTypeMap(ctx)
      registerDeclaration(ctx, record(R))
      const ask = () => mappedOnce(ctx, "structural", type!, at!, 0, 3, () => (times++, ANSWER))
      ask()
      rollbackTypeMap(ctx, checkpoint)
      registerDeclaration(ctx, record("t:input.ts#S"))
      ask()
    })
    expect(times).toBe(2)
  })

  it("not that of a mapping that declared what it refers to, once that is rolled back", () => {
    let times = 0
    withContext((ctx, [at], [type]) => {
      const ask = () => mappedOnce(ctx, "structural", type!, at!, 0, 3, () => (times++, registerDeclaration(ctx, record(R)), ANSWER))
      const checkpoint = checkpointTypeMap(ctx)
      ask()
      rollbackTypeMap(ctx, checkpoint)
      ask()
      expect([...declarations(ctx).keys()]).toEqual([R])
    })
    expect(times).toBe(2)
  })

  it("not under other bindings of the type parameters, nor in the mapping of another signature", () => {
    expect(timesMapped((ctx) => { ctx.typeBindings = new Map() })).toBe(2)
    expect(timesMapped((ctx) => { ctx.instantiateConditional = () => undefined })).toBe(2)
  })

  it("not a refusal, nor that a library adapter does not know the type", () => {
    const refusal = { code: "TSL-E118", message: "", span: undefined } as never
    expect(timesMapped(() => {}, { map: () => refusal })).toBe(2)
    expect(timesMapped(() => {}, { map: () => undefined as never })).toBe(2)
  })

  it("not in the table of the other kind", () => {
    withContext((ctx, [at], [type]) => {
      expect(mappedOnce(ctx, "adapted", type!, at!, 0, 3, () => ANSWER)).toEqual(ANSWER)
      expect(mappedOnce(ctx, "structural", type!, at!, 0, 3, () => ({ k: "num" }))).toEqual({ k: "num" })
    })
  })

  it("where it is taken, the use is a site of the declarations the mapping met, but of none it took back", () => {
    withContext((ctx, [first, second], [type]) => {
      const spanOf = (id: string) => declarationSpan(ctx, id)?.start
      registerDeclaration(ctx, record(R))
      registerDeclaration(ctx, record("t:input.ts#S"))
      for (const id of [R, "t:input.ts#S"]) noteDeclSite(ctx, id, second!)
      const later = spanOf(R)!
      const map = () => mappedOnce(ctx, "structural", type!, second!, 0, 3, () => {
        noteDeclSite(ctx, R, second!)
        const checkpoint = checkpointTypeMap(ctx)
        noteDeclSite(ctx, "t:input.ts#S", second!)
        rollbackTypeMap(ctx, checkpoint)
        return ANSWER
      })
      map()
      // Through a mapping that takes the answer: what it holds is noted by the mapping around it too.
      const around = (at: Node) => mappedOnce(ctx, "adapted", type!, at, 0, 3, () => mappedOnce(ctx, "structural", type!, at, 1, 3, () => ANSWER))
      around(second!)
      expect(spanOf(R)).toBe(later)
      around(first!)
      expect(spanOf(R)).toBeLessThan(later)
      expect(spanOf("t:input.ts#S")).toBe(later)
    })
  })

  it("an answer found in a trial that was taken back still notes what it met", () => {
    withContext((ctx, [first, second], [type]) => {
      registerDeclaration(ctx, record(R))
      const map = (at: Node) => mappedOnce(ctx, "structural", type!, at, 0, 3, () => (noteDeclSite(ctx, R, at), ANSWER))
      const checkpoint = checkpointTypeMap(ctx)
      map(second!)
      rollbackTypeMap(ctx, checkpoint)
      expect(declarationSpan(ctx, R)).toBeUndefined()
      map(first!)
      expect(declarationSpan(ctx, R)).toBeDefined()
    })
  })

  it("what a mapping inside another one notes, and the levels it needs, are of the one around it too", () => {
    let times = 0
    withContext((ctx, [first, second], [inner, outer]) => {
      registerDeclaration(ctx, record(R))
      const map = (at: Node, d: number) => mappedOnce(ctx, "structural", outer!, at, d, 3, () => {
        times++
        return mappedOnce(ctx, "structural", inner!, at, d + 1, 3, () => (noteDeclSite(ctx, R, at), caches(ctx).reached = d + 3, ANSWER))
      })
      map(second!, 0)
      const later = declarationSpan(ctx, R)!.start
      map(first!, 0)
      expect(times).toBe(1)
      expect(declarationSpan(ctx, R)!.start).toBeLessThan(later)
      map(first!, 1)
      expect(times).toBe(2)
    })
  })

  it("not where the mapping met a type that was being expanded", () => {
    let times = 0
    withContext((ctx, [at], [type]) => {
      const ask = () => mappedOnce(ctx, "structural", type!, at!, 0, 3, () => (times++, caches(ctx).reentered++, ANSWER))
      ask()
      ask()
    })
    expect(times).toBe(2)
  })

  it("an object type that is, or repeats, one being expanded counts as such", () => {
    const reentered = (source: string): number => caches(mapParameter(source).ctx).reentered
    expect(reentered("export function f(x: { readonly n: number }): void {}")).toBe(0)
    expect(reentered("interface M<T> { readonly v: T; readonly next: M<T> | undefined }\nclass M<T> {}\nexport function f(x: M<number>): void {}")).toBeGreaterThan(0)
    expect(reentered("interface P<T> { readonly v: T; readonly next: P<P<T>> | undefined }\nexport function f(x: P<number>): void {}")).toBeGreaterThan(0)
  })

  it("the levels a taken answer needs count for the mapping around it", () => {
    let times = 0
    withContext((ctx, [at], [inner, outer]) => {
      const deep = (d: number) => mappedOnce(ctx, "structural", inner!, at!, d, 3, () => (caches(ctx).reached = d + 2, ANSWER))
      const around = (d: number) => mappedOnce(ctx, "structural", outer!, at!, d, 3, () => (times++, deep(d + 1)))
      deep(0)
      around(0) // needs 1 + 2 levels
      around(0)
      expect(times).toBe(1)
      around(1)
      expect(times).toBe(2)
    })
  })
})
