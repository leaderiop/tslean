import { CheckerPanicError, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { HANDLERS, NAMESPACES, fileOf, isAccess, isClass, isWritten, view } from "./built-in-source.ts"
import type { Source } from "./built-in-source.ts"
import { staticPropertyKey } from "./literal-text.ts"
import { ShownValues } from "./shown-value.ts"
import type { LibraryFunction, Shown } from "./shown-value.ts"
import { children, handedOn, hasModifier, isAssignmentTarget, isCalled, isDeclaredName, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"

/** The second half of T-P6-490 (EL-COMP-007 §10). `built-in-writes.ts` finds the built-in objects that the project is seen to write to. Here is
 * every other write of its source, and **the default is that it reaches one**: a write is left out only where {@link ShownValues} says of each
 * value its target can have that the program made it, or that it is a primitive. No type is asked. A write that is not left out refuses
 * nothing; what uses the member it names rests on an assumption, and the report says so.
 *
 * A write is `o.m = v` and its likes, a function of the library that writes, and also the place where such a function could be taken out of a
 * value, since nobody sees then what it is called on. What code of a package does is none of these: it reaches every built-in without help of the
 * project, and that is the first realm assumption. */
export interface UnshownWrite {
  /** `undefined`: any member. */
  readonly member: string | undefined
  readonly at: Node
  /** What is written can be code, and the language, or a call by the name, can run it on a built-in object. */
  readonly takesCode: boolean
  /** The key of the write, where only its type says that it is a number. */
  readonly key?: Node
}

/** An index, whichever, of what is written under a number or by a function that writes to a list. */
export const ANY_INDEX = "an index"
/** What a function that writes to a list writes: a list has a length of its own, and another object gets one. */
const OF_A_LIST = [ANY_INDEX, "length"] as const
const never = (): boolean => false
const CALLERS: ReadonlySet<string | undefined> = new Set(["call", "apply", "bind"])
/** `o.f.call(p)` runs `f` on another object. Any other member of a function does not give it. */
const CALLS_IT = (access: Node): boolean => access.kind === SyntaxKind.ElementAccessExpression || CALLERS.has(textOf(view(access).name)) || textOf(view(access).name) === "valueOf"
/** They write to their first argument. */
export const TO_AN_ARGUMENT: ReadonlySet<string> = new Set([...HANDLERS].filter((name) => name !== "get" && name !== "getPrototypeOf"))
const ACCESSORS: ReadonlySet<string> = new Set(["__defineGetter__", "__defineSetter__"])
/** It gives the function that sets a prototype. */
const SETTER_OF = "__lookupSetter__"
/** They write the indices and the length of what they are called on. */
export const TO_THE_RECEIVER: ReadonlySet<string> = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"])
/** They write the indices and the length of what they get where they call the object they are called on with `new`. */
export const TO_WHAT_IT_MAKES: ReadonlySet<string> = new Set(["from", "of", "fromAsync"])
/** They give a member under a key: a function of the library too. */
const READS_A_MEMBER: ReadonlySet<string> = new Set(["Reflect get", "Object getOwnPropertyDescriptor", "Object getOwnPropertyDescriptors", "Reflect getOwnPropertyDescriptor"])

type Key = string | undefined
const MADE_BY_A_CALL: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.CallExpression, SyntaxKind.NewExpression])

/** `isAltered`: the project is seen to put code on a built-in object. `isSeen`: the place is a write to one that is seen. */
export function unshownWrites(source: Source, isAltered: boolean, isSeen: (at: Node) => boolean): readonly UnshownWrite[] {
  return new Unshown(source, isAltered, isSeen).all()
}

class Unshown {
  readonly #source: Source
  readonly #values: ShownValues
  readonly #found: UnshownWrite[] = []
  /** The project is seen to put something else on a built-in object, so no function of the library has to give what it says. */
  readonly #isAltered: boolean
  readonly #isSeen: (at: Node) => boolean
  #deleted: ReadonlySet<Key> | undefined

  constructor(source: Source, isAltered: boolean, isSeen: (at: Node) => boolean) {
    this.#source = source
    this.#isAltered = isAltered
    this.#isSeen = isSeen
    const { adapter, program, sourceFiles } = source.inputs
    this.#values = new ShownValues(adapter, program, sourceFiles)
  }

  all(): readonly UnshownWrite[] {
    for (const file of this.#source.inputs.sourceFiles) for (const node of this.#source.nodesOf(file)) {
      try {
        this.#judge(node)
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        this.#add(undefined, node, true)
      }
    }
    return this.#found
  }
  #add(member: Key, at: Node, takesCode: boolean, key?: Node): void {
    this.#found.push({ member, at, takesCode, ...(key === undefined ? {} : { key }) })
  }

  #addList(at: Node): void {
    for (const member of OF_A_LIST) this.#add(member, at, member === ANY_INDEX)
  }

  /** The program has made the object itself, or it is none. */
  #isShown(node: Node): boolean {
    return this.#values.shown(node).every((value) => (value.k === "primitive" ? this.#isPrimitiveValue(value) : value.k === "made" && !(this.#isAltered && value.owner !== undefined && MADE_BY_A_CALL.has(value.at.kind))))
  }
  #isPrimitiveValue(value: Shown): boolean {
    return value.k === "primitive" && (!this.#isAltered || value.literal !== undefined)
  }
  #isPrimitive(node: Node | undefined): boolean {
    return node !== undefined && this.#values.shown(node).every((value) => this.#isPrimitiveValue(value))
  }
  /** The object is shown, or it is a built-in one and the write is seen. */
  #isJudged(node: Node, at: Node): boolean {
    return this.#isShown(node) || (!this.#isAltered && this.#isSeen(at) && this.#values.shown(node).every(({ k }) => k === "library"))
  }
  /** Math and its likes. None of their functions writes to them. */
  #isNamespace(node: Node): boolean {
    return !this.#isAltered && this.#values.shown(node).every((value) => value.k === "library" && NAMESPACES.has(value.owner))
  }
  /** It is no function, so its constructor does not make code. */
  #makesNoCode(node: Node): boolean {
    return this.#isNamespace(node) || (this.#isShown(node) && !this.#isClassOfProgram(node) && this.#values.shown(node).every((value) => value.k !== "made" || value.shape !== "object" || this.#isPlain(node, value.at)))
  }
  /** It has the members that its literal writes and those of `Object.prototype`: no other prototype, and nothing that came to it later. */
  #isPlain(node: Node, literal: Node): boolean {
    return literal.kind === SyntaxKind.ObjectLiteralExpression && this.#values.isUntouched(node) && view(literal).properties!.every((property) => {
      const name = property.kind === SyntaxKind.SpreadAssignment ? undefined : this.#nameOf(view(property).name)
      return name !== undefined && name !== "__proto__"
    })
  }
  /** What a class extends is no longer what the source says, once somebody gives a class another prototype. */
  #isClassOfProgram(node: Node): boolean {
    return this.#values.shown(node).some((value) => value.k === "made" && (value.shape === "class" || value.shape === "function"))
  }
  /** The members that a key can name. */
  #keysOf(key: Node | undefined): readonly Key[] {
    if (key === undefined) return [undefined]
    return this.#values.shown(key).map((value) => (!this.#isPrimitiveValue(value) || value.k !== "primitive" ? undefined : value.literal ?? (value.of === "number" || value.of === "bigint" ? ANY_INDEX : value.of === "boolean" ? "true" : value.of === "nothing" ? "undefined" : undefined)))
  }
  #membersOf(access: Node): readonly Key[] {
    return access.kind === SyntaxKind.PropertyAccessExpression ? [textOf(view(access).name)] : this.#keysOf(view(access).argumentExpression)
  }
  #nameOf(name: Node | undefined): Key {
    if (name === undefined) return undefined
    if (name.kind !== SyntaxKind.ComputedPropertyName) return staticPropertyKey(fileOf(name), name)
    const keys = this.#keysOf(view(name).expression)
    return keys.length === 1 ? keys[0] : undefined
  }

  #judge(node: Node): void {
    switch (node.kind) {
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        if (view(node).name?.kind === SyntaxKind.PrivateIdentifier) return
        if (isWritten(node)) this.#stored(node)
        // (So does a class that says itself what is made for the results of a list.)
        else if (textOf(view(node).name) === "species") this.#add(undefined, node, true)
        else if (this.#membersOf(node).some((member) => MAKERS_OF_CODE.has(member)) && !this.#isShown(view(node).expression!) && handedOn(node, CALLS_IT)) this.#add(undefined, node, true)
        else if (isMadeOfNothing(node)) return
        else if (isConstantOf(node) && this.#values.libraryFunction(node) !== undefined) return
        else if (!isCalled(node) && handedOn(node, CALLS_IT)) this.#readOut(view(node).expression!, this.#membersOf(node), node)
        return
      case SyntaxKind.ImportKeyword: {
        // (The text of a module can be in its name.)
        const from = view(node.parent as Node).arguments?.[0]
        const text = from === undefined ? undefined : this.#keysOf(from)
        if (text?.some((one) => one === undefined || one.startsWith("data:")) === true) this.#add(undefined, node, true)
        return
      }
      case SyntaxKind.Identifier: {
        // They make code out of a text.
        if (MAKERS_OF_CODE.has(textOf(node)) && !isNameOfMember(node) && this.#source.isDeclaredByLibrary(node) && handedOn(node, CALLS_IT) && !isTestedFor(node)) return this.#add(undefined, node, true)
        // What a proxy makes, or gives as a constructor, is anything.
        if (textOf(node) === "Proxy" && !isNameOfMember(node) && this.#source.isDeclaredByLibrary(node) && !isTestedFor(node)) return this.#addList(node)
        // A function of the library under the name of a constant.
        if (isNameOfMember(node)) return
        const value = this.#source.constantOf(node)
        const ref = !same(value, node) && handedOn(node, never) ? this.#values.libraryFunction(value) : undefined
        return ref === undefined ? undefined : this.#handsOn(ref, node)
      }
      case SyntaxKind.BindingElement:
        if (node.parent?.kind === SyntaxKind.ObjectBindingPattern) this.#readOut(undefined, [this.#nameOf(view(node).propertyName ?? view(node).name)], node)
        return
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.ShorthandPropertyAssignment:
        if (isAssignmentTarget(node.parent as Node)) this.#readOut(undefined, [this.#nameOf(view(node).name)], node)
        return
      case SyntaxKind.CallExpression:
        return this.#called(node)
      case SyntaxKind.ReturnStatement: {
        // A list that is made by `new C()`, as `C.from` and the methods of a list do, is written.
        const { expression } = view(node)
        if (expression !== undefined && strip(expression).kind !== SyntaxKind.ThisKeyword && isOfConstructor(node) && !this.#isShown(expression)) this.#addList(node)
        return
      }
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
        return this.#fieldsOf(node)
    }
  }
  /** `o.m = v` and its likes. */
  #stored(access: Node): void {
    const of = view(access).expression!
    const isOwn = this.#isJudged(of, access)
    const up = view(outermost(access).parent as Node)
    const isOperator = up.kind === SyntaxKind.BinaryExpression && !isAssignmentTarget(outermost(access).parent as Node)
    const takesCode = up.kind !== SyntaxKind.DeleteExpression && up.kind !== SyntaxKind.PrefixUnaryExpression && up.kind !== SyntaxKind.PostfixUnaryExpression && !(isOperator && this.#isPrimitive(up.right))
    for (const member of this.#membersOf(access)) {
      if (isOwn && !(takesCode && this.#decidesTargets(of, member))) continue
      this.#add(member === "__proto__" || member === "constructor" ? undefined : member, access, takesCode, member === undefined ? this.#numberOfType(view(access).argumentExpression) : undefined)
    }
  }
  /** An object of the program decides with some members where the language writes: a list asks its `constructor` what to put the results of its methods
   * into, and the prototype of a class makes what `super()` gives. */
  #decidesTargets(of: Node, member: Key): boolean {
    return (member === undefined || member === "__proto__" || member === "constructor") && this.#values.shown(of).some((value) => value.k === "made" && value.shape !== "object")
  }
  /** A key that is a name, and a number by its type. */
  #numberOfType(key: Node | undefined): Node | undefined {
    const at = key === undefined ? undefined : strip(key)
    const type = at?.kind === SyntaxKind.Identifier ? this.#source.typeAt(at) : undefined
    return type !== undefined && this.#source.adapter.typeFacts(type).has("numberLike") ? at : undefined
  }
  /** A member that is taken out of a value can be a function of the library that writes. */
  #readOut(of: Node | undefined, members: readonly Key[], at: Node): void {
    // (The function itself is judged by what it does.)
    const ref = isAccess(at) ? this.#values.libraryFunction(at) : undefined
    if (ref !== undefined) return isRunThrough(at) ? undefined : this.#handsOn(ref, at)
    for (const member of members) {
      if (member === undefined) this.#add(undefined, at, true)
      else if (member === "constructor" ? of === undefined || !this.#makesNoCode(of) : ACCESSORS.has(member) || member === SETTER_OF) this.#add(undefined, at, true)
      else if (of !== undefined && this.#hasNoneOfLibrary(of, member)) continue
      else if (TO_AN_ARGUMENT.has(member)) this.#add(undefined, at, true)
      // `l.push.apply(l, more)`
      else if (TO_WHAT_IT_MAKES.has(member) || (TO_THE_RECEIVER.has(member) && !this.#isRunOnShown(at))) this.#addList(at)
    }
  }
  /** The function that `f` gives goes to a call on an object that the program has made. */
  #isRunOnShown(f: Node): boolean {
    if (!isRunThrough(f)) return false
    const [on] = view(outermost(outermost(f).parent as Node).parent as Node).arguments!
    return on !== undefined && this.#isShown(on)
  }
  /** What the object has under `member`, the name of a function of the library that writes, is not that function. The program has made the object, and that
   * alone does not say so: an object has what it inherits. A new prototype of a list, a class or an instance is an {@link UnshownWrite} of its own. */
  #hasNoneOfLibrary(of: Node, member: string): boolean {
    return this.#isShown(of) && this.#values.shown(of).every((value) => {
      if (value.k !== "made") return true
      if (value.shape === "object") return this.#isPlain(of, value.at) || (value.at.kind === SyntaxKind.ObjectLiteralExpression && this.#isDeclaredIn(value.at, member) && !this.#isDeleted(member))
      if (value.shape === "class") return this.#isStaticOfProgram(value.at, member)
      return value.shape !== "list" || !TO_THE_RECEIVER.has(member)
    })
  }
  /** (What a spread behind it brings has the last word.) */
  #isDeclaredIn(literal: Node, member: string): boolean {
    const properties = view(literal).properties!
    const at = properties.findLastIndex((property) => property.kind !== SyntaxKind.SpreadAssignment && this.#nameOf(view(property).name) === member)
    return at >= 0 && properties.slice(at).every(({ kind }) => kind !== SyntaxKind.SpreadAssignment)
  }
  /** The class says itself what stands there, or a class of the program that it extends does, or it has nothing to inherit. */
  #isStaticOfProgram(of: Node, member: string): boolean {
    const seen = new Set<Node>()
    for (let at = of; !seen.has(at); ) {
      seen.add(at)
      if (children(at).some((one) => isWrittenStatic(one) && this.#nameOf(view(one).name) === member)) return !this.#isDeleted(member)
      const base = baseOf(at)
      if (base === undefined) return true
      const [value, more] = this.#values.shown(base)
      if (value?.k !== "made" || value.shape !== "class" || more !== undefined) return false
      at = value.at
    }
    return false
  }
  /** Somewhere the project deletes a member with this name, or with any: then an inherited one shows. */
  #isDeleted(member: string): boolean {
    this.#deleted ??= new Set(this.#source.inputs.sourceFiles.flatMap((file) => this.#source.nodesOf(file)).flatMap((node) => {
      if (node.kind === SyntaxKind.DeleteExpression) {
        const from = strip(view(node).expression!)
        return isAccess(from) ? this.#membersOf(from) : []
      }
      return textOf(node) === "deleteProperty" ? [undefined] : []
    }))
    return this.#deleted.has(member) || this.#deleted.has(undefined)
  }
  #called(call: Node): void {
    const { expression, arguments: args } = view(call)
    const callee = strip(expression!)
    const ref = this.#values.libraryFunction(callee)
    if (ref === undefined) return isAccess(callee) ? this.#calledMember(callee, args!, call) : undefined
    if (ref.owner !== "Function" || !isAccess(callee)) return this.#runs(ref, isAccess(callee) ? view(callee).expression : undefined, args!, call)
    const inner = this.#values.libraryFunction(view(callee).expression!)
    if (inner === undefined) return
    const [first, second] = args!
    if (ref.member === "call") return this.#runs(inner, first, args!.slice(1), call)
    const list = second === undefined ? undefined : strip(second)
    if (ref.member === "apply" && list?.kind === SyntaxKind.ArrayLiteralExpression) return this.#runs(inner, first, view(list).elements!, call)
    if (this.#writes(inner)) this.#add(undefined, call, true)
  }
  /** A function of the library that writes goes where nobody sees what it is called on. */
  #handsOn(ref: LibraryFunction, at: Node): void {
    if (TO_THE_RECEIVER.has(ref.member) || isMakerOfLists(ref)) this.#addList(at)
    else if (this.#writes(ref)) this.#add(undefined, at, true)
  }
  #writes(ref: LibraryFunction): boolean {
    return ACCESSORS.has(ref.member) || TO_THE_RECEIVER.has(ref.member) || isMakerOfLists(ref) || ((ref.owner === "Object" || ref.owner === "Reflect") && ref.placement === "static" && TO_AN_ARGUMENT.has(ref.member))
  }
  /** The library function `ref` is called. */
  #runs(ref: LibraryFunction, receiver: Node | undefined, args: readonly Node[], call: Node): void {
    if ((ref.owner === "Object" || ref.owner === "Reflect") && ref.placement === "static") {
      if (TO_AN_ARGUMENT.has(ref.member)) return this.#writesTo(ref.member, args, call)
      if (READS_A_MEMBER.has(`${ref.owner} ${ref.member}`)) return this.#readOut(args[0], ref.member === "getOwnPropertyDescriptors" ? [undefined] : this.#keysOf(args[1]), call)
      return
    }
    if (receiver === undefined) return
    if (isMakerOfLists(ref)) return this.#values.shown(receiver).every(({ k }) => k === "library" || k === "primitive") ? undefined : this.#addList(call)
    if (this.#isJudged(receiver, call)) return
    if (ACCESSORS.has(ref.member)) for (const member of this.#keysOf(args[0])) this.#add(member, call, true)
    else if (TO_THE_RECEIVER.has(ref.member)) this.#addList(call)
  }
  /** A member of a value that nobody shows is called: by its name it can be one of the library's. */
  #calledMember(callee: Node, args: readonly Node[], call: Node): void {
    const of = view(callee).expression!
    const isOwn = this.#isShown(of)
    for (const member of this.#membersOf(callee)) {
      // The constructor of a function makes code out of a text.
      if (member === "constructor" ? args.length > 0 && !this.#makesNoCode(of) : member === undefined && args.length > 0 && !this.#makesNoCode(of)) this.#add(undefined, call, true)
      else if (member === undefined) {
        if (args.length > 1 || args.some(({ kind }) => kind === SyntaxKind.SpreadElement)) this.#add(undefined, call, true)
        else if (!isOwn && !this.#isNamespace(of)) this.#addList(call)
      } else if (ACCESSORS.has(member)) {
        if (!isOwn) for (const key of this.#keysOf(args[0])) this.#add(key, call, true)
      } else if (member === SETTER_OF) this.#add(undefined, call, true)
      else if (TO_AN_ARGUMENT.has(member)) {
        if (this.#hasNoneOfLibrary(of, member)) continue
        if (args.length > 1 || args.some(({ kind }) => kind === SyntaxKind.SpreadElement)) this.#writesTo(member, args, call)
      } else if (!isOwn && TO_THE_RECEIVER.has(member)) this.#addList(call)
    }
  }
  /** `Object.assign(o, …)` and its likes, by the names they write. */
  #writesTo(member: string, args: readonly Node[], call: Node): void {
    if (args.slice(0, member === "set" ? 4 : 2).some(({ kind }) => kind === SyntaxKind.SpreadElement)) return this.#add(undefined, call, true)
    const [of, second, third] = args
    if (of === undefined) return
    const targets = member === "set" && args.length > 3 ? [of, args[3]!] : [of]
    const isOwn = targets.every((target) => this.#isJudged(target, call))
    const add = (name: Key, takesCode: boolean): void => {
      if (!isOwn || (takesCode && targets.some((target) => this.#decidesTargets(target, name)))) this.#add(name === "__proto__" || name === "constructor" ? undefined : name, call, takesCode)
    }
    switch (member) {
      case "assign":
        for (const from of args.slice(1)) for (const name of this.#entriesOf(from)) add(name, true)
        return
      case "defineProperties":
        for (const name of this.#entriesOf(second)) add(name, true)
        return
      case "set":
      case "defineProperty":
        for (const key of this.#keysOf(second)) add(key, member === "defineProperty" || !this.#isPrimitive(third))
        return
      case "deleteProperty":
        for (const key of this.#keysOf(second)) add(key, false)
        return
      case "setPrototypeOf":
        return add("__proto__", true)
    }
  }
  #entriesOf(node: Node | undefined): readonly Key[] {
    const literal = node === undefined ? undefined : strip(node)
    if (literal?.kind !== SyntaxKind.ObjectLiteralExpression) return node !== undefined && this.#isPrimitive(node) ? [] : [undefined]
    return view(literal).properties!.map((property) => (property.kind === SyntaxKind.SpreadAssignment ? undefined : this.#nameOf(view(property).name)))
  }
  /** `class D extends B { m = f }`: the field goes to what `super()` gives. */
  #fieldsOf(of: Node): void {
    // (`Symbol.species` can come without its name, from a list of keys.)
    for (const member of children(of)) if (hasModifier(member, SyntaxKind.StaticKeyword) && view(member).name?.kind === SyntaxKind.ComputedPropertyName && this.#nameOf(view(member).name) === undefined) this.#add(undefined, member, true)
    if (!isClass(of) || this.#values.superGives(of) === "fresh") return
    for (const member of children(of)) {
      const { name, initializer, parameters } = view(member)
      if (member.kind === SyntaxKind.PropertyDeclaration && name?.kind !== SyntaxKind.PrivateIdentifier && !hasModifier(member, SyntaxKind.StaticKeyword) && !hasModifier(member, SyntaxKind.DeclareKeyword) && !hasModifier(member, SyntaxKind.AbstractKeyword)) this.#add(this.#nameOf(name), member, !this.#isPrimitive(initializer))
      if (member.kind === SyntaxKind.Constructor) for (const parameter of parameters!) if (parameter.kind === SyntaxKind.Parameter && children(parameter).some(({ kind }) => PARAMETER_PROPERTY.has(kind))) this.#add(textOf(view(parameter).name), parameter, true)
    }
  }
}
/** What stands behind `extends`. */
const baseOf = (of: Node): Node | undefined => view(of).heritageClauses?.find(({ token }) => token === SyntaxKind.ExtendsKeyword)?.types[0]!.expression
/** A static that the class really gets. One with `declare` is a word about what it inherits, and so can one without a value be (`useDefineForClassFields`). */
const isWrittenStatic = (member: Node): boolean => hasModifier(member, SyntaxKind.StaticKeyword) && !hasModifier(member, SyntaxKind.DeclareKeyword) && (member.kind !== SyntaxKind.PropertyDeclaration || view(member).initializer !== undefined)
const isMakerOfLists = (ref: LibraryFunction): boolean => ref.owner === "Array" && ref.placement === "static" && TO_WHAT_IT_MAKES.has(ref.member)
const MAKERS_OF_CODE: ReadonlySet<string | undefined> = new Set(["Function", "eval"])
/** (The rest of what a name can be is a key or a declaration.) */
const isNameOfMember = (name: Node): boolean => isDeclaredName(name) && name.parent?.kind !== SyntaxKind.ShorthandPropertyAssignment
/** `x instanceof C` only asks for the prototype of `C`. */
const isTestedFor = (name: Node): boolean => {
  const at = outermost(name)
  const up = at.parent as Node
  return up.kind === SyntaxKind.BinaryExpression && view(up).operatorToken!.kind === SyntaxKind.InstanceOfKeyword && same(view(up).right, at)
}
/** `new o.constructor()`: without an argument no constructor of the library makes code that does something, or writes. */
const isMadeOfNothing = (callee: Node): boolean => {
  const at = outermost(callee)
  return at.parent?.kind === SyntaxKind.NewExpression && same(view(at.parent).expression, at) && (view(at.parent).arguments ?? []).length === 0
}
/** `f.call(…)`, which {@link Unshown} judges as a call of `f`. */
const isRunThrough = (of: Node): boolean => {
  const { parent } = outermost(of)
  return parent !== undefined && isAccess(parent) && isCalled(parent) && CALLERS.has(textOf(view(parent).name))
}
/** `const assign = Object.assign`: the uses of the name are judged. */
const isConstantOf = (access: Node): boolean => {
  const { parent } = outermost(access)
  return parent?.kind === SyntaxKind.VariableDeclaration && view(parent).name?.kind === SyntaxKind.Identifier && bindingKind(parent.parent as Node) === "const"
}
const isOfConstructor = (statement: Node): boolean => {
  let at = statement.parent as Node
  while (!isFunctionLike(at) && at.parent !== undefined) at = at.parent
  return at.kind === SyntaxKind.Constructor
}
const PARAMETER_PROPERTY: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PublicKeyword, SyntaxKind.PrivateKeyword, SyntaxKind.ProtectedKeyword, SyntaxKind.ReadonlyKeyword, SyntaxKind.OverrideKeyword])
