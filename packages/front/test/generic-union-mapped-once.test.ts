import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { withProject, type LoadedProject } from "../src/project.ts"
import type { CheckerAdapter, Node, TypeRef as CheckerType } from "../src/tsapi.ts"
import { checkpointTypeMap, collectTypeDecls, createTypeMapContext, declarations, declarationSpan, mapType, registerDeclaration, rollbackTypeMap, type TypeMapContext } from "../src/types.ts"
import { caches, noteDeclSite } from "../src/types/context.ts"
import { mappedOnce } from "../src/types/mapped-once.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-380: a type is mapped once, however many paths lead to it. The bound is on how often the mapper reads a type, never on the
 * time: read once per path, the types of these chains take a time exponential in the depth of the chain. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** What separates the file `input.ts` of a source from the file `types.ts` before it. */
const INPUT = "\n// input.ts\n"

/** `use` of the project of the file `source`, or of the two it holds. */
function withSource<T>(source: string, use: (project: LoadedProject) => T): T {
  const [types, input] = source.includes(INPUT) ? source.split(INPUT) : [undefined, source]
  return withFiles({ ...(types === undefined ? {} : { "types.ts": types }), "input.ts": input! }, use)
}

/** `use` of the project of these files. */
function withFiles<T>(files: Readonly<Record<string, string>>, use: (project: LoadedProject) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "tsl-mapped-once-"))
  try {
    // The sources that import `effect` find it there.
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"))
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, types: [] }, include: ["*.ts"] }))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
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
    const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: dirname(file.fileName), ...(maxDepth === undefined ? {} : { maxDepth }) })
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
  // A member of a union has a record that leaves the tag out, and a declaration that says the tag (T-P6-279).
  ["members of a union written in place", (n) => chain(n, (name, x) => `type ${name} = { readonly k: "a"; readonly a: ${x}; readonly b: ${x} }`, (e) => `${END(e)}\nexport function u(x: N0 | { readonly k: "b" }): void {}`, "N0")],
  ["records in maps", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ReadonlyMap<string, ${x}>; readonly b: ReadonlyMap<string, ${x}> }`, END, "N0")],
  ["unions of a string and a record", (n) => chain(n, (name, x) => `type ${name} = string | { readonly a: ${x}; readonly b: ${x} }`, END, "N0")],
  ["unions with no tag", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ${x}; readonly b: ${x} } | { readonly c: ${x} }`, END, "N0")],
  ["intersections", (n) => chain(n, (name, x) => `type ${name} = { readonly a: ${x} } & { readonly b: ${x} }`, END, "N0")],
  ["generic interfaces of another module", (n) => `${range(n).map((i) => `export interface N${i}<T> { readonly a: N${i + 1}<T>; readonly b: N${i + 1}<T> }`).join("\n")}
export interface N${n}<T> { readonly z: T }${INPUT}import type { N0 } from "./types.js"\nexport function f(x: N0<number>): void {}`],
  ["tuples", (n) => chain(n, (name, x) => `type ${name} = readonly [${x}, ${x}]`, END, "N0")],
  ["types of effect", (n) => `import type { Result } from "effect"\n${chain(n, (name, x) => `type ${name} = Result.Result<${x}, ${x}>`, END, "N0")}`],
  ["records that lead back to the generic that holds them", (n) => `interface L<T> { readonly v: T; readonly top: { readonly a: N0<T>; readonly b: N0<T> } }
${chain(n, (name, x) => `type ${name}<T> = readonly [${x}<T>, ${x}<T>]`, (e) => `type ${e}<T> = readonly [L<T> | null]`, "L<number>")}`],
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

interface MappedModule {
  /** The type of each parameter, by the name of its function and its place. */
  readonly types: Readonly<Record<string, unknown>>
  readonly declared: readonly unknown[]
  /** How many answers were taken. */
  readonly taken: number
}

/** What the types of the module `file` map to and declare. Not `reuse`: every type is mapped where it is met, as no answer is found. */
const mappedModule = (project: LoadedProject, name: string, reuse: boolean, maxDepth: number): MappedModule => {
  const file = project.sourceFiles.find((f) => f.fileName.endsWith(`/${name}`))!
  const ctx = createTypeMapContext({ adapter: project.adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: dirname(file.fileName), maxDepth })
  let taken = 0
  for (const table of Object.values(caches(ctx).answers)) {
    const get = table.get.bind(table)
    table.get = (id) => {
      const known = reuse ? get(id) : undefined
      if (known !== undefined) taken++
      return known
    }
  }
  collectTypeDecls(ctx, [file])
  const types: Record<string, unknown> = {}
  for (const statement of (file as unknown as { readonly statements: readonly Node[] }).statements) {
    const { name: called, parameters } = statement as unknown as { readonly name?: { readonly text: string }; readonly parameters?: readonly Node[] }
    for (const [i, at] of (parameters ?? []).entries()) types[`${called!.text}${i}`] = mapType(ctx, project.adapter.typeAt(at)!, at)
  }
  return { types, declared: [...declarations(ctx).values()].map((decl) => ({ decl, at: declarationSpan(ctx, decl.id) })), taken }
}

const orders = <T>(items: readonly T[]): readonly (readonly T[])[] =>
  items.length < 2 ? [items] : items.flatMap((item, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]))

/** The modules of `bodies`, each after what `declared` holds, in one project: a checker is started once for all of them. */
const withModules = (declared: string, bodies: readonly string[], use: (project: LoadedProject, body: string, name: string) => void): void => {
  const [types, head] = declared.includes(INPUT) ? declared.split(INPUT) : [undefined, declared]
  const names = bodies.map((_, i) => `m${i}.ts`)
  const files = Object.fromEntries(names.map((name, i) => [name, `${head}\n${bodies[i]!}\nexport {}`]))
  withFiles({ ...(types === undefined ? {} : { "types.ts": types }), ...files }, (project) => {
    for (const [i, name] of names.entries()) use(project, bodies[i]!, name)
  })
}

/** A generic whose instantiation at a number holds one at a list of it, and at a list holds none. */
const G = "interface G<T> { readonly v: T; readonly k: T extends number ? { readonly p: G<T[]> } : null }"
const FOREIGN_G = `export ${G}${INPUT}import type { G } from "./types.js"`
const G_FIELDS = ["readonly x: G<number[]>", "readonly y: G<number[]>", "readonly z: G<number>"]

describe("a kept answer is the one the mapping would give at its place (T-P6-380)", () => {
  // `G<number[]>` alone is a record. Beneath `G<number>` it repeats the generic at a larger argument, which is refused.
  it("a generic that grows is refused also after a use of it that does not, in every order of the fields", () => {
    withModules(FOREIGN_G, orders(G_FIELDS).map((fields) => `export function f(q: { ${fields.join("; ")} }): void {}`), (project, body, name) => {
      expect({ body, type: mappedModule(project, name, true, 32).types["f0"] }).toEqual({ body, type: expect.objectContaining({ code: "TSL-E118", message: expect.stringContaining("polymorphic recursion") }) })
    })
  })

  it("and in every order of the functions", () => {
    const functions = ["export function a(x: G<number[]>, y: G<number[]>): void {}", "export function b(z: G<number>): void {}", "export function c(x: G<number[]>): void {}"]
    withModules(FOREIGN_G, orders(functions).map((order) => order.join("\n")), (project, body, name) => {
      const codes = Object.fromEntries(Object.entries(mappedModule(project, name, true, 32).types).map(([key, type]) => [key, (type as { readonly code?: string }).code]))
      expect({ body, codes }).toEqual({ body, codes: { a0: undefined, a1: undefined, b0: "TSL-E118", c0: undefined } })
    })
  })

  // The name of `P<D>` maps `D`, which the depth bound refuses two levels down: there alone the record is named by its fields.
  it("the name of a record is the one its own place gives it, wherever the bound was met before", () => {
    const type = `P<number${"[]".repeat(30)}>`
    const nested = `{ readonly a: { readonly a: ${type} } }`
    const functions = [`export function a(x: ${nested}, y: ${nested}): void {}`, `export function b(x: ${type}): void {}`]
    withModules("interface P<T> { readonly n: number }", orders(functions).map((order) => order.join("\n")), (project, body, name) => {
      expect({ body, type: mappedModule(project, name, true, 32).types["b0"] }).toEqual({ body, type: { k: "ref", decl: expect.stringMatching(/#P__arr/) } })
    })
  })

  // At a node that names `L` the alias answers for it, at any depth. Elsewhere `L` is mapped by its 20 levels, which the bound refuses:
  // also at the name of a parameter that is called `L`, which names no type.
  it("a union that holds an alias is refused past the depth bound, also after a use of it at the name of the alias", () => {
    const nested = (inner: string): string => `${"{ readonly a: ".repeat(20)}${inner}${" }".repeat(20)}`
    withSource(`type L = ${nested("number")}\nexport function f(x?: L): void {}\nexport function g(L: ${nested("(L | undefined)")}): void {}`, ({ adapter, sourceFiles }) => {
      const file = sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
      const statements = (file as unknown as { readonly statements: readonly { readonly parameters?: readonly (Node & { readonly name: Node; readonly type: Node })[] }[] }).statements
      const [named, deep] = statements.flatMap(({ parameters }) => parameters ?? [])
      for (const order of [[named!, named!, deep!], [deep!, named!, named!]]) {
        const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: dirname(file.fileName) })
        collectTypeDecls(ctx, [file])
        const mapped = new Map(order.map((parameter) => [parameter, mapType(ctx, adapter.typeAt(parameter)!, parameter === named ? parameter.type : parameter.name)]))
        expect(mapped.get(named!)).toMatchObject({ k: "option" })
        expect(mapped.get(deep!)).toMatchObject({ code: "TSL-E118" })
      }
    })
  })

  /** What a family is, its declarations, the fields whose orders it holds, and the depth bound. */
  const FAMILIES: readonly (readonly [string, string, readonly string[], number])[] = [
    ["generics of another module", FOREIGN_G, [...G_FIELDS, "readonly w: { readonly g: G<number[]> }"], 32],
    ["generics of the module", G, [...G_FIELDS, "readonly w: { readonly g: G<number[]> }"], 32],
    ["generics that name each other", `export interface A<T> { readonly b: B<T> | null; readonly v: T }\nexport interface B<T> { readonly v: T; readonly c: T extends string ? A<T[]> : null }${INPUT}import type { A, B } from "./types.js"`, ["readonly x: B<string[]>", "readonly y: A<string[]>", "readonly z: A<string>", "readonly w: B<number>"], 32],
    ["recursive generics", "interface L<T> { readonly v: T; readonly next: L<T> | null; readonly two: { readonly l: L<T> | null } }", ["readonly x: L<number>", "readonly y: { readonly l: L<number> | null }", "readonly z: L<string>", "readonly w: L<number>"], 32],
    ["recursive generics that hold a type which names them", "interface L<T> { readonly v: T; readonly a: In<T>; readonly b: In<T> }\ntype In<T> = { readonly o: Out<T>; readonly p: Out<T> }\ntype Out<T> = { readonly l: L<T> | null }", ["readonly x: L<number>", "readonly y: In<number>", "readonly z: Out<number>", "readonly w: { readonly l: L<number> | null }"], 32],
    ["records that hold themselves", `type C<T> = { readonly v: T; readonly u: { readonly k: "a"; readonly c: C<T> } | { readonly k: "b" } }`, ["readonly x: C<number>", "readonly y: { readonly c: C<number> }", "readonly z: C<string>", "readonly w: number"], 32],
    ["names met near the bound", "interface P<T> { readonly n: number }", ["readonly x: P<number[][][]>", "readonly y: { readonly a: P<number[][][]> }", "readonly z: { readonly a: { readonly a: P<number[][][]> } }", "readonly w: { readonly a: P<number[][][]> }"], 5],
    ["types met near the bound", "", ["readonly x: number[][]", "readonly y: { readonly a: number[][] }", "readonly z: { readonly a: { readonly a: number[][] } }", "readonly w: { readonly a: number[][] }"], 5],
    ["types met past the bound", "", ["readonly x: number[][]", "readonly y: { readonly a: number[][] }", "readonly z: { readonly a: { readonly a: number[][] } }", "readonly w: { readonly a: number[][] }"], 4],
    ["opaque types whose arguments are met near the bound", `export interface O<T> {}${INPUT}import type { O } from "./types.js"`, ["readonly x: O<number[][][]>", "readonly y: { readonly a: O<number[][][]> }", "readonly z: { readonly a: { readonly a: O<number[][][]> } }", "readonly w: { readonly a: O<number[][][][][]> }"], 4],
    ["arguments that do not map", "interface P<T> { readonly n: number }\ninterface Q<T> { readonly p: P<T>; readonly q: P<T> }", ["readonly x: P<symbol>", "readonly y: Q<symbol>", "readonly z: { readonly q: Q<number>; readonly l: readonly [number]; readonly r: readonly [number] }", "readonly w: P<any>"], 32],
  ]
  it.each(FAMILIES)("%s: in every order the types and declarations are those of a mapper that keeps none", (_, declared, fields, maxDepth) => {
    const bodies = orders(fields).flatMap((order) => [
      `export function f(a: { ${order.join("; ")} }, b: { ${order.slice(0, 2).join("; ")} }): void {}`,
      order.map((field, i) => `export function f${i}(x: ${field.replace(/^readonly \w+: /, "")}): void {}`).join("\n"),
    ])
    let taken = 0
    withModules(declared, bodies, (project, body, name) => {
      const [reused, fresh] = [mappedModule(project, name, true, maxDepth), mappedModule(project, name, false, maxDepth)]
      taken += reused.taken
      expect({ body, types: reused.types, declared: reused.declared }).toEqual({ body, types: fresh.types, declared: fresh.declared })
    })
    expect(taken).toBeGreaterThan(0)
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
    use(createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: dirname(file.fileName) }), parameters, parameters.map((p) => adapter.typeAt(p)!))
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

  // They outlive a rollback, and with it the number of the state.
  it.each<readonly [string, (ctx: TypeMapContext) => void]>([
    ["settledRecords.set", (ctx) => caches(ctx).settledRecords.set(R, R)],
    ["settledRecords.delete", (ctx) => caches(ctx).settledRecords.delete(R)],
    ["settledRecords.clear", (ctx) => caches(ctx).settledRecords.clear()],
    ["unclaimableUnions.add", (ctx) => caches(ctx).unclaimableUnions.add(R)],
    ["unclaimableUnions.delete", (ctx) => caches(ctx).unclaimableUnions.delete(R)],
    ["unclaimableUnions.clear", (ctx) => caches(ctx).unclaimableUnions.clear()],
  ])("not after %s, nor once the caches are rolled back", (_, write) => {
    expect(timesMapped((ctx) => {
      const checkpoint = checkpointTypeMap(ctx)
      write(ctx)
      rollbackTypeMap(ctx, checkpoint)
    })).toBe(2)
  })

  it("not at a node that names another alias of the module", () => {
    const answersAt = (aliases: readonly string[]): number =>
      withSource("type A = { readonly a: number }\ntype B = { readonly b: number }\nexport function f(a: A, b: B): void {}", ({ adapter, sourceFiles }) => {
        const file = sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
        const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: dirname(file.fileName) })
        for (const alias of aliases) caches(ctx).aliases.set(alias, ANSWER)
        const { parameters } = (file as unknown as { readonly statements: readonly { readonly parameters: readonly { readonly type: Node }[] }[] }).statements[2]!
        const type = adapter.typeAt(parameters[0]!.type)!
        let times = 0
        for (const { type: at } of [...parameters, ...parameters]) mappedOnce(ctx, "structural", type, at, 0, 3, () => (times++, ANSWER))
        return times
      })
    // The name of a declaration that is no alias of the caches decides nothing.
    expect(answersAt([])).toBe(1)
    // One answer is kept, that of the last place.
    expect(answersAt(["A"])).toBe(4)
    expect(answersAt(["A", "B"])).toBe(4)
  })

  describe("under other expansions", () => {
    /** How often a type is mapped that asks about the object type 7, while `first` are being expanded, and then while `second` are. */
    const timesUnder = (first: readonly number[], second: readonly number[], around: boolean): number => {
      let times = 0
      withContext((ctx, [at], [inner, outer]) => {
        const { expanding } = caches(ctx)
        const ask = () => mappedOnce(ctx, "structural", inner!, at!, 1, 3, () => (caches(ctx).asked.set(7, undefined), times++, ANSWER))
        const once = (kind: "structural" | "adapted") => (around ? mappedOnce(ctx, kind, outer!, at!, 0, 3, () => (ask(), times++, ANSWER)) : ask())
        const under = (ids: readonly number[], use: () => void) => {
          for (const id of ids) expanding.add(id)
          use()
          for (const id of ids) expanding.delete(id)
        }
        // Around it, the first mapping keeps what the inner one asks when it is mapped, and the other one when its answer is taken.
        under(first, () => once("structural"))
        if (around) under(first, () => once("adapted"))
        times = 0
        under(second, () => once("structural"))
        if (around) under(second, () => once("adapted"))
      })
      return times
    }
    it.each([false, true])("it is taken where it is told the same (through a mapping around it: %s)", (around) => {
      expect(timesUnder([], [], around)).toBe(0)
      expect(timesUnder([], [8], around)).toBe(0)
      expect(timesUnder([7], [7], around)).toBe(0)
      expect(timesUnder([7, 8], [9, 7], around)).toBe(0)
    })
    it.each([false, true])("it is not where a type it expanded is being expanded, nor where one it refers to is not (through a mapping around it: %s)", (around) => {
      // Both mappings around it are made again, and the inner one once.
      const again = around ? 3 : 1
      expect(timesUnder([], [7], around)).toBe(again)
      expect(timesUnder([7], [], around)).toBe(again)
      expect(timesUnder([7, 8], [8], around)).toBe(again)
    })
  })

  it("not where an instantiation it expanded repeats one being expanded at a larger argument, but where it refers to that one", () => {
    withSource("export function f(a: number, b: number[]): void {}", ({ adapter, sourceFiles }) => {
      const file = sourceFiles.find((f) => f.fileName.endsWith("/input.ts"))!
      const { parameters } = (file as unknown as { readonly statements: readonly { readonly parameters: readonly Node[] }[] }).statements[0]!
      const [small, large] = parameters.map((p) => ({ symbolId: 1, name: "G", args: [adapter.typeAt(p)!], home: file }))
      /** How often a type is mapped that asks about the instantiation 7 at the larger argument, first under `first`, then beside 9 at the smaller. */
      const times = (first: boolean): number => {
        const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: dirname(file.fileName) })
        const { expanding, expandingInstances, asked } = caches(ctx)
        const expand = (id: number, instance: typeof small) => (expanding.add(id), expandingInstances.set(id, instance!))
        let n = 0
        const ask = () => mappedOnce(ctx, "structural", small!.args[0]!, parameters[0]!, 0, 3, () => (n++, caches(ctx).asked.set(7, large), ANSWER))
        if (first) expand(7, large)
        ask()
        expand(9, small)
        ask()
        expect(asked.has(7)).toBe(true)
        return n
      }
      expect(times(false)).toBe(2)
      expect(times(true)).toBe(1)
    })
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

  it("not where the mapping met a refusal, and mapped to something else", () => {
    let times = 0
    withContext((ctx, [at], [type]) => {
      const ask = () => mappedOnce(ctx, "structural", type!, at!, 0, 3, () => (times++, caches(ctx).refused++, ANSWER))
      ask()
      ask()
    })
    expect(times).toBe(2)
  })

  it("an object type that is, or repeats, one being expanded counts as a refusal", () => {
    const refused = (source: string): number => caches(mapParameter(source).ctx).refused
    expect(refused("export function f(x: { readonly n: number }): void {}")).toBe(0)
    expect(refused("interface M<T> { readonly v: T; readonly next: M<T> | undefined }\nclass M<T> {}\nexport function f(x: M<number>): void {}")).toBeGreaterThan(0)
    expect(refused("interface P<T> { readonly v: T; readonly next: P<P<T>> | undefined }\nexport function f(x: P<number>): void {}")).toBeGreaterThan(0)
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
