import path from "node:path"
import { describe, expect, it } from "vitest"
import { UNREADABLE, cycles, importsOf, layersOf, sourcesOf, wrongWay, type Import, type Layers } from "./support/import-layers.ts"

/** The layers of the front end (ADR-EL-025, T-P6-371): which module may import which, with no exception.
 *
 *  1. The graph of the VALUE imports has no cycle. An `import type` is erased and cannot close one.
 *  2. Every import, a type import too, goes to the layer of its file or to one its layer lists: a layer can become a package
 *     (T-P6-373), and a package needs the types of the ones it imports.
 *  3. Every source file is in exactly one layer, so a new file states where it belongs.
 *
 * A type holds types, an expression holds expressions, and a lambda holds statements. These recursions go through the contexts
 * (`types/context.ts#TypeMapper`, `lower/context.ts#Lowerers`), which `types/mapper.ts` and `lower/lowerers.ts` fill. */

const SELF = "@ts-lean/front"

const LAYERS: Layers = {
  // Of a TSIR value, type or name alone.
  values: { files: ["lower/node-global-members.ts", "lower/node-globals.ts", "ownership/identity.ts", "ownership/realm.ts", "prototype-keys.ts", "tsir-completion.ts", "tsir-scope.ts", "types/record-shape.ts", "unknown-holders.ts", "value-sources.ts"], below: [] },
  source: {
    files: ["adapters/node-resolve.ts", "builtin-at.ts", "comments.ts", "compiler-options.ts", "compiler-runs.ts", "declaration-text.ts", "declared-twice.ts", "diagnostics.ts", "documented-contracts.ts", "export-names.ts", "form-names.ts", "imported-files.ts", "literal-text.ts", "lower/failing-load.ts", "lower/file-kind.ts", "lower/function-through-a-key.ts", "lower/loads-the-project.ts", "lower/package-types.ts", "lower/packages-alone.ts", "lower/project-code.ts", "lower/required-modules.ts", "lower/shown-value.ts", "lower/syntax-shape.ts", "lower/text-harmless.ts", "lower/typeof-test.ts", "lower/visible-calls.ts", "lower/written-names.ts", "nesting.ts", "node-file.ts", "node-parser.d.ts", "node-reads-child.ts", "node-reads.ts", "node-syntax.ts", "origin.ts", "predicate-proof.ts", "project-references.ts", "project.ts", "registry/", "script-files.ts", "span.ts", "tsapi.ts", "tsapi/", "types/declared-values.ts", "types/plain-types.ts", "unlinked-names.ts"],
    below: [],
  },
  types: {
    files: [
      "adapters/effect-copies.ts", "adapters/effect-release.ts", "adapters/effect-schema.ts", "adapters/effect-syntax.ts", "adapters/effect-types.ts", "literal-range.ts", "mono.ts", "predicate-uses.ts", "type-predicates.ts", "types.ts",
      ...["alias-target", "brand", "class-shape", "classes", "codes", "collect", "context", "detached", "exact-text", "map-type", "mapped-once", "mapper", "member-order", "names", "naming", "other-modules", "structural", "substitution", "union-aliases"].map((name) => `types/${name}.ts`),
    ],
    below: ["values", "source"],
  },
  // They read the TSIR program, not the checker's types, so they stand beside the mapper.
  ownership: {
    files: ["callback-arguments.ts", "caught-overflow.ts", "effects.ts", "external-reads.ts", "foreign-reach.ts", "foreign-writes.ts", "function-sources.ts", "hidden-then.ts", "no-prototype.ts", "object-names.ts", "own-keys.ts", "lower/receiver-mutation.ts", ...["callers", "captures", "exact", "external", "integrate", "library-object", "local", "made-by-program", "params", "value-kind"].map((name) => `ownership/${name}.ts`), "throws.ts"],
    below: ["values", "source"],
  },
  scope: { files: ["lower/context.ts", "lower/expr/lowered.ts", "lower/lowered-statements.ts"], below: ["values", "source", "types"] },
  questions: {
    files: [
      "adapters/async.ts", "adapters/effect-brand.ts", "adapters/effect-match-place.ts", "adapters/json.ts", "lower/call-flows.ts", "lower/case-label.ts", "lower/claimed-results.ts", "lower/closure.ts", "lower/unknown-uses.ts",
      ...["absentable", "call-claims", "callback-place", "checker-types", "compound-assignment", "constant-value", "date-operand", "demanded-type", "eq", "from-entries", "landing", "lib-const", "lit", "member-sources", "member-symbols", "narrowing", "object-type", "open-record", "origins", "own-parameters", "present", "regex", "spread-merge", "syntax", "this", "to-string", "total-pure", "type-facts", "unknown-elements", "wider-record"].map((name) => `lower/expr/${name}.ts`),
    ],
    below: ["values", "source", "types", "ownership", "scope"],
  },
  expressions: {
    files: [
      "adapters/await.ts", "adapters/effect-match.ts", "adapters/effect.ts", "lower/default-params.ts", "lower/expr.ts", "lower/gen.ts", "lower/patterns.ts",
      ...["arguments", "array", "assume-cast", "binary", "call", "class-members", "cond", "ext-call", "field", "index-read", "lambda", "lib-call", "lower", "math-call", "object", "str-concat", "type-test", "unary", "union-key", "var", "yield-star"].map((name) => `lower/expr/${name}.ts`),
    ],
    below: ["values", "source", "types", "ownership", "scope", "questions"],
  },
  statements: { files: ["lower/stmt.ts"], below: ["values", "source", "types", "ownership", "scope", "questions", "expressions"] },
  module: {
    files: ["annotation-places.ts", "class-members.ts", "declared-types.ts", "extract.ts", "held-early.ts", "index.ts", "keyed-reads.ts", "lower/built-in-source.ts", "lower/built-in-unshown.ts", "lower/built-in-writes.ts", "lower/changed-built-in.ts", "lower/exports-object.ts", "lower/load-order.ts", "lower/lowerers.ts", "lower/module-init.ts", "lower/module.ts", "lower/node-exports.ts", "lower/node-lacks.ts", "lower/node-modules.ts", "lower/text-makers.ts", "lower/unread-code.ts", "lower/visited-set.ts", "silenced-errors.ts", "specs.ts", "trust.ts", "write-fs.d.ts", "write.ts"],
    below: ["values", "source", "types", "ownership", "scope", "questions", "expressions", "statements"],
  },
}

const SOURCES = sourcesOf(path.resolve(import.meta.dirname, "../packages/front/src"))
const FILES = Object.keys(SOURCES)
/** The registry loads the areas that it finds beside itself: files of its own layer. */
const AREAS: Import = { from: "registry/index.ts", to: `${UNREADABLE}import(pathToFileURL(file).href)`, type: false }
const READ = importsOf(SOURCES, SELF)
const IMPORTS = READ.filter(({ from, to }) => from !== AREAS.from || to !== AREAS.to)
const planted = (from: string, source: string): Import[] => [...IMPORTS, ...importsOf({ [from]: source }, SELF)]

describe("the layers of the front end (ADR-EL-025)", () => {
  it("every file is in exactly one layer, and every entry of a layer names a file", () => {
    expect(FILES.filter((file) => layersOf(LAYERS, file).length !== 1)).toEqual([])
    for (const { files } of Object.values(LAYERS)) {
      for (const entry of files) expect(FILES.some((file) => file === entry || (entry.endsWith("/") && file.startsWith(entry))), entry).toBe(true)
    }
  })

  it("the layers have an order: each imports only layers above it in the table", () => {
    const names = Object.keys(LAYERS)
    for (const [i, name] of names.entries()) expect(LAYERS[name]!.below.filter((other) => !names.slice(0, i).includes(other)), name).toEqual([])
  })

  it("every import names a file of the front end, but for the one of the registry's areas", () => {
    expect(IMPORTS.length).toBeGreaterThan(500)
    expect(READ.filter((one) => !IMPORTS.includes(one))).toEqual([AREAS])
    expect(IMPORTS.filter(({ to }) => !FILES.includes(to))).toEqual([])
  })

  it("one file makes a closure, and it asks what the closure captures (TSL-E302, T-P6-742)", () => {
    // A type that names the node says `readonly k:`.
    const makes = (source: string): boolean => /(?<!readonly )\bk: "lambda"/.test(source)
    expect(FILES.filter((file) => makes(SOURCES[file]!))).toEqual(["lower/closure.ts"])
    expect(makes('const made = { k: "lambda", params }')).toBe(true)
  })

  it("no cycle of value imports", () => {
    expect(cycles(IMPORTS)).toEqual([])
  })

  it("no import against the layers, a type import included", () => {
    expect(wrongWay(LAYERS, IMPORTS)).toEqual([])
  })

  it.each([
    ["types/naming.ts", 'import { isAsyncFunction } from "../adapters/async.ts"', "questions"],
    ["types/context.ts", 'import type { LowerContext } from "../lower/context.ts"', "scope"],
    ["types/map-type.ts", 'import { lowerEffectCall } from "../adapters/effect.ts"', "expressions"],
    ["ownership/exact.ts", 'import { mapType } from "../types.ts"', "types"],
    ["lower/expr/landing.ts", 'export * from "./call.ts"', "expressions"],
    ["lower/expr/lambda.ts", 'import { lowerFunctionBody } from "../stmt.ts"', "statements"],
    ["tsapi.ts", 'const late = await import("./types.ts")', "types"],
    ["lower/context.ts", 'type L = import("./expr/lower.ts").Lowered', "expressions"],
    ["lower/stmt.ts", 'import "./module.ts"', "module"],
    ["span.ts", 'import { extractTypeValid } from "@ts-lean/front"', "module"],
  ])("a planted import of %s against the layers is found: %s", (from, source, layer) => {
    expect(wrongWay(LAYERS, planted(from, source))).toEqual([expect.stringMatching(new RegExp(`^${from} .*\\(${layer}\\)$`))])
  })

  it("a planted cycle is found, inside one layer too; one that a type import closes is none", () => {
    expect(cycles(planted("types/names.ts", 'import { mapType } from "./context.ts"')).flat()).toEqual(expect.arrayContaining(["types/context.ts", "types/names.ts"]))
    expect(cycles(planted("types/names.ts", 'export { type CheckerType, mapType } from "./context.ts"'))).not.toEqual([])
    expect(cycles(planted("types/names.ts", 'import { type CheckerType } from "./context.ts"')), "it loads the module").not.toEqual([])
    expect(cycles(planted("types/names.ts", 'import type { CheckerType } from "./context.ts"\nexport type { CheckerType as C } from "./context.ts"\n// import { mapType } from "./context.ts"'))).toEqual([])
  })
})

/** The reader is one for both layer tests, and what it does not see no test finds. */
describe("the imports a source holds", () => {
  const read = (source: string): string[] => importsOf({ "a/b.ts": source }, SELF).map(({ to, type }) => `${type ? "type " : ""}${to}`)

  it.each([
    ['import { x } from "./c.ts"', ["a/c.ts"]],
    ['import x, { type T } from "../c.ts"', ["c.ts"]],
    ['import * as x from "./c.ts"', ["a/c.ts"]],
    ['import x = require("./c.ts")', ["a/c.ts"]],
    ['import "./c.ts"', ["a/c.ts"]],
    ['import {} from "./c.ts"', ["a/c.ts"]],
    ['export * from "./c.ts"; export { x } from "./d.ts"', ["a/c.ts", "a/d.ts"]],
    ['const x = 1; import /* why */ {\n  y,\n} /* " */ from /* "./no.ts" */ "./c.ts"', ["a/c.ts"]],
    ['const x = await import(/* a comment */ "./c.ts")', ["a/c.ts"]],
    ["const x = import(\n  // a comment\n  `./c.ts`, { with: {} })", ["a/c.ts"]],
    ['const f = () => { const t = `${import("./c.ts")}` }', ["a/c.ts"]],
    ['import type { T } from "./c.ts"; export type { V } from "./e.ts"', ["type a/c.ts", "type a/e.ts"]],
    ['import { type T, type U } from "./c.ts"; export { type V } from "./d.ts"', ["a/c.ts", "a/d.ts"]],
    ['type T = import(/* a comment */ "./c.ts").T; type U = typeof import("./d.ts")', ["type a/c.ts", "type a/d.ts"]],
    ['import { x } from "@ts-lean/front"; import { y } from "@ts-lean/tsir"', ["index.ts"]],
    ['// import "./c.ts"\nconst x = "import \'./c.ts\'"; const y = `import("./c.ts")`', []],
  ])("%s", (source, expected) => {
    expect(read(source)).toEqual(expected)
  })

  it("a dynamic import of no literal is read, and allowed nowhere", () => {
    const source = 'const x = import("./" + name)'
    expect(read(source)).toEqual([`${UNREADABLE}import("./" + name)`])
    expect(wrongWay(LAYERS, planted("index.ts", source))).toEqual([`index.ts -> ${UNREADABLE}import("./" + name): no layer`])
  })
})
