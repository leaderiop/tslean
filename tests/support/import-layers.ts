import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { SyntaxKind, type Node, type SourceFile } from "typescript/unstable/ast"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { API } from "typescript/unstable/sync"

/* The imports of a package, read from the syntax tree, and what the layer tests ask of them (ADR-EL-025, ADR-EL-026): the one reader of
 * `tests/import-layers.test.ts` and `tests/import-layers-translate.test.ts`. */

export interface Import {
  readonly from: string
  /** The file it names, below the source directory; the text of the import when no specifier can be read ({@link UNREADABLE}). */
  readonly to: string
  /** Erased by the compiler: an `import type`, an `export type` or an import in a type. `import { type T }` is none of them: under
   * `verbatimModuleSyntax`, and when Node strips the types, `import {} from` is left and loads the module. */
  readonly type: boolean
}

export interface Layer {
  /** File names, or directories that end in `/`, below the source directory. */
  readonly files: readonly string[]
  /** The layers it may import, besides itself. */
  readonly below: readonly string[]
}

export type Layers = Readonly<Record<string, Layer>>

/** A dynamic import of something else than a literal: where it goes is not known, so it is no import a layer allows. */
export const UNREADABLE = "not a literal: "

interface Specified extends Node {
  readonly moduleSpecifier?: Node
  readonly importClause?: Clause
  readonly isTypeOnly?: boolean
  readonly argument?: { readonly literal?: Node }
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  readonly moduleReference?: { readonly expression?: Node }
}

interface Clause {
  readonly phaseModifier?: SyntaxKind
}

/** The specifier an import form holds and whether it is of types only, or `undefined` for any other node. */
function specifierOf(node: Specified): { readonly at: Node | undefined; readonly type: boolean } | undefined {
  switch (node.kind) {
    case SyntaxKind.ImportDeclaration:
      return { at: node.moduleSpecifier, type: node.importClause?.phaseModifier === SyntaxKind.TypeKeyword }
    case SyntaxKind.ExportDeclaration:
      return node.moduleSpecifier === undefined ? undefined : { at: node.moduleSpecifier, type: node.isTypeOnly === true }
    case SyntaxKind.ImportType:
      return { at: node.argument?.literal, type: true }
    case SyntaxKind.ImportEqualsDeclaration:
      return node.moduleReference?.expression === undefined ? undefined : { at: node.moduleReference.expression, type: node.isTypeOnly === true }
    case SyntaxKind.CallExpression:
      return node.expression?.kind === SyntaxKind.ImportKeyword ? { at: node.arguments?.[0], type: false } : undefined
    default:
      return undefined
  }
}

/** The imports of `sources` (text by file name, below one source directory) that name a file of the package: relative ones, and those by the
 * name of the package itself, `self`, which gives its `index.ts`. */
export function importsOf(sources: Readonly<Record<string, string>>, self: string): Import[] {
  const root = "/import-layers"
  const names = Object.keys(sources)
  const config = { files: names, compilerOptions: { allowImportingTsExtensions: true, allowJs: true, noEmit: true, noLib: true, noResolve: true, types: [] } }
  const files = Object.fromEntries(names.map((name) => [`${root}/${name}`, sources[name]!]))
  const api = new API({ cwd: root, fs: createVirtualFileSystem({ [`${root}/tsconfig.json`]: JSON.stringify(config), ...files }) })
  try {
    const project = api.updateSnapshot({ openProjects: [`${root}/tsconfig.json`] }).getProject(`${root}/tsconfig.json`)
    return names.flatMap((name) => importsIn(name, project!.program.getSourceFile(`${root}/${name}`)!, self))
  } finally {
    api.close()
  }
}

function importsIn(from: string, file: SourceFile, self: string): Import[] {
  const found: Import[] = []
  const visit = (node: Node): void => {
    const specifier = specifierOf(node as Specified)
    if (specifier !== undefined) {
      const { at, type } = specifier
      const literal = at?.kind === SyntaxKind.StringLiteral || at?.kind === SyntaxKind.NoSubstitutionTemplateLiteral ? (at as Node & { readonly text: string }).text : undefined
      if (literal === undefined) found.push({ from, to: `${UNREADABLE}${node.getText(file)}`, type })
      else if (literal === self || literal.startsWith(`${self}/`)) found.push({ from, to: "index.ts", type })
      else if (literal.startsWith(".")) found.push({ from, to: path.posix.join(path.posix.dirname(from), literal), type })
    }
    node.forEachChild(visit)
  }
  visit(file)
  return found
}

/** The text of every source file below `directory`, by name. */
export const sourcesOf = (directory: string): Readonly<Record<string, string>> =>
  Object.fromEntries(
    readdirSync(directory, { recursive: true, encoding: "utf8" })
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => /\.[cm]?[jt]sx?$/.test(file))
      .sort()
      .map((file) => [file, readFileSync(path.join(directory, file), "utf8")]),
  )

export const layersOf = (layers: Layers, file: string): string[] =>
  Object.entries(layers).filter(([, layer]) => layer.files.some((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry))).map(([name]) => name)

/** The imports that go against the layers. */
export const wrongWay = (layers: Layers, imports: readonly Import[]): string[] =>
  imports.flatMap(({ from, to }) => {
    const [own] = layersOf(layers, from)
    const [other] = layersOf(layers, to)
    if (own === undefined || other === undefined) return [`${from} -> ${to}: no layer`]
    return own === other || layers[own]!.below.includes(other) ? [] : [`${from} (${own}) -> ${to} (${other})`]
  })

/** The cycles of the value imports, each as the files that reach one another. */
export function cycles(imports: readonly Import[]): string[][] {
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
