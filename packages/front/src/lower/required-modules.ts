import type { Node, SourceFile } from "../tsapi.ts"
import { SyntaxKind, bindingKind } from "../tsapi.ts"
import { stronglyConnected } from "@ts-lean/tsir"
import type { FileKind } from "./file-kind.ts"
import { children, hasModifier, textOf } from "./syntax-shape.ts"

/**
 * What a `require` gives of an ES module (T-P6-862, EL-COMP-007 §9). A CommonJS file gets each module that it imports by `require`, and there an ES
 * module is not what its text says in four cases:
 * - it, or a module that it loads, waits at its top: Node throws ERR_REQUIRE_ASYNC_MODULE;
 * - it loads the file that asks for it: Node throws ERR_REQUIRE_CYCLE_MODULE;
 * - it exports a value by the name `"module.exports"`: Node gives that value and nothing else. An `export *` of a CommonJS file exports the name too, in
 *   Node 23 and later, without a word of it in the text;
 * - it exports `__esModule` by itself, and not as a `const` that is `true`: Node sets no mark then, and what the compiler writes for a default import and for `import * as`
 *   asks for the mark.
 */
export interface StaticImport {
  /** The file of the program that is asked for, by its path in small letters; without it the import leads out of the program. */
  readonly path?: string
  readonly name: string
  readonly at: Node
  /** `whole`: the default export, or the module as one value. */
  readonly takes: "nothing" | "names" | "whole"
  /** An `import x =` of a module, which is a `require` in an ES module as well. */
  readonly isRequire: boolean
}

export interface WrongRequire {
  readonly at: Node
  readonly by: "waits" | "cycle" | "module.exports" | "perhaps module.exports" | "__esModule"
  readonly name: string
  /** What is the matter with the module, where there is one place for it: of the program, or `file:line:column` in code that is not. */
  readonly other?: Node | string
  /** The `require` stands in code outside of the program, behind this import. */
  readonly isDeep?: boolean
}

/** What a `require` loads in code outside of the program, where that is an ES module. */
export interface RequiredOutside {
  /** The files of the program that it loads, by their paths in small letters. `isOfEs`: an ES module imports it; else it is asked for by `require`, and matters only where
   * it is an ES module itself. */
  readonly files: readonly { readonly path: string; readonly isOfEs: boolean }[]
  /** Not the import of the program is the `require`, but one in the code behind it. */
  readonly isDeep: boolean
  /** The first `await` in it that runs while it is loaded, as `file:line:column`. */
  readonly waitsAt?: string
  /** Where that code asks by `require` for an ES module that loads the asking file, as `file:line:column`. */
  readonly cycleAt?: string
}

export interface RequiringProgram {
  readonly files: ReadonlyMap<string, SourceFile>
  readonly kindOf: (file: SourceFile) => FileKind
  readonly importsOf: (path: string) => readonly StaticImport[]
  /** Every file that runs because this one does, whoever asks for it. */
  readonly loadsOf: (path: string) => readonly string[]
  /** The first `await` that runs while the file is loaded. */
  readonly waitsAt: (path: string) => Node | undefined
  readonly isOfNode: (name: string) => boolean
  readonly outside?: AskOutside | undefined
}
/** What is asked for by `require` behind the import of `name` in the file, outside of the program. `isRequired`: the import is one itself, or stands in an ES module that
 * is asked for so. */
export type AskOutside = (importer: string, name: string, how: "require" | "import", isRequired: boolean) => RequiredOutside

type View = Node & { readonly isTypeOnly?: boolean; readonly moduleSpecifier?: Node; readonly exportClause?: Node & { readonly elements?: readonly Node[]; readonly name?: Node }; readonly name?: Node; readonly declarationList?: Node; readonly initializer?: Node }

/** The first such import of each file that has one. */
export function wrongRequires(program: RequiringProgram): ReadonlyMap<string, WrongRequire> {
  const { files, kindOf, importsOf, loadsOf, waitsAt, isOfNode, outside } = program
  const kinds = new Map([...files].map(([path, file]) => [path, kindOf(file)] as const))
  const canBe = (path: string, kind: FileKind): boolean => kinds.get(path) === kind || kinds.get(path) === "unknown"
  const wrong = new Map<string, WrongRequire>()
  const asks = [...files.keys()].flatMap((from) =>
    importsOf(from).flatMap((asked) => {
      const isRequire = asked.isRequire || canBe(from, "commonjs")
      return asked.path === undefined ? (outside === undefined || isOfNode(asked.name) ? [] : [{ from, asked, isRequire }]) : isRequire && canBe(asked.path, "es") ? [{ from, asked, isRequire }] : []
    }),
  )
  if (asks.length === 0) return wrong
  const groups = new Map<string, number>()
  for (const [i, group] of [...stronglyConnected(files.keys(), loadsOf)].entries()) for (const path of group) groups.set(path, i)

  const waiting = (paths: readonly string[]): Node | string | undefined => {
    const behind = new Set(paths)
    // A set grows while it is walked. A CommonJS file between the two asks by `require` itself, and is judged by itself.
    for (const each of behind) {
      const at = waitsAt(each)
      if (at !== undefined) return at
      for (const { path: next, name, isRequire } of importsOf(each)) {
        if (isRequire) continue
        const code = next === undefined ? outside?.(files.get(each)!.fileName, name, "import", true) : undefined
        if (code?.waitsAt !== undefined) return code.waitsAt
        for (const file of next === undefined ? (code?.files ?? []) : [{ path: next }]) if (canBe(file.path, "es")) behind.add(file.path)
      }
    }
    return undefined
  }

  /** Where the module exports `name`, by its own text or by an `export *`; `isSure` is missing where the text of another file decides it. */
  const exported = (path: string, name: string, seen: Set<string> = new Set()): { readonly at: Node; readonly isSure: boolean } | undefined => {
    if (seen.has(path)) return undefined
    seen.add(path)
    const statements = children(files.get(path)!) as readonly View[]
    for (const statement of statements) {
      const at = exportsByName(statement, name)
      if (at !== undefined) return { at, isSure: true }
    }
    for (const { kind, isTypeOnly, moduleSpecifier, exportClause } of statements) {
      if (kind !== SyntaxKind.ExportDeclaration || isTypeOnly === true || exportClause !== undefined || moduleSpecifier === undefined) continue
      const next = importsOf(path).find(({ at }) => at === moduleSpecifier)
      if (next?.path !== undefined && !canBe(next.path, "commonjs")) {
        const found = exported(next.path, name, seen)
        if (found !== undefined) return found
      } else if (!isOfNode(textOf(moduleSpecifier) ?? "")) return { at: moduleSpecifier, isSure: false }
    }
    return undefined
  }

  for (const { from, asked, isRequire } of asks) {
    const { at, name, takes, path } = asked
    if (wrong.has(from)) continue
    const behind: RequiredOutside = path !== undefined ? { files: [{ path, isOfEs: false }], isDeep: false } : outside!(files.get(from)!.fileName, name, isRequire ? "require" : "import", isRequire)
    const isDeep = behind.isDeep ? { isDeep: true } : {}
    const waits = behind.waitsAt ?? waiting(behind.files.map((file) => file.path).filter((each) => canBe(each, "es")))
    if (waits !== undefined) wrong.set(from, { at, by: "waits", name, other: waits, ...isDeep })
    else if (behind.cycleAt !== undefined) wrong.set(from, { at, by: "cycle", name, other: behind.cycleAt, isDeep: true })
    else if (behind.files.some((file) => groups.get(from) === groups.get(file.path) && (file.isOfEs || canBe(file.path, "es")))) wrong.set(from, { at, by: "cycle", name, ...isDeep })
    if (path === undefined || wrong.has(from) || takes === "nothing") continue
    const given = exported(path, MODULE_EXPORTS)
    if (given !== undefined) wrong.set(from, { at, by: given.isSure ? MODULE_EXPORTS : "perhaps module.exports", name, other: given.at })
    const mark = takes === "whole" ? exported(path, MARK) : undefined
    if (given === undefined && mark !== undefined && !isAlwaysTrue(mark.at.parent as View)) wrong.set(from, { at, by: MARK, name, other: mark.at })
  }
  return wrong
}
const isAlwaysTrue = ({ initializer, parent }: View): boolean => initializer?.kind === SyntaxKind.TrueKeyword && bindingKind(parent) === "const"
const MODULE_EXPORTS = "module.exports"
const MARK = "__esModule"

function exportsByName(statement: View, name: string): Node | undefined {
  if (statement.kind === SyntaxKind.ExportDeclaration) {
    if (statement.isTypeOnly === true || statement.exportClause === undefined) return undefined
    return [...(statement.exportClause.elements ?? [statement.exportClause])].find((element) => (element as View).isTypeOnly !== true && textOf((element as View).name) === name)
  }
  if (!hasModifier(statement, SyntaxKind.ExportKeyword) || hasModifier(statement, SyntaxKind.DefaultKeyword) || hasModifier(statement, SyntaxKind.DeclareKeyword)) return undefined
  return statement.declarationList === undefined ? (textOf(statement.name) === name ? statement.name : undefined) : bound(statement.declarationList, name)
}

/** Where a declaration, with the patterns in it, binds `name`. */
function bound(node: Node, name: string): Node | undefined {
  for (const child of children(node)) {
    const own = (child as View).name
    if (child.kind !== SyntaxKind.VariableDeclaration && child.kind !== SyntaxKind.BindingElement) continue
    if (own?.kind === SyntaxKind.Identifier) {
      if (textOf(own) === name) return own
    } else if (own !== undefined) {
      const found = bound(own, name)
      if (found !== undefined) return found
    }
  }
  return undefined
}
