import type { TsirType, DeclId } from "@ts-lean/tsir"
import type { DiagnosticCode } from "./diagnostics.ts"
import { checkerAdapter, rawChecker } from "./tsapi.ts"
import type { Checker, CheckerAdapter, Node, SourceFile } from "./tsapi.ts"
import type { CheckerType } from "./types.ts"
import { exactPropertyName } from "./types.ts"
import { SymbolFlags, SyntaxKind, TypeFlags } from "./tsapi.ts"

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
 * - A self-call whose tuple still contains type parameters is polymorphic
 *   recursion — unbounded by construction — and refuses the declaration.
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
}

export interface MonoPlan {
  /** Declaration node → instances, sorted by instance name. */
  readonly instancesByDecl: ReadonlyMap<Node, readonly MonoInstance[]>
  /** Call node → the instance this call resolves to. */
  readonly instanceByCall: ReadonlyMap<Node, MonoInstance>
  /** Ids (`v:<file>#<name>`) of generic declarations that have instances:
   * their base declaration no longer resolves, every reference goes through
   * an instance. By identity, never by name: another module may declare a
   * plain function of the same name. */
  readonly genericDeclIds: ReadonlySet<DeclId>
  /** Declaration node → refusal reason (cap exceeded, polymorphic
   * recursion). Such declarations refuse with TSL-E122 and emit no
   * instances. */
  readonly refusalsByDecl: ReadonlyMap<Node, string>
}

export interface PlanMonomorphizationInputs {
  readonly adapter: CheckerAdapter
  readonly sourceFiles: readonly SourceFile[]
  readonly cap: number
  /** Map a checker type to its TsirType (returns null when unresolvable —
   * type parameters at the call site, `any`/`unknown`, refused forms). */
  readonly mapArg: (file: SourceFile, type: CheckerType, at: Node) => TsirType | null
  /** Deterministic module-relative path of a source file. */
  readonly relOf: (file: SourceFile) => string
}

interface CollectedGeneric {
  readonly node: Node
  readonly name: string
  readonly rel: string
  readonly typeParamNames: readonly string[]
}

function typeParameterName(type: CheckerType): string | undefined {
  const symbol = (type as unknown as { getSymbol?: () => { name?: string } | undefined }).getSymbol?.()
  return symbol?.name
}

function typeArgumentsOf(checker: Checker, type: CheckerType): readonly CheckerType[] {
  // Type-argument access lives on the checker and is reference-only: the
  // object flag gates the call, and a native panic degrades to no arguments
  // (mirrors the type mapper's own accessor).
  if ((type.flags & TypeFlags.Object) === 0) return []
  const withArgs = checker as unknown as {
    readonly getTypeArguments?: (t: CheckerType) => readonly CheckerType[] | undefined
  }
  try {
    return withArgs.getTypeArguments?.(type) ?? []
  } catch {
    return []
  }
}

function isTypeParameter(type: CheckerType): boolean {
  return ((type.flags & TypeFlags.TypeParameter) !== 0) || ((type.flags & TypeFlags.Substitution) !== 0)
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
      if (!distinct.some((d) => JSON.stringify(d.encoded) === JSON.stringify(record.encoded))) distinct.push(record)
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
    if (widened.every((w) => JSON.stringify(w) === JSON.stringify(first))) {
      // Literal candidates widen to their primitive: the widest recorded
      // binding is the one to keep for lowering.
      const widest = [...distinct].sort((a, b) => Number(a.encoded.k === "lit") - Number(b.encoded.k === "lit"))[0]
      if (widest === undefined) return null
      bindings.set(name, widest)
      continue
    }
    return null
  }
  return bindings
}

/** First-order structural unification: walk the formal type; wherever a
 * type parameter appears, add the mapped actual type at the same structural
 * position to that parameter's candidates. Returns false when a parameter
 * cannot be bound. */
const UNIFY_MAX_DEPTH = 16

function unifyAgainst(
  checker: Checker,
  formal: CheckerType,
  actual: CheckerType,
  candidates: Candidates,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
  at: Node,
  depth = 0,
  seen = new Set<CheckerType>(),
): boolean {
  // Depth + cycle guards: Effect-heavy formals carry structurally recursive
  // types, and an unbounded structural walk spun for minutes on Qadi.ts
  // (T-P1-14 class 2). Beyond the bound the tuple is honestly unresolvable.
  if (depth > UNIFY_MAX_DEPTH) return false
  if (seen.has(formal)) return true
  seen.add(formal)
  if (isTypeParameter(formal)) {
    const name = typeParameterName(formal)
    if (name === undefined) return false
    const mapped = mapArg(file, actual, at)
    if (mapped === null) return false
    const list = candidates.get(name) ?? []
    list.push({ encoded: mapped, checkerType: actual, at })
    candidates.set(name, list)
    return true
  }
  const formalArgs = typeArgumentsOf(checker, formal)
  const actualArgs = typeArgumentsOf(checker, actual)
  if (formalArgs.length > 0 && formalArgs.length === actualArgs.length) {
    return formalArgs.every((f, i) => {
      const actualArg = actualArgs[i]
      if (actualArg === undefined) return false
      return unifyAgainst(checker, f, actualArg, candidates, mapArg, file, at, depth + 1, seen)
    })
  }
  const formalUnion = unionConstituents(formal)
  if (formalUnion !== undefined) {
    // Prefer constituents that actually BIND a parameter: `T | undefined`
    // against a string argument must bind T := str, not succeed vacuously
    // on the undefined leaf.
    let leafSuccess: Candidates | undefined
    for (const constituent of formalUnion) {
      if (constituent === undefined) continue
      const attempt: Candidates = new Map()
      for (const [name, list] of candidates) attempt.set(name, [...list])
      if (!unifyAgainst(checker, constituent, actual, attempt, mapArg, file, at)) continue
      const bindsNew = [...attempt].some(([name, list]) => {
        const previous = candidates.get(name) ?? []
        return list.length > previous.length
      })
      if (bindsNew) {
        for (const [name, list] of attempt) candidates.set(name, list)
        return true
      }
      leafSuccess ??= attempt
    }
    if (leafSuccess !== undefined) {
      for (const [name, list] of leafSuccess) candidates.set(name, list)
      return true
    }
    return false
  }
  const actualUnion = unionConstituents(actual)
  if (actualUnion !== undefined) {
    const snapshot: Candidates = new Map()
    for (const [name, list] of candidates) snapshot.set(name, [...list])
    for (const constituent of actualUnion) {
      const ok = constituent !== undefined && unifyAgainst(checker, formal, constituent, candidates, mapArg, file, at, depth + 1, seen)
      if (!ok) {
        candidates.clear()
        for (const [name, list] of snapshot) candidates.set(name, list)
        return false
      }
    }
    return true
  }
  const formalProperties = propertiesOf(checker, formal)
  const actualProperties = propertiesOf(checker, actual)
  if (formalProperties === undefined || actualProperties === undefined) return false
  if (formalProperties.length > 0 && actualProperties.length > 0) {
    let matched = false
    for (const formalProperty of formalProperties) {
      const actualProperty = actualProperties.find((p) => p.name === formalProperty.name)
      if (actualProperty === undefined) continue
      const formalType = formalProperty.type
      const actualType = actualProperty.type
      if (formalType === undefined || actualType === undefined) continue
      matched = true
      if (!unifyAgainst(checker, formalType, actualType, candidates, mapArg, file, at, depth + 1, seen)) return false
    }
    if (matched) return true
  }
  // Structural leaf: primitives, literals, string/number-coercible — no
  // parameter to bind here.
  return true
}

/** Union constituents of a checker type (mirrors the type mapper's native
 * `isUnionType`/`getTypes` accessors); undefined when not a union. */
function unionConstituents(type: CheckerType): readonly (CheckerType | undefined)[] | undefined {
  try {
    const view = type as unknown as { isUnionType?: () => boolean; getTypes?: () => readonly CheckerType[] }
    if (view.isUnionType?.() === true) return view.getTypes?.()
  } catch {
    // fall through
  }
  return undefined
}

/** The properties of a type by EXACT name: the checker reports a lone
 * surrogate as three U+FFFD, so `"\uD800"` and `"\uDC00"` would pair with each
 * other and infer a binding TypeScript never made. A name no declaration
 * spells leaves the type unpaired (`undefined`): the tuple is not inferred
 * and the call is refused, never guessed (T-P2-48). */
function propertiesOf(checker: Checker, type: CheckerType): readonly { name: string; type: CheckerType | undefined }[] | undefined {
  try {
    const symbols = checker.getPropertiesOfType(type)
    const names = symbols.map((symbol) => exactPropertyName(checkerAdapter(checker), undefined, symbol))
    if (names.some((name) => name === undefined)) return undefined
    return symbols.map((symbol, i) => {
      const name = names[i]!
      let propertyType: CheckerType | undefined
      try {
        propertyType = checker.getTypeOfSymbol(symbol)
      } catch {
        propertyType = undefined
      }
      return { name, type: propertyType }
    }).filter((p) => p.name !== "")
  } catch {
    return []
  }
}

/** Canonical, deterministic encoding of a mapped type argument. */
export function encodeTypeInstance(type: TsirType): string {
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
      return `lit(${value})`
    }
    case "ref":
      return `ref(${type.decl})`
    case "array":
      return `${type.readonly ? "roarr" : "arr"}(${encodeTypeInstance(type.elem)})`
    case "tuple":
      return `${type.readonly ? "rotup" : "tup"}(${type.elems.map(encodeTypeInstance).join(",")})`
    case "option":
      return `opt(${encodeTypeInstance(type.some)},${type.none})`
    case "map":
      return `map(${encodeTypeInstance(type.key)},${encodeTypeInstance(type.value)})`
    case "set":
      return `set(${encodeTypeInstance(type.elem)})`
    case "fn":
      return `fn(${type.params.map(encodeTypeInstance).join(",")});${encodeTypeInstance(type.result)}`
    case "lib":
      return `lib(${type.model}${type.args.length > 0 ? `;${type.args.map(encodeTypeInstance).join(",")}` : ""})`
    case "opaque":
      return `opaque(${type.origin.k})`
  }
}

function collectGenerics(
  checker: Checker,
  sourceFiles: readonly SourceFile[],
  relOf: PlanMonomorphizationInputs["relOf"],
): Map<unknown, CollectedGeneric> {
  // Keyed by the checker SYMBOL of the declaration (function name or the
  // const binding of an arrow): the TS7 checker hands regularized signature
  // declarations to call resolvers, so node identity against the source AST
  // does not match; symbol identity does.
  const collected = new Map<unknown, CollectedGeneric>()
  const typeParamNames = (node: Node): readonly string[] => {
    const view = node as unknown as { typeParameters?: readonly { name: Node }[] }
    return (view.typeParameters ?? []).map((tp) => (tp.name as unknown as { text: string }).text)
  }
  for (const file of sourceFiles) {
    const rel = relOf(file)
    const walk = (node: Node, owner: { name: string; symbol: unknown } | undefined): void => {
      if (node.kind === SyntaxKind.FunctionDeclaration) {
        const view = node as unknown as { name?: Node }
        const nameNode = view.name
        if (nameNode !== undefined && typeParamNames(node).length > 0) {
          const name = identifierText(nameNode)
          if (name === undefined) return
          const generic: CollectedGeneric = { node, name, rel, typeParamNames: typeParamNames(node) }
          const symbol = checker.getSymbolAtLocation(nameNode)
          if (symbol !== undefined) collected.set(symbol, generic)
        }
        return
      }
      if (node.kind === SyntaxKind.ArrowFunction || node.kind === SyntaxKind.FunctionExpression) {
        if (owner !== undefined && typeParamNames(node).length > 0) {
          const generic: CollectedGeneric = { node, name: owner.name, rel, typeParamNames: typeParamNames(node) }
          collected.set(owner.symbol, generic)
        }
        return
      }
      if (node.kind === SyntaxKind.VariableDeclaration) {
        const view = node as unknown as { name: Node; initializer?: Node }
        const name = identifierText(view.name)
        const initializer = view.initializer
        if (name !== undefined && initializer !== undefined) {
          walk(initializer, { name, symbol: checker.getSymbolAtLocation(view.name) })
          return
        }
      }
      node.forEachChild((child) => walk(child, undefined))
    }
    walk(file, undefined)
  }
  return collected
}

/** Node-identity view of the collected generics, for enclosing-scope
 * tracking during the call walk (polymorphic-recursion detection). */
function genericByNodeOf(generics: Map<unknown, CollectedGeneric>): Map<Node, CollectedGeneric> {
  const byNode = new Map<Node, CollectedGeneric>()
  for (const generic of generics.values()) byNode.set(generic.node, generic)
  return byNode
}

function identifierText(node: Node): string | undefined {
  return (node as unknown as { text?: string }).text
}

/** Panic-safe planning wrapper: any native checker failure degrades to an
 * empty plan — generics keep their refusals instead of taking the run down
 * (the same contract as the type mapper's panic degradation). */
export function planMonomorphizationSafe(inputs: PlanMonomorphizationInputs): MonoPlan {
  try {
    return planMonomorphization(inputs)
  } catch {
    return {
      instancesByDecl: new Map(),
      instanceByCall: new Map(),
      genericDeclIds: new Set(),
      refusalsByDecl: new Map(),
    }
  }
}

/** Plan the monomorphic instances for a whole project. */
export function planMonomorphization(inputs: PlanMonomorphizationInputs): MonoPlan {
  const { adapter, sourceFiles, cap, mapArg, relOf } = inputs
  // TRANSITIONAL bridge (until T-CHK-05): the planner's internals still speak the raw checker.
  const checker = rawChecker(adapter)
  const generics = collectGenerics(checker, sourceFiles, relOf)
  const genericsByNode = genericByNodeOf(generics)

  const tupleKeys = new Map<Node, { generic: CollectedGeneric; tuples: Map<string, ReadonlyMap<string, MonoBinding>> }>()
  const instanceByCall = new Map<Node, MonoInstance>()
  const refusalsByDecl = new Map<Node, string>()

  for (const file of sourceFiles) {
    const walkCalls = (node: Node, enclosing: CollectedGeneric | undefined): void => {
      if (node.kind === SyntaxKind.CallExpression) {
        try {
        const signature = checker.getResolvedSignature(node)
        const callee = (node as unknown as { expression: Node }).expression
        let calleeSymbol = checker.getSymbolAtLocation(callee)
        const calleeFlags = (calleeSymbol as unknown as { flags?: number }).flags ?? 0
        if (calleeSymbol !== undefined && (calleeFlags & SymbolFlags.Alias) !== 0) {
          // Imported generic helpers resolve to the import alias symbol; the
          // declaration lives behind getAliasedSymbol.
          try {
            const aliased = (checker as unknown as { getAliasedSymbol?: (sym: typeof calleeSymbol) => typeof calleeSymbol }).getAliasedSymbol?.(calleeSymbol)
            if (aliased !== undefined && aliased !== null) calleeSymbol = aliased
          } catch {
            // keep the alias symbol
          }
        }
        const generic = calleeSymbol === undefined ? undefined : generics.get(calleeSymbol)
        if (generic !== undefined) {
          const tuple = resolveTuple(node, generic, checker, mapArg, file)
          if (tuple === null) {
            if (enclosing !== undefined && enclosing.node === generic.node && refusalsByDecl.has(generic.node) === false) {
              refusalsByDecl.set(generic.node, "polymorphic recursion: the self-call still contains type parameters, so the instance chain is unbounded")
            }
          } else if (tuple !== null) {
            let perDecl = tupleKeys.get(generic.node)
            if (perDecl === undefined) {
              perDecl = { generic, tuples: new Map<string, ReadonlyMap<string, MonoBinding>>() }
              tupleKeys.set(generic.node, perDecl)
            }
            perDecl.tuples.set(tuple.key, tuple.bindings)
            instanceByCall.set(node, {
              key: tuple.key,
              name: `${generic.name}__${tuple.key}`,
              id: `v:${generic.rel}#${generic.name}__${tuple.key}` as DeclId,
              bindings: tuple.bindings,
            })
          }
        }
        } catch {
          // The native checker panicked on this call (unstable API): skip
          // the call site — its generic stays uninstantiated and refuses.
        }
      }
      const nextEnclosing =
        genericsByNode.get(node) ??
        (enclosing !== undefined && (node.kind === SyntaxKind.FunctionDeclaration || node.kind === SyntaxKind.ArrowFunction || node.kind === SyntaxKind.FunctionExpression) ? undefined : enclosing)
      node.forEachChild((child) => walkCalls(child, nextEnclosing))
    }
    walkCalls(file, undefined)
  }

  const instancesByDecl = new Map<Node, readonly MonoInstance[]>()
  const genericDeclIds = new Set<DeclId>()
  for (const [decl, perDecl] of tupleKeys) {
    if (refusalsByDecl.has(decl)) continue
    const generic = perDecl.generic
    if (perDecl.tuples.size > cap) {
      refusalsByDecl.set(decl, `instance cap exceeded: ${perDecl.tuples.size} distinct type-argument tuples > ${cap}`)
      continue
    }
    const instances: MonoInstance[] = [...perDecl.tuples.entries()].map(([key, bindings]) => ({
      key,
      name: `${generic.name}__${key}`,
      id: `v:${generic.rel}#${generic.name}__${key}` as DeclId,
      bindings,
    }))
    instances.sort((a, b) => a.name.localeCompare(b.name))
    instancesByDecl.set(decl, instances)
    genericDeclIds.add(`v:${generic.rel}#${generic.name}` as DeclId)
  }

  return { instancesByDecl, instanceByCall, genericDeclIds, refusalsByDecl }
}

interface ResolvedTuple {
  readonly key: string
  readonly bindings: ReadonlyMap<string, MonoBinding>
}

function resolveTuple(
  call: Node,
  generic: CollectedGeneric,
  checker: Checker,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
): ResolvedTuple | null {
  const candidates: Candidates = new Map()
  const explicit = (call as unknown as { typeArguments?: readonly Node[] }).typeArguments
  if (explicit !== undefined && explicit.length > 0) {
    if (explicit.length !== generic.typeParamNames.length) return null
    for (let i = 0; i < explicit.length; i += 1) {
      const argNode = explicit[i]
      if (argNode === undefined) return null
      const argType = checker.getTypeAtLocation(argNode)
      if (argType === undefined) return null
      const mapped = mapArg(file, argType, argNode)
      const paramName = generic.typeParamNames[i]
      if (mapped === null || paramName === undefined) return null
      candidates.set(paramName, [{ encoded: mapped, checkerType: argType, at: argNode }])
    }
  } else {
    const view = generic.node as unknown as { parameters: readonly Node[] }
    const argumentsView = call as unknown as { arguments: readonly Node[] }
    const pairCount = Math.min(view.parameters.length, argumentsView.arguments.length)
    for (let i = 0; i < pairCount; i += 1) {
      const formalNode = view.parameters[i]
      const actualNode = argumentsView.arguments[i]
      if (formalNode === undefined || actualNode === undefined) return null
      const formal = checker.getTypeAtLocation(formalNode)
      const actual = checker.getTypeAtLocation(actualNode)
      if (formal === undefined || actual === undefined) return null
      if (!unifyAgainst(checker, formal, actual, candidates, mapArg, file, actualNode)) return null
    }
  }
  // Defaults fill parameters the call arguments never constrained.
  for (const name of generic.typeParamNames) {
    if (candidates.has(name)) continue
    const mapped = defaultOfType(generic.node, name, checker, mapArg, file, call)
    if (mapped === null) return null
    candidates.set(name, [mapped])
  }
  const bindings = mergeCandidates(candidates)
  if (bindings === null) return null
  const key = generic.typeParamNames.map((name) => {
    const bound = bindings.get(name)
    return bound === undefined ? "?" : encodeTypeInstance(bound.encoded)
  })
  if (key.some((part) => part === "?")) return null
  return { key: key.join("_"), bindings }
}

function defaultOfType(
  declaration: Node,
  paramName: string,
  checker: Checker,
  mapArg: PlanMonomorphizationInputs["mapArg"],
  file: SourceFile,
  at: Node,
): MonoBinding | null {
  const view = declaration as unknown as { typeParameters?: readonly { name: { text?: string }; default?: Node }[] }
  for (const typeParameter of view.typeParameters ?? []) {
    if (typeParameter.name.text !== paramName) continue
    if (typeParameter.default === undefined) return null
    const defaultType = checker.getTypeAtLocation(typeParameter.default)
    if (defaultType === undefined) return null
    const mapped = mapArg(file, defaultType, at)
    if (mapped === null) return null
    return { encoded: mapped, checkerType: defaultType, at }
  }
  return null
}

/** Diagnostic code used for monomorphization refusals (registered). */
export const MONO_REFUSAL_CODE: DiagnosticCode = "TSL-E122"
