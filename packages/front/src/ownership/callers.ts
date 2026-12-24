/** Who can call a function of the program (D-30, T-P6-110): what R-External (`external.ts`) asks before it lets the
 * arguments of a parameter's calls stand for every function that can reach it.
 *
 * The TSIR alone cannot answer. A refused declaration has left the program, with the calls it held; and `exported` is the
 * `export` keyword on the declaration, so `export { f }` leaves it false. The module's syntax tree shows both: a function
 * the module does not export can be reached only through a mention of its name in its own file. */
import type { TsirFunction } from "@ts-lean/tsir"
import { spanOf } from "../span.ts"
import { SyntaxKind, type Node, type SourceFile } from "../tsapi.ts"
import { spanKey, type Callers, type CallersOf } from "./external.ts"

/** The mentions of one name in one file, declarations of a function or a variable of that name left out. */
interface Mentions {
  /** The span of each call whose callee is the name. */
  readonly calls: string[]
  /** Whether an export statement names it. */
  exported: boolean
  /** Whether it is mentioned anywhere else: the function used as a value, or something else of the same name. */
  other: boolean
}

type View = Node & { readonly name?: Node; readonly expression?: Node }

const same = (a: Node | undefined, b: Node): boolean => a !== undefined && a.kind === b.kind && a.pos === b.pos && a.end === b.end

function mentionsOf(file: SourceFile, repoRoot: string): ReadonlyMap<string, Mentions> {
  const found = new Map<string, Mentions>()
  const mention = (node: Node, parent: View): void => {
    const text = (node as unknown as { readonly text: string }).text
    let of = found.get(text)
    if (of === undefined) found.set(text, (of = { calls: [], exported: false, other: false }))
    if (parent.kind === SyntaxKind.CallExpression && same(parent.expression, node)) of.calls.push(spanKey(spanOf(parent, file, repoRoot)))
    else if (parent.kind === SyntaxKind.ExportSpecifier || parent.kind === SyntaxKind.ExportAssignment) of.exported = true
    else if ((parent.kind === SyntaxKind.FunctionDeclaration || parent.kind === SyntaxKind.VariableDeclaration) && same(parent.name, node)) return
    else of.other = true
  }
  const walk = (parent: Node): void => {
    parent.forEachChild((child) => {
      if (child.kind === SyntaxKind.Identifier) mention(child, parent)
      walk(child)
    })
  }
  walk(file)
  return found
}

/** Whether the file is a module of its own. A file with no import and no export is a script, whose functions every other
 * script of the project can call. */
function isModule(file: SourceFile): boolean {
  let found = false
  file.forEachChild((statement) => {
    const { kind } = statement
    if (kind === SyntaxKind.ImportDeclaration || kind === SyntaxKind.ExportDeclaration || kind === SyntaxKind.ExportAssignment || /^export\b/.test(statement.getText(file))) found = true
  })
  return found
}

/** {@link CallersOf} over the project's files, by module path. Each file is walked at most once, and only when it is asked about. */
export function callersInSource(files: ReadonlyMap<string, SourceFile>, repoRoot: string): CallersOf {
  const mentions = new Map<SourceFile, ReadonlyMap<string, Mentions>>()
  return (fn: TsirFunction, calls: ReadonlySet<string>): Callers => {
    if (fn.exported) return "outside"
    const file = files.get(fn.span.file)
    // A class member and an instance of a generic have a name of the front end's, not the one the file calls them by.
    if (file === undefined || fn.instanceOf !== undefined || fn.name.includes(".") || !isModule(file)) return "hidden"
    let known = mentions.get(file)
    if (known === undefined) mentions.set(file, (known = mentionsOf(file, repoRoot)))
    const of = known.get(fn.name)
    if (of === undefined) return "shown"
    if (of.exported) return "outside"
    return !of.other && of.calls.every((call) => calls.has(call)) ? "shown" : "hidden"
  }
}
