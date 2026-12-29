import { dirname, resolve } from "node:path"
import { pushAll } from "@ts-lean/tsir"
import { builtinRefOfOrigin } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../origin.ts"
import { bindingKind, CheckerPanicError, certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, TypeRef } from "../tsapi.ts"
import { fileKinds } from "./file-kind.ts"
import type { FileKind } from "./file-kind.ts"
import type { LoadedUnit } from "./load-order.ts"
import { filesNamed, hasSameThis, isOfFile, isType } from "./load-order.ts"
import { children, hasModifier, isAssignmentTarget, isCalled, isDeclaredName, isFunctionLike, isModule, isWrapper, outermost, same, strip, textOf } from "./syntax-shape.ts"

/**
 * The exports of a CommonJS file are the members of an ordinary object, and code that has the object can write them (T-P6-609, EL-COMP-005
 * §2.1): `export const x = 5` is `exports.x = 5`, and whoever imports `x` reads that member each time.
 *
 * So each expression that gives such an object is followed from place to place: `exports`, `module.exports` and `this` in the file itself,
 * `import * as r`, `import r = require`, a call of `require` and a dynamic import in another one; then through variables, the parameters of functions of
 * the program, and whatever the checker says has the type of a module. A write at the end of such a way is WRITTEN: nobody can say what an
 * importer reads. Where the object goes to a place that is not followed, it is GIVEN: the claims say what is assumed. The uses that do
 * neither are listed one by one, so one that nobody thought of gives the object away.
 *
 * A type is no answer here, for a cast can make any of it: which code runs is asked of the file that holds the function, and whether the program
 * puts another one in its place is asked when all writes are known (`settle`).
 *
 * In an ES module an export is no member of an object that code can write, and nothing is asked.
 */

export interface ExportsProgram<U extends LoadedUnit> {
  readonly adapter: CheckerAdapter
  readonly program: Program
  /** By the path in lower case. */
  readonly files: ReadonlyMap<string, SourceFile>
  readonly unitsOf: (file: SourceFile) => readonly U[]
  readonly unitOf: (file: SourceFile, declaration: Node) => U | undefined
}

/** Where the member of the exports of `file` that a unit gives is written, or where the object goes to code that is not followed. */
export interface ExportsPlace {
  readonly at: Node
  readonly file: SourceFile
}

export interface ExportsUse {
  /** By the key of the unit. */
  readonly written: ReadonlyMap<string, ExportsPlace>
  readonly given: ReadonlyMap<string, ExportsPlace>
  /** What a CommonJS file exports: code that is built at run time finds the object of each file. */
  readonly exported: ReadonlySet<string>
}

/** The object of the exports of a file, or what holds it: the variable `module`, or the promise that `import()` gives. */
interface Held {
  readonly file: SourceFile
  readonly in?: "module" | "promise"
}
interface Write {
  readonly at: Node
  /** `undefined`: any member, or all of them. */
  readonly name: string | undefined
}

const keyOf = (file: SourceFile): string => file.fileName.toLowerCase()
const isJs = (file: SourceFile): boolean => /\.[cm]?jsx?$/i.test(file.fileName)
const hasText = (file: SourceFile, words: RegExp): boolean => words.test((file as unknown as { readonly text?: string }).text ?? "")
type Named = Node & { readonly elements?: readonly Node[] }
interface View {
  readonly name?: Node
  readonly propertyName?: Node
  readonly expression?: Node
  readonly argumentExpression?: Node
  readonly arguments?: readonly Node[]
  readonly parameters?: readonly Node[]
  readonly initializer?: Node
  readonly body?: Node
  readonly left?: Node
  readonly right?: Node
  readonly operatorToken?: Node
  readonly operator?: SyntaxKind
  readonly condition?: Node
  readonly dotDotDotToken?: Node
}
const viewOf = (node: Node | undefined): View => (node ?? {}) as unknown as View
/** The member that an access names; `undefined`: any. */
const memberOf = (access: Node): string | undefined => {
  const { name, argumentExpression: key } = viewOf(access)
  return name !== undefined ? textOf(name) : keyText(key)
}
const keyText = (key: Node | undefined): string | undefined => {
  const bare = key === undefined ? undefined : strip(key)
  return bare?.kind === SyntaxKind.StringLiteral || bare?.kind === SyntaxKind.NoSubstitutionTemplateLiteral ? textOf(bare) : undefined
}
const isAccess = (node: Node | undefined): boolean => node?.kind === SyntaxKind.PropertyAccessExpression || node?.kind === SyntaxKind.ElementAccessExpression

/** Library functions that write a member of their first argument. Where the name is written out, it is that member. */
const WRITERS: ReadonlySet<string> = new Set(["Object.assign", "Object.defineProperties", "Object.defineProperty", "Object.setPrototypeOf", "Reflect.defineProperty", "Reflect.deleteProperty", "Reflect.set"])
const NAMES_A_MEMBER: ReadonlySet<string> = new Set(["Object.defineProperty", "Reflect.defineProperty", "Reflect.deleteProperty", "Reflect.set"])
const GIVES_BACK: ReadonlySet<string> = new Set(["Object.assign", "Object.defineProperties", "Object.defineProperty", "Object.freeze", "Object.preventExtensions", "Object.seal", "Object.setPrototypeOf"])
/** Library functions that keep nothing of their arguments, call nothing of them and give out no more than their values. */
const ONLY_READS: ReadonlySet<string> = new Set(["Array.isArray", "Object.entries", "Object.getOwnPropertyNames", "Object.hasOwn", "Object.is", "Object.isExtensible", "Object.isFrozen", "Object.isSealed", "Object.keys", "Object.values", "Reflect.has", "Reflect.ownKeys"])
/** Those of them that give out the values. */
const GIVES_VALUES: ReadonlySet<string> = new Set(["Object.entries", "Object.values"])
/** The operators that only look at what stands beside them. The others make a text or a number of an object, by its own methods. */
const LOOKS_AT_IT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken])
const COMPARES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken])
const MAKES_PRIMITIVE = ["toString", "valueOf"]
/** The names under which Node gives an ES module the whole object of a CommonJS file. */
const WHOLE: ReadonlySet<string> = new Set(["default", "module.exports"])
const CHOOSES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken])
const STORES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])
/** Statements and operators that only test the value or throw it away. */
const ONLY_TESTS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression, SyntaxKind.ExpressionStatement, SyntaxKind.IfStatement, SyntaxKind.ForInStatement, SyntaxKind.SpreadAssignment])

/** The files that a `require` of the text `specifier` in `file` can give. The checker resolves no name there (T-P6-539). */
export function filesAskedFor(files: ReadonlyMap<string, SourceFile>, file: SourceFile, specifier: Node): readonly SourceFile[] {
  const name = keyText(specifier) ?? ""
  return /^[./]/.test(name) ? filesNamed(files, resolve(dirname(file.fileName), name)) : []
}

export function exportsUse<U extends LoadedUnit>(program: ExportsProgram<U>): ExportsUse {
  const kindOf = fileKinds(program.program.getCompilerOptions().module)
  const files = new Map([...program.files].filter(([, file]) => kindOf(file) !== "es" && (isModule(file) || isJs(file))))
  if (files.size === 0) return { written: new Map(), given: new Map(), exported: new Set() }
  return new Exports(program, files, kindOf).use()
}

class Exports<U extends LoadedUnit> {
  private readonly program: ExportsProgram<U>
  private readonly adapter: CheckerAdapter
  /** The files whose exports can be written. */
  private readonly files: ReadonlyMap<string, SourceFile>
  private readonly writes = new Map<string, Write[]>()
  private readonly gifts = new Map<string, Node>()
  private readonly open: { readonly node: Node; readonly held: Held }[] = []
  private readonly seen = new Set<string>()
  private readonly byText = new Map<string, Node[]>()
  private readonly kindOf: (file: SourceFile) => FileKind
  /** Uses that give the object away if a condition holds, which is known when all writes are. */
  private readonly questions: { readonly at: Node; readonly held: Held; readonly holds: () => boolean }[] = []
  private exporters: ReadonlyMap<string, readonly { readonly file: SourceFile; readonly name: string }[]> | undefined
  private seesWhole: boolean | undefined
  private shown: ReturnType<Exports<U>["writesIn"]> | undefined

  constructor(program: ExportsProgram<U>, files: ReadonlyMap<string, SourceFile>, kindOf: (file: SourceFile) => FileKind) {
    this.kindOf = kindOf
    this.program = program
    this.adapter = program.adapter
    this.files = files
  }

  use(): ExportsUse {
    const written = new Map<string, ExportsPlace>()
    const given = new Map<string, ExportsPlace>()
    const exported = new Set<string>()
    const all = (file: SourceFile, found: Map<string, ExportsPlace>, at: Node): void => {
      for (const { key } of this.program.unitsOf(file)) if (!found.has(key)) found.set(key, { at, file })
    }
    let isRead = true
    try {
      this.follow()
    } catch (error) {
      // What the code names could not be asked: it can be any of the objects.
      if (!(error instanceof CheckerPanicError)) throw error
      isRead = false
    }
    for (const [key, file] of this.files) {
      try {
        const names = this.exportsOf(file)
        for (const units of names.values()) for (const unit of units) exported.add(unit)
        const gift = isRead ? this.gifts.get(key) : file
        for (const { name, at } of this.writesOf(file)) {
          for (const [member, units] of names) if (name === undefined || name === member) for (const unit of units) if (!written.has(unit)) written.set(unit, { at, file })
        }
        if (gift !== undefined) for (const units of names.values()) for (const unit of units) (isRead ? given : written).set(unit, { at: gift, file })
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        all(file, written, file)
        for (const { key: unit } of this.program.unitsOf(file)) exported.add(unit)
      }
    }
    return { written, given, exported }
  }

  // --- the exports of a file ----------------------------------------------

  /** The units that give each export its value, in whatever file they stand. */
  private exportsOf(file: SourceFile): ReadonlyMap<string, readonly string[]> {
    const names = new Map<string, string[]>()
    const add = (name: string, declarations: readonly Node[]): void => {
      const units = declarations.flatMap((declaration) => {
        const from = declaration.getSourceFile() as SourceFile
        const unit = this.program.files.has(keyOf(from)) ? this.program.unitOf(from, declaration) : undefined
        return unit === undefined ? [] : [unit.key]
      })
      names.set(name, [...(names.get(name) ?? []), ...units])
    }
    const type = this.typeOf(file)
    for (const member of type === undefined ? [] : certain(() => this.adapter.properties(type))) {
      const target = certain(() => this.adapter.canonicalSymbol(member))
      const declarations = certain(() => this.adapter.declarationsOf(target))
      add(this.adapter.symbolName(member), declarations)
      // `export * as inner`: what is in the place of `inner` can be anything.
      for (const declaration of declarations) {
        const inner = declaration.kind === SyntaxKind.SourceFile ? this.program.files.get(keyOf(declaration as SourceFile)) : undefined
        if (inner !== undefined) names.set(this.adapter.symbolName(member), this.program.unitsOf(inner).map(({ key }) => key))
      }
    }
    // `export = a`: the object is the value of `a`, and a number has no member that is declared in the program.
    for (const statement of children(file)) {
      if (statement.kind === SyntaxKind.ExportAssignment) add("export=", this.declarationsAt(strip(viewOf(statement).expression!)))
    }
    return names
  }

  /** The writes that count. A JavaScript file has no other way to export, so a name that it gives a value once, by a statement of the file,
   * is declared there and not written again. */
  private writesOf(file: SourceFile): readonly Write[] {
    const writes = this.writes.get(keyOf(file)) ?? []
    if (!isJs(file)) return writes
    return writes.filter(({ name, at }) => {
      const isDeclared = keyOf(at.getSourceFile() as SourceFile) === keyOf(file) && isStatementOfFile(at)
      const others = writes.filter((other) => name === undefined || other.name === undefined || other.name === name)
      return !(isDeclared && others.length === 1)
    })
  }

  // --- the ways of the object ---------------------------------------------

  private follow(): void {
    for (const file of this.files.values()) this.ofItself(file)
    for (const file of this.program.files.values()) this.ofOthers(file)
    this.settle()
    // What is stored, or comes out of a function, is found again by its type.
    if (this.gifts.size === 0) return
    this.ofType()
    this.settle()
    this.ofAnyObject()
  }

  /** Follows what is open and then asks the questions: an answer can give an object away on which another one rests. */
  private settle(): void {
    this.drain()
    for (let before = -1; before !== this.gifts.size; ) {
      before = this.gifts.size
      for (const { at, held, holds } of this.questions) if (!this.gifts.has(keyOf(held.file)) && holds()) this.give(at, held)
    }
  }

  /** Code that no call shows: a method of the object under one of `names`, if it has one or gets one, runs with the object as its `this`. */
  private runsUnseen(at: Node, held: Held, names: readonly string[]): void {
    if (held.in !== undefined) return
    this.questions.push({ at, held, holds: () => names.some((name) => this.memberDeclarations(held.file, name).length > 0 || this.isReplaced(held.file, name) || this.writesIn().names.has(name)) })
  }

  /** Whether code can put another value in the place of the export `name`. */
  private isReplaced(file: SourceFile, name: string): boolean {
    return this.gifts.has(keyOf(file)) || (this.writes.get(keyOf(file)) ?? []).some((write) => write.name === undefined || write.name === name)
  }

  /** What declares the export `name` of a file. */
  private memberDeclarations(file: SourceFile, name: string): readonly Node[] {
    const type = this.typeOf(file)
    // (`propertyNamed` finds the members that every object has, too.)
    const member = type === undefined ? undefined : certain(() => this.adapter.properties(type)).find((property) => this.adapter.symbolName(property) === name)
    return member === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(member)))
  }

  /** An object that is given away can be any one that the program writes, unless it is the instance of a class: `o.r.x = 7`, where `o` holds it
   * under a type that says nothing. A write under a computed name is no such write, and the claims say that there is none. */
  private ofAnyObject(): void {
    const given = [...this.gifts.keys()].map((key) => this.files.get(key)!)
    // (`m.exports = v`: `m` can be the variable `module`.)
    for (const { at, name } of this.writesIn().all) for (const file of given) this.write(at, { file }, name === "exports" ? undefined : name)
  }

  /** Every write of a member of an object that the program shows with its name, and `exports = v`, which hands all exports of a file to `v`. */
  private writesIn(): { readonly all: readonly { readonly at: Node; readonly name: string }[]; readonly names: ReadonlySet<string> } {
    if (this.shown !== undefined) return this.shown
    const all: { at: Node; name: string }[] = []
    const ofInstance: { at: Node; name: string; method: string }[] = []
    /** The members that code takes without a call: a method of a class among them can run on any object. */
    const taken = new Set<string>()
    for (const file of this.program.files.values()) {
      const queue = children(file)
      for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
        if (isType(node)) continue
        pushAll(queue, children(node))
        const { name: declared, propertyName } = viewOf(node)
        if (node.kind === SyntaxKind.BindingElement) taken.add(textOf(propertyName ?? declared) ?? "")
        if (node.kind === SyntaxKind.Identifier && textOf(node) === "exports" && getsValue(node) && !isWithWhole(node) && this.isOfNode(node)) all.push({ at: node, name: "exports" })
        if (node.kind === SyntaxKind.CallExpression) for (const name of this.namesWritten(node)) if (name !== undefined) all.push({ at: node, name })
        const name = isAccess(node) ? memberOf(node) : undefined
        if (name === undefined) continue
        if (!isWritten(node)) {
          if (!isCalled(node)) taken.add(name)
          continue
        }
        const method = methodOfInstance(strip(viewOf(node).expression!))
        if (method === undefined) all.push({ at: node, name })
        else if (method !== "") ofInstance.push({ at: node, name, method })
      }
    }
    for (const { at, name, method } of ofInstance) if (taken.has(method)) all.push({ at, name })
    this.shown = { all, names: new Set(all.map(({ name }) => name)) }
    return this.shown
  }

  private drain(): void {
    for (let next = this.open.pop(); next !== undefined; next = this.open.pop()) this.useOf(next.node, next.held)
  }

  /** `node` gives the object. */
  private hold(node: Node, held: Held): void {
    const key = seenKey(node, held)
    if (this.seen.has(key)) return
    this.seen.add(key)
    this.open.push({ node, held })
  }

  private give(at: Node, { file }: Held): void {
    if (!this.gifts.has(keyOf(file))) this.gifts.set(keyOf(file), at)
  }

  /** All values of the object are taken at once, and with them the objects of the files that it hands on (`export * as r`), and the object itself
   * where it is one of them ({@link WHOLE}). */
  private giveInner(at: Node, { file }: Held): void {
    if (this.hasWhole(file)) this.give(at, { file })
    for (const inner of this.objectsIn(file)) this.give(at, { file: inner })
  }

  /** The objects of other files that the member `name` of the object can be; without a name: those that any member can be. The type of the
   * object says it, and not the type at the place, which can be `any`. */
  private objectsIn(file: SourceFile, name?: string): readonly SourceFile[] {
    const type = this.typeOf(file)
    const members = type === undefined ? [] : certain(() => this.adapter.properties(type)).filter((member) => name === undefined || this.adapter.symbolName(member) === name)
    return members.flatMap((member) => certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(member)))).flatMap((declaration) => {
      const inner = declaration.kind === SyntaxKind.SourceFile ? this.files.get(keyOf(declaration as SourceFile)) : undefined
      return inner === undefined ? [] : [inner]
    })
  }

  /** The type of the object: its properties are the exports. */
  private typeOf(file: SourceFile): TypeRef | undefined {
    const symbol = certain(() => this.adapter.symbolAt(file))
    return symbol === undefined ? undefined : certain(() => this.adapter.typeOfSymbol(symbol))
  }

  /** Whether what an importer of `file` gets can have the object as a member: in an ES module, by the `import()` of Node, and by `esModuleInterop` for
   * JavaScript. */
  private hasWhole(file: SourceFile): boolean {
    if (isJs(file)) return true
    const module = this.program.program.getCompilerOptions().module ?? 0
    const isOfNode = module >= 100
    this.seesWhole ??= [...this.program.files.values()].some((other) => this.kindOf(other) !== "commonjs" || (isOfNode && hasText(other, /\bimport\s*[(/]|\\/)))
    return this.seesWhole
  }

  private write(at: Node, { file }: Held, member: string | undefined): void {
    const name = member === "__proto__" ? undefined : member
    const known = this.writes.get(keyOf(file))
    if (known === undefined) this.writes.set(keyOf(file), [{ at, name }])
    else known.push({ at, name })
  }

  /** `exports`, `module` and `this` of the file. */
  private ofItself(file: SourceFile): void {
    if (!hasText(file, /\b(?:module|exports|this|arguments)\b|\\/)) return
    const queue = children(file).map((node) => ({ node, isFileThis: true }))
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      const { node, isFileThis } = at
      if (isType(node)) continue
      if (node.kind === SyntaxKind.ThisKeyword && isFileThis) this.hold(node, { file })
      const name = node.kind === SyntaxKind.Identifier ? textOf(node) : undefined
      if ((name === "exports" || name === "module") && (isUse(node) || getsValue(node)) && this.isOfNode(node)) {
        // Another object in the variable: `export const x = 5` is written to that one, and an importer reads the first.
        if (getsValue(node) && !isWithWhole(node)) this.write(node, { file }, undefined)
        this.hold(node, name === "module" ? { file, in: "module" } : { file })
      }
      // Those of the function that Node makes of the file: `exports`, `require` and `module`, so the objects of all files.
      if (name === "arguments" && isFileThis && isUse(node)) for (const other of this.files.values()) this.give(node, { file: other })
      pushAll(queue, children(node).map((child) => ({ node: child, isFileThis: isFileThis && hasSameThis(node, child) })))
    }
  }

  /** The variable that CommonJS gives the file, and no other one of that name. */
  private isOfNode(name: Node): boolean {
    // (In JavaScript the checker takes both names for the file.)
    return this.declarationsAt(name).every((declaration) => declaration.kind === SyntaxKind.SourceFile || isOfFile(declaration))
  }

  /** The names that an import gives the object of another file, and the calls that load one. */
  private ofOthers(file: SourceFile): void {
    const names = new Set<string>()
    const bound = (name: Node | undefined): void => {
      if (name !== undefined && this.objectsAt(name).length > 0) names.add(textOf(name)!)
    }
    const isLoading = hasText(file, /\b(?:require|import)\b|\\/)
    const queue = children(file)
    const calls: Node[] = []
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (node.kind === SyntaxKind.ImportDeclaration || isType(node)) continue
      if (node.kind === SyntaxKind.ImportEqualsDeclaration) {
        bound(viewOf(node).name)
        // `namespace Q { export import z = r }`: a member of `Q`.
        if (node.parent?.kind === SyntaxKind.ModuleBlock) for (const target of this.objectsAt(viewOf(node).name!)) this.give(node, { file: target })
      }
      if (isLoading && node.kind === SyntaxKind.CallExpression) calls.push(node)
      pushAll(queue, children(node))
    }
    for (const statement of children(file)) {
      for (const target of this.handedOnBy(statement, file)) this.give(statement, { file: target })
      if (statement.kind !== SyntaxKind.ImportDeclaration) continue
      const clause = (statement as unknown as { readonly importClause?: Node & { readonly name?: Node; readonly namedBindings?: Node & { readonly elements?: readonly Node[] } } }).importClause
      const bindings = clause?.namedBindings
      for (const name of [clause?.name, ...(bindings === undefined ? [] : (bindings.elements ?? [bindings])).map((node) => viewOf(node).name)]) bound(name)
    }
    for (const name of names) for (const use of this.named(name)) if (use.getSourceFile() === file && isUse(use)) for (const target of this.objectsAt(use)) this.hold(use, { file: target })
    for (const call of calls) {
      const isImport = strip(viewOf(call).expression!).kind === SyntaxKind.ImportKeyword
      for (const target of this.loadedBy(call, file)) {
        // The promise takes a `then` of the object for its own.
        if (isImport) this.runsUnseen(call, { file: target }, ["then"])
        this.hold(call, isImport ? { file: target, in: "promise" } : { file: target })
      }
    }
  }

  /** The files whose objects an `import` or `export` statement hands on where nothing follows them: as a member of an ES module, or by a name that the
   * checker does not know. */
  private handedOnBy(statement: Node, file: SourceFile): readonly SourceFile[] {
    const isEs = this.kindOf(file) === "es"
    if (statement.kind === SyntaxKind.ExportAssignment) return isEs ? this.objectsAt(strip(viewOf(statement).expression!)) : []
    if (statement.kind !== SyntaxKind.ExportDeclaration && statement.kind !== SyntaxKind.ImportDeclaration) return []
    const { exportClause, moduleSpecifier, importClause } = statement as unknown as { readonly exportClause?: Named; readonly moduleSpecifier?: Node; readonly importClause?: { readonly namedBindings?: Named } }
    const isExport = statement.kind === SyntaxKind.ExportDeclaration
    const elements = (exportClause ?? importClause?.namedBindings)?.elements
    const isWhole = elements?.some((element) => textOf(viewOf(element).propertyName) === "module.exports") === true
    // `export *` hands on `"module.exports"` with the other names.
    const whole = moduleSpecifier !== undefined && (isWhole || (isEs && isExport && exportClause === undefined)) ? this.objectsAt(moduleSpecifier) : []
    const names = isEs && isExport && exportClause !== undefined ? (elements ?? [exportClause]).map((element) => viewOf(element).name!) : []
    return [...whole, ...names.flatMap((name) => this.objectsAt(name))]
  }

  /** The files that `require("./r.ts")` or `import("./r.ts")` gives. */
  private loadedBy(call: Node, file: SourceFile): readonly SourceFile[] {
    const { expression, arguments: args } = viewOf(call)
    const callee = strip(expression!)
    if (callee.kind !== SyntaxKind.ImportKeyword && textOf(callee) !== "require") return []
    const [specifier] = args ?? []
    // A name that is computed can be any file.
    if (keyText(specifier) === undefined) return [...this.files.values()]
    const found = this.objectsAt(strip(specifier!))
    return found.length > 0 ? found : filesAskedFor(this.files, file, specifier!)
  }

  /** The files whose object the name or the member `node` stands for. */
  private objectsAt(node: Node): readonly SourceFile[] {
    return this.declarationsAt(node).flatMap((declaration) => {
      // JavaScript: `module.exports = v` is the declaration of the whole.
      const isWhole = declaration.kind === SyntaxKind.SourceFile || (declaration.kind === SyntaxKind.BinaryExpression && textOf(viewOf(strip(viewOf(declaration).left!)).name) === "exports")
      const file = isWhole ? this.files.get(keyOf((declaration.kind === SyntaxKind.SourceFile ? declaration : declaration.getSourceFile()) as SourceFile)) : undefined
      return file === undefined ? [] : [file]
    })
  }

  private objectsOfType(type: TypeRef | undefined): readonly SourceFile[] {
    if (type === undefined) return []
    return certain(() => this.adapter.unionParts(type)).flatMap((part) => {
      const symbol = certain(() => this.adapter.typeSymbol(part))
      if (symbol === undefined || !this.adapter.declarationPaths(symbol).some((path) => this.files.has(path.toLowerCase()))) return []
      return certain(() => this.adapter.declarationsOf(symbol)).flatMap((declaration) => {
        const file = declaration.kind === SyntaxKind.SourceFile ? this.files.get(keyOf(declaration as SourceFile)) : undefined
        return file === undefined ? [] : [file]
      })
    })
  }

  private ofType(): void {
    for (const file of this.program.files.values()) {
      const nodes: Node[] = []
      const queue = children(file)
      for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
        if (isType(node) || node.kind === SyntaxKind.ImportDeclaration) continue
        if ((node.kind === SyntaxKind.Identifier && isUse(node)) || isAccess(node) || node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.AwaitExpression) nodes.push(node)
        pushAll(queue, children(node))
      }
      const types = certain(() => this.adapter.typesAt(nodes))
      nodes.forEach((node, at) => {
        for (const target of this.objectsOfType(types[at])) this.hold(node, { file: target })
      })
    }
  }

  // --- one use ------------------------------------------------------------

  private useOf(node: Node, held: Held): void {
    const at = outermost(node)
    const parent = at.parent
    if (parent === undefined || isDeclaredTwice(at, parent)) return
    const view = viewOf(parent)
    if (isAccess(parent) && same(view.expression, at)) return this.memberUse(parent, held)
    if (isAccess(parent)) return this.runsUnseen(at, held, MAKES_PRIMITIVE)
    // A name that gets another value loses the object.
    if (isAssignmentTarget(at)) return
    if (ONLY_TESTS.has(parent.kind)) return parent.kind === SyntaxKind.SpreadAssignment ? this.giveInner(at, held) : undefined
    switch (parent.kind) {
      case SyntaxKind.PrefixUnaryExpression:
        return view.operator === SyntaxKind.ExclamationToken ? undefined : this.runsUnseen(at, held, MAKES_PRIMITIVE)
      case SyntaxKind.AwaitExpression:
        this.runsUnseen(at, held, ["then"])
        return this.hold(parent, held.in === "promise" ? { file: held.file } : held)
      case SyntaxKind.ConditionalExpression:
        return same(view.condition, at) ? undefined : this.hold(parent, held)
      case SyntaxKind.VariableDeclaration:
        return this.bind(view.name!, held)
      case SyntaxKind.TemplateSpan:
        return parent.parent?.parent?.kind === SyntaxKind.TaggedTemplateExpression ? this.give(at, held) : this.runsUnseen(at, held, MAKES_PRIMITIVE)
      case SyntaxKind.BinaryExpression:
        return this.operand(parent, at, held)
      case SyntaxKind.CallExpression: {
        const index = (view.arguments ?? []).findIndex((argument) => same(argument, at))
        // `r()` hands `r` to nobody.
        return index < 0 ? undefined : this.argument(parent, index, at, held)
      }
      // `export default r`: whoever imports it has the object, and is found by the name, as with `export { r }`.
      case SyntaxKind.ExportAssignment:
        return this.objectsAt(at).length === 0 ? this.give(at, held) : undefined
      default:
        return this.give(at, held)
    }
  }

  private operand(parent: Node, at: Node, held: Held): void {
    const { left, right, operatorToken } = viewOf(parent)
    const op = operatorToken!.kind
    if (LOOKS_AT_IT.has(op)) return
    const isRight = same(right, at)
    if (COMPARES.has(op)) return this.runsUnseen(at, held, MAKES_PRIMITIVE)
    if (op === SyntaxKind.InKeyword) return isRight ? undefined : this.runsUnseen(at, held, MAKES_PRIMITIVE)
    if (CHOOSES.has(op)) return isRight || op !== SyntaxKind.AmpersandAmpersandToken ? this.hold(parent, held) : undefined
    if (op === SyntaxKind.CommaToken) return isRight ? this.hold(parent, held) : undefined
    if (!STORES.has(op) || !isRight) return this.give(at, held)
    this.hold(parent, held)
    // `module.exports = require("./c.ts")` in JavaScript: the exports of the file are those of the other one ({@link exportsOf}).
    if (op === SyntaxKind.EqualsToken && this.isWhole(left!)) return
    this.bind(strip(left!), held)
  }

  private isWhole(target: Node): boolean {
    const bare = strip(target)
    const base = isAccess(bare) ? strip(viewOf(bare).expression!) : undefined
    return isJs(target.getSourceFile() as SourceFile) && isStatementOfFile(bare) && memberOf(bare) === "exports" && textOf(base) === "module" && this.isOfNode(base!)
  }

  /** A variable, or a pattern, gets the object. */
  private bind(target: Node, held: Held): void {
    if (target.kind === SyntaxKind.Identifier) {
      // `exports = require("./r.ts")`: each `export const x` of this file is written to that object.
      if (textOf(target) === "exports" && this.isOfNode(target)) {
        if (target.getSourceFile() === held.file) return
        this.write(target, held, undefined)
      }
      const declarations = this.variablesAt(target)
      if (declarations.length === 0) this.give(target, held)
      for (const declaration of declarations) this.carry(declaration, target, held)
      return
    }
    if (target.kind !== SyntaxKind.ObjectBindingPattern) return this.give(target, held)
    for (const element of children(target)) {
      const { propertyName, name, dotDotDotToken } = viewOf(element)
      // `{ ...rest }` is a new object with the values.
      if (dotDotDotToken !== undefined) {
        this.giveInner(target, held)
        continue
      }
      const member = propertyName === undefined ? textOf(name) : propertyName.kind === SyntaxKind.ComputedPropertyName ? keyText(viewOf(propertyName).expression) : textOf(propertyName)
      if (held.in === "module") {
        if (member === undefined || member === "exports") this.bind(name!, { file: held.file })
        continue
      }
      if (member === undefined) this.giveInner(target, held)
      else for (const inner of this.innerOf(held.file, member)) this.bind(name!, { file: inner })
    }
  }

  /** Each use of the variable `declaration` gives the object. */
  private carry(declaration: Node, at: Node, held: Held): void {
    const name = viewOf(declaration).name
    // A member of an object, or a name of another kind.
    if (name?.kind !== SyntaxKind.Identifier || (declaration.kind !== SyntaxKind.VariableDeclaration && declaration.kind !== SyntaxKind.Parameter && declaration.kind !== SyntaxKind.BindingElement)) return this.give(at, held)
    // Whoever has the object of this file, or of the namespace, has the variable too, under whatever type.
    if (isStatementVariable(declaration)) this.give(at, held)
    const texts = [textOf(name)!]
    const asked = new Set<string>()
    for (let text = texts.pop(); text !== undefined; text = texts.pop()) {
      if (asked.has(text)) continue
      asked.add(text)
      for (const use of this.named(text)) {
        const parent = use.parent
        const { propertyName, name: given } = viewOf(parent)
        // `import { q as z }` and `export { q as z }`.
        if ((parent?.kind === SyntaxKind.ImportSpecifier || parent?.kind === SyntaxKind.ExportSpecifier) && same(propertyName, use)) texts.push(textOf(given)!)
        const isMember = parent?.kind === SyntaxKind.PropertyAccessExpression && same(given, use)
        if (!isMember && !isUse(use)) continue
        if (this.variablesAt(use).some((other) => same(other, declaration) && other.getSourceFile() === declaration.getSourceFile())) this.hold(isMember ? parent! : use, held)
      }
    }
  }

  private memberUse(access: Node, held: Held): void {
    const name = memberOf(access)
    const parent = outermost(access).parent
    if (held.in === "module") {
      if (name !== undefined && name !== "exports") return
      return isWritten(access) ? this.write(access, held, undefined) : this.hold(access, { file: held.file })
    }
    if (isWritten(access)) return this.write(access, held, name)
    if (isCalled(access)) return this.memberCall(access, parent!, name, held)
    if (parent?.kind === SyntaxKind.TaggedTemplateExpression || parent?.kind === SyntaxKind.Decorator) return this.runsOn(access, access, held)
    if (name === undefined) this.giveInner(access, held)
    else for (const inner of this.innerOf(held.file, name)) this.hold(access, { file: inner })
  }

  private innerOf(file: SourceFile, name: string): readonly SourceFile[] {
    return WHOLE.has(name) ? [file, ...this.objectsIn(file, name)] : this.objectsIn(file, name)
  }

  /** `r.f(…)`: `r` is the `this` of the call. */
  private memberCall(access: Node, call: Node, name: string | undefined, held: Held): void {
    const args = viewOf(call).arguments ?? []
    if (name === "__defineGetter__" || name === "__defineSetter__") return this.write(access, held, keyText(args[0]))
    if (held.in === "promise") return name === "then" && args[0] !== undefined ? this.enter(strip(args[0]), 0, access, { file: held.file }) : this.give(access, held)
    if (name === undefined || resolveOrigin(this.adapter, this.program.program, access)?.k !== "lib") return this.runsOn(access, access, held)
    // The one of the library, unless the object has its own: the type can say what it likes.
    this.runsUnseen(access, held, name === "toLocaleString" ? [name, "toString"] : [name])
    if (name === "valueOf") this.hold(call, held)
  }

  /** The function `callee` runs with the object as its `this`. */
  private runsOn(callee: Node, at: Node, held: Held): void {
    const functions = this.functionsAt(callee, at, held)
    if (functions === undefined) return this.give(at, held)
    for (const code of functions) {
      if (code.kind === SyntaxKind.ArrowFunction) continue
      const queue = [...(viewOf(code).parameters ?? []), viewOf(code).body!]
      for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
        if (isType(node)) continue
        if (node.kind === SyntaxKind.ThisKeyword) this.hold(node, held)
        const inside = node
        pushAll(queue, children(node).filter((child) => hasSameThis(inside, child)))
      }
    }
  }

  private argument(call: Node, index: number, at: Node, held: Held): void {
    const args = viewOf(call).arguments!
    const callee = strip(viewOf(call).expression!)
    if (args.slice(0, index).some(({ kind }) => kind === SyntaxKind.SpreadElement)) return this.give(at, held)
    const member = isAccess(callee) ? memberOf(callee) : undefined
    const origin = isAccess(callee) ? resolveOrigin(this.adapter, this.program.program, callee) : undefined
    const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
    if (ref !== undefined && (member === "call" || member === "apply" || member === "bind") && ref.owner.endsWith("Function")) {
      const code = strip(viewOf(callee).expression!)
      if (index === 0) this.runsOn(code, at, held)
      else if (member === "call") this.enter(code, index - 1, at, held)
      else this.give(at, held)
      return
    }
    if (ref?.placement === "static") {
      const called = `${ref.owner}.${ref.member}`
      // The program can put a function of its own there.
      this.questions.push({ at, held, holds: () => this.writesIn().names.has(ref.member) })
      if (index === 0 && WRITERS.has(called)) for (const name of this.namesWritten(call)) this.write(call, held, name)
      else if (!(index === 0 && GIVES_BACK.has(called)) && !ONLY_READS.has(called)) this.give(at, held)
      if (index > 0) this.runsUnseen(at, held, MAKES_PRIMITIVE)
      if (!ONLY_READS.has(called) || GIVES_VALUES.has(called)) this.giveInner(at, held)
      if (index === 0 && GIVES_BACK.has(called)) this.hold(call, held)
      return
    }
    this.enter(callee, index, at, held)
  }

  /** The members of its first argument that a call of the library writes; `undefined`: any. */
  private namesWritten(call: Node): readonly (string | undefined)[] {
    const callee = strip(viewOf(call).expression!)
    const member = isAccess(callee) ? memberOf(callee) : undefined
    if (member === undefined || ![...WRITERS].some((name) => name.endsWith(`.${member}`))) return []
    const origin = resolveOrigin(this.adapter, this.program.program, callee)
    const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
    const called = `${ref?.owner}.${ref?.member}`
    if (ref?.placement !== "static" || !WRITERS.has(called)) return []
    const [, ...rest] = viewOf(call).arguments ?? []
    // Another prototype can have a setter, or a method that runs without a call that the source shows.
    if (called === "Object.setPrototypeOf") return rest[0] !== undefined && strip(rest[0]).kind === SyntaxKind.NullKeyword ? [] : [undefined]
    if (NAMES_A_MEMBER.has(called)) return [keyText(rest[0])]
    return rest.flatMap((source) => {
      const literal = strip(source)
      if (literal.kind !== SyntaxKind.ObjectLiteralExpression) return [undefined]
      return children(literal).map((property) => (viewOf(property).name?.kind === SyntaxKind.ComputedPropertyName ? undefined : textOf(viewOf(property).name)))
    })
  }

  /** The parameter number `index` of the function `callee` gets the object. */
  private enter(callee: Node, index: number, at: Node, held: Held): void {
    const functions = this.functionsAt(callee, at, held)
    if (functions === undefined) return this.give(at, held)
    for (const code of functions) {
      // TypeScript takes a parameter `this` away.
      const parameters = (viewOf(code).parameters ?? []).filter((parameter) => textOf(viewOf(parameter).name) !== "this")
      const parameter = parameters[index]
      const { name, dotDotDotToken } = viewOf(parameter)
      if (parameter === undefined || dotDotDotToken !== undefined) {
        // `arguments`, or the rest of a list, has it.
        if (dotDotDotToken !== undefined || viewOf(parameters.at(-1)).dotDotDotToken !== undefined || code.kind !== SyntaxKind.ArrowFunction) this.give(at, held)
        continue
      }
      const from = code.getSourceFile() as SourceFile
      // (`f.arguments` too, which only sloppy code has.)
      if ((code.kind !== SyntaxKind.ArrowFunction && namesArguments(code)) || (isJs(from) && hasText(from, /\barguments\b|\\/))) this.give(at, held)
      if (name!.kind === SyntaxKind.Identifier) this.carry(parameter, at, held)
      else this.bind(name!, held)
    }
  }

  /** The code of the functions of the program that `callee` stands for; `undefined`: it can be another one. Where the program can put another function
   * in the place of an exported one, `held` is given away at `at`. */
  private functionsAt(callee: Node, at: Node, held: Held): readonly Node[] | undefined {
    const bare = strip(callee)
    if (isFunctionLike(bare)) return [bare]
    let declarations: readonly Node[] = []
    if (bare.kind === SyntaxKind.Identifier) declarations = this.declarationsAt(bare)
    else if (isAccess(bare)) {
      const base = strip(viewOf(bare).expression!)
      const name = memberOf(bare)
      // Of the object itself, or of a file that the source names. What another object has under the name, its type cannot say.
      const holder = this.seen.has(seenKey(base, { file: held.file })) ? held.file : this.fileAt(base)
      if (holder !== undefined && name !== undefined) declarations = this.memberDeclarations(holder, name)
    }
    const codes: Node[] = []
    for (const declaration of declarations) {
      const { initializer, body } = viewOf(declaration)
      // Only a `const` keeps its function.
      const code = declaration.kind === SyntaxKind.FunctionDeclaration ? declaration : declaration.kind === SyntaxKind.VariableDeclaration && initializer !== undefined && isConst(declaration) ? strip(initializer) : undefined
      if (declaration.kind === SyntaxKind.FunctionDeclaration && body === undefined && !declaration.getSourceFile().isDeclarationFile && declarations.length > 1) continue
      if (code === undefined || !isFunctionLike(code) || viewOf(code).body === undefined || this.isOpenToAll(declaration)) return undefined
      this.questions.push({ at, held, holds: () => this.exportersOf(declaration).some(({ file, name }) => this.isReplaced(file, name)) })
      codes.push(code)
    }
    return declarations.length === 0 ? undefined : codes
  }

  /** The file of the program whose object the name `base` stands for. */
  private fileAt(base: Node): SourceFile | undefined {
    // (`let c = require("./c.ts")` in JavaScript has a declaration of its own.)
    const declarations = base.kind === SyntaxKind.Identifier ? this.variablesAt(base) : []
    return declarations.length === 1 && declarations[0]!.kind === SyntaxKind.SourceFile ? this.program.files.get(keyOf(declarations[0] as SourceFile)) : undefined
  }

  /** A function that is a member of a namespace, or that an assignment to its name replaces. */
  private isOpenToAll(declaration: Node): boolean {
    for (let at = declaration.parent; at !== undefined; at = at.parent) if (at.kind === SyntaxKind.ModuleDeclaration) return true
    const name = declaration.kind === SyntaxKind.FunctionDeclaration ? viewOf(declaration).name : undefined
    return name !== undefined && this.named(textOf(name)!).some((use) => isAssignmentTarget(use) && this.declarationsAt(use).some((other) => placeOf(other) === placeOf(declaration)))
  }

  /** The files that export what `declaration` declares, each with the name. */
  private exportersOf(declaration: Node): readonly { readonly file: SourceFile; readonly name: string }[] {
    if (this.exporters === undefined) {
      const found = new Map<string, { file: SourceFile; name: string }[]>()
      for (const file of this.files.values()) {
        const type = this.typeOf(file)
        for (const member of type === undefined ? [] : certain(() => this.adapter.properties(type))) {
          const name = this.adapter.symbolName(member)
          for (const declared of certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(member)))) found.set(placeOf(declared), [...(found.get(placeOf(declared)) ?? []), { file, name }])
        }
      }
      this.exporters = found
    }
    return this.exporters.get(placeOf(declaration)) ?? []
  }

  // --- the checker --------------------------------------------------------

  private declarationsAt(node: Node): readonly Node[] {
    const at = node.kind === SyntaxKind.PropertyAccessExpression ? viewOf(node).name! : node.kind === SyntaxKind.ElementAccessExpression ? strip(viewOf(node).argumentExpression!) : node
    const symbol = certain(() => (at.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(at.parent) : this.adapter.symbolAt(at)))
    return symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
  }

  /** The variables that a name stands for. In JavaScript the checker takes `const c = require("./c.ts")` for an import of the file. */
  private variablesAt(node: Node): readonly Node[] {
    const symbol = node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? undefined : certain(() => this.adapter.symbolAt(node))
    const own = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol)).filter(({ kind }) => kind === SyntaxKind.VariableDeclaration)
    return own.length > 0 ? own : this.declarationsAt(node)
  }

  /** Each place of the program that writes the name `text`. */
  private named(text: string): readonly Node[] {
    if (this.byText.size === 0) {
      for (const file of this.program.files.values()) {
        const queue = children(file)
        for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
          if (isType(node)) continue
          if (node.kind === SyntaxKind.Identifier) {
            const known = this.byText.get(textOf(node)!)
            if (known === undefined) this.byText.set(textOf(node)!, [node])
            else known.push(node)
          }
          pushAll(queue, children(node))
        }
      }
    }
    return this.byText.get(text) ?? []
  }
}

/** An access that the code stores into, or deletes. */
function isWritten(access: Node): boolean {
  const parent = outermost(access).parent
  const { operator } = viewOf(parent)
  const isCount = (parent?.kind === SyntaxKind.PrefixUnaryExpression || parent?.kind === SyntaxKind.PostfixUnaryExpression) && (operator === SyntaxKind.PlusPlusToken || operator === SyntaxKind.MinusMinusToken)
  return isCount || parent?.kind === SyntaxKind.DeleteExpression || isAssignmentTarget(access)
}
/** A variable that is a member of an object: of the exports of the file, by `export` at the variable or by its name in an `export { … }`, or of a namespace. */
function isStatementVariable(declaration: Node): boolean {
  const statement = declaration.kind === SyntaxKind.VariableDeclaration ? declaration.parent?.parent : undefined
  if (statement?.kind !== SyntaxKind.VariableStatement) return false
  const name = textOf(viewOf(declaration).name)
  return hasModifier(statement, SyntaxKind.ExportKeyword) || children(statement.parent!).some((other) => other.kind === SyntaxKind.ExportDeclaration && namesExported(other).has(name!))
}
/** The local names that `export { a, b as c }` hands on. */
function namesExported(statement: Node): ReadonlySet<string> {
  const { exportClause, moduleSpecifier } = statement as unknown as { readonly exportClause?: { readonly elements?: readonly Node[] }; readonly moduleSpecifier?: Node }
  return new Set(moduleSpecifier !== undefined ? [] : (exportClause?.elements ?? []).map((element) => textOf(viewOf(element).propertyName ?? viewOf(element).name)!))
}
/** Where `node` is `this` in a member of a class: the name of the method, or an empty text for a member that nothing can call on another object. */
function methodOfInstance(node: Node): string | undefined {
  if (node.kind !== SyntaxKind.ThisKeyword) return undefined
  let at = node
  while (at.parent !== undefined && hasSameThis(at.parent, at)) at = at.parent
  const member = at.parent
  if (member?.parent?.kind !== SyntaxKind.ClassDeclaration && member?.parent?.kind !== SyntaxKind.ClassExpression) return undefined
  return member.kind === SyntaxKind.MethodDeclaration ? textOf(viewOf(member).name) : ""
}
const placeOf = (node: Node): string => `${keyOf(node.getSourceFile() as SourceFile)}:${node.kind}:${node.pos}:${node.end}`
const seenKey = (node: Node, held: Held): string => `${keyOf(held.file)} ${held.in} ${placeOf(node)}`
const isDeclaredTwice = (at: Node, parent: Node): boolean => parent.kind === SyntaxKind.ImportEqualsDeclaration || (parent.kind === SyntaxKind.VariableDeclaration && same(viewOf(parent).name, at))
/** The name stands for its value there, as in `{ r }` too. */
const isUse = (name: Node): boolean => name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment || !isDeclaredName(name)
const isConst = (declaration: Node): boolean => declaration.parent !== undefined && bindingKind(declaration.parent) === "const"

/** The variable gets a value here: by an assignment, or by `var exports = v`, which is the same variable. */
function getsValue(name: Node): boolean {
  return isAssignmentTarget(name) || (name.parent?.kind === SyntaxKind.VariableDeclaration && same(viewOf(name.parent).name, name) && viewOf(name.parent).initializer !== undefined)
}
/** `exports = module.exports`: the object that the file has already. */
function isWithWhole(name: Node): boolean {
  const store = outermost(name).parent
  if (store?.kind !== SyntaxKind.BinaryExpression) return false
  const right = strip(viewOf(store).right!)
  return isAccess(right) && memberOf(right) === "exports" && textOf(strip(viewOf(right).expression!)) === "module"
}

function namesArguments(node: Node): boolean {
  return (node.kind === SyntaxKind.Identifier && textOf(node) === "arguments") || children(node).some(namesArguments)
}

/** `exports.x = v` that is a statement of the file, or a part of `exports.x = exports.y = v`. */
function isStatementOfFile(access: Node): boolean {
  let at = outermost(access)
  while (at.parent?.kind === SyntaxKind.BinaryExpression && viewOf(at.parent).operatorToken!.kind === SyntaxKind.EqualsToken) at = outermost(at.parent)
  return at.parent?.kind === SyntaxKind.ExpressionStatement && at.parent.parent?.kind === SyntaxKind.SourceFile && !same(at, outermost(access))
}
