import { createHash } from "node:crypto"
import { canonicalJson, typeKey, sharedTypeIdentity } from "@ts-lean/tsir"
import type { TsirType, DeclId } from "@ts-lean/tsir"
import type { DiagnosticCode } from "./diagnostics.ts"
import { certain, CheckerPanicError, SyntaxKind } from "./tsapi.ts"
import type { CheckerAdapter, Node, SourceFile, VariableStatement } from "./tsapi.ts"
import type { CheckerType } from "./types/context.ts"
import { exactPropertyName } from "./types/exact-text.ts"

/** Generic monomorphization (T-P0-19, review 08 D-10).
 *
 * Generic function-like declarations (function declarations and arrow
 * consts) are instantiated per distinct type-argument tuple found at call
 * sites. A tuple comes either from explicit call type arguments or from
 * first-order structural unification of the declaration's formal parameter
 * types against the call arguments' checker types. Each instance gets a
 * deterministic name — the base name plus the canonical, type-parameter-
 * ordered encoding of the mapped type arguments (the T-P0-05 naming rules:
 * pure function of the TsirType, never checker type ids) — and the emitted
 * instances are sorted by that name, so TSIR stays deterministic.
 *
 * Refusals (deliberate, honest):
 * - A declaration with no resolvable call site keeps TSL-E122 (nothing to
 *   instantiate from).
 * - A self-call names the type parameters of its generic: it is resolved in
 *   each instance, with the type arguments of that instance (T-P6-327).
 *   Recursion whose type arguments change without end (polymorphic
 *   recursion) reaches the cap, and refuses the declaration.
 * - More than `DEFAULT_INSTANCE_CAP` distinct tuples per declaration
 *   refuses the declaration (explosion guard).
 * - Higher-rank generics (a generic argument to a parameter position) are
 *   out of scope and refuse with the same code. */

export const DEFAULT_INSTANCE_CAP = 16

export interface MonoBinding {
  /** The call-site type the parameter binds to, mapped during planning for
   * the instance NAME encoding. */
  readonly encoded: TsirType
  /** The checker type itself: re-mapped inside the instance's own module
   * context at lowering time, so type refs stay consistent with that
   * module's declaration universe. */
  readonly checkerType: CheckerType
  /** The call-site node the binding came from (diagnostic anchor). */
  readonly at: Node
  /** A default that names earlier type parameters (`U = T[]`) is the default with those parameters' bindings substituted (T-CHK-14):
   * the bindings it was mapped under, keyed by the id of the type parameter's checker symbol. `checkerType` alone is the
   * unsubstituted type (it still names `T`), so a re-mapping must run under these. */
  readonly under?: ReadonlyMap<number, MonoBinding>
}

export interface MonoInstance {
  /** Encoded type-argument tuple (type-parameter order). */
  readonly key: string
  /** Instance name: `${base}__${key}`. */
  readonly name: string
  /** Full declaration id of the instance. */
  readonly id: DeclId
  /** Type parameter name → binding. */
  readonly bindings: ReadonlyMap<string, MonoBinding>
  /** Type parameter name → the types of all that reaches it, from each call of the instance. They are one type in the TSIR, and `1 | 2` beside `number` in
   * the source (T-P6-678). One of them is {@link ANY_VALUE} unless the plan has every call there is (T-P6-327). */
  readonly uses: ReadonlyMap<string, readonly TsirType[]>
}

/** Beside the types that reach a type parameter: nobody knows of all of them, so nothing is said of the values. */
const ANY_VALUE: TsirType = { k: "num" }

export interface MonoPlan {
  /** Declaration node → instances, sorted by instance name. */
  readonly instancesByDecl: ReadonlyMap<Node, readonly MonoInstance[]>
  /** Call node → the instance this call resolves to. */
  readonly instanceByCall: ReadonlyMap<Node, CalledInstance>
  /** A call of a generic in its own body that names its type parameters → the instance it resolves to in each instance of that
   * generic ({@link instanceOfCall}). */
  readonly selfCalls: ReadonlyMap<Node, SelfCall>
  /** Ids (`v:<file>#<name>`) of generic declarations that have instances:
   * their base declaration no longer resolves, every reference goes through
   * an instance. By identity, never by name: another module may declare a
   * plain function of the same name. */
  readonly genericDeclIds: ReadonlySet<DeclId>
  /** Declaration node → refusal reason (cap exceeded, polymorphic
   * recursion, an instance named like a declaration of its module, T-P6-35).
   * Such declarations refuse with TSL-E122 and emit no instances. */
  readonly refusalsByDecl: ReadonlyMap<Node, string>
  /** Declaration node → why the first call site that could not resolve a type-argument tuple did not (a type parameter with no
   * inference candidate and no usable default is named). Read only for a declaration that ends with no instance. */
  readonly unresolvedByDecl: ReadonlyMap<Node, string>
}

export interface SelfCall {
  /** The symbol ids of the type parameters of the generic, in their order. */
  readonly parameters: readonly number[]
  /** The instance the call stands in → the instance it calls. The first is the whole key ({@link InstanceKey}) of its type arguments as the module of
   * the generic maps them, which is how they are bound while it is lowered: a record of another module can have another name there. Records of
   * two modules can have one name there, and then their instances have one body: the call is of the first. `undefined` where a conditional type could tell
   * them apart, and where the call resolves in no way in one of them. */
  readonly within: ReadonlyMap<string, CalledInstance | undefined>
}

/** The instance that `call` resolves to, where the type parameters in force are bound to `bindings`. */
export function instanceOfCall(plan: MonoPlan | undefined, call: Node, bindings: ReadonlyMap<number, TsirType> | undefined): CalledInstance | undefined {
  const self = plan?.selfCalls.get(call)
  if (self === undefined) return plan?.instanceByCall.get(call)
  const args = self.parameters.map((parameter) => bindings?.get(parameter))
  return args.every((arg) => arg !== undefined) ? self.within.get(instanceKey(args).whole) : undefined
}

export interface PlanMonomorphizationInputs {
  readonly adapter: CheckerAdapter
  readonly sourceFiles: readonly SourceFile[]
  readonly cap: number
  /** Map a checker type to its TsirType (returns null when unresolvable —
   * type parameters at the call site, `any`/`unknown`, refused forms). `bindings` (type-parameter symbol id → type) resolves the
   * type parameters the type names, for the duration of the mapping only (a default that names an earlier parameter). */
  readonly mapArg: (file: SourceFile, type: CheckerType, at: Node, bindings?: ReadonlyMap<number, TsirType>) => TsirType | null
  /** Deterministic module-relative path of a source file. */
  readonly relOf: (file: SourceFile) => string
}

interface CollectedGeneric {
  readonly node: Node
  readonly name: string
  readonly rel: string
  readonly typeParamNames: readonly string[]
}

function typeParameterName(adapter: CheckerAdapter, type: CheckerType): string | undefined {
  const symbol = certain(() => adapter.typeSymbol(type))
  return symbol === undefined ? undefined : adapter.symbolName(symbol)
}

/** The type arguments of a reference type; none for any other handle (the
 * adapter gates the call on the reference flag and a miss reads as no arguments,
 * as before). A native panic is not a miss: it refuses the call site. */
function typeArgumentsOf(adapter: CheckerAdapter, type: CheckerType): readonly CheckerType[] {
  return certain(() => adapter.typeArguments(type)) ?? []
}

/** What a type stands for: the base of a substitution type (`T` of `NoInfer<T>`), never its constraint; any other type itself.
 * `undefined` = the base is unread, and the type matches nothing (T-P6-65). */
function standsFor(adapter: CheckerAdapter, type: CheckerType): CheckerType | undefined {
  if (!adapter.typeFacts(type).has("substitution")) return type
  return certain(() => adapter.substitutionBase(type))
}

function isTypeParameter(adapter: CheckerAdapter, type: CheckerType): boolean {
  return adapter.typeFacts(type).has("typeParameter")
}

/** Candidates per type parameter, resolved after all call arguments are
 * walked. Multiple candidates merge when they widen to one primitive
 * (`pick(a, 0)` → T = number); otherwise the tuple is unresolvable. */
type Candidates = Map<string, MonoBinding[]>

function widenLiteral(type: TsirType): TsirType {
  if (type.k === "lit") {
    if (typeof type.value === "string") return { k: "str" }
    if (typeof type.value === "number") return { k: "num" }
    return { k: "bool" }
  }
  return type
}

function mergeCandidates(candidates: Candidates): Map<string, MonoBinding> | null {
  const bindings = new Map<string, MonoBinding>()
  for (const [name, records] of candidates) {
    const distinct: MonoBinding[] = []
    for (const record of records) {
      if (!distinct.some((d) => typeKey(d.encoded) === typeKey(record.encoded))) distinct.push(record)
    }
    if (distinct.length === 0) return null
    if (distinct.length === 1) {
      const only = distinct[0]
      if (only === undefined) return null
      bindings.set(name, only)
      continue
    }
    const widened = distinct.map((record) => widenLiteral(record.encoded))
    const first = widened[0]
    if (first === undefined) return null
    // Literal candidates merge into their primitive only when the primitive itself is a candidate (`pick(a, 0)` with `a: number` is
    // T = number): that binding is kept for lowering. Distinct literals alone (`"a"` and `"b"`) have no candidate to keep (TypeScript
    // gives their union, or their primitive), so the tuple is unresolvable, never the first literal (T-CHK-43).
    const widest = distinct.find((record) => record.encoded.k !== "lit")
    if (widest !== undefined && widened.every((w) => typeKey(w) === typeKey(first))) {
      bindings.set(name, widest)
      continue
    }
    return null
  }
  return bindings
}

/** The parameters a comparison binds, in the order it met them; `undefined` where one cannot be bound. */
type Bound = readonly (readonly [name: string, binding: MonoBinding])[] | undefined

const UNIFY_MAX_DEPTH = 16

/** The formals a comparison has visited: those visited before it, and its own. What it asked of the ones before it is kept: with the
 * two types and the depth, that is all its result depends on. */
class Visited {
  readonly #before: Visited | undefined
  /** A formal that counts as not visited before (a fresh visit of it, member by member). */
  readonly #again: number | undefined
  readonly own = new Set<number>()
  readonly asked = new Map<number, boolean>()

  constructor(before?: Visited, again?: number) {
    this.#before = before
    this.#again = again
  }

  has(formal: number): boolean {
    if (this.own.has(formal)) return true
    if (this.#before === undefined || formal === this.#again) return false
    const answer = this.#before.has(formal)
    this.asked.set(formal, answer)
    return answer
  }
}

/** A comparison made before, with what it asked of the formals visited before it, and those it visited itself. */
interface Compared {
  readonly bound: Bound
  readonly visited: Visited
}

/** First-order structural unification of one parameter with its argument: walk the formal type; wherever a type parameter appears,
 * the mapped actual type at the same structural position is a candidate for it.
 *
 * The walk over the members of a union is a fresh visit for each (T-CHK-43), so it comes to the same two types once per path. A
 * comparison is made once and its result taken again wherever it would be the same (T-P6-381): at the same depth, since the bound
 * counts it, and with the same answers to what it asked of the formals visited before. */
class Unification {
  readonly #adapter: CheckerAdapter
  readonly #mapArg: (type: CheckerType) => TsirType | null
  readonly #at: Node
  readonly #compared = new Map<string, Compared[]>()

  constructor(adapter: CheckerAdapter, mapArg: (type: CheckerType) => TsirType | null, at: Node) {
    this.#adapter = adapter
    this.#mapArg = mapArg
    this.#at = at
  }

  unifyAgainst(declaredFormal: CheckerType, givenActual: CheckerType, depth = 0, before = new Visited()): Bound {
    // Depth + cycle guards: Effect-heavy formals carry structurally recursive
    // types, and an unbounded structural walk spun for minutes on Qadi.ts
    // (T-P1-14 class 2). Beyond the bound the tuple is honestly unresolvable.
    if (depth > UNIFY_MAX_DEPTH) return undefined
    // `NoInfer<T>` unifies as `T`: the actual is what TypeScript inferred, already substituted, so no inference is added (T-P6-65).
    const formal = standsFor(this.#adapter, declaredFormal)
    const actual = standsFor(this.#adapter, givenActual)
    if (formal === undefined || actual === undefined) return undefined
    // Keyed by type id, never by handle identity (D-09 Open risks).
    const formalId = this.#adapter.typeId(formal)
    if (before.has(formalId)) return []
    const key = `${formalId} ${this.#adapter.typeId(actual)} ${depth}`
    const made = this.#compared.get(key) ?? []
    let compared = made.find(({ visited }) => [...visited.asked].every(([asked, answer]) => before.has(asked) === answer))
    if (compared === undefined) {
      const visited = new Visited(before)
      visited.own.add(formalId)
      compared = { bound: this.#compare(formal, formalId, actual, depth, visited), visited }
      this.#compared.set(key, [...made, compared])
    }
    for (const id of compared.visited.own) before.own.add(id)
    return compared.bound
  }

  #compare(formal: CheckerType, formalId: number, actual: CheckerType, depth: number, visited: Visited): Bound {
    const adapter = this.#adapter
    if (isTypeParameter(adapter, formal)) {
      const name = typeParameterName(adapter, formal)
      if (name === undefined) return undefined
      const mapped = this.#mapArg(actual)
      if (mapped === null) return undefined
      return [[name, { encoded: mapped, checkerType: actual, at: this.#at }]]
    }
    const formalArgs = typeArgumentsOf(adapter, formal)
    const actualArgs = typeArgumentsOf(adapter, actual)
    if (formalArgs.length > 0 && formalArgs.length === actualArgs.length) {
      return allBound(formalArgs, (f, i) => {
        const actualArg = actualArgs[i]
        return actualArg === undefined ? undefined : this.unifyAgainst(f, actualArg, depth + 1, visited)
      })
    }
    const formalUnion = unionConstituents(adapter, formal)
    if (formalUnion !== undefined) {
      // TypeScript first matches the members the two unions share (`undefined` of `T | undefined` against `undefined` of
      // `number | undefined`) and infers only from what is left (T-CHK-43): T is `number`, never the whole union, and an argument
      // that is exactly `undefined` binds nothing (another argument or the default decides).
      const reduced = reduceByMatchingMembers(adapter, formalUnion, actual)
      if (reduced === "nothing") return []
      if (reduced === "unresolvable") return undefined
      return this.#unifyFormalUnion(formalUnion, reduced ?? actual, depth, visited)
    }
    const actualUnion = unionConstituents(adapter, actual)
    if (actualUnion !== undefined) {
      // Member by member (T-CHK-43): each member is a fresh visit of the same formal, so the formal this call just marked visited must
      // not short-circuit it (it used to: every member returned at the `visited` guard and nothing was bound).
      return allBound(actualUnion, (constituent) => (constituent === undefined ? undefined : this.unifyAgainst(formal, constituent, depth + 1, new Visited(visited, formalId))))
    }
    const formalProperties = propertiesOf(adapter, formal)
    const actualProperties = propertiesOf(adapter, actual)
    if (formalProperties === undefined || actualProperties === undefined) return undefined
    // Structural leaf: primitives, literals, string/number-coercible — no
    // parameter to bind here. So is a property the actual does not have.
    return allBound(formalProperties, ({ name, type: formalType }) => {
      const actualType = actualProperties.find((p) => p.name === name)?.type
      return formalType === undefined || actualType === undefined ? [] : this.unifyAgainst(formalType, actualType, depth + 1, visited)
    })
  }

  /** Unify one (non-union) actual against the members of a union formal. Prefer the members that actually BIND a parameter:
   * `T | undefined` against a string argument must bind T := str, not succeed vacuously on the undefined leaf. */
  #unifyFormalUnion(formalUnion: readonly CheckerType[], actual: CheckerType, depth: number, visited: Visited): Bound {
    let leaf: Bound
    for (const constituent of formalUnion) {
      if (constituent === undefined) continue
      const bound = this.unifyAgainst(constituent, actual, depth + 1, new Visited(visited))
      if (bound !== undefined && bound.length > 0) return bound
      leaf ??= bound
    }
    return leaf
  }
}

/** What each item binds, in order; `undefined` at the first that cannot be bound. A binding found again adds nothing: the first
 * stands for it ({@link mergeCandidates}), and kept once per path they would be as many as the paths. */
function allBound<T>(items: readonly T[], boundOf: (item: T, index: number) => Bound): Bound {
  const all = new Map<string, readonly [string, MonoBinding]>()
  for (const [i, item] of items.entries()) {
    const bound = boundOf(item, i)
    if (bound === undefined) return undefined
    for (const one of bound) {
      const key = `${one[0]}\u0000${typeKey(one[1].encoded)}`
      if (!all.has(key)) all.set(key, one)
    }
  }
  return [...all.values()]
}

/** The identity a union member is matched by: `undefined`, `null` and `void` by kind (the checker has several `undefined` types,
 * an optional parameter's among them), any other type by its id (an instantiated parameter keeps the declared formal's own
 * non-generic members, so the ids are the same). */
function memberKey(adapter: CheckerAdapter, type: CheckerType): string {
  const facts = adapter.typeFacts(type)
  for (const kind of ["undefined", "null", "void"] as const) if (facts.has(kind)) return kind
  return `#${adapter.typeId(type)}`
}

/** TypeScript's matching step for a union formal (`inferFromMatchingTypes`): the actual's members that are a non-parameter member
 * of the formal are removed. `"nothing"` when every member matched (nothing is left to infer from), `undefined` when none matched
 * (the actual is unified whole, as before), else the one checker type left: a single member, or the actual without its
 * `null`/`undefined` when those were all that matched. Any other remainder is a union the adapter cannot build: `"unresolvable"`,
 * and the call is refused. */
function reduceByMatchingMembers(adapter: CheckerAdapter, formalUnion: readonly CheckerType[], actual: CheckerType): "nothing" | "unresolvable" | CheckerType | undefined {
  const fixed = new Set<string>()
  for (const member of formalUnion) {
    if (member === undefined || isTypeParameter(adapter, member)) continue
    fixed.add(memberKey(adapter, member))
  }
  const parts = unionConstituents(adapter, actual) ?? [actual]
  const matched = parts.filter((part) => fixed.has(memberKey(adapter, part)))
  if (matched.length === 0) return undefined
  const left = parts.filter((part) => !matched.includes(part))
  const [only] = left
  if (only === undefined) return "nothing"
  if (left.length === 1) return only
  const nullish = (part: CheckerType): boolean => {
    const facts = adapter.typeFacts(part)
    return facts.has("undefined") || facts.has("null")
  }
  if (matched.every(nullish) && parts.filter(nullish).length === matched.length) {
    return certain(() => adapter.nonNullable(actual)) ?? "unresolvable"
  }
  return "unresolvable"
}

/** Union constituents of a checker type (the adapter's `unionParts`);
 * undefined when not a union. */
function unionConstituents(adapter: CheckerAdapter, type: CheckerType): readonly CheckerType[] | undefined {
  return adapter.typeFacts(type).has("union") ? certain(() => adapter.unionParts(type)) : undefined
}

/** The properties of a type by EXACT name: the checker reports a lone
 * surrogate as three U+FFFD, so `"\uD800"` and `"\uDC00"` would pair with each
 * other and infer a binding TypeScript never made. A name no declaration
 * spells leaves the type unpaired (`undefined`): the tuple is not inferred
 * and the call is refused, never guessed (T-P2-48). */
function propertiesOf(adapter: CheckerAdapter, type: CheckerType): readonly { name: string; type: CheckerType | undefined }[] | undefined {
  const symbols = certain(() => adapter.properties(type))
  const names = symbols.map((symbol) => exactPropertyName(adapter, undefined, symbol))
  if (names.some((name) => name === undefined)) return undefined
  return symbols.map((symbol, i) => ({ name: names[i]!, type: certain(() => adapter.typeOfSymbol(symbol)) })).filter((p) => p.name !== "")
}

/** A free string (a type id, a literal, a model id, an origin field) as one atom of an instance key: `%` and the key's
 * delimiters `#` `(` `)` `,` `;` are percent-encoded. The key is the part of the instance `DeclId` after its one `#`
 * (`v:<rel>#<generic>__<key>`, `isPathId` in @ts-lean/tsir), so it must hold no `#`; escaping `%` too keeps the
 * encoding injective, and escaping the delimiters keeps every term self-delimiting (T-P6-28). */
function keyAtom(text: string): string {
  return text.replace(/[%#(),;]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)
}

/** The fields of an origin, kind first, each a key atom. */
function originAtoms(origin: Extract<TsirType, { k: "opaque" }>["origin"]): string {
  switch (origin.k) {
    case "local":
      return [origin.k, origin.module, origin.name].map(keyAtom).join(";")
    case "package":
      return [origin.k, origin.pkg, origin.module, origin.export].map(keyAtom).join(";")
    case "lib":
      return [origin.k, origin.name].map(keyAtom).join(";")
  }
}

/** Canonical, deterministic and injective encoding of a mapped type argument, free of `#` (it ends up after the `#`
 * of the instance `DeclId`). Every field of the type is encoded; free strings go through {@link keyAtom}. A type that is written once
 * (T-P6-382) is the digest of all its fields. */
export function encodeTypeInstance(type: TsirType): string {
  const once = sharedTypeIdentity(type)
  if (once !== undefined) return `once(${once})`
  switch (type.k) {
    case "num":
    case "bigint":
    case "str":
    case "bool":
    case "undef":
    case "null":
    case "void":
      return type.k
    case "lit": {
      const value = typeof type.value === "string" ? JSON.stringify(type.value) : String(type.value)
      return `lit(${keyAtom(value)})`
    }
    case "ref":
      return `ref(${keyAtom(type.decl)})`
    case "array":
      return `${type.readonly ? "roarr" : "arr"}(${encodeTypeInstance(type.elem)})`
    case "tuple":
      return `${type.readonly ? "rotup" : "tup"}(${type.elems.map(encodeTypeInstance).join(",")})`
    case "option":
      return `opt(${encodeTypeInstance(type.some)},${type.none})`
    case "map":
      // A `Record<string, V>` is no `Map<string, V>`: `in`, `throw` and `JSON.stringify` tell them apart (T-P6-442).
      return `${type.plain === true ? "dict" : "map"}(${encodeTypeInstance(type.key)},${encodeTypeInstance(type.value)})`
    case "set":
      return `set(${encodeTypeInstance(type.elem)})`
    case "fn": {
      const throws = type.throws === null ? "" : `;${encodeTypeInstance(type.throws)}`
      return `fn${type.rest === true ? "r" : ""}(${type.params.map(encodeTypeInstance).join(",")}${throws});${encodeTypeInstance(type.result)}`
    }
    case "lib":
      return `lib(${keyAtom(type.model)}${type.args.length > 0 ? `;${type.args.map(encodeTypeInstance).join(",")}` : ""})`
    case "opaque":
      return `opaque(${originAtoms(type.origin)})`
  }
}

/** The longest key of an instantiation that is written out. The longest in the programs of the repository has 326 characters, apart from a fixture with 16 levels. */
const INSTANCE_KEY_MAX = 512

export interface InstanceKey {
  /** What the name of the instantiation ends with. */
  readonly key: string
  /** The key with nothing left out. Two instantiations with one `key` and another `whole` must not share the name: whoever names one refuses that. */
  readonly whole: string
}

/** The key of an instantiation: the encodings of its type arguments joined by `_`, which no encoding has outside parentheses. An argument that is an
 * instantiation itself has its whole name in there, so `Pair<Pair<…>, Pair<…>>` would double the name with each level: a key above
 * {@link INSTANCE_KEY_MAX} is `args(…)` with the SHA-256 digest of the whole key, all of it (T-P6-665). No encoding begins so, and no identifier has a `(`. */
export function instanceKey(args: readonly TsirType[]): InstanceKey {
  const whole = args.map(encodeTypeInstance).join("_")
  return { key: whole.length <= INSTANCE_KEY_MAX ? whole : `args(${createHash("sha256").update(whole).digest("hex")})`, whole }
}

/** The generics that a statement of a module declares. The id of an instance is made of the module and the name of its generic, so
 * one inside a namespace, a block or a function would share the id of the module's own generic of that name (T-P6-442). */
function collectGenerics(
  adapter: CheckerAdapter,
  sourceFiles: readonly SourceFile[],
  relOf: PlanMonomorphizationInputs["relOf"],
): Map<number, CollectedGeneric> {
  // Keyed by the id of the checker SYMBOL of the declaration (function name or
  // the const binding of an arrow): the TS7 checker hands regularized signature
  // declarations to call resolvers, so node identity against the source AST
  // does not match; the symbol does, by id and never by handle identity.
  const collected = new Map<number, CollectedGeneric>()
  const typeParamNames = (node: Node): readonly string[] => {
    const view = node as unknown as { typeParameters?: readonly { name: Node }[] }
    return (view.typeParameters ?? []).map((tp) => (tp.name as unknown as { text: string }).text)
  }
  for (const file of sourceFiles) {
    const rel = relOf(file)
    const collect = (node: Node, nameNode: Node | undefined): void => {
      const names = typeParamNames(node)
      const name = nameNode === undefined ? undefined : identifierText(nameNode)
      if (name === undefined || names.length === 0) return
      const symbol = certain(() => adapter.symbolAt(nameNode!))
      if (symbol !== undefined) collected.set(adapter.symbolId(symbol), { node, name, rel, typeParamNames: names })
    }
    ;(file as unknown as Node).forEachChild((statement) => {
      if (statement.kind === SyntaxKind.FunctionDeclaration) return collect(statement, (statement as unknown as { readonly name?: Node }).name)
      if (statement.kind !== SyntaxKind.VariableStatement) return
      for (const declaration of (statement as VariableStatement).declarationList.declarations) {
        const initializer = declaration.initializer as Node | undefined
        if (initializer?.kind === SyntaxKind.ArrowFunction || initializer?.kind === SyntaxKind.FunctionExpression) collect(initializer, declaration.name as Node)
      }
    })
  }
  return collected
}

/** Node-identity view of the collected generics, for enclosing-scope
 * tracking during the call walk (polymorphic-recursion detection). */
function genericByNodeOf(generics: Map<number, CollectedGeneric>): Map<Node, CollectedGeneric> {
  const byNode = new Map<Node, CollectedGeneric>()
  for (const generic of generics.values()) byNode.set(generic.node, generic)
  return byNode
}

/** The names a module binds as values at its top level: a function, a class, an enum, and every name a variable
 * declaration binds (through destructuring patterns too). An instance named like a function or a variable would share
 * its declaration id `v:<rel>#<name>` (T-P6-35); a class or an enum has a type id, but its name is still a value of the
 * module and a name of the module's Lean namespace, so it is reserved the same way. */
function moduleValueNames(file: SourceFile): Set<string> {
  const names = new Set<string>()
  const bind = (name: Node | undefined): void => {
    if (name === undefined) return
    if (name.kind === SyntaxKind.Identifier) {
      const text = identifierText(name)
      if (text !== undefined) names.add(text)
      return
    }
    // A binding pattern: each element binds its own `name` (an omitted element binds nothing).
    name.forEachChild((element) => bind((element as unknown as { name?: Node }).name))
  }
  ;(file as unknown as Node).forEachChild((statement) => {
    const kind = statement.kind
    if (kind === SyntaxKind.FunctionDeclaration || kind === SyntaxKind.ClassDeclaration || kind === SyntaxKind.EnumDeclaration) {
      bind((statement as unknown as { name?: Node }).name)
    } else if (kind === SyntaxKind.VariableStatement) {
      for (const declaration of (statement as VariableStatement).declarationList.declarations) bind(declaration.name as Node)
    }
  })
  return names
}

function identifierText(node: Node): string | undefined {
  return (node as unknown as { text?: string }).text
}

/** A declaration's value parameters: its syntactic `parameters` without the `this` parameter (`function f<T>(this: void, x: T)`;
 * `this` is a reserved word, so a parameter of that name is always this one). JS never passes it and the checker's signatures omit
 * it, so pairing the syntactic list with a call's arguments or with the resolved signature must skip it, as lowering drops it
 * (`lowerFunctionLikeBound`, T-P0-71). T-P0-73: kept, every inferred call of such a generic was refused TSL-E122 (one parameter
 * more than the resolved signature). */
function valueParameters(declaration: Node): readonly Node[] {
  return syntacticParameters(declaration).filter((parameter) => !isThisParameter(parameter))
}

function syntacticParameters(declaration: Node): readonly Node[] {
  return (declaration as unknown as { parameters: readonly Node[] }).parameters
}

function isThisParameter(parameter: Node): boolean {
  return identifierText((parameter as unknown as { name: Node }).name) === "this"
}

/** Panic-safe planning wrapper: a contained checker panic (`CheckerPanicError`) degrades to an
 * empty plan — generics keep their refusals instead of taking the run down
 * (the same contract as the type mapper's panic degradation). Any other error
 * is a defect of the planner and is thrown (T-CHK-48, C09.51). */
export function planMonomorphizationSafe(inputs: PlanMonomorphizationInputs): MonoPlan {
  try {
    return planMonomorphization(inputs)
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    return {
      instancesByDecl: new Map(),
      instanceByCall: new Map(),
      selfCalls: new Map(),
      genericDeclIds: new Set(),
      refusalsByDecl: new Map(),
      unresolvedByDecl: new Map(),
    }
  }
}

/** Plan the monomorphic instances for a whole project. */
export function planMonomorphization(inputs: PlanMonomorphizationInputs): MonoPlan {
  const { adapter, sourceFiles, cap, mapArg, relOf } = inputs
  const generics = collectGenerics(adapter, sourceFiles, relOf)
  const genericsByNode = genericByNodeOf(generics)

  const tupleKeys = new Map<Node, PlannedGeneric>()
  const instanceByCall = new Map<Node, CalledInstance>()
  const refusalsByDecl = new Map<Node, string>()
  const unresolvedByDecl = new Map<Node, string>()
  const ownCalls = new Map<Node, { readonly call: Node; readonly file: SourceFile }[]>()
  // T-P6-35: an instance `<generic>__<key>` takes the id `v:<rel>#<generic>__<key>`, which a declaration of the same
  // module may already carry. Such a call site gets no instance (it would resolve to that declaration) and the generic
  // is refused, naming the clash.
  const declaredByRel = new Map(sourceFiles.map((file) => [relOf(file), moduleValueNames(file)] as const))
  const clashByDecl = new Map<Node, string>()

  /** Plans the instance of a tuple; `undefined` where its name is one of the module. */
  const instanceFor = (generic: CollectedGeneric, tuple: ResolvedTuple): CalledInstance | undefined => {
    let perDecl = tupleKeys.get(generic.node)
    if (perDecl === undefined) {
      perDecl = { generic, tuples: new Map(), wholes: new Map(), places: new Map() }
      tupleKeys.set(generic.node, perDecl)
    }
    const name = `${generic.name}__${tuple.key}`
    if ((perDecl.wholes.get(tuple.key) ?? tuple.whole) !== tuple.whole && !refusalsByDecl.has(generic.node)) {
      refusalsByDecl.set(generic.node, `two different instantiations have the name ${name}`)
    }
    perDecl.wholes.set(tuple.key, tuple.whole)
    const places = perDecl.places.get(tuple.key) ?? new Map([...tuple.bindings.keys()].map((param): [string, Place] => [param, { types: new Set(), from: new Set() }]))
    perDecl.places.set(tuple.key, places)
    for (const [param, { encoded }] of tuple.bindings) places.get(param)!.types.add(encoded)
    if (declaredByRel.get(generic.rel)?.has(name) === true) {
      if (clashByDecl.has(generic.node) === false) clashByDecl.set(generic.node, name)
      return undefined
    }
    return { key: tuple.key, name, id: `v:${generic.rel}#${name}` as DeclId, bindings: tuple.bindings }
  }
  const mentions = new Mentions(adapter, sourceFiles, generics)

  for (const file of sourceFiles) {
    const walkCalls = (node: Node, within: CollectedGeneric | undefined): void => {
      if (node.kind === SyntaxKind.CallExpression) {
        try {
        const callee = (node as unknown as { expression: Node }).expression
        let calleeSymbol = certain(() => adapter.symbolAt(callee))
        if (calleeSymbol !== undefined && adapter.symbolFacts(calleeSymbol).has("alias")) {
          // Imported generic helpers resolve to the import alias symbol; the
          // declaration lives behind the alias (the adapter follows it).
          calleeSymbol = certain(() => adapter.canonicalSymbol(calleeSymbol!))
        }
        const generic = calleeSymbol === undefined ? undefined : generics.get(adapter.symbolId(calleeSymbol))
        if (generic !== undefined) {
          const tuple = resolveTuple(node, generic, adapter, mapArg, file)
          if (!("unresolved" in tuple)) {
            const instance = instanceFor(generic, tuple)
            tupleKeys.get(generic.node)!.tuples.set(tuple.key, tuple.bindings)
            if (instance !== undefined) instanceByCall.set(node, instance)
            mentions.planned(node)
          } else if (within === generic) {
            ownCalls.set(generic.node, [...(ownCalls.get(generic.node) ?? []), { call: node, file }])
          } else if (unresolvedByDecl.has(generic.node) === false) {
            unresolvedByDecl.set(generic.node, tuple.unresolved)
          }
        }
        } catch (error) {
          // A contained checker panic on this call: skip the call site — its
          // generic stays uninstantiated and refuses. Any other error is a
          // defect of the planner and is thrown (T-CHK-48, C09.51).
          if (!(error instanceof CheckerPanicError)) throw error
        }
      }
      // The type parameters of a generic are in force in the functions of its body too.
      const inside = within ?? genericsByNode.get(node)
      node.forEachChild((child) => {
        mentions.visit(child, node)
        walkCalls(child, inside)
      })
    }
    walkCalls(file, undefined)
  }

  const selfCalls = new Map<Node, SelfCall>()
  for (const [decl, calls] of ownCalls) {
    const planned = tupleKeys.get(decl)
    if (planned === undefined && !unresolvedByDecl.has(decl)) unresolvedByDecl.set(decl, "only its own body calls it")
    if (planned === undefined || refusalsByDecl.has(decl)) continue
    const why = planSelfCalls(planned, calls, inputs, instanceFor, selfCalls, mentions)
    if (why !== undefined && !refusalsByDecl.has(decl)) refusalsByDecl.set(decl, why)
  }

  const isWhole = mentions.wholePlans()
  const instancesByDecl = new Map<Node, readonly MonoInstance[]>()
  const genericDeclIds = new Set<DeclId>()
  for (const [decl, perDecl] of tupleKeys) {
    if (refusalsByDecl.has(decl)) continue
    const generic = perDecl.generic
    const clash = clashByDecl.get(decl)
    if (clash !== undefined) {
      refusalsByDecl.set(decl, `its instance ${clash} would take the id v:${generic.rel}#${clash}, the id of a declaration of this module of that name: rename that declaration`)
      continue
    }
    if (perDecl.tuples.size > cap) {
      refusalsByDecl.set(decl, `instance cap exceeded: ${perDecl.tuples.size} distinct type-argument tuples > ${cap}`)
      continue
    }
    handOn([...perDecl.places.values()].flatMap((places) => [...places.values()]))
    const whole = isWhole(generic)
    const instances: MonoInstance[] = [...perDecl.tuples.entries()].map(([key, bindings]) => ({
      key,
      name: `${generic.name}__${key}`,
      id: `v:${generic.rel}#${generic.name}__${key}` as DeclId,
      bindings,
      uses: new Map([...perDecl.places.get(key)!].map(([param, { types }]) => [param, whole ? [...types] : [...types, ANY_VALUE]] as const)),
    }))
    instances.sort((a, b) => a.name.localeCompare(b.name))
    instancesByDecl.set(decl, instances)
    genericDeclIds.add(`v:${generic.rel}#${generic.name}` as DeclId)
  }

  return { instancesByDecl, instanceByCall, selfCalls, genericDeclIds, refusalsByDecl, unresolvedByDecl }
}

/** An instance as a call names it. */
type CalledInstance = Omit<MonoInstance, "uses">

/** A type parameter of an instance: the types that calls give it, and the type parameters whose types they hand on to it as they are. */
interface Place {
  readonly types: Set<TsirType>
  readonly from: Set<Place>
}

/** Gives each place the types of all places that lead to it, in circles too. */
function handOn(places: readonly Place[]): void {
  for (let grows = true; grows; ) {
    grows = false
    for (const { types, from } of places) {
      const before = types.size
      for (const place of from) for (const type of place.types) types.add(type)
      if (types.size > before) grows = true
    }
  }
}

const SPECIFIERS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportSpecifier, SyntaxKind.ExportSpecifier, SyntaxKind.ImportClause, SyntaxKind.NamespaceImport, SyntaxKind.NamespaceExport, SyntaxKind.ImportEqualsDeclaration])

/** Names that every file can have for an object with its exports. */
const MODULE_OBJECTS = ["module", "exports"]
/** What gives such an object for the name of a file: `require`, and each name that ends so, for Node makes others like it. */
const LOADER = /require$/i

/** Each place of the program that names a generic. The plan of a generic is whole when each of them is a call that it resolved: a generic that is used as a
 * value, or called where nobody knows the type arguments, can get any value there (T-P6-327). A caller outside the project is none of an instance: the
 * instances are those of the calls in it. */
class Mentions {
  readonly #adapter: CheckerAdapter
  readonly #generics: ReadonlyMap<number, CollectedGeneric>
  /** The names that a generic can have in some module. */
  readonly #names: Set<string>
  /** The names of the objects that have the exports of a module. */
  readonly #spaces = new Set(MODULE_OBJECTS)
  /** The program loads a file by its name, `import("./g.ts")`: the object can go anywhere, and nobody follows it. */
  #loads = false
  readonly #found: { readonly node: Node; readonly parent: Node }[] = []
  readonly #planned = new Set<Node>()

  constructor(adapter: CheckerAdapter, sourceFiles: readonly SourceFile[], generics: ReadonlyMap<number, CollectedGeneric>) {
    this.#adapter = adapter
    this.#generics = generics
    this.#names = new Set([...generics.values()].map(({ name }) => name))
    if (generics.size === 0) return
    const read = (node: Node): void => {
      const { name, propertyName } = node as unknown as { readonly name?: Node; readonly propertyName?: Node }
      const text = name === undefined ? undefined : identifierText(name)
      if (text !== undefined && (node.kind === SyntaxKind.NamespaceImport || node.kind === SyntaxKind.NamespaceExport || node.kind === SyntaxKind.ImportEqualsDeclaration)) this.#spaces.add(text)
      else if (text !== undefined && (node.kind === SyntaxKind.ImportClause || propertyName !== undefined)) this.#names.add(text)
      node.forEachChild(read)
    }
    for (const file of sourceFiles) {
      file.forEachChild((statement) => {
        if (statement.kind === SyntaxKind.ImportDeclaration || statement.kind === SyntaxKind.ExportDeclaration || statement.kind === SyntaxKind.ImportEqualsDeclaration) read(statement)
      })
    }
  }

  visit(node: Node, parent: Node): void {
    if (node.kind === SyntaxKind.ImportKeyword && parent.kind === SyntaxKind.CallExpression) this.#loads = true
    if (node.kind !== SyntaxKind.Identifier && !(isText(node) && parent.kind === SyntaxKind.ElementAccessExpression)) return
    const text = identifierText(node)!
    if (LOADER.test(text)) this.#loads = true
    if ((!this.#names.has(text) && !this.#spaces.has(text)) || SPECIFIERS.has(parent.kind)) return
    const declares = (parent.kind === SyntaxKind.FunctionDeclaration || parent.kind === SyntaxKind.VariableDeclaration) && (parent as unknown as { readonly name?: Node }).name === node
    if (!declares) this.#found.push({ node, parent })
  }

  /** The plan has an instance for `call`, in each instance that it stands in. */
  planned(call: Node): void {
    const callee = (call as unknown as { readonly expression: Node }).expression
    this.#planned.add(callee.kind === SyntaxKind.PropertyAccessExpression ? (callee as unknown as { readonly name: Node }).name : callee)
  }

  /** Whether the plan of a generic is whole. To be asked when every call is planned. */
  wholePlans(): (generic: CollectedGeneric) => boolean {
    if (this.#loads) return () => false
    const open = new Set<CollectedGeneric>()
    for (const { node, parent } of this.#found) {
      if (this.#planned.has(node)) continue
      try {
        const generic = this.#namedBy(node, parent)
        if (generic === "unknown") return () => false
        if (generic !== undefined) open.add(generic)
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        return () => false
      }
    }
    // Each function of a script is a member of the global object, which has many names and can go anywhere.
    return (generic) => !open.has(generic) && (generic.node.getSourceFile() as SourceFile).externalModuleIndicator !== undefined
  }

  #namedBy(node: Node, parent: Node): CollectedGeneric | "unknown" | undefined {
    const adapter = this.#adapter
    const access = parent as unknown as { readonly expression: Node; readonly argumentExpression: Node }
    // A member of an object of exports is a mention of its own.
    const isRead = parent.kind === SyntaxKind.QualifiedName
      || ((parent.kind === SyntaxKind.PropertyAccessExpression || (parent.kind === SyntaxKind.ElementAccessExpression && isText(access.argumentExpression))) && access.expression === node)
    const text = identifierText(node)!
    if (this.#spaces.has(text)) {
      if (!isRead) return "unknown"
      if (!this.#names.has(text)) return undefined
    }
    const named = certain(() => (parent.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(parent) : adapter.symbolAt(node)))
    if (named === undefined) return "unknown"
    const symbol = adapter.symbolFacts(named).has("alias") ? certain(() => adapter.canonicalSymbol(named)) : named
    if (symbol === undefined) return "unknown"
    // Such an object under another name: `import { ns as other }`.
    if (!isRead && adapter.symbolFacts(symbol).has("valueModule")) return "unknown"
    return this.#generics.get(adapter.symbolId(symbol))
  }
}

const isText = (node: Node): boolean => node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral

/** The instances planned for one generic, by their key. */
interface PlannedGeneric {
  readonly generic: CollectedGeneric
  readonly tuples: Map<string, ReadonlyMap<string, MonoBinding>>
  readonly wholes: Map<string, string>
  readonly places: Map<string, ReadonlyMap<string, Place>>
}

/** Resolves the calls of a generic in its own body, in each of its instances, until no call leads to a new one (T-P6-327): `size(xs.slice(1))`
 * in `size<T>` is a call of the same instance, and `swap(b, a)` in `swap<A, B>` one of the instance with the two arguments exchanged. Returns why the
 * generic is refused, when the instances do not end below the cap. A call that resolves in no way there has no entry, and is refused where it
 * is lowered. */
function planSelfCalls(
  planned: PlannedGeneric,
  calls: readonly { readonly call: Node; readonly file: SourceFile }[],
  { adapter, cap, mapArg }: PlanMonomorphizationInputs,
  instanceFor: (generic: CollectedGeneric, tuple: ResolvedTuple) => CalledInstance | undefined,
  selfCalls: Map<Node, SelfCall>,
  mentions: Mentions,
): string | undefined {
  const { generic, tuples } = planned
  const parameters = typeParametersOf(generic.node).map((parameter) => certain(() => adapter.symbolAt((parameter as unknown as { name: Node }).name)))
  if (!parameters.every((parameter) => parameter !== undefined)) return undefined
  const ids = parameters.map((parameter) => adapter.symbolId(parameter))
  const found = calls.map(({ call, file }) => {
    const within = new Map<string, CalledInstance | undefined>()
    selfCalls.set(call, { parameters: ids, within })
    return { call, file, within, conditional: hasConditional(adapter, call) }
  })
  // The calls from outside alone are more than the cap: that is said of them.
  if (tuples.size > cap) return undefined
  // Calls in an instance whose type arguments have no key here: nobody can say whether another instance has the same.
  const unplaced = new Set<Map<string, CalledInstance | undefined>>()
  // A map visits what is added to it on the way.
  for (const [key, bindings] of tuples) {
    const under = new Map(generic.typeParamNames.map((name, i) => [ids[i]!, bindings.get(name)!] as const))
    const types = new Map([...under].map(([id, { encoded }]) => [id, encoded] as const))
    const mapHere: PlanMonomorphizationInputs["mapArg"] = (file, type, at, own) => mapArg(file, type, at, own ?? types)
    for (const { call, file, within, conditional } of found) {
      // The call stands in the module of the generic.
      const bound = generic.typeParamNames.map((name) => boundIn(file, bindings.get(name)!, mapArg))
      if (!bound.every((type) => type !== null)) {
        unplaced.add(within)
        continue
      }
      const here = instanceKey(bound).whole
      let tuple: ResolvedTuple | UnresolvedTuple
      try {
        tuple = resolveTuple(call, generic, adapter, mapHere, file)
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        within.set(here, undefined)
        continue
      }
      if ("unresolved" in tuple) {
        within.set(here, undefined)
        continue
      }
      const handedOn = generic.typeParamNames.map((name) => parameterOf(adapter, tuple.bindings.get(name)!, ids))
      // The checker resolves a conditional type of the signature for each call from outside, and not for the arguments of this one.
      if (conditional && handedOn.some((parameter, i) => parameter !== i)) {
        within.set(here, undefined)
        continue
      }
      const passed = new Map(generic.typeParamNames.map((name) => [name, boundWithin(tuple.bindings.get(name)!, under)] as const))
      const instance = instanceFor(generic, { ...tuple, bindings: passed })
      if (!tuples.has(tuple.key)) tuples.set(tuple.key, passed)
      if (tuples.size > cap) return `polymorphic recursion: its calls of itself lead to more than ${cap} different tuples of type arguments, the last by the call at line ${file.getLineAndCharacterOfPosition(call.getStart(file)).line + 1}`
      if (!within.has(here)) within.set(here, instance)
      const called = within.get(here)
      if (called !== undefined && called.id !== instance?.id && (conditional || instance === undefined)) within.set(here, undefined)
      if (called === undefined) continue
      // An instance of the same type arguments in this module can be the one that is called.
      for (const target of new Set([tuple.key, called.key])) {
        for (const [i, name] of generic.typeParamNames.entries()) {
          const place = planned.places.get(target)!.get(name)!
          const parameter = handedOn[i]
          if (parameter === undefined) place.types.add(ANY_VALUE)
          else place.from.add(planned.places.get(key)!.get(generic.typeParamNames[parameter]!)!)
        }
      }
    }
  }
  for (const within of unplaced) within.clear()
  // A call that has no instance in one of them is one that nobody knows the values of.
  for (const { call, within } of found) if (within.size > 0 && [...within.values()].every((called) => called !== undefined)) mentions.planned(call)
  return undefined
}

/** A binding made in the body of an instance, whose type parameters are bound to `outer`: its type names them, and that of a default names those of the
 * call, whose bindings name them. */
function boundWithin(binding: MonoBinding, outer: ReadonlyMap<number, MonoBinding>): MonoBinding {
  return { ...binding, under: binding.under === undefined ? outer : new Map([...binding.under].map(([parameter, own]) => [parameter, boundWithin(own, outer)])) }
}

/** The type of a binding in the module `file`, as the lowering binds it there. */
function boundIn(file: SourceFile, { checkerType, at, under }: MonoBinding, mapArg: PlanMonomorphizationInputs["mapArg"]): TsirType | null {
  if (under === undefined) return mapArg(file, checkerType, at)
  const types = new Map<number, TsirType>()
  for (const [parameter, binding] of under) {
    const type = boundIn(file, binding, mapArg)
    if (type === null) return null
    types.set(parameter, type)
  }
  return mapArg(file, checkerType, at, types)
}

/** Which of the type parameters `ids` a binding is, handed on as it is: `undefined` for any other type. */
function parameterOf(adapter: CheckerAdapter, { checkerType, under }: MonoBinding, ids: readonly number[]): number | undefined {
  if (under !== undefined || !isTypeParameter(adapter, checkerType)) return undefined
  const symbol = certain(() => adapter.typeSymbol(checkerType))
  const at = symbol === undefined ? -1 : ids.indexOf(adapter.symbolId(symbol))
  return at < 0 ? undefined : at
}

/** Whether a parameter or the result of the generic that `call` calls has a conditional type. */
function hasConditional(adapter: CheckerAdapter, call: Node): boolean {
  const resolved = certain(() => adapter.resolvedSignature(call))
  const declared = resolved === undefined ? undefined : certain(() => adapter.declaredSignature(resolved))
  if (declared === undefined) return true
  // Each part is asked for inside `certain`: the shape reads a part only when it is asked for, so a lost list of parameters would read as none.
  const parameters = certain(() => adapter.signatureShape(declared).parameters)
  const returnType = certain(() => adapter.signatureShape(declared).returnType)
  return [returnType, ...parameters.map((_, i) => certain(() => adapter.parameterType(declared, i)))].some((type) => type === undefined || adapter.typeFacts(type).has("conditional"))
}

interface ResolvedTuple extends InstanceKey {
  readonly bindings: ReadonlyMap<string, MonoBinding>
}

/** A call site that resolves no tuple, and why when the reason is worth naming. */
interface UnresolvedTuple {
  readonly unresolved: string
}
const NO_TUPLE: UnresolvedTuple = { unresolved: "a type argument is not inferable or does not map to a verified type" }
const NO_INSTANTIATION: UnresolvedTuple = { unresolved: "the checker resolved no instantiation of this generic's signature for the call" }

function resolveTuple(
  call: Node,
  generic: CollectedGeneric,
  adapter: CheckerAdapter,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
): ResolvedTuple | UnresolvedTuple {
  const candidates: Candidates = new Map()
  const explicit = (call as unknown as { typeArguments?: readonly Node[] }).typeArguments
  if (explicit !== undefined && explicit.length > 0) {
    // TypeScript accepts a prefix of the type arguments when every parameter after it has a default (`f<number>()` for
    // `<T, U = string>`) and then infers nothing: the rest take their defaults. More arguments than parameters is never valid.
    if (explicit.length > generic.typeParamNames.length) return NO_TUPLE
    for (let i = 0; i < explicit.length; i += 1) {
      const argNode = explicit[i]
      if (argNode === undefined) return NO_TUPLE
      const argType = certain(() => adapter.typeAt(argNode))
      if (argType === undefined) return NO_TUPLE
      const mapped = mapArg(file, argType, argNode)
      const paramName = generic.typeParamNames[i]
      if (mapped === null || paramName === undefined) return NO_TUPLE
      candidates.set(paramName, [{ encoded: mapped, checkerType: argType, at: argNode }])
    }
  } else {
    const parameters = valueParameters(generic.node)
    const argumentsView = call as unknown as { arguments: readonly Node[] }
    const pairCount = Math.min(parameters.length, argumentsView.arguments.length)
    const instantiated = instantiatedParameterTypes(call, generic, parameters.length, adapter)
    if (instantiated === undefined) return NO_INSTANTIATION
    for (let i = 0; i < pairCount; i += 1) {
      const formalNode = parameters[i]
      const actualNode = argumentsView.arguments[i]
      if (formalNode === undefined || actualNode === undefined) return NO_TUPLE
      const formal = certain(() => adapter.typeAt(formalNode))
      // The parameter's type in the signature the checker resolved for this call is TypeScript's own inference substituted
      // (T-CHK-43): unified against the declared formal it binds what TypeScript inferred, the literal widening (`lw("x")` is
      // `string`, `idt("x")` with T the return type stays `"x"`), a constraint's fallback and every union member included. The
      // argument node stays the anchor of the binding.
      const actual = instantiated[i]
      if (formal === undefined || actual === undefined) return NO_TUPLE
      // A call whose argument cannot be matched is not rescued by a default: the inference failed, and the call is refused.
      const bound = new Unification(adapter, (type) => mapArg(file, type, actualNode), actualNode).unifyAgainst(formal, actual)
      if (bound === undefined) return NO_TUPLE
      for (const [name, binding] of bound) candidates.set(name, [...(candidates.get(name) ?? []), binding])
    }
  }
  const merged = mergeCandidates(candidates)
  if (merged === null) return NO_TUPLE
  const bindings = new Map(merged)
  const inferred = explicit === undefined || explicit.length === 0
  // A default fills only a parameter no explicit argument and no call argument bound (a candidate always wins), in declaration
  // order, against the bindings already made: `U = T` is `T`'s binding, never the unsubstituted `T`.
  const declared = typeParametersOf(generic.node)
  const symbolIds = new Map<string, number>()
  for (const typeParameter of declared) {
    const nameNode = (typeParameter as unknown as { name: Node }).name
    const symbol = certain(() => adapter.symbolAt(nameNode))
    const name = identifierText(nameNode)
    if (symbol !== undefined && name !== undefined) symbolIds.set(name, adapter.symbolId(symbol))
  }
  // On the inference path only: which parameters have an inference site at this call (TypeScript infers from every argument), so
  // that a default is never used where TypeScript would have inferred something and the unifier merely found nothing to bind.
  const defaulted = new Set<string>()
  for (const name of generic.typeParamNames) if (!bindings.has(name)) defaulted.add(name)
  const inferredFrom = inferred && defaulted.size > 0 ? suppliedMentions(call, generic.node, defaulted, symbolIds, adapter) : new Set<string>()
  for (const [index, name] of generic.typeParamNames.entries()) {
    if (bindings.has(name)) continue
    if (inferredFrom.has(name)) {
      return { unresolved: `type parameter ${name} occurs in the type of a parameter that receives an argument here, but no candidate was bound from it, so its default is not used (TypeScript would infer it from that argument)` }
    }
    // Only the parameters declared BEFORE this one are in force (TypeScript rejects a default naming a later one).
    const earlier = new Map([...bindings].filter(([other]) => generic.typeParamNames.indexOf(other) < index))
    const outcome = defaultOfType(declared, name, earlier, symbolIds, adapter, mapArg, file, call)
    if ("unresolved" in outcome) return outcome
    bindings.set(name, outcome)
  }
  const args = generic.typeParamNames.map((name) => bindings.get(name)?.encoded)
  if (!args.every((arg) => arg !== undefined)) return NO_TUPLE
  // TypeScript also infers a parameter from the CONTEXTUAL type of the call (`const xs: string[] = f()` binds `f<T = number>(): T[]`
  // to string): when a default was used, the return type the instance would have must be the one the checker gave this call.
  if (inferred && [...defaulted].some((name) => !merged.has(name)) && !returnTypeAgrees(call, generic.node, bindings, symbolIds, adapter, mapArg, file)) {
    return { unresolved: `the type of this call under the defaults of ${[...defaulted].join(", ")} is not the type TypeScript gave it (TypeScript inferred the parameter from the call's context)` }
  }
  return { ...instanceKey(args), bindings }
}

/** The parameter types of the signature the checker resolved for the call, when it is an instantiation of this generic's own
 * signature (as many type parameters and parameters as the declaration); `undefined` otherwise, and the call is refused (never
 * inferred from the argument types instead). A rest parameter is the type of its symbol (the array), never the element type at that
 * position. A lost read here only refuses: every miss is `undefined` or a count that does not match. */
function instantiatedParameterTypes(call: Node, generic: CollectedGeneric, parameterCount: number, adapter: CheckerAdapter): readonly (CheckerType | undefined)[] | undefined {
  const resolved = certain(() => adapter.resolvedSignature(call))
  if (resolved === undefined) return undefined
  const declared = certain(() => adapter.declaredSignature(resolved))
  if (declared === undefined || declared === resolved) return undefined
  if (certain(() => adapter.signatureShape(declared).typeParameters).length !== generic.typeParamNames.length) return undefined
  const parameters = certain(() => adapter.signatureShape(resolved).parameters)
  if (parameters.length !== parameterCount) return undefined
  return parameters.map((symbol) => certain(() => adapter.typeOfSymbol(symbol)))
}

/** The defaulted parameters that occur in the type of a parameter that receives an argument at this call: TypeScript infers those from
 * the argument, so the unifier finding no candidate there is an inference gap, never a licence to use the default. A type query
 * (`typeof x`) may reach any parameter through another one, so it counts for all of them; a spread argument reaches every parameter. */
function suppliedMentions(call: Node, declaration: Node, defaulted: ReadonlySet<string>, symbolIds: ReadonlyMap<string, number>, adapter: CheckerAdapter): Set<string> {
  const parameters = syntacticParameters(declaration)
  const args = (call as unknown as { arguments: readonly Node[] }).arguments
  const spread = args.some((argument) => argument.kind === SyntaxKind.SpreadElement)
  // The arguments go to the value parameters (T-P0-73: not to `this`); the `this` parameter always receives the call's `this`
  // value (`undefined` at a plain call), and TypeScript infers from it too (`f<T = string>(this: T, x)` called `f(1)` has T = void).
  const supplied = spread ? parameters : [...parameters.filter(isThisParameter), ...valueParameters(declaration).slice(0, args.length)]
  const found = new Set<string>()
  let opaque = false
  const visit = (node: Node): void => {
    if (node.kind === SyntaxKind.TypeQuery) opaque = true
    if (node.kind === SyntaxKind.Identifier) {
      const text = identifierText(node)
      if (text !== undefined && defaulted.has(text) && !found.has(text)) {
        const symbol = certain(() => adapter.symbolAt(node))
        if (symbol !== undefined && adapter.symbolId(symbol) === symbolIds.get(text)) found.add(text)
      }
    }
    node.forEachChild(visit)
  }
  for (const parameter of supplied) visit((parameter as unknown as { type?: Node }).type ?? parameter)
  return opaque ? new Set(defaulted) : found
}

/** Literal types widened (`1` is a number): the checker widens an inferred literal where the unifier keeps it. */
function widened(value: unknown, made: Map<object, unknown> = new Map()): unknown {
  if (value === null || typeof value !== "object") return value
  const known = made.get(value)
  if (known !== undefined) return known
  const record = value as Record<string, unknown>
  const own = Array.isArray(value)
    ? value.map((item) => widened(item, made))
    : record.k === "lit"
      ? { k: typeof record.value === "string" ? "str" : typeof record.value === "number" ? "num" : "bool" }
      : Object.fromEntries(Object.entries(record).map(([key, field]) => [key, widened(field, made)]))
  made.set(value, own)
  return own
}

/** Whether the declared return type under the bindings is the type the checker gave the call (literals widened). */
function returnTypeAgrees(
  call: Node,
  declaration: Node,
  bindings: ReadonlyMap<string, MonoBinding>,
  symbolIds: ReadonlyMap<string, number>,
  adapter: CheckerAdapter,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
): boolean {
  const callType = certain(() => adapter.typeAt(call))
  const functionType = certain(() => adapter.typeAt(declaration))
  if (callType === undefined || functionType === undefined) return false
  const signatures = certain(() => adapter.callSignatures(functionType))
  const signature = signatures.length === 1 ? signatures[0] : undefined
  const declared = signature === undefined ? undefined : certain(() => adapter.signatureShape(signature).returnType)
  if (declared === undefined) return false
  const under = new Map<number, TsirType>()
  for (const [name, binding] of bindings) {
    const id = symbolIds.get(name)
    if (id !== undefined) under.set(id, binding.encoded)
  }
  const theirs = mapArg(file, callType, call)
  const ours = mapArg(file, declared, call, under)
  return theirs !== null && ours !== null && canonicalJson(widened(theirs)) === canonicalJson(widened(ours))
}

function typeParametersOf(declaration: Node): readonly Node[] {
  return (declaration as unknown as { typeParameters?: readonly Node[] }).typeParameters ?? []
}

/** The binding a type parameter's default gives it, or the reason it has none. The default is mapped with the bindings made so far
 * in force, so a default that names an earlier parameter is that parameter's binding substituted; one that names a later
 * parameter, or a type that does not map, has no binding (the parameter is named in the refusal). */
function defaultOfType(
  declared: readonly Node[],
  paramName: string,
  made: ReadonlyMap<string, MonoBinding>,
  symbolIds: ReadonlyMap<string, number>,
  adapter: CheckerAdapter,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
  at: Node,
): MonoBinding | UnresolvedTuple {
  const typeParameter = declared.find((candidate) => identifierText((candidate as unknown as { name: Node }).name) === paramName)
  const defaultNode = typeParameter === undefined ? undefined : certain(() => adapter.typeParameterDefault(typeParameter))
  if (defaultNode === undefined) return { unresolved: `type parameter ${paramName} has no inference candidate and no default` }
  const defaultType = certain(() => adapter.typeAt(defaultNode))
  if (defaultType === undefined) return { unresolved: `the default of type parameter ${paramName} has no checker type` }
  const under = new Map<number, MonoBinding>()
  const underTypes = new Map<number, TsirType>()
  for (const [name, binding] of made) {
    const id = symbolIds.get(name)
    if (id === undefined) continue
    under.set(id, binding)
    underTypes.set(id, binding.encoded)
  }
  const mapped = mapArg(file, defaultType, at, underTypes)
  if (mapped === null) return { unresolved: `the default of type parameter ${paramName} does not map to a verified type (or names a type parameter declared after it)` }
  return { encoded: mapped, checkerType: defaultType, at, ...(under.size === 0 ? {} : { under }) }
}

/** Diagnostic code used for monomorphization refusals (registered). */
export const MONO_REFUSAL_CODE: DiagnosticCode = "TSL-E122"
