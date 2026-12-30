import type { SourceSpan } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRow } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../origin.ts"
import { spanOf } from "../span.ts"
import { CheckerPanicError, SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { Node, SourceFile, TypeRef } from "../tsapi.ts"
import {
  ANY_PROTOTYPE, ESCAPED, GLOBAL, GLOBAL_FUNCTIONS, GLOBAL_OBJECTS, HANDLERS, MEMBERS, NAMESPACES, OWNERS, SOME, fileOf, hasOwnThis, isAccess, isConstructor, isWritten, mayBeLibrary, memberAround, once,
  answered, isClass, ownerOf, prototypesOfPart, running, view,
} from "./built-in-source.ts"
import type { BuiltInChange, Part, Source, View } from "./built-in-source.ts"
import { isAmbientStatement } from "./module-init.ts"
import { NODE_GLOBALS, nodeGlobal } from "./node-globals.ts"
import { isOfNode } from "./node-modules.ts"
import { children, handedOn, isAssignmentTarget, isCalled, isDeclaredName, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"

/** Which members of built-ins the source of a project can change (T-P6-490, EL-COMP-007 §10).
 *
 * It starts at each appearance of a built-in object (a namespace object, a constructor, a prototype, the global object) and follows the
 * value. **The rule is the short list of what does no harm**: a member is read or called by its name, the object goes to a name, a parameter
 * or a result that is followed, into an operator, or to a built-in that is known to read it. Anywhere else, code of a package, a list, a
 * field, a form of the language that nobody thought of here, every member counts as changed.
 *
 * A constructor goes to such places to be called. There it has only *escaped*, and a write to a value that can be a constructor by its type
 * counts for each one that has. A prototype that nobody knows is {@link SOME}: a write to it counts for the member of every built-in. */

/** A constructor that code of a package gets. It could be changed there. */
export interface HandedOut {
  readonly owner: string
  readonly to: string
  readonly at: SourceSpan
}
export interface Writes {
  readonly changes: readonly BuiltInChange[]
  /** Where the project puts code on a built-in object, which any object can be handed to, the built-in Function too. */
  readonly receiving: readonly Node[]
  /** Where the project writes to an object that Node provides, or to a prototype that can be one: Node loads modules with them (T-P6-533). */
  readonly loading: readonly Node[]
  readonly handedOut: readonly HandedOut[]
}

/** A place where a value is a built-in object, if the name it began with is the library's. `handler`: the value is this function of `Object`
 * or `Reflect` ({@link HANDLERS}). `of`: what a constructor must be able to be, for {@link ESCAPED}. */
interface Place {
  readonly node: Node
  readonly part: Part
  readonly handler?: string
  readonly of?: Node
  /** The name of a built-in object that the source writes here: it is another value only if the project puts one under that name. */
  readonly named?: string
  /** What Node says that its object is, where that is known. */
  readonly own?: TypeRef
  readonly isReal: () => boolean
}
const always = (): boolean => true
/** What a member of the object gives is judged here, `valueOf` too. */
const never = (): boolean => false

/** The functions of `Object` and `Reflect` that do an object no harm: the call does not change it, does not keep it, and does not return it, anything
 * that inherits from it, or anything that reaches it. */
const READERS: ReadonlySet<string> = new Set([
  // Its names, as texts and symbols.
  "keys", "getOwnPropertyNames", "getOwnPropertySymbols", "ownKeys",
  // Yes or no.
  "is", "has", "hasOwn", "isExtensible", "isFrozen", "isSealed",
])
/** They copy what a loop over the object finds, as a spread does. The members of the language are not found, and what the project puts there is
 * seen where it is put. Only the global object has one that reaches it, `global`. */
const COPIES: ReadonlySet<string> = new Set(["values", "entries", "assign"])
/** The new object inherits from it. From a prototype it gets the ways that every value has, `constructor` and `__proto__`, which are asked of every
 * value. From any other object it gets what that one holds, and that object's code runs on it. The number is the argument from which it inherits. */
const INHERITS_FROM: ReadonlyMap<string, number> = new Map([["create", 0], ["setPrototypeOf", 1]])
/** What is written to such a member is what an object inherits from. */
const HOLDS_BASE: ReadonlySet<string | undefined> = new Set(["prototype", "__proto__"])
/** The members of `Object` and `Reflect` that give no object a base. Each other one can, and one under a key that nobody knows. */
const GIVES_NO_BASE: ReadonlySet<string | undefined> = new Set([
  "entries", "freeze", "fromEntries", "getOwnPropertyNames", "getOwnPropertySymbols", "getPrototypeOf", "groupBy", "hasOwn", "is", "isExtensible", "isFrozen", "isSealed", "keys", "length",
  "name", "preventExtensions", "prototype", "seal", "values", "apply", "deleteProperty", "get", "has", "ownKeys",
])
/** The names under which a value of any type can be a function that gives an object a base. */
const GIVES_BASE: ReadonlySet<string | undefined> = new Set([
  ...INHERITS_FROM.keys(), "assign", "defineProperties", "defineProperty", "set", "construct", "getOwnPropertyDescriptor", "getOwnPropertyDescriptors", "__defineGetter__", "__defineSetter__",
  "__lookupSetter__", undefined,
])
const MAKERS: ReadonlySet<string> = new Set(["Object", "Reflect"])
const isMaker = (of: { readonly owner: string; readonly side?: string }): boolean => MAKERS.has(of.owner) && of.side !== "instance"
/** What inherits is no class of the program. */
const ELSE = "else"
/** The members of an object that can give the object itself. */
const GIVES_RECEIVER: ReadonlySet<string> = new Set(["valueOf", "concat"])
const CAPITAL = /^[A-Z]/
const IMPORT_OR_EXPORT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportDeclaration, SyntaxKind.ImportEqualsDeclaration, SyntaxKind.ExportDeclaration, SyntaxKind.ExportAssignment])
const STEPS: ReadonlySet<string | undefined> = new Set(["prototype", "constructor", "__proto__"])

export class Changes {
  readonly #source: Source
  readonly #found = new Map<string, BuiltInChange>()
  readonly #handedOut = new Map<string, HandedOut>()
  readonly #queue: Place[] = []
  readonly #seen = new Map<string, Place>()
  /** The constructors that went where nobody follows them, and what they are to the checker. */
  readonly #escaped = new Map<string, { readonly type: TypeRef | undefined; readonly at: Node }[]>()
  /** Writes to a value that can be one of them. `takes`: what is written can take an object it is handed. */
  readonly #open: { readonly place: Place; readonly member: string | undefined; readonly at: Node; readonly takes: boolean }[] = []
  readonly #receiving: Node[] = []
  /** What inherits from a built-in object, by owner and side, or from a class of the program: a class of the program, or something else. */
  readonly #heirs = new Map<string | Node, Set<Node | typeof ELSE>>()
  /** Something inherits from an object that the source does not show. */
  #hasUnknownBase = false
  /** The owners of the built-in objects from which something can inherit out of sight, and of `Math` and its likes that code reads as an object of its own. */
  readonly #bases = new Set<string>()
  readonly #loading = new Set<Node>()
  /** What to follow only where a built-in object holds code of the project, which can get and give any object. */
  readonly #ifReceiving: (() => void)[] = []
  #names: Map<string, Node[]> | undefined
  #handsModulesOn: boolean | undefined
  /** What each import that is an object of Node is. */
  readonly #nodeImports = new Map<Node, string | undefined>()

  constructor(source: Source) {
    this.#source = source
  }

  all(): Writes {
    for (const file of this.#source.inputs.sourceFiles) {
      if (isScript(file)) this.#declaredAgain(file)
      for (const node of this.#source.nodesOf(file)) this.#read(node, () => this.#start(node))
    }
    this.#followAll()
    this.#settle()
    return { changes: [...this.#found.values()].map((change) => ({ ...change, ...this.#baseOf(change) })), handedOut: [...this.#handedOut.values()], receiving: this.#receiving, loading: [...this.#loading] }
  }
  /** What follows from the writes to values that can be one built-in object or another. */
  #settle(): void {
    for (const { place, member, at, takes } of this.#open) if (takes) this.#read(at, () => {
      if (this.#escapedAs(place, member).length > 0) this.#getsAny(at)
    })
    // (What is followed can bring more to follow.)
    while (this.#receiving.length > 0 && this.#ifReceiving.length > 0) {
      for (const follow of this.#ifReceiving.splice(0)) follow()
      this.#followAll()
    }
    // (What is said of the global object comes first: it says which names still mean what they say.)
    if (this.#receiving.length > 0) for (const { place, member, at } of this.#open) if ((member === undefined || isGlobalName(member)) && this.#isOpen(place)) this.#record(GLOBAL, member, at)
    for (const { place, member, at } of this.#open) this.#read(at, () => {
      if (!this.#isOpen(place)) return
      for (const [owner, from] of this.#escapedAs(place, member)) this.#record(owner === SOME ? ANY_PROTOTYPE : { owner, side: place.part.side }, member, at, from)
      // (What code on a built-in object gets can be a prototype too.)
      if (this.#receiving.length > 0 && member !== undefined && INSTANCE_NAMES.has(member)) this.#record(ANY_PROTOTYPE, member, at)
    })
  }

  /** Can the value be another one than its name says? */
  #isOpen({ named }: Place): boolean {
    return named === undefined || [...this.#found.values()].some(({ owner, member }) => owner === GLOBAL_OWNER && (member === undefined || member === named))
  }

  #followAll(): void {
    for (let at = this.#queue.pop(); at !== undefined; at = this.#queue.pop()) {
      const place = at
      this.#read(place.node, () => this.#follow(place))
    }
  }
  /** Where the checker fails to answer, nobody knows what the code at `at` does: it can change any built-in and put code on it. */
  #read(at: Node, read: () => void): void {
    try {
      read()
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      this.#record(ANY_PROTOTYPE, undefined, at)
      this.#record(GLOBAL, undefined, at)
      this.#getsAny(at)
    }
  }

  #add(place: Place, member: string | undefined, at: Node, takes = false): void {
    if (!place.isReal()) return
    if (place.part.owner === ESCAPED) {
      // (`o[k] = v`: neither the object nor the member is seen, and `built-in-unshown.ts` has it. A dictionary holds data under a key that nobody knows.)
      if (member !== undefined || (!isWritten(at) && (place.of === undefined || !this.#source.isDictionary(place.of)))) this.#open.push({ place, member, at, takes })
    } else this.#record(place.part.owner === SOME ? ANY_PROTOTYPE : place.part, member, at)
  }
  #record(part: Part, member: string | undefined, at: Node, from?: Node): void {
    // Node can load a module otherwise from here on.
    if (part.owner === SOME || NODE_GLOBALS.has(part.owner)) this.#loading.add(at)
    const span = this.#spanOf(at)
    this.#found.set(`${part.owner} ${part.side} ${member} ${span.file} ${span.start}`, { ...part, member, at: span, ...(from === undefined ? {} : { from: this.#spanOf(from) }) })
  }
  /** The language calls what a prototype holds, for an operator, a template, `await` or `Symbol.species`, on any object that inherits it. So
   * what stands there can get every built-in as its `this`: it is as if each had gone where nobody follows it. */
  #getsAny(at: Node): void {
    if (!this.#receiving.includes(at)) this.#receiving.push(at)
    this.#escape(SOME, undefined, at)
  }
  #escape(owner: string, type: TypeRef | undefined, at: Node): void {
    const known = once(this.#escaped, owner, () => [])
    if (!known.some((one) => one.type === type)) known.push({ type, at })
  }
  /** The constructors that went out of sight, that have the member and that the value of the place can be, and where each went. (No list here has the
   * members of an object of Node, so its type is asked.) */
  #escapedAs({ of, part: { side } }: Place, member: string | undefined): readonly (readonly [owner: string, from: Node])[] {
    const has = (owner: string, type: TypeRef | undefined): boolean => (NODE_GLOBALS.has(owner) ? member === undefined || side === "instance" || type === undefined || this.#source.hasMember(type, member) : isMemberOf(owner, side, member))
    return [...this.#escaped].flatMap(([owner, known]) => known.filter(({ type }) => has(owner, type) && this.#canBe(type, of)).slice(0, 1).map(({ at }) => [owner, at] as const))
  }
  /** Any member of the object, and of its prototype, which is one step further. */
  #addWhole(place: Place, at: Node): void {
    this.#isBase(place)
    this.#add(place, undefined, at, true)
    if (place.part.owner !== ESCAPED && place.part.side === "instance" && place.isReal()) this.#getsAny(at)
    if (isConstructor(place.part)) this.#add({ ...place, part: { ...place.part, side: "instance" } }, undefined, at, true)
  }
  #canBe(constructor: TypeRef | undefined, of: Node | undefined): boolean {
    const { adapter } = this.#source
    // (`Reflect.construct` gives `new.target` as it likes.)
    const type = of === undefined || strip(of).kind === SyntaxKind.MetaProperty ? undefined : this.#source.typeAt(strip(of))
    if (constructor === undefined || type === undefined) return true
    const target = adapter.typeFacts(type).has("typeParameter") ? certain(() => adapter.baseConstraint(type)) : type
    return target === undefined || certain(() => adapter.isAssignable(constructor, target)) !== false
  }
  #spanOf(node: Node): SourceSpan {
    return spanOf(node, fileOf(node), this.#source.inputs.repoRoot)
  }

  /** A script shares its top-level names with every other one: `var Math = …` there is a new `Math`, and a function is a member of the
   * global object. */
  #declaredAgain(file: SourceFile): void {
    for (const node of this.#source.nodesOf(file)) for (const name of hasOwnThis(node) ? [] : sharedNames(node)) this.#read(name, () => {
      const text = textOf(name) ?? ""
      const { initializer, name: whole } = view(node)
      const value = node.kind === SyntaxKind.FunctionDeclaration ? node : whole!.kind === SyntaxKind.Identifier ? initializer : undefined
      // A `let` and a class are no members of the global object, and a `var` alone puts nothing there.
      const isStored = node.kind === SyntaxKind.FunctionDeclaration || (node.kind === SyntaxKind.VariableDeclaration && bindingKind(node.parent as Node) === "var" && (initializer !== undefined || node.parent?.parent?.kind !== SyntaxKind.VariableStatement))
      if (!isGlobalName(text) && !isOfLanguage(text)) {
        // (Each function of a script is one of its members.)
        if (isStored && !this.#isFreeOfThis(value)) this.#getsAny(name)
      } else if (isStored) this.#write({ node: name, part: GLOBAL, isReal: always }, text, value, name)
      else if (isGlobalName(text)) this.#record(GLOBAL, text, name)
    })
  }

  /** Where a built-in object appears: by its name, by a value of its type that is written to, or as the prototype or the constructor of
   * a value. */
  #start(node: Node): void {
    this.#startAtBase(node)
    switch (node.kind) {
      case SyntaxKind.Identifier:
        return this.#startAtName(node)
      case SyntaxKind.ThisKeyword:
        return isScript(fileOf(node)) && CALLED_ALONE.has(memberAround(node)?.kind) ? this.#go({ node, part: GLOBAL, isReal: always }) : undefined
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return this.#startAtAccess(node)
      case SyntaxKind.BindingElement:
        return node.parent?.kind === SyntaxKind.ObjectBindingPattern ? this.#startAtPattern(node.parent, view(node).propertyName ?? view(node).name!, view(node).name!) : undefined
      case SyntaxKind.PropertyAssignment:
        return isAssignmentTarget(node.parent as Node) ? this.#startAtPattern(node.parent as Node, view(node).name!, strip(view(node).initializer!)) : undefined
      case SyntaxKind.ShorthandPropertyAssignment:
        return isAssignmentTarget(node.parent as Node) ? this.#startAtPattern(node.parent as Node, view(node).name!, view(node).name!) : undefined
    }
  }
  #startAtName(node: Node): void {
    const isShorthand = node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment && same(view(node.parent).name, node)
    if (isDeclaredName(node) && !isShorthand) return
    const name = textOf(node) ?? ""
    if (this.#startAtNodes(node, isShorthand ? node.parent as Node : node, name)) return
    const isRoot = GLOBAL_OBJECTS.has(name)
    // (The uses of an import are followed from what it imports.)
    if ((!isRoot && !mayBeLibrary(name)) || this.#source.isImported(node)) return
    let real: boolean | undefined
    // (`NaN` is no object.)
    const isReal = (): boolean => (real ??= this.#source.isLibrary(node) && !this.#source.isPrimitive(node))
    if (isWritten(isShorthand ? node.parent as Node : node)) this.#add({ node, part: GLOBAL, isReal: () => this.#source.isLibrary(node) }, name, node)
    else this.#go({ node, part: isRoot ? GLOBAL : { owner: name, side: "static" }, isReal })
  }
  /** The name is one of the objects of Node: of its global object, or imported from the module that exports it too. */
  #startAtNodes(node: Node, stored: Node, name: string): boolean {
    const importing = this.#source.importOf(node)
    const owner = importing === undefined ? nodeGlobal(name) : once(this.#nodeImports, importing, () => this.#importedOfNode(importing, node))
    if (owner === undefined || (importing === undefined && !this.#isOfNobody(node))) return false
    if (isWritten(stored)) {
      if (importing === undefined) this.#write({ node, part: GLOBAL, isReal: always }, name, undefined, node)
    } else this.#go({ node, part: { owner, side: "static" }, ...this.#ownType(node), isReal: always })
    return true
  }
  #ownType(name: Node): Pick<Place, "own"> {
    const own = this.#source.isUntyped(name) ? undefined : this.#source.typeAt(name)
    return own === undefined ? {} : { own }
  }
  /** No code of the project gives the name: a library or a `declare` says what it is, or nothing does. */
  #isOfNobody(name: Node): boolean {
    return this.#source.declarationsOf(name).every(givesNoCode)
  }
  /** The import says what Node loads, whatever the types are. One of another file of the project stands for what that file has it from. */
  #importedOfNode(importing: Node, use: Node): string | undefined {
    let at: Node | undefined = importing
    while (at !== undefined && at.kind !== SyntaxKind.ImportDeclaration && at.kind !== SyntaxKind.ImportEqualsDeclaration) at = at.parent
    const { moduleSpecifier, moduleReference } = at as unknown as { readonly moduleSpecifier?: Node; readonly moduleReference?: View }
    const from = textOf(moduleSpecifier ?? moduleReference?.expression)
    const taken = importing.kind === SyntaxKind.ImportSpecifier ? textOf(view(importing).propertyName ?? view(importing).name) : undefined
    // `import console from "node:console"`
    if (from !== undefined && isOfNode(from)) return nodeGlobal(taken === undefined || taken === "default" ? from.replace("node:", "") : taken)
    const declared = this.#source.declarationsOf(use)
    if (!declared.every(givesNoCode)) return undefined
    // (`import U = url.URL`)
    return nodeGlobal(textOf(declared[0] === undefined ? moduleReference?.right : view(declared[0]).name))
  }
  #startAtAccess(node: Node): void {
    const of = view(node).expression!
    if (isWritten(node)) {
      const name = this.#source.memberOf(node)
      this.#byType(of, (place) => this.#member(place, node))
      // `o[k].includes = …`, where `k` can be `__proto__`.
      const under = strip(of)
      if (name !== undefined && INSTANCE_NAMES.has(name) && under.kind === SyntaxKind.ElementAccessExpression && this.#source.isUntyped(of) && this.#source.namesAt(under).includes(undefined)) this.#record(ANY_PROTOTYPE, name, node)
      return
    }
    if ((this.#source.memberOf(node) === "__lookupGetter__" || this.#source.memberOf(node) === "__lookupSetter__") && (isCalled(node) || isTagOrDecorator(node))) {
      const call = outermost(node).parent as Node
      if (!isCalled(node) || this.#source.namesOfKey(view(call).arguments![0]).some(mayBeProto)) this.#givesPrototypes(call)
    }
    if (definesAccessor(this.#source.memberOf(node))) this.#byType(of, (place) => this.#defines(place, node))
    const names = this.#source.namesAt(node)
    for (const name of names) for (const part of this.#stepsOf(of, name)) this.#go({ node, part, of, isReal: always })
    // `url.URL`, `require("node:url").URL`
    for (const name of names) if (name !== undefined && nodeGlobal(name) !== undefined && this.#source.membersNamed(of, name).every(givesNoCode)) this.#go({ node, part: { owner: nodeGlobal(name)!, side: "static" }, isReal: always })
    this.#readOut(node, of, names, (place) => this.#go({ ...place, node }))
    for (const name of names) if (name !== undefined && HANDLERS.has(name)) {
      const ref = this.#source.builtinOf(node)
      if (ref !== undefined && ref.placement === "static" && (ref.owner === "Object" || ref.owner === "Reflect")) this.#go({ node, part: { owner: ref.owner, side: "static" }, handler: name, isReal: always })
    }
  }
  /** A value that nobody knows can be the global object: what its names hold then. */
  #readOut(at: Node, of: Node | undefined, names: readonly (string | undefined)[], each: (place: Omit<Place, "node">) => void): void {
    if (!names.some((name) => name !== undefined && (isGlobalName(name) || GLOBAL_OBJECTS.has(name))) || (of !== undefined && !this.#source.valueAt(of).isOpen)) return
    for (const name of names) for (const part of within(GLOBAL, name)) this.#ifReceiving.push(() => this.#read(at, () => each({ part, ...(of === undefined ? {} : { of }), isReal: always })))
  }
  /** `const { __proto__: p } = o` and `({ constructor: C } = o)`. */
  #startAtPattern(pattern: Node, key: Node, into: Node): void {
    const name = this.#source.nameOf(key)
    const holder = view(pattern.parent as Node)
    const of = holder.kind === SyntaxKind.VariableDeclaration ? holder.initializer : holder.kind === SyntaxKind.BinaryExpression ? holder.right : undefined
    this.#readOut(into, of, [name], (place) => this.#into({ ...place, node: into }, into))
    if (definesAccessor(name)) {
      const write = (place: Place): void => this.#write(place, undefined, undefined, into)
      if (of === undefined) write({ node: into, part: { owner: ESCAPED, side: "static" }, isReal: always })
      else this.#byType(of, write)
    }
    if (name !== undefined && nodeGlobal(name) !== undefined && this.#source.membersNamed(pattern, name).every(givesNoCode)) this.#into({ node: into, part: { owner: nodeGlobal(name)!, side: "static" }, isReal: always }, into)
    if (!STEPS.has(name)) return
    const parts = of !== undefined ? this.#stepsOf(of, name) : name === "prototype" ? [{ owner: ESCAPED, side: "instance" } as const] : [ANY_PROTOTYPE]
    for (const part of parts) this.#into({ node: into, part, ...(of === undefined ? {} : { of }), isReal: always }, into)
  }
  /** What the member `name` of any value is, where it is a built-in object. An unknown key is taken for one of a value of the library: an
   * object of the program holds data under it (§10). */
  #stepsOf(of: Node, name: string | undefined): readonly Part[] {
    switch (name) {
      case "prototype":
        return this.#source.prototypesHeldBy(of)
      case "__proto__":
        return this.#source.isOfProgramClass(of) ? [] : [ANY_PROTOTYPE]
      case "constructor":
        return this.#source.isOfProgramClass(of) ? [] : [{ owner: SOME, side: "static" }]
      case undefined: {
        const known = this.#source.prototypesOf(of).filter((part) => part.owner !== SOME && part.owner !== "Object")
        return known.length === 0 ? [] : [...known, ...known.map(({ owner }): Part => ({ owner, side: "static" })), ...this.#source.prototypesHeldBy(of)]
      }
      default:
        return []
    }
  }

  /** What is written to a value of `node`, whatever way it came here: to the built-in object of its type, or to each constructor that has
   * escaped and that it can be. */
  #byType(node: Node, write: (place: Place) => void): void {
    const { objects, isOpen } = this.#source.valueAt(node)
    for (const part of objects) write({ node, part, isReal: always })
    if (this.#source.classOf(node) !== undefined) return
    const named = this.#namedAs(node)
    const any: Place = { node, part: { owner: ESCAPED, side: "static" }, of: node, ...(named === undefined ? {} : { named }), isReal: always }
    if (isOpen) write(any)
    // Where a built-in holds code of the project, the type of its result is a promise that nobody checks: `Math.max = Object.prototype.valueOf`.
    else this.#ifReceiving.push(() => this.#read(node, () => write(any)))
  }

  /** `Math` and `Array.prototype`: no type has to say what this is, and it is followed from its name. */
  #namedAs(node: Node): string | undefined {
    const at = strip(node)
    const name = isAccess(at) && this.#source.memberOf(at) === "prototype" ? strip(view(at).expression!) : at
    return name.kind === SyntaxKind.Identifier && this.#source.isLibrary(name) ? textOf(name) : undefined
  }

  #go(place: Place): void {
    const { node, part, handler } = place
    const key = `${fileOf(node).fileName} ${node.pos} ${node.end} ${node.kind} ${part.owner} ${part.side} ${handler}`
    // (A name of the program that a built-in object is put into can be written as the one of the library: `const Math = m`.)
    const known = this.#seen.get(key)
    if (known !== undefined && (known.isReal() || !place.isReal())) return
    this.#seen.set(key, place)
    this.#queue.push(place)
  }

  #follow(place: Place): void {
    const at = outermost(place.node)
    const parent = at.parent
    if (parent === undefined || isAssignmentTarget(at)) return
    if (isTagOrDecorator(at)) return place.handler === undefined ? undefined : this.#lost(place, at)
    const up = view(parent)
    switch (parent.kind) {
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        if (!same(up.expression, at)) return
        return place.handler === undefined ? this.#member(place, parent) : this.#ofHandler(place, parent)
      case SyntaxKind.CallExpression:
      case SyntaxKind.NewExpression:
        if (!same(up.expression, at)) return place.handler === undefined ? this.#argument(place, parent, at) : this.#lost(place, at)
        return place.handler === undefined ? undefined : this.#handled(place.handler, parent, up.arguments!)
      case SyntaxKind.ConditionalExpression:
        return same(up.condition, at) ? undefined : this.#go({ ...place, node: parent })
      case SyntaxKind.BinaryExpression: {
        const op = up.operatorToken!.kind
        const isStore = op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment
        if (isStore) this.#into(place, strip(up.left!))
        if (isStore || op === SyntaxKind.BarBarToken || op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.QuestionQuestionToken || (op === SyntaxKind.CommaToken && same(up.right, at))) return this.#go({ ...place, node: parent })
        // The class can say what it does with the value (`Symbol.hasInstance`).
        if (op === SyntaxKind.InstanceOfKeyword && (same(up.right, at) || this.#source.valueAt(up.right!).objects.length > 0)) return
        return handedOn(at, never) ? this.#lost(place, at) : undefined
      }
      // `import M = globalThis.Math`
      case SyntaxKind.QualifiedName:
        for (const part of within(place.part, textOf(up.right))) this.#go({ ...place, node: parent, part })
        return
      case SyntaxKind.ImportEqualsDeclaration:
      case SyntaxKind.VariableDeclaration:
      case SyntaxKind.Parameter:
      case SyntaxKind.BindingElement:
        return this.#into(place, up.name!)
      // `({ m = Math } = o)`
      case SyntaxKind.ShorthandPropertyAssignment:
        if (!same(up.name, at)) return this.#into(place, up.name!)
        return isAssignmentTarget(parent.parent as Node) ? undefined : this.#lost(place, at)
      case SyntaxKind.ReturnStatement:
        return this.#answered(place, functionAround(parent))
      case SyntaxKind.ArrowFunction:
        return this.#answered(place, parent)
      // Its members are read or copied, and the class that extends it is another object.
      case SyntaxKind.SpreadAssignment:
        return place.part.owner === GLOBAL_OWNER ? this.#lost(place, at) : undefined
      case SyntaxKind.SpreadElement:
      case SyntaxKind.ForOfStatement:
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForStatement:
      case SyntaxKind.ExpressionWithTypeArguments:
      case SyntaxKind.CaseClause:
      case SyntaxKind.ComputedPropertyName:
        return
      default:
        if (handedOn(at, never)) this.#lost(place, at)
    }
  }

  /** Nobody can say where the object goes from here. */
  #lost(place: Place, at: Node): void {
    const { part, handler } = place
    if (handler === "getPrototypeOf") return this.#add({ ...place, part: ANY_PROTOTYPE }, undefined, at)
    if (handler !== undefined) return handler === "get" ? undefined : this.#addWhole({ ...place, part: { owner: ESCAPED, side: "static" } }, at)
    if (!isConstructor(part)) return this.#addWhole(place, at)
    // (A function of the global object has no member that the model reads.)
    if (part.owner === ESCAPED || !place.isReal() || (part.owner !== SOME && !CAPITAL.test(part.owner) && !NODE_GLOBALS.has(part.owner))) return
    this.#escape(part.owner, NODE_GLOBALS.has(part.owner) ? place.own : this.#source.typeAt(place.node), at)
  }

  #isBase({ part: { owner }, isReal }: Place): void {
    if (isReal()) this.#bases.add(owner)
  }
  /** `node` lets something inherit from `base`: a class (`heir`), or an object. `undefined`: nobody can say from what. */
  #startAtBase(node: Node): void {
    switch (node.kind) {
      case SyntaxKind.ExpressionWithTypeArguments:
        // (`implements` names a type.)
        if ((node.parent as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword) this.#inherits(view(node).expression, node.parent!.parent as Node)
        return
      case SyntaxKind.PropertyAssignment:
        if (isAssignmentTarget(node.parent as Node)) {
          if (this.#source.nameOf(view(node).name) === "constructor") this.#inherits(undefined)
        } else if (this.#source.nameOf(view(node).name) === "__proto__") this.#inherits(view(node).initializer)
        return
      case SyntaxKind.ShorthandPropertyAssignment:
        if (isAssignmentTarget(node.parent as Node) && textOf(view(node).name) === "constructor") this.#inherits(undefined)
        return
      case SyntaxKind.BindingElement:
        if (this.#source.nameOf(view(node).propertyName ?? view(node).name) === "constructor") this.#inherits(undefined)
        return
      case SyntaxKind.CallExpression:
        this.#startAtCall(node)
        if (this.#canCallMaker(strip(view(node).expression!), view(node).arguments!, node)) this.#inherits(undefined)
        return
    }
    if (isAccess(node) && isWritten(node) && HOLDS_BASE.has(this.#source.memberOf(node))) {
      const store = view(outermost(node).parent as Node)
      return this.#inherits(store.kind === SyntaxKind.BinaryExpression && !isAssignmentTarget(outermost(node).parent as Node) && same(store.left, outermost(node)) ? store.right : undefined)
    }
    if (isAccess(node) && !isWritten(node)) {
      const of = view(node).expression!
      const isUntyped = this.#source.isUntyped(of)
      // `Object.create` or the like of a value that can be `Object`, whoever calls it. (The call of an `any` is asked for itself.)
      if ((!isCalled(node) || !isUntyped) && GIVES_BASE.has(this.#source.memberOf(node)) && (isUntyped || this.#isUnderOtherType(node)) && !this.#isNoMaker(of)) return this.#inherits(undefined)
    }
    // `Object` as a value, that `Reflect` can read a function of, and the global object, which holds it.
    if (this.#isValue(node) && (this.#isMakerItself(node) || this.#isGlobalObject(node)) && handedOn(node, never)) return this.#inherits(undefined)
    // `F[k] = p`: the key can be `prototype` too.
    if (isAccess(node) && isWritten(node) && this.#source.memberOf(node) === undefined && !this.#givesNoBase(node)) return this.#inherits(undefined)
    // `const make = Object.create`
    if ((isAccess(node) || node.kind === SyntaxKind.Identifier) && !isDeclaredName(node) && !isCalled(node) && !isWritten(node) && !(isAccess(node.parent as Node) && same(view(node.parent as Node).name, node)) && this.#giverAt(node) !== undefined) this.#inherits(undefined)
  }
  #startAtCall(call: Node): void {
    const { expression, arguments: args } = view(call)
    const giver = this.#giverAt(strip(expression!))
    if (giver === undefined) return
    const spread = args!.findIndex((arg) => arg.kind === SyntaxKind.SpreadElement)
    const isShown = (index: number): boolean => spread === -1 || index < spread
    switch (giver) {
      case "assign":
      case "defineProperties":
        for (const from of giver === "assign" ? args!.slice(1) : args!.slice(1, 2)) this.#takesMembers(from, giver === "defineProperties")
        return
      case "defineProperty":
      case "set":
        if (!isShown(1) || [...HOLDS_BASE, undefined].includes(this.#source.valueOf(args![1]))) this.#inherits(undefined)
        return
      default: {
        const index = giver === null ? undefined : INHERITS_FROM.get(giver)
        if (index === undefined || !isShown(index)) this.#inherits(undefined)
        else if (args!.length > index) this.#inherits(args![index])
      }
    }
  }
  /** Is an object given to a function that neither the source nor its type shows? It can be one that gives an object a base. */
  #canCallMaker(callee: Node, args: readonly Node[], call?: Node): boolean {
    const ref = this.#source.builtinOf(callee)
    if (ref !== undefined) {
      if (ref.owner === "Reflect" && ref.member === "apply") return args.length === 0 || args[0]!.kind === SyntaxKind.SpreadElement || this.#canCallMaker(strip(args[0]!), args.slice(1))
      if (isAccess(callee) && ref.owner === "Function" && ref.placement === "instance") return this.#canCallMaker(strip(view(callee).expression!), args)
    }
    if (args.every((arg) => arg.kind !== SyntaxKind.SpreadElement && this.#source.isPrimitive(arg))) return false
    if (ref === undefined) return this.#isUnknownCode(callee)
    // `[new Map()].map(f)`, where `f` is an `any`
    return args.some((arg) => arg.kind !== SyntaxKind.SpreadElement && this.#source.isUntyped(arg) && (call === undefined || this.#wantsFunction(call, args.indexOf(arg))) && this.#isUnknownCode(arg))
  }
  #isUnknownCode(node: Node): boolean {
    const type = this.#source.typeAt(node)
    const { adapter } = this.#source
    const isKnown = type !== undefined && !this.#source.isUntyped(node) && certain(() => adapter.callSignatures(type)).length + certain(() => adapter.constructSignatures(type)).length > 0
    return !isKnown && node.kind !== SyntaxKind.SuperKeyword && node.kind !== SyntaxKind.ImportKeyword && !this.#isNoMaker(node)
  }
  /** The source shows what it is, and it is no `Object`, no `Reflect` and no function of them that gives a base. */
  #isNoMaker(node: Node): boolean {
    return this.#source.values.shown(node).every((value) => {
      if (value.k === "library") return !MAKERS.has(value.owner) && value.owner !== GLOBAL_OWNER
      return value.k === "libraryFunction" ? !MAKERS.has(value.ref.owner) || GIVES_NO_BASE.has(value.ref.member) : value.k !== "notShown"
    })
  }

  /** An object gets the members of `from`, and a `prototype` or a `__proto__` among them is a base. `areDescribed`: `from` holds descriptors. */
  #takesMembers(from: Node, areDescribed: boolean): void {
    for (const value of this.#source.values.shown(from)) {
      // (A function, a class or a list has no such member to give.)
      if (value.k === "primitive" || (value.k === "made" && value.shape !== "object" && value.shape !== "instance")) continue
      if (value.k !== "made" || value.at.kind !== SyntaxKind.ObjectLiteralExpression) return this.#inherits(undefined)
      for (const property of view(value.at).properties!) {
        if (property.kind === SyntaxKind.SpreadAssignment) this.#takesMembers(view(property).expression!, areDescribed)
        else {
          const { name: at, initializer } = view(property)
          const name = this.#source.nameOf(at)
          if (name === undefined || HOLDS_BASE.has(name)) this.#inherits(areDescribed || name === undefined ? undefined : property.kind === SyntaxKind.ShorthandPropertyAssignment ? at : initializer)
        }
      }
    }
  }
  /** The function of `Object` or `Reflect` that `callee` names, where it can give an object its base: `null` for one that nobody knows. */
  #giverAt(callee: Node): string | null | undefined {
    // (`Object.prototype.hasOwnProperty`)
    if (isAccess(callee) && this.#source.values.shown(view(callee).expression!).every((value) => value.k === "library" && value.side === "prototype")) return undefined
    const ref = this.#source.builtinOf(callee)
    if (ref !== undefined) return ref.placement === "static" && isMaker(ref) && !GIVES_NO_BASE.has(ref.member) ? ref.member : undefined
    // (`Object.create` under a cast to `any`)
    if (!isAccess(callee) || !this.#source.valueAt(view(callee).expression!).objects.some(isMaker)) return undefined
    const member = this.#source.memberOf(callee)
    return GIVES_NO_BASE.has(member) ? undefined : (member ?? null)
  }
  /** A store under a key that nobody knows, of a primitive, or to a list under a number. */
  #givesNoBase(access: Node): boolean {
    const key = this.#source.typeAt(view(access).argumentExpression!)
    if (key !== undefined && this.#source.isPrimitive(view(access).argumentExpression!) && this.#source.adapter.typeFacts(key).has("number")) return true
    const up = view(outermost(access).parent as Node)
    return (up.kind === SyntaxKind.BinaryExpression && this.#source.isPrimitive(up.right!)) || this.#source.isPrimitive(access)
  }
  /** A name or an access that stands for its value: `{ Object }` too, and none in the name of an import. (`running` leaves the types out.) */
  #isValue(node: Node): boolean {
    if (node.kind === SyntaxKind.ThisKeyword) return true
    if (!isAccess(node) && node.kind !== SyntaxKind.Identifier) return false
    const parent = node.parent as Node
    if (parent.kind === SyntaxKind.ShorthandPropertyAssignment) return true
    return !isDeclaredName(node) && !(isAccess(parent) && same(view(parent).name, node)) && parent.kind !== SyntaxKind.QualifiedName
  }
  /** `access` reads a member of a `constructor`, or of the global object or of what comes out of it, and no declaration of the library says which. */
  #isUnderOtherType(access: Node): boolean {
    const of = strip(view(access).expression!)
    return this.#source.builtinOf(access) === undefined && isAccess(of) && (this.#source.memberOf(of) === "constructor" || this.#isGlobalObject(view(of).expression!))
  }
  #isGlobalObject(node: Node): boolean {
    const at = strip(node)
    if (at.kind === SyntaxKind.ThisKeyword) return isScript(fileOf(at)) && CALLED_ALONE.has(memberAround(at)?.kind)
    if (isAccess(at)) return GLOBAL_OBJECTS.has(this.#source.memberOf(at) ?? "") && this.#isGlobalObject(view(at).expression!)
    return at.kind === SyntaxKind.Identifier && GLOBAL_OBJECTS.has(textOf(at) ?? "") && this.#isOfNobody(at)
  }
  #isMakerItself(node: Node): boolean {
    const name = textOf(isAccess(node) ? view(node).name : node) ?? ""
    // (`{}.constructor` is `Object`.)
    if (isAccess(node) && this.#source.memberOf(node) === "constructor") return !this.#isNoMaker(node)
    return MAKERS.has(name) && this.#source.values.shown(node).some((value) => value.k === "library" && value.side === "static" && MAKERS.has(value.owner))
  }

  /** Something inherits from `base`. It does no harm only where the source shows an object or a class of the program, whose own base is read at its
   * place, or a primitive. */
  #inherits(base: Node | undefined, heir: Node | typeof ELSE = ELSE): void {
    if (base === undefined) this.#hasUnknownBase = true
    else for (const value of this.#source.values.shown(base)) {
      if (value.k === "made" && value.shape === "class") this.#addHeir(value.at, heir)
      else if (value.k !== "primitive" && !(value.k === "made" && value.owner === undefined)) {
        this.#inheritsByType(base, heir)
        if (value.k === "library") this.#inheritsPart({ owner: value.owner, side: value.side === "static" ? "static" : "instance" }, heir)
        else if (value.k === "made") this.#inheritsPart({ owner: value.owner!, side: "instance" }, heir)
        // (A type can say less than there is: an `Error` can be a `TypeError`.)
        else this.#hasUnknownBase = true
      }
    }
  }
  #addHeir(of: string | Node, heir: Node | typeof ELSE): void {
    once(this.#heirs, of, () => new Set()).add(heir)
  }
  #inheritsPart({ owner, side }: Part, heir: Node | typeof ELSE): void {
    this.#addHeir(`${owner} ${side}`, heir)
    // An instance of the class, and what is made with it, inherits from the prototype.
    if (isConstructor({ owner, side })) this.#addHeir(`${owner} instance`, ELSE)
  }
  /** The built-in objects that the library's declarations give as the bases of `base`: `Error` for `DOMException`. A constructor inherits from the
   * constructors of the bases of its instances. Where they do not say it, it can be any. */
  #inheritsByType(base: Node, heir: Node | typeof ELSE): void {
    const { adapter } = this.#source
    const { objects } = this.#source.valueAt(base)
    for (const part of objects) this.#inheritsPart(part, heir)
    if (objects.some((part) => part.owner === GLOBAL_OWNER || NAMESPACES.has(part.owner))) return
    const own = this.#source.typeAt(base)
    const made = own === undefined ? undefined : certain(() => adapter.constructSignatures(own)).map((signature) => certain(() => adapter.signatureShape(signature).returnType))[0]
    const queue = [made ?? own]
    for (const type of queue) {
      const symbol = type === undefined ? undefined : certain(() => adapter.typeSymbol(type))
      const name = type === undefined || symbol === undefined || !certain(() => adapter.declarationsOf(symbol)).every(givesNoCode) ? undefined : certain(() => adapter.symbolName(symbol))
      const owner = name === undefined ? undefined : ownerOf(name)
      if (owner === undefined) this.#hasUnknownBase = true
      else this.#inheritsPart({ owner, side: made === undefined ? "instance" : "static" }, heir)
      if (type !== undefined) for (const each of certain(() => adapter.baseTypes(type))) if (!queue.includes(each.type)) queue.push(each.type)
    }
  }
  #baseOf({ owner, side }: Part): Pick<BuiltInChange, "base"> {
    const heirs = new Set(this.#heirs.get(`${owner} ${side}`))
    // (A set grows while it is read.)
    for (const heir of heirs) if (heir !== ELSE) for (const next of this.#heirs.get(heir) ?? []) heirs.add(next)
    if (heirs.size > 0) {
      // (Classes that are only called with `new`, extended, asked for or read: the object that is read is one of them only under a false type.)
      return { base: [...heirs].some((heir) => heir === ELSE || this.#isHandedOn(heir)) ? "shown" : "maybe" }
    }
    // (The global object holds each of them, and `SOME` has escaped where code of the project can get any as its `this`.)
    const isMaybe = this.#hasUnknownBase || [owner, GLOBAL_OWNER].some((one) => this.#bases.has(one)) || [owner, SOME].some((one) => this.#escaped.has(one))
    return isMaybe ? { base: "maybe" } : {}
  }
  /** Can the class itself, as an object, come to a value of any type? Not where it is only called with `new`, extended, asked for with `instanceof`, or read. */
  #isHandedOn(of: Node): boolean {
    const holder = of.kind === SyntaxKind.ClassExpression ? outermost(of).parent : of
    const name = holder === undefined || (holder !== of && (holder.kind !== SyntaxKind.VariableDeclaration || (holder as unknown as { readonly type?: Node }).type !== undefined)) ? undefined : view(holder).name
    const symbol = name?.kind === SyntaxKind.Identifier ? this.#source.symbolOf(name) : undefined
    if (symbol === undefined || this.#isHandedOnByModule(name!, symbol)) return true
    return this.#usesOf(name!, symbol).some((use) => {
      const parent = outermost(use).parent as Node
      const isOnlyAsked = parent.kind === SyntaxKind.ExpressionWithTypeArguments || (parent.kind === SyntaxKind.NewExpression && same(view(parent).expression, outermost(use))) || (parent.kind === SyntaxKind.BinaryExpression && view(parent).operatorToken!.kind === SyntaxKind.InstanceOfKeyword)
      return !isOnlyAsked && handedOn(use, never)
    })
  }

  #member(place: Place, access: Node): void {
    const name = this.#source.memberOf(access)
    if (isWritten(access)) {
      if (name === "__proto__") return this.#addWhole(place, access)
      const up = view(outermost(access).parent as Node)
      // (What `++` stores is a number.)
      if (up.kind === SyntaxKind.DeleteExpression || up.kind === SyntaxKind.PrefixUnaryExpression || up.kind === SyntaxKind.PostfixUnaryExpression) return this.#add(place, name, access)
      // (In a pattern the right side is what a missing value gets.)
      const shown = up.kind === SyntaxKind.BinaryExpression && !isAssignmentTarget(outermost(access).parent as Node) ? up.right : undefined
      return this.#write(place, name, shown, access)
    }
    const names = this.#namesUsed(place, access)
    for (const one of names) this.#toMember({ ...place, node: access }, one, (inner) => this.#go(inner))
    const call = outermost(access).parent as Node
    if (!isCalled(access)) {
      // (Another call, as by a tag before a text, gets it as `this` too.)
      return isTagOrDecorator(access) && (name === "valueOf" || place.part.side === "instance" || !this.#isOfLibrary(access, name ?? "", place.part)) ? this.#lost(place, call) : undefined
    }
    if (name === "valueOf") return this.#go({ ...place, node: call })
    if (definesAccessor(name)) return this.#defines(place, access)
    // (What the project puts on the global object is seen where it is put.)
    if (place.part.owner === GLOBAL_OWNER) return
    if (names.length > 0 && names.every((one) => one !== undefined && this.#isOfLibrary(access, one, place.part))) {
      if (place.part.side === "instance") this.#receives(place, call, place.part.owner, name ?? "", view(call).arguments!)
    // (One of `Math`'s own, which nobody can name: it keeps nothing of `Math`, and `valueOf` gives it back. With a function, `__defineGetter__` puts
    // code there.)
    } else if (name === undefined && NAMESPACES.has(place.part.owner) && view(call).arguments!.every((arg) => this.#isPlain(arg))) {
      this.#add(place, undefined, call, true)
      this.#go({ ...place, node: call })
    // A function that no declaration of the library has gets the object as its `this`.
    } else if (!STEPS.has(name)) this.#lost(place, call)
  }
  /** `Math[method](x)` does nothing to `Math` under whatever name, where each argument and the result are primitives: the type of the key is believed. */
  #namesUsed(place: Place, access: Node): readonly (string | undefined)[] {
    const call = outermost(access).parent as Node
    const isHarmless = this.#source.memberOf(access) === undefined && NAMESPACES.has(place.part.owner) && isCalled(access) && this.#source.isPrimitive(outermost(call)) && view(call).arguments!.every((arg) => this.#isPlain(arg))
    return (isHarmless ? this.#source.namesByType(access) : undefined) ?? this.#source.namesAt(access)
  }
  /** `o.__defineGetter__(k, f)`: where it is not called here, `k` can be any. */
  #defines(place: Place, access: Node): void {
    const call = outermost(access).parent as Node
    if (isCalled(access)) this.#write(place, this.#source.valueOf(view(call).arguments![0]), undefined, call)
    else this.#write(place, undefined, undefined, access)
  }
  #isOfLibrary(access: Node, name: string, { owner, side }: Part): boolean {
    if (MEMBERS.has(`${owner} ${side} ${name}`) || (side === "static" && MEMBERS.has(`Function instance ${name}`))) return true
    const declared = this.#source.declarationsOf(view(access).name ?? view(access).argumentExpression!)
    return declared.length > 0 && declared.every((d) => fileOf(d).fileName.endsWith(".d.ts"))
  }
  /** A member of a prototype runs on the object. */
  #receives(place: Place, call: Node, owner: string, name: string, args: readonly Node[]): void {
    if (writesReceiver(owner, name)) return this.#addWhole(place, call)
    // (`Array.prototype` is a list, and only what it holds goes into the new one.)
    if (name === "concat" && place.part.owner === "Array") return
    // A function that it calls can get the object too.
    if (GIVES_RECEIVER.has(name) || !args.every((arg) => this.#isPlain(arg))) this.#lost(place, call)
  }

  /** What the member `name` of the object is, where it is a built-in object or a handler too. */
  #toMember(place: Place, name: string | undefined, go: (inner: Place) => void): void {
    for (const part of within(place.part, name)) go({ ...place, part })
    if (name !== undefined && NAMESPACES.has(place.part.owner) && !MEMBERS.has(`${place.part.owner} static ${name}`)) this.#isBase(place)
    if ((place.part.owner === "Object" || place.part.owner === "Reflect") && place.part.side === "static") for (const handler of HANDLERS) if (name === undefined || (name === handler && MEMBERS.has(`${place.part.owner} static ${name}`))) go({ ...place, handler })
  }

  /** Something is written to the member `name`: `value`, where the source shows it, and it is no accessor. */
  #write(place: Place, name: string | undefined, value: Node | undefined, at: Node): void {
    const { part, isReal } = place
    const isCode = !this.#showsPrimitive(value)
    this.#add(place, name, at, isCode)
    if (!isCode || part.owner === ESCAPED || !isReal() || this.#putsBack(part, name, value)) return
    this.#getsAny(at)
  }
  /** `const own = Intl.X; Intl.X = own`: the member had this value, so no new code comes to the object. (What changed it in between is seen for
   * itself.) An inherited member would become a new one of the object, which a loop over it sees; `Math` and its likes inherit from
   * `Object.prototype` alone. */
  #putsBack({ owner }: Part, name: string | undefined, value: Node | undefined): boolean {
    if (value === undefined || name === undefined || INHERITED.has(name)) return false
    const from = this.#shown(value)
    if (owner === GLOBAL_OWNER) return from.kind === SyntaxKind.Identifier && textOf(from) === name && this.#source.isLibrary(from)
    if (!NAMESPACES.has(owner)) return false
    if (!isAccess(from) || this.#source.memberOf(from) !== name) return false
    const object = strip(view(from).expression!)
    return object.kind === SyntaxKind.Identifier && textOf(object) === owner && this.#source.isLibrary(object)
  }
  /** The source shows what it is, and calling it does nothing to its `this`: a primitive, a list or an object, which cannot be called, or a
   * function without `this` and `eval`. */
  #isFreeOfThis(value: Node | undefined): boolean {
    if (value === undefined) return false
    const at = this.#shown(value)
    if (at.kind === SyntaxKind.ObjectLiteralExpression || at.kind === SyntaxKind.ArrayLiteralExpression || this.#showsPrimitive(at)) return true
    const fn = this.#functionOf(at)
    return fn !== undefined && running(fn).every((node) => node.kind !== SyntaxKind.ThisKeyword && textOf(node) !== "eval")
  }
  /** The source shows that the value is a primitive. (A type can say so of a function.) */
  #showsPrimitive(value: Node | undefined): boolean {
    if (value === undefined) return false
    // Every value that it can be. (Two constants can name each other.)
    const all = new Set([this.#shown(value)])
    for (const at of all) {
      const { whenTrue, whenFalse, left, right, operatorToken } = view(at)
      const op = operatorToken?.kind
      if (at.kind === SyntaxKind.ConditionalExpression) all.add(this.#shown(whenTrue!)).add(this.#shown(whenFalse!))
      else if (at.kind !== SyntaxKind.BinaryExpression) {
        if (!SHOWN_PRIMITIVE.has(at.kind) && (textOf(at) !== "undefined" || this.#source.declarationsOf(at).length > 0)) return false
      } else if (op === SyntaxKind.CommaToken || (op! >= SyntaxKind.FirstAssignment && op! <= SyntaxKind.LastAssignment)) return false
      else if (GIVES_AN_OPERAND.has(op!)) all.add(this.#shown(left!)).add(this.#shown(right!))
    }
    return true
  }
  /** The value, or that of the `const` it names. */
  #shown(value: Node): Node {
    const at = strip(value)
    return at.kind === SyntaxKind.Identifier ? this.#source.constantOf(at) : at
  }

  /** `Object.prototype` holds `__proto__` as two functions, which give and set the prototype of any object. */
  #givesPrototypes(at: Node): void {
    this.#addWhole({ node: at, part: ANY_PROTOTYPE, isReal: always }, at)
  }
  /** A member of a handler: `Object.getPrototypeOf.call(null, o)`. */
  #ofHandler(place: Place, access: Node): void {
    const name = this.#source.memberOf(access)
    if (name !== undefined && name !== "call" && name !== "apply" && name !== "bind") return
    const call = outermost(access).parent as Node
    const args = isCalled(access) ? view(call).arguments! : []
    const list = args[1] === undefined ? undefined : strip(args[1])
    if (name === "call" && isCalled(access)) return this.#handled(place.handler!, call, args.slice(1))
    if (name === "apply" && list?.kind === SyntaxKind.ArrayLiteralExpression) return this.#handled(place.handler!, call, view(list).elements!)
    this.#lost(place, access)
  }
  /** A handler is called. */
  #handled(handler: string, call: Node, args: readonly Node[]): void {
    const [of, key] = args
    if (of === undefined) return
    const isSpread = args.slice(0, 2).some((arg) => arg.kind === SyntaxKind.SpreadElement)
    if (handler === "getPrototypeOf") {
      if (!this.#source.isOfProgramClass(of)) this.#go({ node: call, part: ANY_PROTOTYPE, isReal: always })
    } else if (handler === "get") {
      if (!isSpread) for (const name of this.#source.namesOfKey(key)) for (const part of this.#stepsOf(of, name)) this.#go({ node: call, part, of, isReal: always })
    } else if (isSpread) this.#addWhole({ node: call, part: { owner: ESCAPED, side: "static" }, isReal: always }, call)
    else for (const target of handler === "set" ? [of, ...args.slice(3)] : [of]) this.#byType(target, (place) => this.#writtenBy(place, handler, call, args))
  }

  #argument(place: Place, call: Node, at: Node): void {
    const callee = strip(view(call).expression!)
    const args = view(call).arguments!
    const index = args.findIndex((arg) => same(arg, at))
    if (args.slice(0, index).some((arg) => arg.kind === SyntaxKind.SpreadElement)) return this.#lost(place, call)
    const ref = this.#source.builtinOf(callee)
    if (ref?.owner === "Function" && ref.placement !== "constructor" && isAccess(callee)) {
      // What `Object.defineProperty.bind(null, Number)` gives is there to change it.
      if (ref.member === "bind" && HANDLERS.has(this.#source.memberOf(strip(view(callee).expression!)) ?? "")) return this.#addWhole(place, call)
      return this.#calledOn(place, call, strip(view(callee).expression!), ref.member === "apply" ? args.slice(0, 1) : args, index)
    }
    if (ref?.owner === "Reflect" && ref.member === "apply") return this.#calledOn(place, call, strip(args[0]!), args.slice(1, 2), index - 1)
    if (ref !== undefined) return this.#native(place, call, ref, args, index, isAccess(callee) && ref.placement === "instance" ? view(callee).expression : undefined)
    const given = call.kind === SyntaxKind.CallExpression ? this.#functionOf(callee) : undefined
    if (given === undefined) return this.#foreign(place, call, callee, args, index)
    const { parameters, body } = view(given)
    if (body !== undefined && running(body).some((node) => node.kind === SyntaxKind.Identifier && textOf(node) === "arguments")) return this.#lost(place, call)
    const rest = parameters!.at(-1)
    if (index >= parameters!.length - 1 && rest !== undefined && view(rest).dotDotDotToken !== undefined) return this.#lost(place, call)
    const parameter = parameters![index]
    if (parameter !== undefined) this.#into(place, view(parameter).name!)
  }

  /** `f.call(o, …)`: `f` runs on the object, or gets it as an argument. */
  #calledOn(place: Place, call: Node, called: Node, args: readonly Node[], index: number): void {
    // What is left is a list of arguments, and a built-in object is read as one.
    if (index >= args.length) return
    const ref = this.#source.builtinOf(called)
    if (ref === undefined || index < 0) return this.#lost(place, call)
    if (index > 0) return this.#native(place, call, ref, args.slice(1), index - 1, args[0])
    // (Those of `Math` and `Object` have no use for a `this`. `Array.prototype.push` is a static one to the catalogue.)
    if (isAccess(called) && this.#source.valueAt(view(called).expression!).objects.length > 0) return ref.owner === "Array" ? this.#lost(place, call) : undefined
    this.#receives(place, call, ref.owner, ref.member, view(call).arguments!.slice(1))
  }

  #native(place: Place, call: Node, ref: BuiltinRef, args: readonly Node[], index: number, receiver: Node | undefined): void {
    const { facts } = builtinRow(ref)
    if (facts.writes?.operand === "arg0" && index === 0) {
      this.#writtenBy(place, ref.member, call, args)
      if (facts.writes.returnsOperand) this.#go({ ...place, node: call })
      return
    }
    if (ref.owner === GLOBAL_OWNER && ref.member === "Object") return this.#go({ ...place, node: call })
    if ((ref.owner === "Object" || ref.owner === "Reflect") && ref.placement === "static") {
      if (READERS.has(ref.member) || (COPIES.has(ref.member) && place.part.owner !== GLOBAL_OWNER) || (INHERITS_FROM.has(ref.member) && place.part.side === "instance")) return
      // `Reflect.set(o, k, v, Math)` stores into the last.
      if (ref.member === "set" && index === 3) return this.#writtenBy(place, "set", call, args)
      if (index === 0) switch (ref.member) {
        case "getPrototypeOf":
          for (const part of prototypesOfPart(place.part)) this.#go({ ...place, node: call, part })
          return
        case "get":
          for (const name of this.#source.namesOfKey(args[1])) this.#toMember({ ...place, node: call }, name, (inner) => this.#go(inner))
          return
        case "getOwnPropertyDescriptor":
        case "getOwnPropertyDescriptors":
          for (const name of ref.member === "getOwnPropertyDescriptor" ? this.#source.namesOfKey(args[1]) : [undefined]) if (mayBeProto(name) && place.part.side === "instance" && (place.part.owner === "Object" || place.part.owner === SOME)) this.#givesPrototypes(call)
          else this.#toMember({ ...place, node: call }, name, (inner) => this.#lost(inner, call))
          return
      }
      return this.#lost(place, call)
    }
    if (isConstructor(place.part) && index === 0 && ref.placement === "instance" && !facts.retainsArgs) return
    const others = [...args.filter((_, i) => i !== index), ...(receiver === undefined ? [] : [receiver])]
    if (facts.writes === null && this.#source.isPrimitive(call) && others.every((other) => this.#isPlain(other))) return
    this.#lost(place, call)
  }
  /** A primitive, or a list of them: nothing that code could hang on. */
  #isPlain(node: Node): boolean {
    if (node.kind === SyntaxKind.SpreadElement) return this.#isPlain(view(node).expression!)
    const elements = this.#source.elementsOf(node)
    return this.#source.isPrimitive(node) || (elements !== undefined && elements.every((element) => this.#source.isPrimitiveType(element)))
  }

  /** `Object.assign`, `Object.defineProperty` and their likes, by the names they write. */
  #writtenBy(place: Place, member: string, call: Node, args: readonly Node[]): void {
    const write = (name: string | undefined, value: Node | undefined): void => this.#write(place, name, value, call)
    switch (member) {
      case "freeze":
      case "seal":
      case "preventExtensions":
        return
      case "deleteProperty":
        return this.#add(place, this.#source.valueOf(args[1]), call)
      case "set":
        return write(this.#source.valueOf(args[1]), args[2])
      case "defineProperty":
        return this.#described(place, this.#source.valueOf(args[1]), args[2], call)
      case "assign":
        for (const from of args.slice(1)) for (const [name, value] of this.#entriesOf(from)) write(name, value)
        return
      case "defineProperties":
        for (const [name, descriptor] of this.#entriesOf(args[1])) this.#described(place, name, descriptor, call)
        return
      default:
        return this.#addWhole(place, call)
    }
  }
  #entriesOf(node: Node | undefined): readonly (readonly [name: string | undefined, value: Node | undefined])[] {
    const literal = node === undefined ? undefined : strip(node)
    if (literal?.kind !== SyntaxKind.ObjectLiteralExpression) return [[undefined, undefined]]
    return view(literal).properties!.map((property) => {
      if (property.kind === SyntaxKind.SpreadAssignment) return [undefined, undefined]
      const { name, initializer } = view(property)
      // (An accessor is the value itself then, and shows no more than a function does.)
      return [this.#source.nameOf(name), property.kind === SyntaxKind.ShorthandPropertyAssignment ? name : (initializer ?? property)]
    })
  }
  /** The member `name` gets a property descriptor. An accessor counts as code that nobody knows: its result can be a function too. */
  #described(place: Place, name: string | undefined, descriptor: Node | undefined, call: Node): void {
    const entries = this.#entriesOf(descriptor)
    const [found, more] = entries.filter(([key]) => key === "value")
    // (A descriptor inherits what it does not say.)
    const isShown = more === undefined && entries.every(([key]) => key !== undefined && key !== "__proto__" && key !== "get" && key !== "set")
    if (isShown && found === undefined) this.#add(place, name, call)
    else this.#write(place, name, isShown ? found![1] : undefined, call)
  }

  /** Code that the project does not show gets the object, or a method, a constructor, a value of the project that nobody can name. */
  #foreign(place: Place, call: Node, callee: Node, args: readonly Node[], index: number): void {
    const { owner } = place.part
    const to = isConstructor(place.part) && !NODE_GLOBALS.has(owner) && owner !== SOME && owner !== ESCAPED && CAPITAL.test(owner) && place.isReal() ? this.#packageOf(callee) : undefined
    if (to === undefined) return this.#lost(place, call)
    if (this.#wantsFunction(call, index)) return
    once(this.#handedOut, `${owner} ${to}`, () => ({ owner, to, at: this.#spanOf(call) }))
    // The project can have it back, from the result or in a function of its own.
    const isDropped = outermost(call).parent?.kind === SyntaxKind.ExpressionStatement || this.#source.isPrimitive(call)
    if (!isDropped || !args.every((arg, i) => i === index || this.#isPlain(arg))) this.#lost(place, call)
  }
  /** The package that a callee is of: by its declaration, or, where the checker does not know the package, by the import that it starts at. */
  #packageOf(callee: Node): string | undefined {
    const origin = resolveOrigin(this.#source.adapter, this.#source.inputs.program, callee)
    if (origin !== undefined) return origin.k === "package" ? origin.pkg : undefined
    let at = callee
    while (view(at).expression !== undefined) at = view(at).expression!
    let importing: Node | undefined = at.kind === SyntaxKind.Identifier ? this.#source.importOf(at) : undefined
    while (importing !== undefined && importing.kind !== SyntaxKind.ImportDeclaration) importing = importing.parent
    const from = importing === undefined ? undefined : textOf((importing as unknown as { readonly moduleSpecifier: Node }).moduleSpecifier)
    return from === undefined || /^[./#]/.test(from) ? undefined : /^(?:@[^/]+\/)?[^/]+/.exec(from)?.[0]
  }
  /** The parameter is declared as a function or a class: it is there to be called. */
  #wantsFunction(call: Node, index: number): boolean {
    const { adapter } = this.#source
    const signature = certain(() => adapter.resolvedSignature(call))
    const declared = signature === undefined ? undefined : certain(() => adapter.declaredSignature(signature))
    const type = declared === undefined ? undefined : certain(() => adapter.parameterType(declared, index))
    return type !== undefined && this.#source.isCallable(type)
  }

  /** The one function of the project that a name calls. (One of a package is code that nobody read, {@link Source.constantOf}.) */
  #functionOf(callee: Node): Node | undefined {
    if (isFunctionLike(callee)) return callee
    if (callee.kind !== SyntaxKind.Identifier) return undefined
    const [declaration] = this.#source.declarationsOf(callee).filter((d) => d.kind !== SyntaxKind.FunctionDeclaration || view(d).body !== undefined)
    if (declaration?.kind === SyntaxKind.FunctionDeclaration) return this.#source.isOfProject(declaration) ? declaration : undefined
    const value = this.#source.constantOf(callee)
    return isFunctionLike(value) ? value : undefined
  }

  /** The object goes into `target`: a name, a pattern, or a place that nobody follows. */
  #into(place: Place, target: Node): void {
    switch (target.kind) {
      case SyntaxKind.Identifier:
        return this.#named(place, target)
      // `{ prototype: p = other }`
      case SyntaxKind.BinaryExpression:
        return this.#into(place, strip(view(target).left!))
      case SyntaxKind.ObjectBindingPattern:
        for (const { propertyName, name, dotDotDotToken } of view(target).elements!.map(view)) {
          if (dotDotDotToken === undefined) this.#taken(place, propertyName ?? name!, name!)
          else if (place.part.owner === GLOBAL_OWNER) this.#lost(place, name!)
        }
        return
      case SyntaxKind.ObjectLiteralExpression:
        for (const property of view(target).properties!) {
          const { name, initializer } = view(property)
          if (property.kind !== SyntaxKind.SpreadAssignment) this.#taken(place, name!, property.kind === SyntaxKind.ShorthandPropertyAssignment ? name! : strip(initializer!))
          else if (place.part.owner === GLOBAL_OWNER) this.#lost(place, property)
        }
        return
      // Its members are read.
      case SyntaxKind.ArrayBindingPattern:
      case SyntaxKind.ArrayLiteralExpression:
        return
      default:
        return this.#lost(place, target)
    }
  }
  /** A pattern takes the member `key` out of the object, into `into`. */
  #taken(place: Place, key: Node, into: Node): void {
    const names = key.kind !== SyntaxKind.ComputedPropertyName ? [this.#source.nameOf(key)] : this.#source.namesOfKey(view(key).expression)
    for (const name of names) this.#toMember(place, name, (inner) => this.#into(inner, into))
  }

  /** Every use of the name `name` can be the object. */
  #named(place: Place, name: Node): void {
    if (!place.isReal()) return
    const symbol = this.#source.symbolOf(name)
    if (symbol === undefined) return this.#lost(place, name)
    if (this.#isHandedOnByModule(name, symbol)) this.#lost(place, name)
    for (const use of this.#usesOf(name, symbol)) this.#go({ ...place, node: use })
  }
  #usesOf(name: Node, symbol: number): readonly Node[] {
    const uses: Node[] = []
    // An import or an export can give it another name.
    const texts = new Set([textOf(name) ?? ""])
    for (const text of texts) for (const use of this.#spelled(text)) {
      const parent = use.parent as Node
      const isSpecifier = parent.kind === SyntaxKind.ImportSpecifier || parent.kind === SyntaxKind.ExportSpecifier
      if (this.#source.symbolOf(use) !== symbol) continue
      if (isSpecifier) texts.add(textOf(view(parent).name) ?? "")
      // `ns.m`, where `m` is exported.
      else if (parent.kind === SyntaxKind.PropertyAccessExpression && same(view(parent).name, use)) uses.push(parent)
      else if (!isDeclaredName(use) || (parent.kind === SyntaxKind.ShorthandPropertyAssignment && same(view(parent).name, use))) uses.push(use)
    }
    return uses
  }
  /** Every identifier of the project with this text. */
  #spelled(text: string): readonly Node[] {
    if (this.#names === undefined) {
      this.#names = new Map()
      for (const file of this.#source.inputs.sourceFiles) for (const node of this.#source.nodesOf(file)) if (node.kind === SyntaxKind.Identifier) once(this.#names, textOf(node) ?? "", () => []).push(node)
    }
    return this.#names.get(text) ?? []
  }

  /** The name is exported, and somewhere a module or a namespace of the project is used as an object. */
  #isHandedOnByModule(name: Node, symbol: number): boolean {
    let at: Node | undefined = name
    // (A name of a block and a parameter are nobody else's.)
    while (at !== undefined && !children(at).some((child) => child.kind === SyntaxKind.ExportKeyword)) at = at.kind === SyntaxKind.Block || at.kind === SyntaxKind.Parameter ? undefined : at.parent
    const isExported = at !== undefined || this.#spelled(textOf(name) ?? "").some((use) => use.parent?.kind === SyntaxKind.ExportSpecifier && this.#source.symbolOf(use) === symbol)
    return isExported && (this.#handsModulesOn ??= this.#source.inputs.sourceFiles.some((file) => this.#source.nodesOf(file).some((node) => this.#isModuleObject(node))))
  }
  #isModuleObject(node: Node): boolean {
    if (node.kind === SyntaxKind.ImportKeyword) return node.parent?.kind === SyntaxKind.CallExpression
    if (node.kind === SyntaxKind.NamespaceExport) return true
    if (node.kind !== SyntaxKind.Identifier || isDeclaredName(node)) return false
    const up = view(outermost(node).parent as Node)
    if (up.kind === SyntaxKind.PropertyAccessExpression || up.kind === SyntaxKind.QualifiedName) return false
    return this.#source.declarationsOf(node).some((d) => (d.kind === SyntaxKind.SourceFile || (d.kind === SyntaxKind.ModuleDeclaration && !isAmbientStatement(d))) && this.#source.isOfProject(d))
  }

  /** `fn` gives the object to whoever calls it. */
  #answered(place: Place, fn: Node | undefined): void {
    if (!place.isReal()) return
    // The caller of these gets a promise or an iterator.
    if (fn === undefined || children(fn).some((child) => child.kind === SyntaxKind.AsyncKeyword || child.kind === SyntaxKind.AsteriskToken)) return this.#lost(place, place.node)
    const holder = outermost(fn).parent
    if (isCalled(fn)) return this.#go({ ...place, node: holder! })
    const name = fn.kind === SyntaxKind.FunctionDeclaration ? view(fn).name : holder?.kind === SyntaxKind.VariableDeclaration ? view(holder).name : undefined
    const symbol = name?.kind === SyntaxKind.Identifier ? this.#source.symbolOf(name) : undefined
    if (symbol === undefined || this.#isHandedOnByModule(name!, symbol) || isGlobalMember(name!, fn, holder)) return this.#lost(place, place.node)
    for (const use of this.#usesOf(name!, symbol)) {
      if (isCalled(use)) this.#go({ ...place, node: outermost(use).parent as Node })
      // (`f.call()` gives it too.)
      else if (handedOn(use, never) || isAccess(outermost(use).parent as Node)) this.#lost(place, use)
    }
  }
}

const namesOn = (side: Part["side"]): ReadonlySet<string> => new Set([...MEMBERS].map((member) => member.split(" ")).flatMap(([, placement, name]) => (placement === side ? [name!] : [])))
const STATIC_NAMES = namesOn("static")
const INSTANCE_NAMES = namesOn("instance")

/** What the member `name` of a built-in object is, where it is a built-in object too. */
function within(part: Part, name: string | undefined): readonly Part[] {
  if (part.owner === GLOBAL_OWNER) return name === undefined ? [ANY_PROTOTYPE, GLOBAL] : GLOBAL_OBJECTS.has(name) ? [GLOBAL] : mayBeLibrary(name) || NODE_GLOBALS.has(name) ? [{ owner: name, side: "static" }] : []
  switch (name) {
    case "__proto__":
      return prototypesOfPart(part)
    case "constructor":
      return [{ owner: part.side === "instance" ? part.owner : isConstructor(part) ? "Function" : "Object", side: "static" }]
    case "prototype":
      return isConstructor(part) || part.owner === SOME ? [{ owner: part.owner, side: "instance" }] : []
    // (Each built-in constructor that has it answers with itself.)
    case "@@species":
      return isConstructor(part) || part.owner === SOME ? [part] : []
    // `import * as c from "node:console"`
    case "default":
      return NODE_GLOBALS.has(part.owner) ? [part] : []
    case undefined:
      return [...within(part, "__proto__"), ...within(part, "constructor"), ...within(part, "prototype"), ...within(part, "@@species")]
    default:
      return []
  }
}

/** A function of a script is a member of the global object under its name, so not all its uses are known. (A function inside another one is not;
 * it is taken for one.) */
const isGlobalMember = (name: Node, fn: Node, holder: Node | undefined): boolean =>
  isScript(fileOf(name)) && (fn.kind === SyntaxKind.FunctionDeclaration || bindingKind(holder!.parent as Node) === "var")

/** It has no import and no export. */
const isScript = (file: SourceFile): boolean => !children(file).some((s) => IMPORT_OR_EXPORT.has(s.kind) || children(s).some((child) => child.kind === SyntaxKind.ExportKeyword))

/** The names that `node` gives to every script, where it stands in no function. */
function sharedNames(node: Node): readonly Node[] {
  switch (node.kind) {
    case SyntaxKind.VariableDeclaration:
      return bindingKind(node.parent as Node) === "var" || node.parent?.parent?.parent?.kind === SyntaxKind.SourceFile ? namesIn(view(node).name!) : []
    // (In sloppy code the function of a block is a `var` too.)
    case SyntaxKind.FunctionDeclaration:
      return [view(node).name!]
    case SyntaxKind.ClassDeclaration:
    case SyntaxKind.EnumDeclaration:
    case SyntaxKind.ModuleDeclaration:
      return node.parent?.kind === SyntaxKind.SourceFile ? [view(node).name!] : []
    default:
      return []
  }
}
/** The names that a declaration binds. */
const namesIn = (name: Node): readonly Node[] => (name.kind === SyntaxKind.Identifier ? [name] : (view(name).elements ?? []).flatMap((element) => (view(element).name === undefined ? [] : namesIn(view(element).name!))))

const definesAccessor = (member: string | undefined): boolean => member === "__defineGetter__" || member === "__defineSetter__"
/** It says of something what it is, and stands for no code. */
function isAmbient(declaration: Node): boolean {
  let at: Node | undefined = declaration
  while (at !== undefined && !isAmbientStatement(at)) at = at.parent
  return at !== undefined
}
/** It says what a value is and gives none. (A type of the project says it too, but of its own objects: `interface Deps { console: Log }`. What is written
 * there is a write whose target the source does not show.) */
const givesNoCode = (declaration: Node): boolean => fileOf(declaration).isDeclarationFile || isAmbient(declaration)
function functionAround(node: Node): Node | undefined {
  let at = node.parent
  while (at !== undefined && !isFunctionLike(at)) at = at.parent
  return at
}

/** Can `member` be one of the object, in its prototype too? */
const isMemberOf = (owner: string, side: Part["side"], member: string | undefined): boolean => member === undefined || side === "instance" || (owner === SOME ? STATIC_NAMES.has(member) : member.startsWith("@@") || MEMBERS.has(`${owner} static ${member}`))
/** `` f`…` `` and `@f`, where nothing says what the function gets. */
function isTagOrDecorator(node: Node): boolean {
  const at = outermost(node)
  return at.parent?.kind === SyntaxKind.Decorator || (at.parent?.kind === SyntaxKind.TaggedTemplateExpression && same((at.parent as unknown as { readonly tag: Node }).tag, at))
}
/** What every object inherits (ECMA-262 §20.1.3, §B.2.2). */
const INHERITED: ReadonlySet<string> = new Set([
  "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
  "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__",
])
/** The language calls such a member without its name in the source. */
const isOfLanguage = (name: string): boolean => name.startsWith("@@") || INSTANCE_NAMES.has(name)
const SHOWN_PRIMITIVE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateExpression,
  SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword, SyntaxKind.PrefixUnaryExpression, SyntaxKind.PostfixUnaryExpression,
  SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression, SyntaxKind.DeleteExpression,
])
const GIVES_AN_OPERAND: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken])
/** What stands around a `this` that is the global object in a script: nothing, or a function that can be called without an object. */
const CALLED_ALONE: ReadonlySet<SyntaxKind | undefined> = new Set([undefined, SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression])
const isGlobalName = (name: string): boolean => OWNERS.has(name) || NAMESPACES.has(name) || GLOBAL_FUNCTIONS.has(name)
const mayBeProto = (name: string | undefined): boolean => name === undefined || name === "__proto__"

function writesReceiver(owner: string, member: string): boolean {
  const { facts } = builtinRow({ owner, member, placement: "instance", spelledOwner: owner, readonlyView: false })
  return facts.writes?.operand === "receiver" && !facts.indirect
}
