import { pushAll } from "@ts-lean/tsir"
import type { SourceSpan } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRef, builtinRefOfOrigin, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { builtinAt } from "../builtin-at.ts"
import { isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { CheckerPanicError, SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, TypeRef } from "../tsapi.ts"
import { staticPropertyKey } from "./literal-text.ts"
import { isAmbientStatement } from "./module-init.ts"
import { projectCode } from "./project-code.ts"
import { children, isAssignmentTarget, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"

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
export const GLOBAL: Part = { owner: GLOBAL_OWNER, side: "static" }

export interface BuiltInChange extends Part {
  /** `@@iterator` for `Symbol.iterator`; `undefined`: any member. */
  readonly member: string | undefined
  readonly at: SourceSpan
  /** Where the project hands the object on, if `at` writes to a value that can be it. */
  readonly from?: SourceSpan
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
/** What has the members of the library, and none of the project. */
const LITERALS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.ArrayLiteralExpression, SyntaxKind.RegularExpressionLiteral, SyntaxKind.StringLiteral, SyntaxKind.NumericLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateExpression,
])
const NO_OBJECT = ["undefined", "null", "void", "never"] as const
const withPrototype = (owner: string): Value => ({ objects: [], prototypes: [{ owner, side: "instance" }], isOpen: false })
const isDefinite = (value: Value): boolean => value.objects.length > 0 || value.prototypes.some((part) => part.owner !== SOME)
const joined = (values: readonly Value[]): Value => ({ objects: values.flatMap((v) => v.objects), prototypes: distinct(values.flatMap((v) => v.prototypes)), isOpen: values.some((v) => v.isOpen) })
const distinct = (parts: readonly Part[]): readonly Part[] => [...new Map(parts.map((part) => [`${part.owner} ${part.side}`, part])).values()]

/** A constructor: something calls it, so whoever is given one need not want its members. */
export const isConstructor = ({ owner, side }: Part): boolean => side === "static" && owner !== GLOBAL_OWNER && !NAMESPACES.has(owner)

/** The prototype of the object itself: `Object.prototype` for `Math`, none for `Object.prototype`. The errors and the lists of numbers have
 * one more between. */
export function prototypesOfPart(part: Part): readonly Part[] {
  const isPlain = part.owner !== SOME && part.owner !== ESCAPED && !part.owner.endsWith("Error") && builtinRef(`lib:es/${part.owner}#prototype.x`)?.family === undefined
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

/** What both halves ask of a name, a key and a type. */
export class Source {
  readonly #symbols = new Map<Node, number | undefined>()
  readonly #nodes = new Map<SourceFile, readonly Node[]>()
  readonly #imported = new Map<SourceFile, ReadonlyMap<string, Node>>()
  readonly #values = new Map<Node, Value>()
  readonly #builtIns = new Map<Node, BuiltinRef | undefined>()
  readonly inputs: ChangeInputs
  #files: ReadonlySet<string> | undefined

  constructor(inputs: ChangeInputs) {
    this.inputs = { ...inputs, sourceFiles: projectCode(inputs.sourceFiles) }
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
    const [declaration, more] = this.declarationsOf(name)
    if (declaration?.kind !== SyntaxKind.VariableDeclaration || more !== undefined || declaration.parent === undefined || bindingKind(declaration.parent) !== "const" || !this.isOfProject(declaration)) return name
    const { initializer, name: whole } = view(declaration)
    return initializer === undefined || whole!.kind !== SyntaxKind.Identifier ? name : strip(initializer)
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

  typeAt(node: Node): TypeRef | undefined {
    return certain(() => this.adapter.typesAt([node]))[0]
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
  /** The source names a function of the library, or reads one from a value that it makes or from an object of the library. (A type can say so of any.) */
  isLibraryCode(callee: Node): boolean {
    const at = strip(callee)
    if (at.kind === SyntaxKind.Identifier) {
      const value = this.constantOf(at)
      // (A list with a name can have been given a member.)
      return same(value, at) ? this.isLibrary(at) : value.kind !== SyntaxKind.ArrayLiteralExpression && value.kind !== SyntaxKind.RegularExpressionLiteral && this.isLibraryCode(value)
    }
    if (at.kind === SyntaxKind.NewExpression || at.kind === SyntaxKind.CallExpression || isAccess(at)) return this.isLibraryCode(view(at).expression!)
    return LITERALS.has(at.kind)
  }
  /** The source shows where the value is made: a literal, or a `const` that holds one. */
  isMade(node: Node): boolean {
    const at = strip(node)
    const value = at.kind === SyntaxKind.Identifier ? this.constantOf(at) : at
    return value.kind === SyntaxKind.ObjectLiteralExpression || LITERALS.has(value.kind) || isFunctionLike(value) || isClass(value)
  }
  /** `const o: any = { … }` is that object. */
  #madeAs(node: Node): Node {
    const value = node.kind === SyntaxKind.Identifier && this.isUntyped(node) ? this.constantOf(node) : node
    return value.kind === SyntaxKind.ObjectLiteralExpression ? value : node
  }
  #valueOfType(type: TypeRef | undefined): Value {
    const { adapter } = this
    if (type === undefined) return ANYTHING
    const facts = adapter.typeFacts(type)
    if (facts.has("union")) return joined(certain(() => adapter.unionParts(type)).map((part) => this.#valueOfType(part)))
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
    const known = name === undefined || name === "Object" ? undefined : builtinRef(`lib:es/${name}#prototype.x`)
    if (known !== undefined && known.owner !== "Function" && (known.family !== undefined || OWNERS.has(known.owner))) return withPrototype(known.owner)
    if (certain(() => adapter.tupleElements(type)) !== undefined) return withPrototype("Array")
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
      // An object of the class itself, whose prototype is the project's.
      case SyntaxKind.ThisKeyword:
        if (this.thisOf(at) !== undefined) return []
        break
      case SyntaxKind.NewExpression:
        if (this.classOf(view(at).expression!) !== undefined) return []
        break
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

  /** What `node.prototype` can be. */
  prototypesHeldBy(node: Node): readonly Part[] {
    const at = strip(node)
    if (this.classOf(at) !== undefined || (at.kind === SyntaxKind.Identifier && this.declarationsOf(at).some((d) => d.kind === SyntaxKind.FunctionDeclaration))) return []
    if (at.kind === SyntaxKind.SuperKeyword) return [...this.baseOf(this.thisOf(at)!.of, "instance"), { owner: ESCAPED, side: "instance" }]
    const { objects, isOpen } = this.valueAt(node)
    // (Whatever its type says, a value can inherit from a constructor, by `Object.setPrototypeOf`.)
    return [...objects.filter(isConstructor).map(({ owner }): Part => ({ owner, side: "instance" })), ...(isOpen || objects.length === 0 ? [{ owner: ESCAPED, side: "instance" } as const] : [])]
  }

  /** The members that the key of `access` can name, `undefined` among them for any; numbers, symbols and the names of an object's own
   * fields are none. */
  namesAt(access: Node): readonly (string | undefined)[] {
    const name = this.memberOf(access)
    return name !== undefined ? [name] : this.namesOfKey(access.kind === SyntaxKind.PropertyAccessExpression ? undefined : view(access).argumentExpression)
  }
  namesOfKey(key: Node | undefined): readonly (string | undefined)[] {
    if (key === undefined) return [undefined]
    const name = this.valueOf(key)
    if (name !== undefined) return [name]
    const type = this.typeAt(key)
    if (type === undefined) return [undefined]
    const { adapter } = this
    return certain(() => adapter.unionParts(type)).flatMap((part) => {
      const text = certain(() => adapter.stringLiteralText(part))
      const facts = adapter.typeFacts(part)
      return text !== undefined ? [text] : facts.has("stringLike") || facts.has("any") || facts.has("unknown") ? [undefined] : []
    })
  }

  isPrimitive(node: Node): boolean {
    const type = this.typeAt(node)
    return type !== undefined && this.isPrimitiveType(type)
  }
  isPrimitiveType(type: TypeRef): boolean {
    const parts = certain(() => this.adapter.unionParts(type))
    return parts.length > 0 && parts.every((part) => {
      const facts = this.adapter.typeFacts(part)
      return PRIMITIVE.some((fact) => facts.has(fact))
    })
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

  /** The type of the value, under a cast, has a member `name` of its own. (An index signature names none, and `any` neither.) */
  declares(node: Node, name: string | undefined): boolean {
    return name !== undefined && this.#hasMember(this.typeAt(strip(node)), name)
  }
  #hasMember(type: TypeRef | undefined, name: string): boolean {
    if (type === undefined) return false
    const { adapter } = this
    const facts = adapter.typeFacts(type)
    if (facts.has("union")) return certain(() => adapter.unionParts(type)).every((part) => NO_OBJECT.some((fact) => adapter.typeFacts(part).has(fact)) || this.#hasMember(part, name))
    if (facts.has("typeParameter")) {
      const constraint = certain(() => adapter.baseConstraint(type))
      return constraint !== type && this.#hasMember(constraint, name)
    }
    return certain(() => adapter.properties(type)).some((property) => adapter.symbolName(property) === name)
  }

  isCallable(type: TypeRef): boolean {
    const parts = this.adapter.typeFacts(type).has("union") ? certain(() => this.adapter.unionParts(type)) : [type]
    return parts.some((part) => certain(() => this.adapter.callSignatures(part)).length > 0 || certain(() => this.adapter.constructSignatures(part)).length > 0)
  }
}

const IMPORTS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportClause, SyntaxKind.ImportSpecifier, SyntaxKind.NamespaceImport, SyntaxKind.ImportEqualsDeclaration])
const PRIMITIVES = [["stringLike", "String"], ["numberLike", "Number"], ["booleanLike", "Boolean"], ["bigintLike", "BigInt"], ["esSymbolLike", "Symbol"]] as const
/** The catalogue's name of the owner that a type of the library is. */
const ownerOf = (typeName: string): string => builtinRef(`lib:es/${typeName}#prototype.x`)?.owner ?? typeName
/** Functions of `Object` and `Reflect` that give what an object holds, or write to it: what they do goes with them where they have another
 * name. (To freeze an object changes no value.) */
export const HANDLERS: ReadonlySet<string> = new Set(["getPrototypeOf", "get", "assign", "defineProperty", "defineProperties", "deleteProperty", "set", "setPrototypeOf"])
/** The built-in objects that are no functions: nothing calls them, so whoever is given one wants its members. */
export const NAMESPACES: ReadonlySet<string> = new Set(["Atomics", "Intl", "JSON", "Math", "Reflect", "WebAssembly"])
const PRIMITIVE = ["stringLike", "numberLike", "bigintLike", "booleanLike", "enumLike", "undefined", "null", "void", "never"] as const
