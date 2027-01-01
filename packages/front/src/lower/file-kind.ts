// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { isErased, isRunAsWritten } from "../node-syntax.ts"
import { SyntaxKind, type Node, type SourceFile } from "../tsapi.ts"
import { hasModifier, isModule } from "./syntax-shape.ts"

// ModuleKind.Preserve
const PRESERVE = 200

/** How a file runs: as an ES module, or as a CommonJS module, whose exports are the members of an ordinary object. `unknown`: it can be either, or is both. */
export type FileKind = "es" | "commonjs" | "unknown"

/** The kind of a file by the option `module`, the ending of the file, the `type` of the nearest `package.json` (EL-COMP-005 §2.1), and under `Preserve`
 * by its syntax: then the compiler writes each import and export as it stands there. */
export function fileKinds(module: number | undefined): (file: SourceFile) => FileKind {
  const types = new Map<string, FileKind>()
  const typeOf = (folder: string): FileKind => {
    const known = types.get(folder)
    if (known !== undefined) return known
    const path = join(folder, "package.json")
    const above = dirname(folder)
    const kind = existsSync(path) ? typeIn(path) : above === folder ? "commonjs" : typeOf(above)
    types.set(folder, kind)
    return kind
  }
  return (file) => {
    const path = file.fileName
    if (module === PRESERVE) {
      const { es, commonJs } = syntaxWritten(file, "es", true)
      if (es || commonJs) return es && commonJs ? "unknown" : es ? "es" : "commonjs"
    }
    if (/\.m[jt]s$/i.test(path)) return "es"
    if (/\.c[jt]s$/i.test(path)) return "commonjs"
    // `Node16` to `NodeNext`.
    if (module !== undefined && module >= 100 && module < 200) return typeOf(dirname(path))
    // `None` to `System` write a member of an object for an export. The rest, and no option at all, keep `export`.
    if (module !== undefined && module < 5) return "commonjs"
    // JavaScript that exports nothing the way of an ES module can do it by hand, and then a bundler and Node run it as CommonJS.
    return /\.jsx?$/i.test(path) && !isModule(file) ? "commonjs" : "es"
  }
}

function typeIn(path: string): FileKind {
  try {
    const manifest = JSON.parse(readFileSync(path, "utf8")) as { readonly type?: unknown } | null
    return manifest?.type === "module" ? "es" : "commonjs"
  } catch {
    return "unknown"
  }
}

/** The format in which the compiler writes the JavaScript of a file, by the option `module` and the ending of the file. `undefined` with `Node16` to
 * `NodeNext`: then it writes what Node asks for, and with no other option is Node alone meant. */
export function formatWritten(module: number | undefined, file: string): "es" | "commonjs" | undefined {
  if (module !== undefined && module >= 100 && module < PRESERVE) return undefined
  if (/\.m[jt]s$/.test(file)) return "es"
  if (/\.c[jt]s$/.test(file)) return module === PRESERVE ? "es" : "commonjs"
  return module !== undefined && module < 5 ? "commonjs" : "es"
}

/** Files that Node does not load as the compiler writes them: for the same reason, and with the same way out. */
export interface UnloadedFiles {
  readonly files: ReadonlyArray<string>
  /** What stands in each. */
  readonly has: string
  /** How Node reads the file. */
  readonly reads: string
  readonly wayOut: string
  /** JavaScript that the compiler writes in the other format: then what it writes is loaded. */
  readonly isCompiled?: true
}

type Statement = Node & { readonly isExportEquals?: boolean; readonly moduleReference?: Node; readonly isTypeOnly?: boolean; readonly importClause?: Node }
const MODULE_SYNTAX: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportDeclaration, SyntaxKind.ExportDeclaration, SyntaxKind.ExportAssignment])

/** What stands in the JavaScript of a file: `import` or `export`, and what only a CommonJS file has (`require`, `exports`). */
function syntaxWritten(file: SourceFile, format: "es" | "commonjs", isPreserved: boolean): { readonly es: boolean; readonly commonJs: boolean } {
  // JavaScript that is CommonJS by hand is left as it is; any other file without import and export has neither.
  if (file.externalModuleIndicator === undefined || (/\.[cm]?jsx?$/.test(file.fileName) && !isModule(file))) return { es: false, commonJs: false }
  const statements = (file.statements as readonly Statement[]).filter((statement) => !isErased(statement) && !(statement.kind === SyntaxKind.ImportDeclaration && statement.importClause !== undefined && isErased(statement.importClause)))
  // Each flag is asked of its own kind: the API reads another one of a node under the same name.
  const isCommonJs = (statement: Statement): boolean =>
    statement.kind === SyntaxKind.ExportAssignment ? statement.isExportEquals === true
    : statement.kind === SyntaxKind.ImportEqualsDeclaration && statement.moduleReference!.kind === SyntaxKind.ExternalModuleReference && statement.isTypeOnly !== true
  // An import by `require` and `import.meta` stay as they are in the other format too.
  if (!isPreserved) return { es: format === "es" || hasImportMeta(file), commonJs: format === "commonjs" || statements.some(isCommonJs) }
  // `preserve` writes each import and export as it stands there, and nothing for one of types.
  return {
    es: statements.some((statement) => (MODULE_SYNTAX.has(statement.kind) && !isCommonJs(statement)) || hasModifier(statement, SyntaxKind.ExportKeyword)) || hasImportMeta(file),
    commonJs: statements.some(isCommonJs),
  }
}
function hasImportMeta(file: SourceFile): boolean {
  const queue: Node[] = [file]
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (node.kind === SyntaxKind.MetaProperty && node.getText(file).startsWith("import")) return true
    node.forEachChild((child) => void queue.push(child))
  }
  return false
}

/** Those of `files` that Node does not load, since the compiler writes them in one format and Node reads them in the other (T-P6-835). TypeScript reports
 * nothing of it under `moduleResolution: bundler`, and a bundler takes them. `npm init` writes `"type": "commonjs"`. */
export function unloadedFiles(files: ReadonlyArray<SourceFile>, module: number | undefined, shown: (path: string) => string): ReadonlyArray<UnloadedFiles> {
  const found = new Map<string, UnloadedFiles & { readonly files: string[] }>()
  const add = (file: string, has: string, reads: string, wayOut: string, isCompiled?: true): void => {
    const key = `${has}\0${reads}\0${isCompiled}`
    const same = found.get(key) ?? { files: [], has, reads, wayOut, ...(isCompiled === undefined ? {} : { isCompiled }) }
    found.set(key, same)
    same.files.push(shown(file))
  }
  const typeOf = packageTypes()
  for (const file of files) {
    const path = file.fileName
    const format = formatWritten(module, path)
    // JavaScript can also be given to Node as it stands (T-P6-860).
    const isOwn = format !== "es" && isRunAsWritten(file) && isModule(file) && saidOf(path, typeOf).type === "commonjs"
    if (format === undefined && !isOwn) continue
    const { es, commonJs } = isOwn ? { es: true, commonJs: false } : syntaxWritten(file, format!, module === PRESERVE)
    if (es && commonJs) add(path, "there is `require` or `module.exports` beside `import` or `export`", "Node takes only one of them in a file", "with `import` and `export` alone")
    else if (es || commonJs) {
      const { type, manifest } = saidOf(path, typeOf)
      if (type !== (es ? "commonjs" : "module")) continue
      const other = es ? "module" : "commonjs"
      add(
        path,
        es ? "there is `import` or `export` in it" : "the compiler writes `require` or `exports` for it",
        manifest === undefined ? `its ending says that it is ${es ? "CommonJS" : "an ES module"}` : `${shown(manifest)} says "type": "${type}"`,
        manifest === undefined ? `with the ending .${es ? "m" : "c"}${path.at(-2)}s` : `with "type": "${other}"`,
        isOwn || undefined,
      )
    }
  }
  return [...found.values()]
}

/** What Node is told of the kind of a file: by its ending, or by the nearest package.json. */
const saidOf = (path: string, typeOf: ReturnType<typeof packageTypes>): { readonly type: string | undefined; readonly manifest: string | undefined } =>
  /\.[cm][jt]s$/.test(path) ? { type: /\.m[jt]s$/.test(path) ? "module" : "commonjs", manifest: undefined } : typeOf(dirname(path))

/** Whether Node reads a file of JavaScript, as it stands, as an ES module; `undefined` for a file that it is never given so. One that imports or exports is asked
 * about as one also where something says that it is CommonJS: that is named by {@link unloadedFiles}. Where nothing is said, Node goes by the syntax, and a node is there
 * for what makes a module of the file; for one that is a module only by an option it is `true`. */
export function readAsWritten(): (file: SourceFile) => boolean | undefined {
  const typeOf = packageTypes()
  return (file) => {
    if (!isRunAsWritten(file)) return undefined
    const { type } = saidOf(file.fileName, typeOf)
    return type === "module" || isModule(file) || (type !== "commonjs" && typeof file.externalModuleIndicator === "object")
  }
}

/** The `type` of the nearest package.json, and its path; `undefined` where it says none, and Node goes by the syntax. */
function packageTypes(): (folder: string) => { readonly type: string | undefined; readonly manifest: string } {
  const known = new Map<string, { readonly type: string | undefined; readonly manifest: string }>()
  const of = (folder: string): { readonly type: string | undefined; readonly manifest: string } => {
    const manifest = join(folder, "package.json")
    const found = known.get(folder) ?? (existsSync(manifest) || dirname(folder) === folder ? { type: statedType(manifest), manifest } : of(dirname(folder)))
    known.set(folder, found)
    return found
  }
  return of
}
function statedType(manifest: string): string | undefined {
  try {
    const { type } = JSON.parse(readFileSync(manifest, "utf8")) as { readonly type?: unknown }
    return typeof type === "string" ? type : undefined
  } catch {
    return undefined
  }
}
