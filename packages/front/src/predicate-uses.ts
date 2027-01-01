import { dataClassOfType, isModelledType, isOfEffect } from "./adapters/effect-types.ts"
import { isEsLibraryPath } from "./origin.ts"
import { bindingKind, certain, CheckerPanicError, SyntaxKind, type CheckerAdapter, type Node, type SignatureRef, type SymbolRef, type TypeRef } from "./tsapi.ts"

/* Where extracted code rests on a type predicate that no body shows (T-P6-592): a function value has it by its type alone, or a value that holds
 * such a function goes to a function that the program is given. Only shapes that the front end extracts are asked here. The others have a row in
 * `type-predicates-named.test.ts` that shows their refusal; `refs/tsl/old/592-package-rules` has the rules that some of them need. */

interface Parts {
  readonly expression: Node
  readonly name: Node
  readonly initializer: Node
  readonly arguments?: readonly Node[]
  readonly elements: readonly Node[]
  readonly properties: readonly Node[]
}
const view = (node: Node): Parts => node as unknown as Parts

/** What a function says of its argument, and the type that it says. */
interface Claim {
  readonly text: string
  readonly type: TypeRef | undefined
}
export interface Use {
  readonly at: Node
  /** What is assumed there, behind the text of `at`. */
  readonly says: string
  /** What the value is named by, if it has a name. */
  readonly symbol: SymbolRef | undefined
}

const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrowFunction, SyntaxKind.FunctionExpression])
/** What a call of one does stands in a body. */
const WITH_BODIES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.FunctionDeclaration, SyntaxKind.ClassDeclaration])
const NO_PARTS = ["stringLike", "numberLike", "booleanLike", "bigintLike", "esSymbolLike", "enumLike", "undefined", "null", "void", "never", "unknown"] as const
/** The types that are walked before a type counts as too large to know. */
const MOST_TYPES = 500

const has = (claim: string): string => `has the type predicate \`${claim}\` by its type alone, and it is assumed to be true: no body shows it`
const spoken = (claims: readonly Claim[]): string => claims.map(({ text }) => text).join("` and `")

/** The function values that are asked for their predicate where no body stands behind the predicate: a parameter, a `const` of a written function
 * type (`const isAB: (x: S) => x is A | B = isA` is `false` for a `B`), a choice of two functions. A predicate that is asked where its own
 * function is named rests on that function, which has an entry of its own. */
export class PredicateUses {
  readonly #adapter: CheckerAdapter
  readonly #claims = new Map<number, readonly Claim[]>()
  readonly #inside = new Map<number, string | undefined>()
  constructor(adapter: CheckerAdapter) {
    this.#adapter = adapter
  }

  /** `calls`: each call and each `new` of extracted code. One that the checker cannot answer for is a use. */
  of(calls: readonly Node[]): readonly Use[] {
    return calls.flatMap((call): readonly Use[] => {
      try {
        return this.#of(call)
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        return [{ at: bare(view(call).expression), says: "can have a type predicate, and it is assumed to be true: TypeScript could not read the call", symbol: undefined }]
      }
    })
  }

  #of(call: Node): readonly Use[] {
    const callee = bare(view(call).expression)
    const symbol = certain(() => this.#adapter.symbolAt(callee))
    if (this.#isShown(callee, symbol)) return []
    const given = view(call).arguments ?? []
    if (!this.#isOutside(symbol)) {
      const claims = this.#claimsAt(callee)
      return [...(claims.length === 0 ? [] : [{ at: callee, says: has(spoken(claims)), symbol }]), ...given.flatMap((one) => this.#handed(one, true))]
    }
    // The library, and a package that the front end models (Effect), asks a function that it is given (`xs.every(p)` takes parts away where `p` is
    // `false`), and looks into nothing else for one. It gives that function what it has, though: `xs.map(g)`, `Effect.map(e, g)`. The module in front of `map` is none of that.
    const isPassedOn = given.some((one) => this.#isUnseen(one))
    const receiver = isPassedOn && callee.kind === SyntaxKind.PropertyAccessExpression && !this.#isModule(view(callee).expression) ? this.#handed(view(callee).expression, true) : []
    return [...receiver, ...given.flatMap((one) => this.#handed(one, isPassedOn))]
  }

  #isModule(node: Node): boolean {
    const symbol = certain(() => this.#adapter.symbolAt(node))
    return symbol !== undefined && certain(() => this.#adapter.declarationsOf(this.#adapter.canonicalSymbol(symbol))).some(({ kind }) => kind === SyntaxKind.SourceFile)
  }

  /** A function that the program is given. */
  #isUnseen(node: Node): boolean {
    const at = bare(node)
    return this.#signaturesOf(this.#typeAt(at)).length > 0 && !this.#isShown(at, certain(() => this.#adapter.symbolAt(at)))
  }

  /** What stands for `node`, which is handed over. `isLookedInto`: nobody knows what is done with the members and the elements of it. */
  #handed(node: Node, isLookedInto: boolean, name?: SymbolRef): readonly Use[] {
    if (node.kind === SyntaxKind.SpreadElement || node.kind === SyntaxKind.SpreadAssignment) return this.#held(bare(view(node).expression), "is spread into")
    const at = bare(node)
    // A literal shows its parts.
    if (at.kind === SyntaxKind.ArrayLiteralExpression) return isLookedInto ? view(at).elements.flatMap((one) => this.#handed(one, true)) : []
    if (at.kind === SyntaxKind.ObjectLiteralExpression) return isLookedInto ? view(at).properties.flatMap((one) => this.#member(one)) : []
    const symbol = name ?? certain(() => this.#adapter.symbolAt(at))
    const claims = this.#claimsAt(at)
    if (claims.length === 0) return isLookedInto ? this.#held(at, "is handed to") : []
    return this.#isShown(at, symbol) ? this.#widened(at, claims, symbol) : [{ at, says: has(spoken(claims)), symbol }]
  }

  #member(member: Node): readonly Use[] {
    if (member.kind === SyntaxKind.PropertyAssignment) return this.#handed(view(member).initializer, true)
    if (member.kind === SyntaxKind.ShorthandPropertyAssignment) return this.#handed(view(member).name, true, certain(() => this.#adapter.shorthandValueSymbol(member)))
    return this.#handed(member, true)
  }

  /** A function that is handed over where one that claims more is wanted: `isA` of `xs.every<A | B>(isA)`. */
  #widened(at: Node, claims: readonly Claim[], symbol: SymbolRef | undefined): readonly Use[] {
    const type = certain(() => this.#adapter.contextualType(at))
    const wanted = type === undefined ? [] : this.#claimsOf(type)
    // TypeScript lets no `asserts c` stand where `asserts c is T` is wanted: where a type is wanted there is one.
    const isCovered = ({ type: more }: Claim): boolean => more === undefined || claims.every(({ type: own }) => certain(() => this.#adapter.isAssignable(more, own!)) === true)
    if (wanted.every(isCovered)) return []
    return [{ at, says: `is handed over as a function with the type predicate \`${spoken(wanted)}\`, and that is assumed to be true: its own is \`${spoken(claims)}\``, symbol }]
  }

  /** `at` is handed over, and by its type a function with a predicate stands in it. */
  #held(at: Node, how: "is handed to" | "is spread into"): readonly Use[] {
    const held = this.#within(this.#typeAt(at))
    if (held === undefined) return []
    return [{ at, says: `${how} code whose body the program does not show, and each type predicate in it is assumed to be true: ${held}`, symbol: certain(() => this.#adapter.symbolAt(at)) }]
  }

  #within(type: TypeRef): string | undefined {
    const id = this.#adapter.typeId(type)
    if (!this.#inside.has(id)) this.#inside.set(id, this.#search(type))
    return this.#inside.get(id)
  }

  /** Why a value of the type can hold a function with a predicate that the code behind the call goes by. `undefined`: its type claims nothing. A
   * value that is `unknown` claims nothing either: to ask it, that code takes a step of its own which TypeScript does not check. */
  #search(whole: TypeRef): string | undefined {
    const seen = new Set<number>()
    const open: { readonly type: TypeRef; readonly path: string }[] = [{ type: whole, path: "" }]
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      const { type, path } = at
      const id = this.#adapter.typeId(type)
      if (seen.has(id)) continue
      seen.add(id)
      if (seen.size > MOST_TYPES) return "its type is too large to look through"
      const where = path === "" ? "it" : `\`${path}\` of it`
      const [claim] = this.#claimsOf(type)
      if (claim !== undefined) return `${where} has \`${claim.text}\``
      const parts = this.#partsOf(type)
      if (parts === undefined) return `${where} is of the type \`${certain(() => this.#adapter.typeText(type))}\`, which does not say what is in it`
      for (const [name, part] of parts) open.push({ type: part, path: path === "" || name === "" || name.startsWith("[") || name.startsWith("(") ? path + name : `${path}.${name}` })
    }
    return undefined
  }

  /** The types of what a value of the type holds, with the way to each. `undefined`: a type parameter, or a type that the checker leaves open. */
  #partsOf(type: TypeRef): readonly (readonly [name: string, type: TypeRef])[] | undefined {
    const facts = this.#adapter.typeFacts(type)
    if (NO_PARTS.some((fact) => facts.has(fact))) return []
    if (facts.has("union")) return certain(() => this.#adapter.unionParts(type)).map((part) => ["", part])
    if (facts.has("intersection")) return certain(() => this.#adapter.intersectionParts(type)).map((part) => ["", part])
    // No other type can have the name `object`.
    if (!facts.has("object")) return certain(() => this.#adapter.typeText(type)) === "object" ? [] : undefined
    const elements = certain(() => this.#adapter.tupleElements(type))
    if (elements !== undefined) return elements.map((one, i) => [`[${i}]`, one.type])
    // What a type of the library holds, or one of Effect that the model knows, is what is given to it, `Map<string, V>`, `Effect<A, E, R>`, and
    // what others add to it, as `@types/node` does to every list. A mapped type (`Record<string, V>`) has its members, though the library declares
    // it, and so has every other type of a package, one of Effect too.
    const symbol = facts.has("mapped") ? undefined : certain(() => this.#adapter.typeSymbol(type))
    const known = symbol === undefined ? [] : this.#adapter.declarationPaths(symbol).map((path) => isEsLibraryPath(path) || isModelledType(this.#adapter, path, this.#adapter.symbolName(symbol)))
    const isOwn = known.includes(true)
    if (isOwn && !known.includes(false)) return this.#given(type)
    // A class of the program on `Data.TaggedError` has the members of Effect beside its fields, which the model knows.
    const fields = isOwn ? new Set<string>() : dataClassOfType(this.#adapter, type)?.fields
    const members = certain(() => this.#adapter.properties(type)).filter((member) => fields === undefined || fields.has(this.#adapter.symbolName(member)) || !this.#isOutside(member)).map((member) => [this.#adapter.symbolName(member), certain(() => this.#adapter.typeOfSymbol(member))] as const)
    const indexed = isOwn ? this.#given(type) : certain(() => this.#adapter.indexInfos(type)).map(({ value }) => ["[…]", value] as const)
    const results = certain(() => this.#adapter.callSignatures(type)).map((signature) => ["()", certain(() => this.#adapter.signatureShape(signature).returnType)] as const)
    const all = [...members, ...indexed, ...results]
    return all.some(([, part]) => part === undefined) ? undefined : (all as [string, TypeRef][])
  }

  #given(type: TypeRef): readonly (readonly [name: string, type: TypeRef])[] {
    return (certain(() => this.#adapter.typeArguments(type)) ?? []).map((one) => ["[…]", one])
  }

  /** Every declaration of the function, or of the member, is in the library of TypeScript or in Effect: the front end refuses a call that it does not model. */
  #isOutside(symbol: SymbolRef | undefined): boolean {
    if (symbol === undefined) return false
    const paths = this.#adapter.declarationPaths(certain(() => this.#adapter.canonicalSymbol(symbol)))
    return paths.length > 0 && paths.every((path) => isEsLibraryPath(path) || isOfEffect(this.#adapter, path))
  }

  /** The expression is a function that stands there, or names one that keeps its own type: its body is looked at where it stands. */
  #isShown(node: Node, symbol: SymbolRef | undefined): boolean {
    if (FUNCTIONS.has(node.kind)) return true
    const [declared] = symbol === undefined ? [] : certain(() => this.#adapter.declarationsOf(this.#adapter.canonicalSymbol(symbol)))
    if (declared === undefined) return false
    if (WITH_BODIES.has(declared.kind)) return true
    const { initializer, type } = declared as unknown as { readonly initializer?: Node; readonly type?: Node }
    if (type !== undefined || initializer === undefined || declared.parent === undefined || bindingKind(declared.parent) !== "const") return false
    const value = bare(initializer)
    return this.#isShown(value, value.kind === SyntaxKind.Identifier ? certain(() => this.#adapter.symbolAt(value)) : undefined)
  }

  #typeAt(node: Node): TypeRef {
    const type = certain(() => this.#adapter.typeAt(node))
    if (type === undefined) throw new CheckerPanicError("no type")
    return type
  }

  /** `q?.(x)`, and a parameter that may be left out: `undefined` stands beside the function. */
  #signaturesOf(type: TypeRef): readonly SignatureRef[] {
    const own = certain(() => this.#adapter.nonNullable(type))
    return own === undefined ? [] : certain(() => this.#adapter.callSignatures(own))
  }

  #claimsAt(node: Node): readonly Claim[] {
    return this.#claimsOf(this.#typeAt(node))
  }

  #claimsOf(type: TypeRef): readonly Claim[] {
    const id = this.#adapter.typeId(type)
    const known = this.#claims.get(id)
    if (known !== undefined) return known
    const claims = this.#signaturesOf(type).flatMap((signature): readonly Claim[] => {
      const predicate = certain(() => this.#adapter.predicateOf(signature))
      if (predicate === undefined) return []
      const { isAssertion, name, type: claimed } = predicate
      return [{ type: claimed, text: `${isAssertion ? "asserts " : ""}${name}${claimed === undefined ? "" : ` is ${certain(() => this.#adapter.typeText(claimed))}`}` }]
    })
    this.#claims.set(id, claims)
    return claims
  }
}

export function bare(node: Node): Node {
  let at = node
  while (at.kind === SyntaxKind.ParenthesizedExpression) at = view(at).expression
  return at
}
