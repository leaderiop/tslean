import path from "node:path"
import { describe, expect, it } from "vitest"
import { cycles, importsOf, layersOf, sourcesOf, wrongWay, type Import, type Layers } from "./support/import-layers.ts"

/** The layers of the translator (ADR-EL-026, T-P6-372): which module may import which, with no exception.
 *
 *  1. The graph of the VALUE imports has no cycle. An `import type` is erased and cannot close one.
 *  2. Every import, a type import too, goes to the layer of its file or to one its layer lists: a layer can become a package
 *     (T-P6-373), and a package needs the types of the ones it imports.
 *  3. Every source file is in exactly one layer, so a new file states where it belongs.
 *
 * Statements hold expressions and a lambda holds statements. That recursion goes through the scope (`scope.ts#Emitters`), which
 * `emitters.ts` fills. */

const LAYERS: Layers = {
  text: { files: ["defect-log.ts", "defects.ts", "elaboration.ts", "lean-tokens.ts", "leandoc.ts", "literal-size.ts", "names.ts", "print.ts", "refusal.ts", "regex-term.ts"], below: [] },
  types: {
    files: ["adapters/", "builders.ts", "codec.ts", "externals.ts", "facade.ts", "flat-elements.ts", "large-types.ts", "lean-names.ts", "lean-parts.ts", "library-args.ts", "program.ts", "scoped-names.ts", "shapes.ts", "term-once.ts", "tuple-forms.ts", "type-decls.ts", "typeof-unions.ts", "types.ts", "unions.ts"],
    below: ["text"],
  },
  scope: {
    files: ["backward-mode.ts", "block-end.ts", "chain-link.ts", "emission.ts", "loops.ts", "only-nils.ts", "open-functions.ts", "operations.ts", "place-text.ts", "scope.ts", "unknown-match.ts", "void-values.ts"],
    below: ["text", "types"],
  },
  conversions: { files: ["convert.ts", "effect-types.ts", "held-types.ts", "lean-key.ts", "same-calls.ts"], below: ["text", "types", "scope"] },
  expressions: { files: ["effect.ts", "expr.ts", "expr/", "external-operands.ts"], below: ["text", "types", "scope", "conversions"] },
  statements: { files: ["stmt.ts"], below: ["text", "types", "scope", "conversions", "expressions"] },
  // It evaluates a constant and asks the expressions what their emission checks; it emits nothing.
  run: { files: ["model-run.ts", "model-run/"], below: ["text", "types", "scope", "conversions", "expressions"] },
  module: {
    files: ["dead-functions.ts", "emitters.ts", "funs.ts", "gave-up.ts", "index.ts", "monotone.ts", "oracle.ts", "sourcemap.ts", "translation.ts"],
    below: ["text", "types", "scope", "conversions", "expressions", "statements", "run"],
  },
}

/** The package itself: a module that imports it by this name gets `index.ts`, as by a relative path. */
const SELF = "@ts-lean/translate"

const SOURCES = sourcesOf(path.resolve(import.meta.dirname, "../packages/translate/src"))
const FILES = Object.keys(SOURCES)
const IMPORTS = importsOf(SOURCES, SELF)
const planted = (from: string, source: string): Import[] => [...IMPORTS, ...importsOf({ [from]: source }, SELF)]

describe("the layers of the translator (ADR-EL-026)", () => {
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

  it("every import names a file of the translator", () => {
    expect(IMPORTS.length).toBeGreaterThan(300)
    expect(IMPORTS.filter(({ to }) => !FILES.includes(to))).toEqual([])
  })

  it("no cycle of value imports", () => {
    expect(cycles(IMPORTS)).toEqual([])
  })

  it("no import against the layers, a type import included", () => {
    expect(wrongWay(LAYERS, IMPORTS)).toEqual([])
  })

  it.each([
    ["expr.ts", 'import { emitStmts } from "./stmt.ts"', "statements"],
    ["convert.ts", 'import { emitExpr as e } from "./expr.ts"', "expressions"],
    ["stmt.ts", "import {\n  runConstant,\n} from './model-run.ts'", "run"],
    ["model-run/statements.ts", 'export * from "../stmt.ts"', "statements"],
    ["types.ts", 'const late = await import("./convert.ts")', "conversions"],
    ["names.ts", 'import "./program.ts"', "types"],
    ["scope.ts", 'type E = import("./expr.ts").Emitted', "expressions"],
    ["effect.ts", 'import type { Run } from "./model-run/run.ts"', "run"],
    ["names.ts", 'import { translate } from "@ts-lean/translate"', "module"],
    ["names.ts", 'const late = import(/* a comment */ "./funs.ts")', "module"],
  ])("a planted import of %s against the layers is found: %s", (from, source, layer) => {
    expect(wrongWay(LAYERS, planted(from, source))).toEqual([expect.stringMatching(new RegExp(`^${from} .*\\(${layer}\\)$`))])
  })

  it("a planted cycle is found, inside one layer too; one that a type import closes is none", () => {
    expect(cycles(planted("types.ts", 'import { codecView } from "./codec.ts"')).flat()).toEqual(expect.arrayContaining(["codec.ts", "types.ts"]))
    expect(cycles(planted("types.ts", 'export { codecView } from "./codec.ts"'))).not.toEqual([])
    expect(cycles(planted("types.ts", 'import { type CodecView, codecView } from "./codec.ts"'))).not.toEqual([])
    expect(cycles(planted("types.ts", 'import { type CodecView } from "./codec.ts"')), "it loads the module").not.toEqual([])
    expect(cycles(planted("types.ts", 'import type { CodecView } from "./codec.ts"\nexport type { CodecView as C } from "./codec.ts"\n// import { codecView } from "./codec.ts"'))).toEqual([])
  })
})
