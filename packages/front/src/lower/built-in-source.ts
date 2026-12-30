import { pushAll } from "@ts-lean/tsir"
import type { SourceSpan } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRef, builtinRefOfOrigin, canonicalModelId, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { builtinAt } from "../builtin-at.ts"
import { isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, TypeRef } from "../tsapi.ts"
import { isAmbientStatement } from "./module-init.ts"
import { NODE_GLOBALS } from "./node-globals.ts"
import { projectCode } from "./project-code.ts"
import { ShownValues } from "./shown-value.ts"
import { children, isAssignmentTarget, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"
import { staticPropertyKey } from "../literal-text.ts"

/** What the two halves of T-P6-490 ask of a name, a key and a type: `built-in-writes.ts` (who writes to a built-in) and
 * `changed-built-in.ts` (who uses it). */

/** A built-in object: what a name of the library holds (`static`: `Math`, `Array`, the global object under {@link GLOBAL_OWNER}) or its
 * prototype (`instance`). The owner is the catalogue's. {@link SOME} is any of them, and {@link ESCAPED} any constructor that went where nobody
 * follows it. */
export interface Part {
  readonly owner: string
  readonly side: "static" | "instance"
}
export const SOME = "*"
export const ESCAPED = "?"
/** What the catalogue says of the prototype of `owner`, by the name of its type in the library too (`ReadonlyArray`): its owner and its family. */
export const prototypeRef = (owner: string): BuiltinRef | undefined => builtinRef(canonicalModelId({ owner, member: "x", placement: "instance" }))
export const GLOBAL: Part = { owner: GLOBAL_OWNER, side: "static" }

export interface BuiltInChange extends Part {
  /** `@@iterator` for `Symbol.iterator`; `undefined`: any member. */
  readonly member: string | undefined
  readonly at: SourceSpan
  /** Where the project hands the object on, if `at` writes to a value that can be it. */
  readonly from?: SourceSpan
  /** Can another object of the program inherit from this one? `shown`: the source shows that one does. `maybe`: it goes where nobody follows it, or
   * something inherits from what the source does not show, or only classes of the program do, which go nowhere as values. */
  readonly base?: "shown" | "maybe"
}

/** The answer of `read`, or `instead` where the checker fails to give one: what is safe to say then. */
export function answered<A>(read: () => A, instead: A): A {
  try {
    return read()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return instead
  }
}

/** The answer of `read`, or that of `instead` where the type is, or holds, a number that the checker cannot write. No answer there leaves the failure. */
function unlessInfinite<A>(read: () => A, instead: () => A | undefined): A {
  try {
    return read()
  } catch (error) {
    const answer = error instanceof InfiniteLiteralTypeError ? instead() : undefined
    if (answer === undefined) throw error
    return answer
  }
}

export interface ChangeInputs {
  readonly adapter: CheckerAdapter
  readonly program: Program
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
}

export type View = Node & {
  readonly expression?: Node
  readonly name?: Node
  readonly propertyName?: Node
  readonly argumentExpression?: Node
  readonly arguments?: readonly Node[]
  readonly initializer?: Node
  readonly left?: Node
  readonly right?: Node
  readonly operatorToken?: Node
  readonly operator?: SyntaxKind
  readonly operand?: Node
  readonly condition?: Node
  readonly whenTrue?: Node
  readonly whenFalse?: Node
  readonly dotDotDotToken?: Node
  readonly parameters?: readonly Node[]
  readonly properties?: readonly Node[]
  readonly heritageClauses?: readonly { readonly token: SyntaxKind; readonly types: readonly View[] }[]
  readonly elements?: readonly Node[]
  readonly declarationList?: Node
  readonly token?: SyntaxKind
  readonly body?: Node
}
export const view = (node: Node): View => node as View

export const GLOBAL_OBJECTS: ReadonlySet<string> = new Set(["globalThis", "window", "self", "global"])
const ROWS = catalogueRows()
export const GLOBAL_FUNCTIONS: ReadonlySet<string> = new Set(ROWS.filter((row) => row.ref.owner === GLOBAL_OWNER).map((row) => row.ref.member))
export const MEMBERS: ReadonlySet<string> = new Set(ROWS.map((row) => `${row.ref.owner} ${row.ref.placement} ${row.ref.member}`))
export const OWNERS: ReadonlySet<string> = new Set(ROWS.map((row) => row.ref.owner))
/** The library's names start with a capital, but for the functions of the global object. */
export const mayBeLibrary = (name: string): boolean => /^[A-Z]/.test(name) || GLOBAL_FUNCTIONS.has(name)
const isType = (node: Node): boolean => node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode && node.kind !== SyntaxKind.ExpressionWithTypeArguments
export const isAccess = (node: Node): boolean => node.kind === SyntaxKind.PropertyAccessExpression || node.kind === SyntaxKind.ElementAccessExpression
export const isClass = (node: Node): boolean => node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression
const isUpdate = (node: Node): boolean => [SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken].includes(view(node).operator as SyntaxKind.PlusPlusToken)
export const fileOf = (node: Node): SourceFile => node.getSourceFile() as SourceFile

/** Assigned, updated or deleted. */
export function isWritten(node: Node): boolean {
  const at = outermost(node)
  return isAssignmentTarget(at) || at.parent?.kind === SyntaxKind.DeleteExpression || (at.parent !== undefined && isUpdate(at.parent))
}

/** The nodes of `root` that run, in the order of the source: no types and no ambient declarations. */
export function running(root: Node): readonly Node[] {
  const found: Node[] = []
  const queue = [root]
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (isType(at) || at.kind === SyntaxKind.InterfaceDeclaration || at.kind === SyntaxKind.TypeAliasDeclaration || isAmbientStatement(at)) continue
    found.push(at)
    pushAll(queue, children(at).reverse())
  }
  return found
}

/** The variables that a statement declares. */
export const variablesOf = (statement: Node): readonly Node[] => (statement.kind === SyntaxKind.VariableStatement ? children(view(statement).declarationList!) : [])

export function once<K, V>(known: Map<K, V>, key: K, compute: () => V): V {
  if (!known.has(key)) known.set(key, compute())
  return known.get(key)!
}

/** What a value can be by its type: the constructors and namespace objects among it (`objects`), its prototypes, and whether it can be
 * a constructor that the type does not name (`isOpen`). */
interface Value {
  readonly objects: readonly Part[]
  readonly prototypes: readonly Part[]
  readonly isOpen: boolean
}
export const ANY_PROTOTYPE: Part = { owner: SOME, side: "instance" }
const ANYTHING: Value = { objects: [], prototypes: [ANY_PROTOTYPE], isOpen: true }
const OBJECT: Value = { objects: [], prototypes: [ANY_PROTOTYPE], isOpen: false }
const NOTHING: Value = { objects: [], prototypes: [], isOpen: false }
const NO_OBJECT = ["undefined", "null", "void", "never"] as const
const withPrototype = (owner: string): Value => ({ objects: [], prototypes: [{ owner, side: "instance" }], isOpen: false })
const isDefinite = (value: Value): boolean => value.objects.length > 0 || value.prototypes.some((part) => part.owner !== SOME)
const joined = (values: readonly Value[]): Value => ({ objects: values.flatMap((v) => v.objects), prototypes: distinct(values.flatMap((v) => v.prototypes)), isOpen: values.some((v) => v.isOpen) })
const distinct = (parts: readonly Part[]): readonly Part[] => [...new Map(parts.map((part) => [`${part.owner} ${part.side}`, part])).values()]

/** A constructor: something calls it, so whoever is given one need not want its members. */
export const isConstructor = ({ owner, side }: Part): boolean => side === "static" && owner !== GLOBAL_OWNER && !NAMESPACES.has(owner)

/** The prototype of the object itself: `Object.prototype` for `Math`, none for `Object.prototype`. The errors, the lists of
 * numbers and the objects of Node have one more between. */
export function prototypesOfPart(part: Part): readonly Part[] {
  const isPlain = !NODE_GLOBALS.has(part.owner) && part.owner !== SOME && part.owner !== ESCAPED && !part.owner.endsWith("Error") && prototypeRef(part.owner)?.family === undefined
  if (!isPlain || part.owner === "Error") return [ANY_PROTOTYPE]
  if (isConstructor(part)) return [{ owner: "Function", side: "instance" }]
  return part.side === "instance" && part.owner === "Object" ? [] : [{ owner: "Object", side: "instance" }]
}

/** The member of a class or the function that has its own `this` around `node`. A name in brackets and a decorator are evaluated outside of
 * the member that they stand at. */
export function memberAround(node: Node): Node | undefined {
  let [inner, at] = [node, node.parent]
  const isOwn = (): boolean => inner.kind !== SyntaxKind.ComputedPropertyName && inner.kind !== SyntaxKind.Decorator && (at!.kind === SyntaxKind.PropertyDeclaration || (isFunctionLike(at!) && at!.kind !== SyntaxKind.ArrowFunction))
  while (at !== undefined && !isOwn()) [inner, at] = [at, at.parent]
  return at
}
export const hasOwnThis = (node: Node): boolean => memberAround(node) !== undefined

/** A name in the code of the project, and where it stands among all of them. */
export interface Named {
  readonly file: SourceFile
  readonly node: Node
  readonly order: number
}
/** The names of the project: all of them, those of each symbol, and those on which the checker failed. Each list is in the order of the source. */
interface Names {
  readonly all: readonly Named[]
  readonly of: ReadonlyMap<number, readonly Named[]>
  readonly unanswered: readonly Named[]
}
const UNANSWERED = "unanswered"

/** What both halves ask of a name, a key and a type. */
export class Source {
  static readonly #known = new WeakMap<ChangeInputs, Source>()
  /** One for a project: what it read stays true, and each new one would read it again. */
  static of(inputs: ChangeInputs): Source {
    const source = Source.#known.get(inputs) ?? new Source(inputs)
    Source.#known.set(inputs, source)
    return source
  }

  readonly #symbols = new Map<Node, number | undefined>()
  readonly #nodes = new Map<SourceFile, readonly Node[]>()
  readonly #imported = new Map<SourceFile, ReadonlyMap<string, Node>>()
  readonly #values = new Map<Node, Value>()
  readonly #builtIns = new Map<Node, BuiltinRef | undefined>()
  readonly inputs: ChangeInputs
  readonly values: ShownValues
  #files: ReadonlySet<string> | undefined
  #names: Names | undefined

  constructor(inputs: ChangeInputs) {
    this.inputs = { ...inputs, sourceFiles: projectCode(inputs.sourceFiles) }
    this.values = new ShownValues(inputs.adapter, inputs.program, this.inputs.sourceFiles)
  }

  get adapter(): CheckerAdapter {
    return this.inputs.adapter
  }

  nodesOf(file: SourceFile): readonly Node[] {
    return once(this.#nodes, file, () => running(file))
  }

  /** The symbol that a name stands for, through imports. */
  symbolOf(name: Node): number | undefined {
    return once(this.#symbols, name, () => {
      const symbol = this.#symbolAt(name)
      return symbol === undefined ? undefined : this.adapter.symbolId(certain(() => this.adapter.canonicalSymbol(symbol)))
    })
  }
  /** The name of `{ m }` is a property and a value, and the value counts. */
  #symbolAt(name: Node) {
    const { parent } = name
    return certain(() => (parent?.kind === SyntaxKind.ShorthandPropertyAssignment && same(view(parent).name, name) ? this.adapter.shorthandValueSymbol(parent) : this.adapter.symbolAt(name)))
  }

  /** Read once: who asks for the names of many constants reads the project once and not for each of them (T-P6-652). */
  get names(): Names {
    return (this.#names ??= this.#readNames())
  }
  #readNames(): Names {
    const all = this.inputs.sourceFiles.flatMap((file) => this.nodesOf(file).filter((node) => node.kind === SyntaxKind.Identifier).map((node) => ({ file, node }))).map((name, order): Named => ({ ...name, order }))
    const of = new Map<number, Named[]>()
    const unanswered: Named[] = []
    for (const name of all) {
      const symbol = answered<number | typeof UNANSWERED | undefined>(() => this.symbolOf(name.node), UNANSWERED)
      if (symbol === UNANSWERED) unanswered.push(name)
      else if (symbol !== undefined) once(of, symbol, () => []).push(name)
    }
    return { all, of, unanswered }
  }

  /** The import of its file that gives this name. */
  importOf(name: Node): Node | undefined {
    const file = fileOf(name)
    return once(this.#imported, file, () => new Map(this.nodesOf(file).flatMap((node) => (IMPORTS.has(node.kind) ? [[textOf(view(node).name) ?? "", node] as const] : [])))).get(textOf(name) ?? "")
  }
  isImported(name: Node): boolean {
    return this.importOf(name) !== undefined
  }

  declarationsOf(name: Node): readonly Node[] {
    const symbol = this.#symbolAt(name)
    return symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
  }

  /** The declaration stands in the code of the project. */
  isOfProject(declaration: Node): boolean {
    return (this.#files ??= new Set(this.inputs.sourceFiles.map((file) => file.fileName))).has(fileOf(declaration).fileName)
  }
  /** What the `const` that `name` stands for is made with, or the name itself. What a package holds is not read, its TypeScript source neither: it
   * can run other code than it shows (`project-code.ts`). */
  constantOf(name: Node): Node {
    const [declaration] = this.declarationsOf(name)
    if (declaration?.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || bindingKind(declaration.parent) !== "const" || !this.isOfProject(declaration)) return name
    const { initializer } = view(declaration)
    return initializer === undefined ? name : strip(initializer)
  }

  isDeclaredByLibrary(name: Node): boolean {
    return this.declarationsOf(name).some((d) => isEsLibraryPath(fileOf(d).fileName))
  }

  /** The name is the library's (the global object: or the host's), and no value of the program has it. */
  isLibrary(name: Node): boolean {
    const declared = this.declarationsOf(name)
    if (GLOBAL_OBJECTS.has(textOf(name) ?? "")) return declared.every((d) => fileOf(d).fileName.endsWith(".d.ts"))
    const values = declared.filter((d) => d.kind !== SyntaxKind.InterfaceDeclaration)
    return values.length > 0 && values.every((d) => isEsLibraryPath(fileOf(d).fileName))
  }

  /** The type of the value. The checker has no answer for that of a number that is no finite double (`1e999`, or a constant with it): such a value is a
   * number, and nothing more is asked of it here. */
  typeAt(node: Node): TypeRef | undefined {
    return unlessInfinite(() => certain(() => this.adapter.typesAt([node]))[0], () => certain(() => this.adapter.primitiveType("number")))
  }
  /** The types of a union, each other type alone, with `number` for such a number among them. */
  partsOf(type: TypeRef): readonly TypeRef[] {
    const { adapter } = this
    const written = (of: TypeRef) => () => certain(() => adapter.unionParts(of))
    return unlessInfinite(written(type), () => {
      const kinds = certain(() => adapter.literalsAsKinds(type))
      return kinds === undefined ? undefined : unlessInfinite(written(kinds), () => this.#partsWithEnum(kinds))
    })
  }
  /** The kind of a member of an enum is the enum, which holds the number again: its members are asked one by one. `null` beside it is
   * left out, which nobody asks for. No answer where another type stands beside the enum: the checker names no part of such a union alone. */
  #partsWithEnum(type: TypeRef): readonly TypeRef[] | undefined {
    const { adapter } = this
    const some = certain(() => adapter.nonNullable(type))
    // (A union of an enum and another type has no symbol.)
    const symbol = some === undefined ? undefined : certain(() => adapter.typeSymbol(some))
    const members = symbol === undefined ? [] : certain(() => adapter.declarationsOf(symbol)).flatMap((of) => children(of).filter((child) => child.kind === SyntaxKind.EnumMember))
    const types = members.flatMap((member) => this.typeAt(member) ?? [])
    if (types.length === 0 || types.length < members.length) return undefined
    const missing = certain(() => adapter.primitiveType("undefined"))
    return [...types, ...(missing !== undefined && certain(() => adapter.isAssignable(missing, type)) !== false ? [missing] : [])]
  }

  /** The member that a written name is (`o.m`, `{ m: … }`), or that a key is ({@link valueOf}). */
  nameOf(name: Node | undefined): string | undefined {
    if (name === undefined) return undefined
    return name.kind === SyntaxKind.ComputedPropertyName ? this.valueOf(view(name).expression) : staticPropertyKey(fileOf(name), name)
  }

  /** The member that a key names, by what the source writes: a literal, a `const` that holds one, a symbol of `Symbol`. */
  valueOf(key: Node | undefined): string | undefined {
    if (key === undefined) return undefined
    const seen = new Set<Node>()
    let at = strip(key)
    while (at.kind === SyntaxKind.Identifier) {
      const value = this.constantOf(at)
      if (value === at || seen.has(at)) return undefined
      seen.add(at)
      at = value
    }
    if (at.kind !== SyntaxKind.PropertyAccessExpression) return staticPropertyKey(fileOf(at), at)
    const of = strip(view(at).expression!)
    return of.kind === SyntaxKind.Identifier && textOf(of) === "Symbol" && this.isLibrary(of) ? `@@${textOf(view(at).name)}` : undefined
  }

  memberOf(access: Node): string | undefined {
    return access.kind === SyntaxKind.PropertyAccessExpression ? this.nameOf(view(access).name) : this.valueOf(view(access).argumentExpression)
  }

  /** The built-in that a callee or an access names, one of those that the catalogue has no row of too (`f.call`, where `f` is a built-in itself). */
  builtinOf(node: Node): BuiltinRef | undefined {
    return once(this.#builtIns, node, () => this.#readBuiltIn(node))
  }
  #readBuiltIn(node: Node): BuiltinRef | undefined {
    // (No built-in has such a name, and the checker fails when it is asked about one.)
    if (isAccess(node) && this.memberOf(node)?.isWellFormed() === false) return undefined
    const { adapter, inputs: { program } } = this
    const known = builtinAt(adapter, program, node)
    const origin = known !== undefined || !isAccess(node) ? undefined : resolveOrigin(adapter, program, node)
    return known ?? (origin === undefined ? undefined : builtinRefOfOrigin(origin))
  }

  /** What a value of `node` can be, under a cast and as the cast says. */
  valueAt(node: Node): Value {
    return once(this.#values, node, () => {
      const inner = this.#madeAs(strip(node))
      const own = inner.kind === SyntaxKind.ObjectLiteralExpression ? OBJECT : this.#valueOfType(this.typeAt(inner))
      const said = same(inner, node) ? own : this.#valueOfType(this.typeAt(node))
      if (said === own || !isDefinite(said)) return own
      return isDefinite(own) ? joined([own, said]) : said
    })
  }
  /** `const o = { … }` is that object, whatever type it has. */
  #madeAs(node: Node): Node {
    const value = node.kind === SyntaxKind.Identifier ? this.constantOf(node) : node
    return value.kind === SyntaxKind.ObjectLiteralExpression ? value : node
  }
  #valueOfType(type: TypeRef | undefined): Value {
    const { adapter } = this
    if (type === undefined) return ANYTHING
    const facts = adapter.typeFacts(type)
    if (facts.has("union")) return joined(this.partsOf(type).map((part) => this.#valueOfType(part)))
    if (NO_OBJECT.some((fact) => facts.has(fact))) return NOTHING
    const primitive = PRIMITIVES.find(([fact]) => facts.has(fact))
    if (primitive !== undefined) return withPrototype(primitive[1])
    if (facts.has("typeParameter")) {
      const constraint = certain(() => adapter.baseConstraint(type))
      return constraint === undefined || constraint === type ? ANYTHING : this.#valueOfType(constraint)
    }
    if (facts.has("intersection")) {
      const parts = certain(() => adapter.intersectionParts(type)).map((part) => this.#valueOfType(part))
      const known = parts.filter(isDefinite)
      return joined(known.length > 0 ? known : parts)
    }
    const name = certain(() => adapter.libraryTypeName(type))
    if (name !== undefined && (name.endsWith("Constructor") || NAMESPACES.has(name))) {
      const object: Part = { owner: ownerOf(name), side: "static" }
      return { objects: [object], prototypes: prototypesOfPart(object), isOpen: false }
    }
    // `Object` and the library's aliases (`Record`) are no class of their own.
    const known = name === undefined || name === "Object" ? undefined : prototypeRef(name)
    if (known !== undefined && known.owner !== "Function" && (known.family !== undefined || OWNERS.has(known.owner))) return withPrototype(known.owner)
    if (certain(() => facts.has("tuple"))) return withPrototype("Array")
    return known?.owner === "Function" || this.isCallable(type) ? { ...withPrototype("Function"), isOpen: true } : ANYTHING
  }

  /** The class of the program that `node` names, or is `this` of a static member of. */
  classOf(node: Node): Node | undefined {
    const at = strip(node)
    if (at.kind === SyntaxKind.ThisKeyword) return this.thisOf(at)?.isStatic === true ? this.thisOf(at)!.of : undefined
    if (at.kind !== SyntaxKind.Identifier) return undefined
    const value = this.declarationsOf(at).find(isClass) ?? this.constantOf(at)
    return isClass(value) ? value : undefined
  }
  /** The class whose member `this` or `super` stands in. */
  thisOf(node: Node): { readonly of: Node; readonly isStatic: boolean } | undefined {
    const member = memberAround(node)
    const of = member?.parent
    if (member === undefined || of === undefined || !isClass(of)) return undefined
    return { of, isStatic: member.kind === SyntaxKind.ClassStaticBlockDeclaration || children(member).some((child) => child.kind === SyntaxKind.StaticKeyword) }
  }

  /** The built-in object that a class of the program extends, for `side` of the class: none where it extends a class of the program,
   * {@link SOME} where nobody knows. */
  baseOf(of: Node, side: Part["side"]): readonly Part[] {
    const clause = children(of).find((child) => child.kind === SyntaxKind.HeritageClause && (child as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
    if (clause === undefined) return [{ owner: side === "static" ? "Function" : "Object", side: "instance" }]
    const base = view(children(clause)[0]!).expression!
    if (this.classOf(base) !== undefined) return []
    const { objects, isOpen } = this.valueAt(base)
    return isOpen || objects.length === 0 ? [ANY_PROTOTYPE] : objects.map(({ owner }) => ({ owner, side }))
  }

  /** The prototypes that the value of `node` can have: built-in ones by its type, {@link SOME} where the type does not say. */
  prototypesOf(node: Node): readonly Part[] {
    const at = strip(node)
    const of = this.classOf(at)
    if (of !== undefined) return this.baseOf(of, "static")
    switch (at.kind) {
      case SyntaxKind.SuperKeyword:
        return [ANY_PROTOTYPE]
      case SyntaxKind.ObjectLiteralExpression:
        return view(at).properties!.some((p) => p.kind === SyntaxKind.SpreadAssignment || this.nameOf(view(p).name) === "__proto__") ? [ANY_PROTOTYPE] : [{ owner: "Object", side: "instance" }]
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        if (this.memberOf(at) !== "prototype") break
        const holder = this.classOf(view(at).expression!)
        if (holder !== undefined) return this.baseOf(holder, "instance")
        const { objects } = this.valueAt(view(at).expression!)
        return objects.length === 0 ? [ANY_PROTOTYPE] : objects.flatMap(({ owner }) => prototypesOfPart({ owner, side: "instance" }))
      }
    }
    return this.valueAt(node).prototypes
  }

  /** Whatever object `node` can be, `new C()` made it, where `C` is a class of the program: its prototype and its constructor are of the program. (Where
   * somebody gave it others, no write to them is shown: `built-in-unshown.ts` has it.) */
  isOfProgramClass(node: Node): boolean {
    return this.values.shown(node).every((value) => value.k === "made" && value.shape === "instance" && value.owner === undefined)
  }

  /** What `node.prototype` can be. */
  prototypesHeldBy(node: Node): readonly Part[] {
    const at = strip(node)
    if (this.classOf(at) !== undefined || (at.kind === SyntaxKind.Identifier && this.declarationsOf(at).some((d) => d.kind === SyntaxKind.FunctionDeclaration))) return []
    if (at.kind === SyntaxKind.SuperKeyword) return [...this.baseOf(this.thisOf(at)!.of, "instance"), { owner: ESCAPED, side: "instance" }]
    const { objects, isOpen } = this.valueAt(node)
    // (Whatever its type says, a value can inherit from a constructor, by `Object.setPrototypeOf`.)
    return [...objects.filter(isConstructor).map(({ owner }): Part => ({ owner, side: "instance" })), ...(isOpen || objects.length === 0 ? [{ owner: ESCAPED, side: "instance" } as const] : [])]
  }

  /** The members that the key of `access` can name, `undefined` among them for any. */
  namesAt(access: Node): readonly (string | undefined)[] {
    const name = this.memberOf(access)
    return name !== undefined ? [name] : this.namesOfKey(access.kind === SyntaxKind.PropertyAccessExpression ? undefined : view(access).argumentExpression)
  }
  /** A key that the source does not show can be every name, whatever type it has: a type parameter, `T["k"]`, `"JSON"` too, which a caller can
   * claim. Only a number is believed, and names none. */
  namesOfKey(key: Node | undefined): readonly (string | undefined)[] {
    const name = this.valueOf(key)
    if (key === undefined || name !== undefined) return [name]
    const parts = this.#partsOfKey(key)
    return parts?.every((part) => this.adapter.typeFacts(part).has("numberLike")) === true ? [] : [undefined]
  }
  /** The names that the type of the key says, where it says each: for a use that does no harm under another name. */
  namesByType(access: Node): readonly string[] | undefined {
    const parts = access.kind === SyntaxKind.PropertyAccessExpression ? undefined : this.#partsOfKey(view(access).argumentExpression!)
    const names = parts?.map((part) => certain(() => this.adapter.stringLiteralText(part)))
    return names?.every((name) => name !== undefined) === true ? names : undefined
  }
  #partsOfKey(key: Node): readonly TypeRef[] | undefined {
    const type = this.typeAt(key)
    return type === undefined ? undefined : this.partsOf(type)
  }

  isPrimitive(node: Node): boolean {
    const type = this.typeAt(node)
    return type !== undefined && this.isPrimitiveType(type)
  }
  isPrimitiveType(type: TypeRef): boolean {
    const parts = this.partsOf(type)
    return parts.length > 0 && parts.every((part) => {
      const facts = this.adapter.typeFacts(part)
      return PRIMITIVE.some((fact) => facts.has(fact))
    })
  }
  /** The types of what a list holds. */
  elementsOf(node: Node): readonly TypeRef[] | undefined {
    const type = this.typeAt(strip(node))
    if (type === undefined) return undefined
    const tuple = certain(() => this.adapter.tupleElements(type))
    if (tuple !== undefined) return tuple.map((element) => element.type)
    const name = certain(() => this.adapter.libraryTypeName(type))
    return name === "Array" || name === "ReadonlyArray" ? certain(() => this.adapter.typeArguments(type)) : undefined
  }
  /** Its type has a member under any name. */
  isDictionary(node: Node): boolean {
    const type = this.typeAt(strip(node))
    return type !== undefined && certain(() => this.adapter.indexInfos(type)).length > 0
  }
  /** The type of the value is `any`, or nobody knows it. */
  isUntyped(node: Node): boolean {
    const type = this.typeAt(node)
    return type === undefined || this.adapter.typeFacts(type).has("any")
  }

  /** What declares the member `name` of the value: nothing, where its type does not say that it has one. */
  membersNamed(node: Node, name: string): readonly Node[] {
    const type = this.typeAt(node)
    const symbol = type === undefined ? undefined : certain(() => this.adapter.propertyNamed(type, name))
    return symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
  }
  hasMember(type: TypeRef, name: string): boolean {
    return certain(() => this.adapter.properties(type)).some((property) => this.adapter.symbolName(property) === name)
  }

  isCallable(type: TypeRef): boolean {
    const parts = this.adapter.typeFacts(type).has("union") ? this.partsOf(type) : [type]
    return parts.some((part) => certain(() => this.adapter.callSignatures(part)).length > 0 || certain(() => this.adapter.constructSignatures(part)).length > 0)
  }
}

const IMPORTS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportClause, SyntaxKind.ImportSpecifier, SyntaxKind.NamespaceImport, SyntaxKind.ImportEqualsDeclaration])
const PRIMITIVES = [["stringLike", "String"], ["numberLike", "Number"], ["booleanLike", "Boolean"], ["bigintLike", "BigInt"], ["esSymbolLike", "Symbol"]] as const
/** The catalogue's name of the owner that a type of the library is. */
export const ownerOf = (typeName: string): string => prototypeRef(typeName)?.owner ?? typeName
/** Functions of `Object` and `Reflect` that give what an object holds, or write to it: what they do goes with them where they have another
 * name. (To freeze an object changes no value.) */
export const HANDLERS: ReadonlySet<string> = new Set(["getPrototypeOf", "get", "assign", "defineProperty", "defineProperties", "deleteProperty", "set", "setPrototypeOf"])
/** The built-in objects that are no functions: nothing calls them, so whoever is given one wants its members. */
export const NAMESPACES: ReadonlySet<string> = new Set(["Atomics", "Intl", "JSON", "Math", "Reflect", "WebAssembly"])
const PRIMITIVE = ["stringLike", "numberLike", "bigintLike", "booleanLike", "enumLike", "undefined", "null", "void", "never"] as const
