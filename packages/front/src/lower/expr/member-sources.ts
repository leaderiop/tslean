import { allFields, recordsOf, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { declarationPackage, isEsLibraryPath } from "../../origin.ts"
import { CheckerPanicError, SyntaxKind, certain } from "../../tsapi.ts"
import type { CheckerAdapter, MemberDeclaration, Node, SymbolRef } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { refuseType, typeAt } from "./lowered.ts"
import { memberRead } from "./member-symbols.ts"

/* Where a member of a value is declared: by its own type, by the library, or added to a type of the library by the program or a package. */

/** The declarations a value has a member by, as keys of `memberDeclarations`: those its types are made with, and those written in a
 * type from outside the home of that type ({@link homeOf}). */
interface MemberSources {
  readonly own: ReadonlySet<string>
  readonly added: ReadonlySet<string>
}
/** The key of a member nothing declares: that of a mapped type over keys of its own (`Record<"z", number>`), and the `length` of a tuple. */
const UNDECLARED = ""

function mergedSources(all: readonly MemberSources[]): MemberSources {
  return { own: new Set(all.flatMap((one) => [...one.own])), added: new Set(all.flatMap((one) => [...one.added])) }
}

/** Does the home of one of the value's types declare the member, by a declaration that is not also an added one? */
function hasOwn({ own, added }: MemberSources): boolean {
  return [...own].some((key) => !added.has(key))
}

/** The home of the types of the ES library; that of a package's types is the directory the package is installed in. */
const LIBRARY = "es"

/** Who wrote the file at `path`: the ES library, the installed package it lies in, or `undefined` for the program. */
function providerOf(ctx: LowerContext, path: string): string | undefined {
  return isEsLibraryPath(path) ? LIBRARY : declarationPackage(ctx.adapter, path)?.directory
}

/** The home of the type `symbol` names: who makes its values, whatever the program or another package merges with it. `undefined` for a
 * type of the program. The checker puts an augmentation after the declaration it augments, so the first package is the one that
 * declares the type. */
function homeOf(ctx: LowerContext, symbol: SymbolRef): string | undefined {
  if (ctx.adapter.isLibraryType(symbol)) return LIBRARY
  return ctx.adapter.declarationPaths(symbol).map((path) => providerOf(ctx, path)).find((provider) => provider !== undefined && provider !== LIBRARY)
}

/** What declares the member `name` of a value of the checker type `type` (T-P6-206). A type has one home, the ES library or the package
 * that declares it, and a declaration from elsewhere (the program or another package, by a merged interface or by a type that interface
 * extends) is an added one: the values of the type are not made with it. A type of the program has no home, so nothing is added to it.
 * - A type of the library has the members the library writes. A primitive is of such a type, whatever TSIR type holds it (a string, a
 *   literal, an enum, a union of literals), and so is a tuple. So is a member the type does not list: it is one of `Object` or
 *   `Function`.
 * - Any other type has the members it lists, each judged by the type it is written in: `Pick<String, "added">` copies an added one. It
 *   has those of the types it extends by this same rule (`interface MyStr extends String` inherits what is added to `String` as added),
 *   and those of a type that another than its home makes it extend as added.
 * - An intersection has what each of its constituents has, a type parameter (as `this` in a class is) what its constraint has, a union
 *   what each of its members has of its own. */
function memberSources(ctx: LowerContext, type: CheckerType, name: string): MemberSources {
  const { adapter } = ctx
  const parts = certain(() => adapter.unionParts(type))
  if (parts.length > 1) {
    const all = parts.map((part) => memberSources(ctx, part, name))
    return mergedSources(all.every(hasOwn) ? all : [])
  }
  const facts = adapter.typeFacts(type)
  if (facts.has("typeParameter")) {
    const constraint = certain(() => adapter.baseConstraint(type))
    return constraint === undefined ? mergedSources([]) : memberSources(ctx, constraint, name)
  }
  if (facts.has("intersection")) return mergedSources(certain(() => adapter.intersectionParts(type)).map((part) => memberSources(ctx, part, name)))
  // A tuple has no symbol, and that of an enum member names the member, not a type its value is of.
  const symbol = facts.has("object") ? certain(() => adapter.typeSymbol(type)) : undefined
  // A mapped type is what its members are, whoever writes the alias (`Pick` and `Record` are the library's).
  const home = symbol === undefined ? LIBRARY : facts.has("mapped") ? undefined : homeOf(ctx, symbol)
  const listed = home === LIBRARY ? undefined : certain(() => adapter.properties(type)).find((property) => adapter.symbolName(property) === name)
  if (listed === undefined) {
    const member = certain(() => adapter.propertyNamed(type, name))
    if (member === undefined) return mergedSources([])
    const isTupleLength = facts.has("object") && symbol === undefined && name === "length"
    return sourcesOf(ctx, member, ({ path }) => providerOf(ctx, path) !== LIBRARY, !isTupleLength)
  }
  const written = sourcesOf(ctx, listed, ({ path, owner }) => {
    const ownerHome = owner === undefined ? undefined : homeOf(ctx, owner)
    return ownerHome !== undefined && providerOf(ctx, path) !== ownerHome
  }, false)
  const bases = certain(() => adapter.baseTypes(type)).map((base) => ({
    sources: memberSources(ctx, base.type, name),
    isHomes: base.paths.some((path) => providerOf(ctx, path) === home),
  }))
  const inherited = mergedSources(bases.filter((base) => base.isHomes).map((base) => base.sources))
  const others = mergedSources(bases.filter((base) => !base.isHomes).map((base) => base.sources))
  // A declaration the type also inherits by its home stays its own.
  const addedByOthers = [...others.own, ...others.added].filter((key) => !inherited.own.has(key))
  return mergedSources([written, inherited, { own: new Set(), added: new Set(addedByOthers) }])
}

/** The declarations of `member`, split by `isAdded`; a member nothing declares is added when `isUndeclaredAdded`. */
function sourcesOf(ctx: LowerContext, member: SymbolRef, isAdded: (declaration: MemberDeclaration) => boolean, isUndeclaredAdded: boolean): MemberSources {
  const declared = certain(() => ctx.adapter.memberDeclarations(member))
  const split = declared.length === 0 ? [{ key: UNDECLARED, added: isUndeclaredAdded }] : declared.map((one) => ({ key: one.key, added: isAdded(one) }))
  const keysOf = (added: boolean): ReadonlySet<string> => new Set(split.filter((one) => one.added === added).map((one) => one.key))
  return { own: keysOf(false), added: keysOf(true) }
}

/** Does the model hold a field `name` in every record a value of type `type` is: one record, or each variant of a union? A constant
 * of a record is one of them, which its Lean record leaves out. */
export function declaresField(ctx: LowerContext, type: TsirType, name: string): boolean {
  const records = recordsOf(type, declarations(ctx.types))
  return records.length > 0 && records.every((record) => allFields(record).some((field) => field.name === name))
}

/** A read of a get accessor that the value's record leaves out (T-P6-813), of a class that is a member of a union or of an intersection, refused,
 * located: the accessor is code, and the record has no field for it. Where the class stands alone the read is refused before
 * (`lowerAccessorRead`). `obj` is the lowered receiver. */
export function refuseGetterRead(ctx: LowerContext, node: Node, obj: TsirExpr, name: string): Diagnostic | undefined {
  if ("code" in obj.type) return undefined
  const decls = declarations(ctx.types)
  const receiver = unaliased(obj.type, decls)
  const held = receiver.k === "option" ? receiver.some : receiver
  // The common read, of a field the record has: no query.
  if (recordsOf(held, decls).length === 0 || declaresField(ctx, held, name)) return undefined
  const member = memberRead(ctx, node, name)
  if (member === undefined || !certain(() => ctx.adapter.declarationsOf(member)).some(({ kind }) => kind === SyntaxKind.GetAccessor)) return undefined
  return refuseExpr(ctx, "TSL-E310", node, `the get accessor ${name} read through a union or an intersection with its class: it runs code, and the record of the value holds only the fields`)
}

/** A read of a member that the program, or a package, adds to a type of the ES library or of another package (`xs.isEmpty` after
 * `interface Array<T> { isEmpty: boolean }` merges with the library's, T-P6-206), refused, located: the value is made without such a
 * member, so the read has no meaning to emit (the projection `xs.isEmpty` would be Lean's own). On an object of the program it is a
 * member of `Object`, which the value's own type does not have ({@link memberSources}). */
export function refuseAddedMember(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Diagnostic | undefined {
  if (name === undefined || "code" in obj.type) return undefined
  const receiver = unaliased(obj.type, declarations(ctx.types))
  // The common read, of a field the record has: no query.
  if (declaresField(ctx, receiver.k === "option" ? receiver.some : receiver, name)) return undefined
  const member = memberRead(ctx, node, name)
  if (member === undefined) return undefined
  // The library's own member: no query.
  const paths = ctx.adapter.declarationPaths(member)
  if (paths.length > 0 && paths.every(isEsLibraryPath)) return undefined
  const type = certain(() => ctx.adapter.typeAt((node as unknown as { readonly expression: Node }).expression))
  const own = type === undefined ? undefined : certain(() => ctx.adapter.nonNullable(type))
  if (own === undefined || hasOwn(memberSources(ctx, own, name))) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `\`.${name}\` read of a member added to a type from outside the library or the package that declares the type: the value is made without it, and the model holds the type's own members alone`)
}

/** A read of an element of a value of the library, at a key which the checker types by a member that the program, or a package, adds
 * (`xs[5]` after `interface ReadonlyArray<T> { 5: T }` merges with the library's, T-P6-561), refused, located: the value is made without
 * it, so the read gives what is at that place, or `undefined`, whatever the added member claims. `receiver`: what is read, or the array
 * pattern that takes it. `keys`: each key the read may have. */
export function refuseAddedElement(ctx: LowerContext, node: Node, receiver: Node, keys: readonly string[]): Diagnostic | undefined {
  if (keys.length === 0) return undefined
  const { adapter } = ctx
  const type = certain(() => adapter.typeAt(receiver))
  const present = type === undefined ? undefined : certain(() => adapter.nonNullable(type))
  if (present === undefined) return undefined
  for (const key of keys) {
    const member = certain(() => adapter.propertyNamed(present, key))
    // Nothing declares the elements of a tuple, and the library declares the whole match of a `RegExpMatchArray`.
    const paths = member === undefined ? [] : adapter.declarationPaths(member)
    if (paths.length === 0 || paths.some(isEsLibraryPath)) continue
    // What a type of the program claims beside one of the library (`ReadonlySet<string> & { readonly 0: string }`) is not added to the library's.
    if (hasOwn(memberSources(ctx, present, key))) continue
    return refuseExpr(ctx, "TSL-E214", node, `the element at \`${key}\` is typed by a member that ${writerOf(ctx, paths[0]!)} adds to a type of the library: the value is made without it, and nothing says that it has an element there`)
  }
  return undefined
}

/** {@link refuseAddedElement} for `receiver[argument]`: the keys are those that the type of `argument` lists. */
export function refuseAddedElementAt(ctx: LowerContext, node: Node, receiver: Node, argument: Node): Diagnostic | undefined {
  const { adapter } = ctx
  const type = certain(() => adapter.typeAt(argument))
  const values = type === undefined ? [] : certain(() => adapter.unionParts(type)).map((part) => certain(() => adapter.literalValue(part)))
  return refuseAddedElement(ctx, node, receiver, values.flatMap((value) => (typeof value === "number" || typeof value === "string" ? [String(value)] : [])))
}

/** A call of the library's function `name` that the checker types by a declaration of the program or of a package, refused, located
 * (T-P6-544). `interface ReadonlyMap<K, V> { get(k: K): V }` merges with the library's and adds an overload, which comes first: the call
 * has the type that this overload claims, and runs the library's function, which does not know of it. The other calls of the same
 * function, which take an overload of the library, are not touched.
 *
 * `called`: the function, or each member that a key may name (`Math[k](x)`). Not for `new C(…)` of a class of the program: its
 * constructor is its own, whatever constructor of the library it runs. */
export function refuseForeignOverload(ctx: LowerContext, node: Node, called: readonly (SymbolRef | undefined)[], name: string): Diagnostic | undefined {
  const added = called.flatMap((symbol) => (symbol === undefined ? [] : ctx.adapter.declarationPaths(symbol).filter((path) => !isEsLibraryPath(path))))
  // The common call, of a method that the library alone declares: no query. A property and a variable (`String`) have the signatures of their type.
  if (added.length === 0 && called.every((symbol) => symbol !== undefined && ctx.adapter.symbolFacts(symbol).has("method"))) return undefined
  const taken = certain(() => ctx.adapter.resolvedSignature(node))
  const path = taken === undefined ? undefined : ctx.adapter.signaturePath(taken)
  // The signature of several members has the declaration of one of them alone. (A receiver of several types has no call in the model.)
  const isKnown = path !== undefined && called.length === 1
  const foreign = path !== undefined && !isEsLibraryPath(path) ? path : isKnown ? undefined : added[0]
  if (foreign === undefined) return undefined
  // An overload that claims `any` is refused for that, with its origin (TYPE-IN-4).
  const typed = typeAt(ctx, node)
  if ("refusal" in typed && typed.refusal.code === "TSL-E100") return refuseType(ctx, typed)
  return refuseExpr(ctx, "TSL-E214", node, `the call of \`${name}\` is typed by an overload that ${writerOf(ctx, foreign)} adds to the library's: the library's function runs, and nothing says that it does what the added declaration claims`)
}

/** {@link refuseForeignOverload} for a callee that is a name or a member read by its name. */
export function refuseForeignCallee(ctx: LowerContext, node: Node, callee: Node, name: string): Diagnostic | undefined {
  const at = callee.kind === SyntaxKind.PropertyAccessExpression ? (callee as unknown as { readonly name: Node }).name : callee
  return refuseForeignOverload(ctx, node, [certain(() => ctx.adapter.symbolAt(at))], name)
}

/** The file that adds an iterator to each type of the library that was asked for, by the type's symbol, or as `string`. */
const ADDED_ITERATORS = new WeakMap<CheckerAdapter, Map<number | "string", string | undefined>>()

/** A value of a type of the library whose elements the checker takes from an iterator that the program or a package adds, refused, located
 * (T-P6-544). After `interface ReadonlyArray<T> { [Symbol.iterator](): ArrayIterator<string> }` it types `Array.from(xs)`, and a spread, of
 * a list of numbers as a list of strings, by the library's own signature. `node`: what a function of the library takes, or a spread. */
export function refuseAddedIterator(ctx: LowerContext, node: Node): Diagnostic | undefined {
  const type = certain(() => ctx.adapter.typeAt(node))
  const path = type === undefined ? undefined : addedIterator(ctx, type)
  if (path === undefined) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `the elements of this value are typed by an iterator that ${writerOf(ctx, path)} adds to the library's: the library's iterator runs, and nothing says that it gives what the added declaration claims`)
}

function addedIterator(ctx: LowerContext, type: CheckerType): string | undefined {
  const { adapter } = ctx
  const parts = certain(() => adapter.unionParts(type))
  if (parts.length > 1) return parts.map((part) => addedIterator(ctx, part)).find((path) => path !== undefined)
  const facts = adapter.typeFacts(type)
  if (facts.has("typeParameter")) {
    const constraint = certain(() => adapter.baseConstraint(type))
    if (constraint === undefined && certain(() => adapter.declaresConstraint(type)) === true) throw new CheckerPanicError("baseConstraint", true)
    return constraint === undefined ? undefined : addedIterator(ctx, constraint)
  }
  const isText = facts.has("stringLike")
  if (!isText && !facts.has("object")) return undefined
  const symbol = isText ? undefined : certain(() => adapter.typeSymbol(type))
  if (symbol !== undefined && !adapter.isLibraryType(symbol)) return undefined
  const known = ADDED_ITERATORS.get(adapter) ?? new Map<number | "string", string | undefined>()
  ADDED_ITERATORS.set(adapter, known)
  // A tuple has no symbol of its own: it is asked for each time.
  const key = isText ? "string" : symbol === undefined ? undefined : adapter.symbolId(symbol)
  if (key !== undefined && known.has(key)) return known.get(key)
  const iterator = certain(() => adapter.properties(type)).find((member) => adapter.symbolName(member).startsWith("__@iterator@"))
  const added = iterator === undefined ? undefined : adapter.declarationPaths(iterator).find((path) => !isEsLibraryPath(path))
  if (key !== undefined) known.set(key, added)
  return added
}

/** Who wrote the file at `path`, for a message: a package by its name, a file of the program by its path in the repository. */
function writerOf(ctx: LowerContext, path: string): string {
  const pkg = declarationPackage(ctx.adapter, path)
  if (pkg !== undefined) return `the package ${pkg.manifest?.name ?? pkg.installedAs}`
  const root = ctx.repoRoot.endsWith("/") ? ctx.repoRoot : `${ctx.repoRoot}/`
  return path.toLowerCase().startsWith(root.toLowerCase()) ? path.slice(root.length) : "a file outside the repository"
}
