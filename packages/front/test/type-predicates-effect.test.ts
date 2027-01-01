import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* The adapter models a few types of Effect. A type predicate in any other type that the package declares is assumed, as one in a type of any package is
 * (T-P6-803). Each installed package here is one that somebody else has written and that the adapter takes for Effect 4. */

const EFFECT = join(import.meta.dirname, "../../../node_modules/effect")
const CLAIM = "(x: string | number) => x is string"
const TYPES = `export interface Asked { is(x: string | number): x is string }
export interface Held { readonly n: number; readonly is: ${CLAIM} }
export interface Gen<A> { readonly v: A; readonly is: ${CLAIM} }
export interface Plain { readonly n: number }
export interface Layer { readonly is: ${CLAIM} }
`
/** The package by the name that the program imports it by, and its module. */
const PLACES: Readonly<Record<string, string>> = {
  "another package, for comparison": "pk",
  "the package": "effect",
  "a module with the name of one of Effect": "effect/Schema",
  "a module in a folder": "effect/sub/Deep",
  "the package in a folder of another name": "other",
  "a module in a folder of that one": "other/sub/Deep",
}
/** What holds the predicate, and the way to it that the entry names. */
const HELD: Readonly<Record<string, readonly [line: string, asked: string, way: string]>> = {
  "one that goes to a parameter": ["export const f = (g: (o: Held) => number, o: Held): number => g(o)", "o", "is"],
  "a list of one whose predicate is a method": ["export const f = (g: (o: readonly Asked[]) => number, o: readonly Asked[]): number => g(o)", "o", "[…].is"],
  "a generic one": ["export const f = (g: (o: Gen<number>) => number, o: Gen<number>): number => g(o)", "o", "is"],
  "one inside a record of the program": ["interface Mine { readonly h: Held }\nexport const f = (g: (o: Mine) => number, o: Mine): number => g(o)", "o", "h.is"],
  "one that the program extends": ["interface Mine extends Held { readonly m: number }\nexport const f = (g: (o: Mine) => number, o: Mine): number => g(o)", "o", "is"],
  "one that the library hands on": ["export const f = (xs: readonly Held[], g: (o: Held) => number): readonly number[] => xs.map(g)", "xs", "[…].is"],
  "one with the name of a type that is modelled in another module": ["export const f = (g: (o: Layer) => number, o: Layer): number => g(o)", "o", "is"],
}

const ERROR = `export class Bad extends Data.TaggedError("Bad")<{ readonly n: number }> {}\n`
const SERVICE = `export class Db extends Context.Service<Db, { readonly get: (n: number) => Effect.Effect<number> }>()("Db") {}\n`
const handed = (type: string, before = ""): string => `${before}export const f = (g: (o: ${type}) => number, o: ${type}): number => g(o)`
/** Of the installed Effect 4. Nothing here has a predicate, so nothing is assumed. */
const REAL: Readonly<Record<string, string>> = {
  "an effect": handed("Effect.Effect<number, string>"),
  "what an effect gives": `export const f = (e: Effect.Effect<{ readonly n: number }>, g: (o: { readonly n: number }) => number): Effect.Effect<number> => Effect.map(e, g)`,
  "an option and a result in a record": handed("{ readonly o: Option.Option<number>; readonly r: Result.Result<number, string> }"),
  "a layer": handed("Layer.Layer<Db>", SERVICE),
  "an effect that needs a service": handed("Effect.Effect<number, never, Db>", SERVICE),
  "an error of the program": handed("Bad", ERROR),
  "a list of errors in a record": handed("{ readonly all: readonly Bad[] }", ERROR),
  "an effect that fails with one": handed("Effect.Effect<number, Bad>", ERROR),
  "an error that is caught": `${ERROR}export const f = (g: (o: Bad) => number, e: Effect.Effect<number, Bad>): Effect.Effect<number> => Effect.catch(e, (b) => Effect.succeed(g(b)))`,
  "an error with a schema": handed("Bad", `export class Bad extends Schema.TaggedError<Bad>()("Bad", { n: Schema.Number }) {}\n`),
  "a class with data": handed("Point", `export class Point extends Data.Class<{ readonly n: number }> {}\n`),
  "a tagged class with data": handed("Point", `export class Point extends Data.TaggedClass("Point")<{ readonly n: number }> {}\n`),
  "the value of a schema": handed("Item", `export const Item = Schema.Struct({ n: Schema.Number, s: Schema.optionalKey(Schema.String) })\nexport type Item = typeof Item.Type\n`),
  "a branded text": handed(`string & Brand.Brand<"Id">`),
  "a union with tags": handed("T", `export type T = Data.TaggedEnum<{ A: { readonly n: number }; B: { readonly s: string } }>\n`),
  "a way through a graph": handed("Graph.PathResult<number>"),
  "a combiner": handed("Combiner.Combiner<number>"),
}
/** Of the installed Effect 4 too, with a predicate that the program puts in. */
const PUT_IN: Readonly<Record<string, readonly [line: string, asked: string, way: string]>> = {
  "in an effect": [handed(`Effect.Effect<{ readonly is: ${CLAIM} }>`), "o", "[…].is"],
  "in a layer's error": [handed(`Layer.Layer<never, { readonly is: ${CLAIM} }>`), "o", "[…].is"],
  "in an option": [handed(`{ readonly o: Option.Option<{ readonly is: ${CLAIM} }> }`), "o", "o[…].is"],
  "in a result": [handed(`{ readonly o: Result.Result<number, { readonly is: ${CLAIM} }> }`), "o", "o[…].is"],
  "in a field of an error": [handed("Bad", `export class Bad extends Data.TaggedError("Bad")<{ readonly is: ${CLAIM} }> {}\n`), "o", "is"],
  "deep in a field of an error": [handed("Bad", `export class Bad extends Data.TaggedError("Bad")<{ readonly all: readonly { readonly is: ${CLAIM} }[] }> {}\n`), "o", "all[…].is"],
}

/** By file: what was said of `f`, and the entries for the predicates in the file. */
type Said = Map<string, { readonly status: string | undefined; readonly notes: readonly string[] | undefined }>
const said = (...notes: readonly string[]): unknown => ({ status: "extracted", notes })
const entry = (asked: string, way: string): string =>
  `\`${asked}\` is handed to code whose body the program does not show, and each type predicate in it is assumed to be true: \`${way}\` of it has \`x is string\``

const write = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const extracted = async (root: string, files: ReadonlyMap<string, string>): Promise<Said> => {
  for (const [name, text] of files) write(join(root, name), text)
  write(join(root, "package.json"), `{"type":"module"}`)
  write(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["*.ts"] }))
  const { program, outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  return new Map([...files.keys()].map((file) => [file, {
    status: outcomes.find(({ decl }) => decl === `v:${file}#f`)?.status,
    notes: program.modules.find(({ path }) => path === file)?.assumptions.filter(({ id }) => id.startsWith("a:predicate.")).map(({ note }) => note),
  }]))
}

const ROWS = Object.entries(PLACES).flatMap(([place, from], p) => Object.entries(HELD).map(([held, row], h) => ({ name: `${held}, of ${place}`, file: `w${p}-${h}.ts`, from, row })))

const ofForks = memoInTests(async () => {
  const forked = mkdtempSync(join(tmpdir(), "tsl-predicates-fork-"))
  for (const [folder, name, version] of [["pk", "pk", "1.0.0"], ["effect", "effect", "4.9.9"], ["other", "effect", "4.0.0"]] as const) {
    const at = join(forked, "node_modules", folder)
    write(join(at, "package.json"), JSON.stringify({ name, version, type: "module", exports: { ".": { types: "./dist/index.d.ts" }, "./*": { types: "./dist/*.d.ts" } } }))
    for (const module of ["index", "Schema", "sub/Deep"]) write(join(at, `dist/${module}.d.ts`), TYPES)
  }
  const files = new Map(ROWS.map(({ file, from, row }) => [file, `import type { Asked, Gen, Held, Layer } from "${from}"\nexport type All = Asked | Gen<number> | Held | Layer\n${row[0]}\n`]))
  files.set("plain.ts", `import type { Plain } from "effect/sub/Deep"\n${handed("Plain")}\n`)
  // Beside it the installed Effect, by another name.
  symlinkSync(EFFECT, join(forked, "node_modules/real"))
  const USES_BOTH = `import { Data, Effect } from "real"\nimport type { Held } from "effect"\n`
  files.set("effect.ts", `${USES_BOTH}export const f = (e: Effect.Effect<Held>, g: (o: Held) => number): Effect.Effect<number> => Effect.map(e, g)\n`)
  files.set("fields.ts", `${USES_BOTH}export class Bad extends Data.TaggedError("Bad")<Held> {}\n${handed("Bad")}\n`)
  return extracted(forked, files)
})

const ofReal = memoInTests(async () => {
  const real = mkdtempSync(join(tmpdir(), "tsl-predicates-real-"))
  mkdirSync(join(real, "node_modules"))
  symlinkSync(EFFECT, join(real, "node_modules/effect"))
  const USES = `import { Brand, Combiner, Context, Data, Effect, Graph, Layer, Option, Result, Schema } from "effect"\n`
  return extracted(real, new Map([...Object.values(REAL).map((line, i) => [`r${i}.ts`, `${USES}${line}\n`] as const), ...Object.values(PUT_IN).map(([line], i) => [`q${i}.ts`, `${USES}${line}\n`] as const)]))
})

describe("a type predicate in a type of the package `effect` (T-P6-803)", { timeout: 120_000 }, () => {
  it.each(ROWS)("named: $name", async ({ file, row: [, asked, way] }) => {
    expect((await ofForks()).get(file)).toEqual(said(entry(asked, way)))
  })
  it("named: one that Effect hands on", async () => {
    expect((await ofForks()).get("effect.ts")).toEqual(said(entry("e", "[…].is")))
  })
  it("named: one among the fields of an error, which the package declares", async () => {
    expect((await ofForks()).get("fields.ts")).toEqual(said(entry("o", "is")))
  })
  it("names nothing for a type of the package that has none", async () => {
    expect((await ofForks()).get("plain.ts")).toEqual(said())
  })
  it.each(Object.keys(REAL).map((name, i) => [name, `r${i}.ts`] as const))("names nothing for a type of the installed Effect: %s", async (_, file) => {
    expect((await ofReal()).get(file)).toEqual(said())
  })
  it.each(Object.entries(PUT_IN).map(([name, [, asked, way]], i) => [name, `q${i}.ts`, asked, way] as const))("named where the program puts it: %s", async (_, file, asked, way) => {
    expect((await ofReal()).get(file)).toEqual(said(entry(asked, way)))
  })
})
