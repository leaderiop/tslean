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
import { allAround, same } from "../lower/syntax-shape.ts"

/** The mentions of one name in one file. The declaration of a function or a variable of that name is none, but gives the name its entry. */
interface Mentions {
  /** Where each mention starts, those of an export statement left out. */
  readonly at: number[]
  /** The span of each call whose callee is the name. */
  readonly calls: string[]
  /** Whether an export statement names it. */
  exported: boolean
  /** Whether it is mentioned anywhere else: the function used as a value, or something else of the same name. */
  other: boolean
}

type View = Node & { readonly name?: Node; readonly expression?: Node }


function mentionsOf(file: SourceFile, repoRoot: string): ReadonlyMap<string, Mentions> {
  const found = new Map<string, Mentions>()
  const mention = (node: Node, parent: View): void => {
    if ((parent.kind === SyntaxKind.FunctionDeclaration || parent.kind === SyntaxKind.VariableDeclaration) && same(parent.name, node)) return void entry(node)
    const of = entry(node)
    if (parent.kind === SyntaxKind.ExportSpecifier || parent.kind === SyntaxKind.ExportAssignment) {
      of.exported = true
      return
    }
    of.at.push(node.getStart(file))
    if (parent.kind === SyntaxKind.CallExpression && same(parent.expression, node)) of.calls.push(spanKey(spanOf(parent, file, repoRoot)))
    else of.other = true
  }
  const entry = (node: Node): Mentions => {
    const text = (node as unknown as { readonly text: string }).text
    let of = found.get(text)
    if (of === undefined) found.set(text, (of = { at: [], calls: [], exported: false, other: false }))
    return of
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
    // Every form of export starts with the word.
    if (statement.kind === SyntaxKind.ImportDeclaration || /^export\b/.test(statement.getText(file))) found = true
  })
  return found
}

type Declared = { readonly name: string; readonly exported: boolean; readonly span: { readonly file: string; readonly start: number; readonly end: number } }

/** How code that is no part of the program reaches a declaration by its name, or `undefined` when none does: another module imports it
 * (its statement exports it, an export statement of its file names it, or its file is a script, whose names every other script sees),
 * or a declaration of its file that the program lost uses it. `kept` are the declarations of the program in that file. */
export function reachedInSource(files: ReadonlyMap<string, SourceFile>, repoRoot: string): (decl: Declared, kept: readonly Declared[]) => string | undefined {
  const names = new Map<SourceFile, ReadonlyMap<string, Mentions> | "script">()
  // Whoever asks about each declaration of a module gives the same list each time.
  const around = new WeakMap<readonly Declared[], ReturnType<typeof allAround>>()
  return (decl, kept) => {
    const file = files.get(decl.span.file)
    if (decl.exported || file === undefined) return "another module can import it"
    let known = names.get(file)
    if (known === undefined) names.set(file, (known = isModule(file) ? mentionsOf(file, repoRoot) : "script"))
    if (known === "script") return "every other script of the project can name it"
    const mentions = known.get(decl.name)
    if (mentions?.exported === true) return "another module can import it"
    let find = around.get(kept)
    if (find === undefined) around.set(kept, (find = allAround(kept.map(({ span }) => span))))
    const shown = (at: number): boolean => find({ start: at, end: at + 1 }).length > 0
    return mentions?.at.every(shown) === true ? undefined : "code of its module that is refused uses it"
  }
}

/** {@link CallersOf} over the project's files, by module path. Each file is walked at most once, and only when it is asked about. */
export function callersInSource(files: ReadonlyMap<string, SourceFile>, repoRoot: string): CallersOf {
  const mentions = new Map<SourceFile, ReadonlyMap<string, Mentions>>()
  return (fn: TsirFunction, calls: ReadonlySet<string>): Callers => {
    if (fn.exported) return "outside"
    const file = files.get(fn.span.file)
    if (file === undefined || !isModule(file)) return "hidden"
    let known = mentions.get(file)
    if (known === undefined) mentions.set(file, (known = mentionsOf(file, repoRoot)))
    const of = known.get(fn.name)
    // A class member and an instance of a generic have a name of the front end's, not the one the file calls them by.
    if (of === undefined) return "hidden"
    if (of.exported) return "outside"
    return !of.other && of.calls.every((call) => calls.has(call)) ? "shown" : "hidden"
  }
}

/** How code that is no part of the program comes by the class `name` of the module at `path`: `how` is `undefined` when the source shows no
 * way, `assigned` says that `this.v = v` in its constructor is an ordinary write, which a setter of `v` on the prototype gets, and the result is when the module has no such class (T-P6-466). `kept`: the declarations of the program in that module, those of the
 * members of the class among them (`C.make`). An instance that is handed out is a way too, which the program shows and not the source. */
export type ClassesOf = (path: string, name: string, kept: readonly Declared[]) => { readonly how: string | undefined; readonly assigned: boolean } | undefined

type ClassView = Node & { readonly name?: Node; readonly members: readonly Node[]; readonly heritageClauses?: readonly (Node & { readonly token: SyntaxKind; readonly types: readonly (Node & { readonly expression: Node })[] })[] }
const textOf = (node: Node | undefined): string | undefined => (node?.kind === SyntaxKind.Identifier ? (node as unknown as { readonly text: string }).text : undefined)
const extendedBy = (node: ClassView): string | undefined => textOf(node.heritageClauses?.find((clause) => clause.token === SyntaxKind.ExtendsKeyword)?.types[0]?.expression)

/** `this`, `super` or `new.target` is written in the node: in a static member each leads to the class, in another one to an instance. */
function saysThis(node: Node): boolean {
  const queue = [node]
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (at.kind === SyntaxKind.ThisKeyword || at.kind === SyntaxKind.SuperKeyword || at.kind === SyntaxKind.MetaProperty) return true
    at.forEachChild((child) => void queue.push(child))
  }
  return false
}

/** `alone`: the class is constructed or a member of it is read there, so its value goes nowhere. */
interface ClassMention {
  readonly at: number
  readonly alone: boolean
}
interface ClassesOfFile {
  readonly classes: ReadonlyMap<string, ClassView>
  /** The mentions of each, but as a type, as the name of a declaration or a member, in an export statement, and as what a class of the top
   * level extends. */
  readonly mentions: ReadonlyMap<string, readonly ClassMention[]>
}

function classesOfFile(file: SourceFile): ClassesOfFile {
  const classes = new Map<string, ClassView>()
  const mentions = new Map<string, ClassMention[]>()
  file.forEachChild((statement) => {
    const name = statement.kind === SyntaxKind.ClassDeclaration ? textOf((statement as ClassView).name) : undefined
    if (name === undefined) return
    classes.set(name, statement as ClassView)
    mentions.set(name, [])
  })
  const queue: Node[] = classes.size === 0 ? [] : [file]
  for (let parent = queue.pop(); parent !== undefined; parent = queue.pop()) {
    const over = parent as View
    parent.forEachChild((child) => {
      queue.push(child)
      const found = mentions.get(textOf(child) ?? "")
      if (found === undefined) return
      const member = over.kind === SyntaxKind.PropertyAccessExpression
      // A name that is declared, or that of a member. `{ C }` mentions the class.
      if (same(over.name, child) && over.kind !== SyntaxKind.ShorthandPropertyAssignment) return
      if (over.kind === SyntaxKind.TypeReference || over.kind === SyntaxKind.TypeQuery || over.kind === SyntaxKind.ExportSpecifier || over.kind === SyntaxKind.ExportAssignment) return
      if (over.kind === SyntaxKind.ExpressionWithTypeArguments && over.parent?.parent?.parent?.kind === SyntaxKind.SourceFile) return
      found.push({ at: child.getStart(file), alone: (member || over.kind === SyntaxKind.NewExpression) && same(over.expression, child) })
    })
  }
  return { classes, mentions }
}

/** {@link ClassesOf} over the project's files, by module path. `fieldsDefined`: the build defines class fields, whatever the prototype has. */
export function classesInSource(files: ReadonlyMap<string, SourceFile>, repoRoot: string, fieldsDefined: boolean): ClassesOf {
  const byName = reachedInSource(files, repoRoot)
  const known = new Map<SourceFile, ClassesOfFile>()
  const reached = (file: SourceFile, { classes, mentions }: ClassesOfFile, name: string, kept: readonly Declared[]): string | undefined => {
    const declared = classes.get(name)!
    const members = kept.filter((decl) => decl.name.startsWith(`${name}.`))
    // Asked with every mention shown: by an export, or by the other scripts.
    const span = spanOf(declared, file, repoRoot)
    const exported = /^export\b/.test(declared.getText(file)) || members.some((decl) => decl.exported)
    const how = byName({ name, exported, span }, [{ name, exported, span: { ...span, start: 0, end: file.end } }])
    if (how !== undefined) return how
    // A constructor that no source writes has the span of its class, and shows nothing in it.
    const spans = kept.map((decl) => decl.span).filter(({ start, end }) => ![...classes.values()].some((of) => of.getStart(file) === start && of.end === end))
    const shown = (at: number): boolean => spans.some(({ start, end }) => start <= at && at < end)
    for (const mention of mentions.get(name)!) {
      if (!shown(mention.at)) return "code of its module that is refused uses it"
      if (!mention.alone) return "code of its module uses it as a value"
    }
    const built = members.some((decl) => decl.name === `${name}.constructor`)
    for (const member of declared.members) {
      // The construction runs the fields; a class with a static one has no construction in the program.
      const inProgram = member.kind === SyntaxKind.PropertyDeclaration ? built : shown(member.getStart(file))
      if (!inProgram && saysThis(member)) return `a member of \`${name}\` that is refused has it as \`this\``
    }
    return undefined
  }
  return (path, name, kept) => {
    const file = files.get(path)
    if (file === undefined) return undefined
    let of = known.get(file)
    if (of === undefined) known.set(file, (of = classesOfFile(file)))
    const { classes } = of
    if (!classes.has(name)) return undefined
    const assigned = !fieldsDefined
    // The prototype of a class is the one it extends: whoever has the one has the other.
    const asked = new Set([name])
    for (const next of asked) {
      const how = reached(file, of, next, kept)
      if (how !== undefined) return { how: next === name ? how : `\`${next}\` extends it, and ${how}`, assigned }
      for (const [other, node] of classes) if (extendedBy(node) === next) asked.add(other)
    }
    // What it inherits is in the classes it extends.
    const bases = new Set([name])
    for (const next of bases) {
      const base = extendedBy(classes.get(next)!)
      if (base === undefined) continue
      const how = classes.has(base) ? reached(file, of, base, kept) : "another module declares that"
      if (how !== undefined) return { how: `it extends \`${base}\`, and ${how}`, assigned }
      bases.add(base)
    }
    return { how: undefined, assigned }
  }
}
