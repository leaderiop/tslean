import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** The layers of the translator (ADR-EL-026, T-P6-372): which module may import which, with no exception.
 *
 *  1. The graph of the VALUE imports has no cycle. An `import type` is erased and cannot close one.
 *  2. Every import, a type import too, goes to the layer of its file or to one its layer lists: a layer can become a package
 *     (T-P6-373), and a package needs the types of the ones it imports.
 *  3. Every source file is in exactly one layer, so a new file states where it belongs.
 *
 * Statements hold expressions and a lambda holds statements. That recursion goes through the scope (`scope.ts#Emitters`), which
 * `emitters.ts` fills. */

const SRC = path.resolve(import.meta.dirname, "../packages/translate/src")

interface Layer {
  /** File names, or directories that end in `/`, below `packages/translate/src`. */
  readonly files: readonly string[]
  /** The layers it may import, besides itself. */
  readonly below: readonly string[]
}

const LAYERS: Readonly<Record<string, Layer>> = {
  text: { files: ["elaboration.ts", "lean-tokens.ts", "leandoc.ts", "literal-size.ts", "names.ts", "print.ts", "refusal.ts", "regex-term.ts"], below: [] },
  types: {
    files: ["adapters/", "builders.ts", "codec.ts", "externals.ts", "facade.ts", "flat-elements.ts", "large-types.ts", "lean-names.ts", "library-args.ts", "program.ts", "scoped-names.ts", "shapes.ts", "type-decls.ts", "typeof-unions.ts", "types.ts", "unions.ts"],
    below: ["text"],
  },
  scope: {
    files: ["backward-mode.ts", "block-end.ts", "chain-link.ts", "emission.ts", "loops.ts", "open-functions.ts", "operations.ts", "place-text.ts", "scope.ts", "unknown-match.ts", "void-values.ts"],
    below: ["text", "types"],
  },
  conversions: { files: ["convert.ts", "effect-types.ts", "held-types.ts", "lean-key.ts", "same-calls.ts"], below: ["text", "types", "scope"] },
  expressions: { files: ["effect.ts", "expr.ts", "expr/", "external-operands.ts"], below: ["text", "types", "scope", "conversions"] },
  statements: { files: ["stmt.ts"], below: ["text", "types", "scope", "conversions", "expressions"] },
  // It evaluates a constant and asks the expressions what their emission checks; it emits nothing.
  run: { files: ["model-run.ts", "model-run/"], below: ["text", "types", "scope", "conversions", "expressions"] },
  module: {
    files: ["dead-functions.ts", "defects.ts", "emitters.ts", "funs.ts", "gave-up.ts", "index.ts", "monotone.ts", "oracle.ts", "sourcemap.ts", "translation.ts"],
    below: ["text", "types", "scope", "conversions", "expressions", "statements", "run"],
  },
}

interface Import {
  readonly from: string
  readonly to: string
  /** Erased by the compiler: it names types only. */
  readonly type: boolean
}

/** The source without its comments; the text of a string or template stays. */
const code = (source: string): string =>
  source.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_all, literal: string | undefined) => literal ?? " ")

/** The package itself: a module that imports it by this name gets `index.ts`, as by a relative path. */
const SELF = "@ts-lean/translate"

/** The imports of `source`, the text of the file `from`, that name a file of the translator: static, re-exported, for the effect alone,
 * dynamic, and in a type. */
function importsOf(from: string, source: string): Import[] {
  const text = code(source)
  const found: Import[] = []
  const add = (specifier: string, type: boolean): void => {
    if (specifier === SELF || specifier.startsWith(`${SELF}/`)) found.push({ from, to: "index.ts", type })
    else if (specifier.startsWith(".")) found.push({ from, to: path.posix.join(path.posix.dirname(from), specifier), type })
  }
  for (const [, clause, specifier] of text.matchAll(/^[ \t]*(?:import|export)\b([^;"'`()=]*?)\bfrom\s*["']([^"']+)["']/gm)) {
    const names = /^\s*\{([^}]*)\}\s*$/.exec(clause!)?.[1]?.split(",").map((name) => name.trim()).filter((name) => name !== "")
    add(specifier!, /^\s*type\b(?!\s*,|\s*$)/.test(clause!) || (names !== undefined && names.every((name) => /^type\s/.test(name))))
  }
  for (const [, specifier] of text.matchAll(/^[ \t]*import\s*["']([^"']+)["']/gm)) add(specifier!, false)
  for (const [, specifier] of text.matchAll(/\bimport\s*\(\s*["'`]([^"'`]+)["'`]/g)) add(specifier!, false)
  return found
}

const layersOf = (file: string): string[] =>
  Object.entries(LAYERS).filter(([, layer]) => layer.files.some((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry))).map(([name]) => name)

/** The imports that go against the layers. */
const wrongWay = (imports: readonly Import[]): string[] =>
  imports.flatMap(({ from, to }) => {
    const [own] = layersOf(from)
    const [other] = layersOf(to)
    if (own === undefined || other === undefined) return [`${from} -> ${to}: no layer`]
    return own === other || LAYERS[own]!.below.includes(other) ? [] : [`${from} (${own}) -> ${to} (${other})`]
  })

/** The cycles of the value imports, each as the files that reach one another. */
function cycles(imports: readonly Import[]): string[][] {
  const next = new Map<string, string[]>()
  for (const { from, to, type } of imports) if (!type) next.set(from, [...(next.get(from) ?? []), to])
  const reach = (start: string): Set<string> => {
    const seen = new Set<string>()
    const open = [start]
    while (open.length > 0) {
      for (const to of next.get(open.pop()!) ?? []) if (!seen.has(to)) seen.add(to), open.push(to)
    }
    return seen
  }
  const reached = new Map([...next.keys()].map((file) => [file, reach(file)]))
  const found: string[][] = []
  for (const [file, to] of reached) {
    if (!to.has(file) || found.some((cycle) => cycle.includes(file))) continue
    found.push([...to].filter((other) => reached.get(other)?.has(file)).sort())
  }
  return found
}

const FILES = readdirSync(SRC, { recursive: true, encoding: "utf8" }).map((file) => file.split(path.sep).join("/")).filter((file) => /\.[cm]?[jt]sx?$/.test(file)).sort()
const IMPORTS = FILES.flatMap((file) => importsOf(file, readFileSync(path.join(SRC, file), "utf8")))
const planted = (from: string, source: string): Import[] => [...IMPORTS, ...importsOf(from, source)]

describe("the layers of the translator (ADR-EL-026)", () => {
  it("every file is in exactly one layer, and every entry of a layer names a file", () => {
    expect(FILES.filter((file) => layersOf(file).length !== 1)).toEqual([])
    for (const { files } of Object.values(LAYERS)) {
      for (const entry of files) expect(FILES.some((file) => file === entry || (entry.endsWith("/") && file.startsWith(entry))), entry).toBe(true)
    }
  })

  it("the layers have an order: each imports only layers above it in the table", () => {
    const names = Object.keys(LAYERS)
    for (const [i, name] of names.entries()) expect(LAYERS[name]!.below.filter((other) => !names.slice(0, i).includes(other)), name).toEqual([])
  })

  it("every import of a file of the translator is read and names a file", () => {
    expect(IMPORTS.filter(({ to }) => !FILES.includes(to))).toEqual([])
    // Each specifier in the text is one import read: none is written in a form `importsOf` does not know.
    for (const file of FILES) {
      const text = code(readFileSync(path.join(SRC, file), "utf8"))
      expect(IMPORTS.filter(({ from }) => from === file).length, file).toBe([...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'`](?:\.{1,2}\/|@ts-lean\/translate["'`/])/g)].length)
    }
  })

  it("no cycle of value imports", () => {
    expect(cycles(IMPORTS)).toEqual([])
  })

  it("no import against the layers, a type import included", () => {
    expect(wrongWay(IMPORTS)).toEqual([])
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
  ])("a planted import of %s against the layers is found: %s", (from, source, layer) => {
    expect(wrongWay(planted(from, source))).toEqual([expect.stringMatching(new RegExp(`^${from} .*\\(${layer}\\)$`))])
  })

  it("a planted cycle is found, inside one layer too; one that a type import closes is none", () => {
    expect(cycles(planted("types.ts", 'import { codecView } from "./codec.ts"')).flat()).toEqual(expect.arrayContaining(["codec.ts", "types.ts"]))
    expect(cycles(planted("types.ts", 'export { codecView } from "./codec.ts"'))).not.toEqual([])
    expect(cycles(planted("types.ts", 'import { type CodecView, codecView } from "./codec.ts"'))).not.toEqual([])
    expect(cycles(planted("types.ts", 'import type { CodecView } from "./codec.ts"\nimport { type CodecView } from "./codec.ts"\n// import { codecView } from "./codec.ts"'))).toEqual([])
  })
})
