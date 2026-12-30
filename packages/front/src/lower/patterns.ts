import type { Diagnostic, LocalId, SourceSpan, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { allFields, fieldValueType, isUnknownType, pushAll, recordsOf, typeKey } from "@ts-lean/tsir"
import { constantBySpelling } from "@ts-lean/tsir/builtins"
import { staticPropertyKey } from "../literal-text.ts"
import { writesByName } from "../ownership/captures.ts"
import type { Node } from "../tsapi.ts"
import { SyntaxKind } from "../tsapi.ts"
import { declarations } from "../types/context.ts"
import type { ElementOption, LowerContext } from "./context.ts"
import { bindCarrierName, bindElementName, bindLocal, bug, freshSynthesizedLocal, isCarrierType, localOf, lowerExpr } from "./context.ts"
import { absentElementType } from "./expr/absentable.ts"
import { lowerPatternPropertyRead } from "./expr/field.ts"
import { lowerPatternElementRead, patternReceiver } from "./expr/index-read.ts"
import type { Lowered } from "./expr/lowered.ts"
import { refuseAddedElement } from "./expr/member-sources.ts"
import { withOwnParameters } from "./expr/own-parameters.ts"
import { identifierText, isDiagnostic, refuseStmt, span, typeAt } from "./lowered-statements.ts"
import type { LoweredStatements } from "./lowered-statements.ts"
import { writtenAt } from "./written-names.ts"

/* A binding by name or by pattern: of a declaration, of a parameter, and of a default in either. */

/** The refusal of a local `const` (`name`) that the program writes (T-P6-682): JavaScript throws there, and the model has no such step. */
export function refuseWrittenLocal(ctx: LowerContext, name: Node): Diagnostic | undefined {
  const write = writtenAt(ctx, name.parent!)
  return write === undefined ? undefined : refuseStmt(ctx, "TSL-E253", name, `the \`const\` is written at ${write}, and JavaScript throws there`)
}

/** The `let` that binds the name at `node`, which the checker types `type`, to `init`. A name whose value may be absent
 * where the checker types it as the element (`held`, T-P6-90) is declared at what it holds, `T | undefined`, as with
 * `noUncheckedIndexedAccess` on, and its uses are judged one by one (`expr/var.ts` `lowerIdentifier`). Refused `TSL-E246`
 * instead: a name that is assigned again, since the assignment changes what the checker and the tests of the program
 * (`expr/present.ts` `provenPresent`) say of it; and one declared at a type that is neither the element's nor that option
 * (`const x: T | undefined = xs[i]`). A name declared `unknown` holds the absent value as any other, and the checker reads
 * it as `unknown` whatever is assigned to it: it is declared at its own type (T-P6-217). */
export function bindName(ctx: LowerContext, node: Node, type: TsirType, absent: ElementOption | undefined, mutable: boolean, init: TsirExpr | null): Extract<TsirStmt, { k: "let" }> | Diagnostic {
  const name = identifierText(node) ?? bug("a bound name without text")
  const written = refuseWrittenLocal(ctx, node)
  if (written !== undefined) return written
  const id = bindLocal(ctx, node, name)
  const held = isUnknownType(type) ? undefined : absent
  if (held !== undefined) {
    const declared = typeKey(type)
    const why = assignedAgain(ctx, node, id)
      ? "assigned again"
      : declared !== typeKey(held.some) && declared !== typeKey(held)
        ? "declared at a type other than the element's"
        : undefined
    if (why !== undefined) return refuseStmt(ctx, "TSL-E246", node, `a name bound to an index read and ${why}, with \`noUncheckedIndexedAccess\` off: the read may be \`undefined\`, and the uses of the name are not decided from what it holds`)
    bindElementName(ctx, id, held)
  }
  const carried = held === undefined ? carriedType(node, type, mutable, init) : undefined
  if (carried !== undefined) bindCarrierName(ctx, id, carried)
  return { k: "let", id, name, type: held ?? carried ?? withOwnParameters(ctx, node, type), mutable, init }
}

/** Is `type` the mapper's refusal of a type that is or holds `any`? */
export function isAnyRefusal(type: TsirType | Diagnostic): type is Diagnostic {
  return "code" in type && type.code === "TSL-E100"
}

/** What the name at `node`, which the checker types `type`, holds when its value `init` is lowered as an `unknown` value, or as a
 * list of them (T-P6-215): that value, where `type` is the checker's image of the narrowing, no type of the carrier. `undefined`
 * where the name is what its type says.
 * - The inferred `any` of an element of the `any[]` that `Array.isArray` leaves, and that `any[]` itself: a `let` may be assigned
 *   any other value of it, which the carrier holds too. A name declared `any` keeps its refusal.
 * - Any type the program proved of an `unknown` value (`{}` after a nil test, a union of kinds), inferred or stated: a `const`
 *   holds the value it was given. A `let` may be assigned another value of that type, which is no carrier. */
function carriedType(node: Node, type: TsirType, mutable: boolean, init: TsirExpr | null): TsirType | undefined {
  if (init === null || !isCarrierType(init.type)) return undefined
  if (isAnyRefusal(type)) return (node.parent as unknown as { readonly type?: Node }).type === undefined ? init.type : undefined
  return !mutable && isUnknownType(init.type) ? init.type : undefined
}

/** Does anything in the top-level statement around `name`, closures included, assign the local `id` declared there? */
function assignedAgain(ctx: LowerContext, name: Node, id: LocalId): boolean {
  let root = name
  while (root.parent !== undefined && root.parent.kind !== SyntaxKind.SourceFile) root = root.parent
  return (writesByName(root as never).get((name as unknown as { readonly text: string }).text) ?? []).some((target) => {
    const node = target as unknown as Node
    return localOf(ctx, node, node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? node.parent : undefined) === id
  })
}

interface BindingElementView {
  /** Absent for a hole (`[a, , c]`: the native AST spells it as a binding element without a name). */
  readonly name?: Node
  readonly propertyName?: Node
  readonly initializer?: Node
  readonly dotDotDotToken?: Node
}

// --- destructuring declarations (T-P6-19) -----------------------------------

/** Whether a declaration's or a parameter's name is an array or object binding pattern (T-P6-19, T-P6-45). */
export function isBindingPattern(node: Node): boolean {
  return node.kind === SyntaxKind.ArrayBindingPattern || node.kind === SyntaxKind.ObjectBindingPattern
}

/** The base of the synthesized temp that holds a destructured value (`l:pat'`, `context.ts` `freshSynthesizedLocal`). */
const PATTERN_TEMP_BASE = "pat"

function patternElements(pattern: Node): readonly Node[] {
  return (pattern as unknown as { elements: readonly Node[] }).elements
}

/** The pattern forms a destructuring refuses, located at the first one in source order: a rest element (`[a, ...rest]`
 * copies the tail; `{ a, ...rest }` copies the other own properties, which R-Exact does not let the model enumerate), a
 * computed or numeric key (`{ [k]: v }`, `{ 0: v }`: not a declared field name) and, in a PARAMETER's pattern only, a
 * default value (`([a = 1]) => …`); a declaration's is lowered (T-P6-86). */
export function refusePatternForms(ctx: LowerContext, pattern: Node, site: "declaration" | "parameter" = "declaration"): Diagnostic | undefined {
  for (const element of patternElements(pattern)) {
    const view = element as unknown as BindingElementView
    if (view.name === undefined) continue
    if (view.dotDotDotToken !== undefined) {
      const detail = pattern.kind === SyntaxKind.ArrayBindingPattern
        ? `a rest element in a destructuring ${site} copies the remaining elements — read the elements you need, or \`slice\` the rest`
        : "a rest element in an object destructuring copies the other own properties, which the model cannot enumerate (R-Exact) — read the fields you need"
      return refuseStmt(ctx, "TSL-E230", element, detail)
    }
    if (view.propertyName !== undefined && view.propertyName.kind !== SyntaxKind.Identifier && view.propertyName.kind !== SyntaxKind.StringLiteral) {
      return refuseStmt(ctx, "TSL-E230", view.propertyName, `a computed or numeric key in a destructuring ${site} — read the field by name`)
    }
    if (view.initializer !== undefined && site === "parameter") {
      return refuseStmt(ctx, "TSL-E230", element, `a default value in a destructuring ${site} applies only when the read is \`undefined\` — read the element, then apply the default with \`??\``)
    }
    if (isBindingPattern(view.name)) {
      const inner = refusePatternForms(ctx, view.name, site)
      if (inner !== undefined) return inner
    }
  }
  return undefined
}

/** The refusal of a value destructured by a pattern whose own type the model does not have (T-P6-86). The
 * contextual type of such a value is the one the checker infers FROM the pattern, its defaults' types (`{ v = 5 }`
 * implies `{ v?: number }`), and a literal whose own type is refused is lowered at its contextual type (`expr.ts`
 * `contextualType`). A pattern says nothing about the value: `{ v = 5 } = { v: x }` with `x: number | null` would store
 * `null` in a field that has no `null`, and the default would be selected for it. So the value's own type is mapped, and
 * its refusal is the declaration's; an empty array literal holds no value to mistype. `undefined` when it maps. */
export function refusePatternTypedValue(ctx: LowerContext, pattern: Node, value: Node): Diagnostic | undefined {
  let literal = value
  while (literal.kind === SyntaxKind.ParenthesizedExpression) literal = (literal as unknown as { readonly expression: Node }).expression
  if (literal.kind === SyntaxKind.ArrayLiteralExpression && patternElements(literal).length === 0) return undefined
  const own = typeAt(ctx, value)
  return "code" in own ? refusePatternReceiver(ctx, pattern, own) : undefined
}

/** Bind every name of `pattern` to its read of `value`, after holding `value` in a synthesized immutable temp of type
 * `type` (every read is its own node: a TSIR node stands at one flow position only). */
export function destructure(ctx: LowerContext, pattern: Node, value: TsirExpr, mutable: boolean, type: TsirType = value.type): LoweredStatements {
  const receiver = refusePatternReceiver(ctx, pattern, type)
  if (receiver !== undefined) return receiver
  const id = freshSynthesizedLocal(ctx, PATTERN_TEMP_BASE)
  const out: TsirStmt[] = [ { k: "let", id, name: `${PATTERN_TEMP_BASE}'`, type, mutable: false, init: value } ]
  const names = bindPatternNames(ctx, pattern, { id, type, span: value.span }, mutable)
  if (isDiagnostic(names)) return names
  pushAll(out, names)
  return out
}

/** The refusal of `pattern` over a value of type `type`, `undefined` when the pattern reads it: a value whose type the
 * mapper refused (a deferred refusal, `expr/lowered.ts` `deferredType`) is refused with that refusal, as the declaration-level
 * guard refuses the hand-written `const t = e` (not as a non-array receiver); an array pattern needs an array or a
 * tuple, an object pattern a record. */
function refusePatternReceiver(ctx: LowerContext, pattern: Node, type: TsirType): Diagnostic | undefined {
  if ("code" in type) {
    const refusal = type as unknown as Diagnostic
    ctx.diagnostics.push(refusal)
    return refusal
  }
  const receiver = patternReceiver(ctx, type)
  const isArray = pattern.kind === SyntaxKind.ArrayBindingPattern
  if (isArray && receiver !== "array" && receiver !== "tuple") {
    return refuseStmt(ctx, "TSL-E230", pattern, "an array destructuring of a value that is not an array or a tuple runs its iterator (a string yields code points, not code units) — read the elements by index")
  }
  if (!isArray && receiver !== "record") {
    return refuseStmt(ctx, "TSL-E230", pattern, "an object destructuring of a value that is not a record reads properties the model does not declare — read the property with `.name`")
  }
  return undefined
}

/** One binding per name of `pattern`, in source order, each reading the value held by the local `held` (a temp, or a
 * destructuring parameter, T-P6-45): by index for an array pattern (a hole advances it), by key for an object pattern,
 * a nested pattern through a temp of its own. A default is lowered before its own name is bound and after the names
 * before it are, so it reads those and no later one (ECMA-262 §14.3.3: a later name is in its dead zone). */
function bindPatternNames(ctx: LowerContext, pattern: Node, held: { readonly id: LocalId; readonly type: TsirType; readonly span: SourceSpan }, mutable: boolean): LoweredStatements {
  const isArray = pattern.kind === SyntaxKind.ArrayBindingPattern
  const out: TsirStmt[] = []
  const read = (): TsirExpr => ({ k: "var", ref: held.id, type: held.type, span: held.span })
  let index = 0
  for (const element of patternElements(pattern)) {
    const view = element as unknown as BindingElementView
    if (view.name === undefined) {
      index++
      continue
    }
    const name = view.name
    const at = index++
    const added = isArray ? refuseAddedElement(ctx, name, pattern, [String(at)]) : undefined
    if (added !== undefined) return added
    const lowered = view.initializer !== undefined
      ? defaultedRead(ctx, { element, name, initializer: view.initializer }, read(), isArray ? at : patternKey(ctx, view.propertyName ?? name), out)
      : isArray
        ? lowerPatternElementRead(ctx, name, read(), at)
        : lowerPatternPropertyRead(ctx, name, read(), patternKey(ctx, view.propertyName ?? name))
    if (isDiagnostic(lowered)) return lowered
    if (isBindingPattern(name)) {
      const inner = destructure(ctx, name, lowered, mutable)
      if (isDiagnostic(inner)) return inner
      pushAll(out, inner)
      continue
    }
    const bound = bindName(ctx, name, typeAt(ctx, name), absentElementType(ctx, name, lowered), mutable, lowered)
    if ("code" in bound) return bound
    out.push(bound)
  }
  return out
}

/** The value of a pattern element with a default (`[a = e]`, `{ k = e }`, `{ k: n = e }`; T-P6-86), ECMA-262 §14.3.3.3
 * (KeyedBindingInitialization) and §8.6.3 (IteratorBindingInitialization): the element or property is read, and `e` is
 * evaluated, and taken, exactly when that read is `undefined`; `null` never selects it.
 *
 * The checker's type at the name is what is bound, `undefined` already removed, so it does not say whether the read may
 * be `undefined`; nor does its type of the read, with `noUncheckedIndexedAccess` off. The read is typed from the model
 * ({@link patternReadType}), the same with the flag on and off:
 * - it admits `undefined`: the default's selection ({@link selectDefault}). A read that admits `null` too is held in a
 *   temp first (pushed on `out`), as it is tested and then read;
 * - it is only ever `undefined`: the default;
 * - it never is (a tuple member, a required field): the read. The default is dead, but one the model refuses is still
 *   refused, so whether a program is accepted does not rest on that. */
function defaultedRead(ctx: LowerContext, at: { readonly element: Node; readonly name: Node; readonly initializer: Node }, receiver: TsirExpr, key: number | string, out: TsirStmt[]): Lowered {
  const type = patternReadType(ctx, receiver.type, key)
  if (type === undefined) {
    return refuseStmt(ctx, "TSL-E230", at.element, "a default value over a read the model cannot test for `undefined` (an `unknown` or `void` value, a `null` that is its whole type, or a property its type does not declare, or declares differently in the members of a union) — read the value, then test it")
  }
  const init = lowerExpr(ctx, at.initializer)
  if (isDiagnostic(init)) return init
  const untyped = isBindingPattern(at.name) ? refusePatternTypedValue(ctx, at.name, at.initializer) : undefined
  if (untyped !== undefined) return untyped
  const where = span(ctx, at.name)
  const read: TsirExpr = typeof key === "number"
    ? { k: "index", arr: receiver, index: { k: "lit", value: key, type: { k: "lit", value: key }, span: where }, type, span: where }
    : { k: "field", obj: receiver, name: key, optionalChain: false, type, span: where }
  if (type.k === "undef") return init
  if (type.k !== "option" || type.none === "null") return read
  const bound = typeAt(ctx, at.name)
  const selected = span(ctx, at.initializer)
  if (type.none === "undef") return selectDefault(read, type, init, bound, selected)
  const id = freshSynthesizedLocal(ctx, PATTERN_TEMP_BASE)
  out.push({ k: "let", id, name: `${PATTERN_TEMP_BASE}'`, type, mutable: false, init: read })
  return selectDefault({ k: "var", ref: id, type, span: where }, type, init, bound, selected)
}

/** The model's type of the read of `key` (a position of an array or a tuple, a property of a record or a union) of a
 * value of type `receiver`, every `undefined` JavaScript may read included: an array element past the end, an optional
 * field, a member absent from a tuple. A type that admits no `undefined` is returned as it is; `undefined` when the
 * model cannot tell: a value typed `unknown` or `void`, an element that is only `null` (no option carries
 * `null | undefined`), a property the record does not declare or whose type differs between the members of a union. The
 * mapper emits no alias declaration, so an array, a tuple and an option are spelled as such. */
function patternReadType(ctx: LowerContext, receiver: TsirType, key: number | string): TsirType | undefined {
  if (typeof key === "number" && receiver.k === "tuple") {
    const member: TsirType = receiver.elems[key] ?? { k: "undef" }
    return holdsUnknownValue(member) ? undefined : member
  }
  if (typeof key === "number" && receiver.k === "array") {
    const element = receiver.elem
    if (element.k === "null" || holdsUnknownValue(element)) return undefined
    if (element.k === "undef") return element
    if (element.k === "option") return element.none === "null" ? { ...element, none: "both" } : element
    return { k: "option", some: element, none: "undef" }
  }
  const fields = recordsOf(receiver, declarations(ctx.types)).map((record) => allFields(record).find((field) => field.name === key))
  const types = fields.map((field) => (field === undefined ? undefined : fieldValueType(field)))
  const [first] = types
  if (first === undefined || holdsUnknownValue(first) || types.some((type) => type === undefined || typeKey(type) !== typeKey(first))) return undefined
  return first
}

/** A value the type does not tell from `undefined`: an `unknown`, a `void` (a function returning anything is one returning
 * `void`), or the option of one (an optional `unknown` field). */
function holdsUnknownValue(type: TsirType): boolean {
  const value = type.k === "option" ? type.some : type
  return isUnknownType(value) || value.k === "void"
}

/** `value === undefined ? init : value`, of type `type`, the selection of a default (ECMA-262 §10.2.11, §14.3.3.3): a
 * parameter's (T-P6-31) and a pattern element's (T-P6-86). `where` is the span of `init` as written, `option` the type
 * of `value`. When its only absent value is `undefined`, `value ?? init` tests exactly that. When it admits `null` too (`none: "both"`, T-P6-56), `??` would
 * select `init` for `null` as well, so `undefined` alone is tested; `value` is then read twice (a local), the second time
 * narrowed to `T | null`, unless `type` itself keeps both nils (an `init` that may be `undefined`). */
export function selectDefault(value: TsirExpr, option: Extract<TsirType, { readonly k: "option" }>, init: TsirExpr, type: TsirType, where: SourceSpan): TsirExpr {
  if (option.none !== "both") return { k: "logic", op: "nullish", l: value, r: init, type, span: where }
  const at = value.span
  const narrowed: TsirType = type.k === "option" && type.none === "both" ? option : { k: "option", some: option.some, none: "null" }
  return {
    k: "cond",
    test: { k: "eq", strict: true, negate: false, l: value, r: { k: "libConst", model: constantBySpelling("undefined")!.id as never, type: { k: "undef" }, span: at }, type: { k: "bool" }, span: at },
    then: init,
    else: { ...value, type: narrowed },
    type,
    span: where,
  }
}

/** The head bindings of a destructuring parameter (T-P6-45): the names of `pattern`, each bound immutable to its read of
 * the parameter's value `held` exactly as `const <pattern> = held` binds them (T-P6-19), with `held` itself standing for
 * the temp (it is already a local evaluated once). The caller makes a name mutable when the body assigns it. */
export function bindPatternParameter(ctx: LowerContext, pattern: Node, held: { readonly id: LocalId; readonly type: TsirType; readonly span: SourceSpan }): LoweredStatements {
  const receiver = refusePatternReceiver(ctx, pattern, held.type)
  if (receiver !== undefined) return receiver
  return bindPatternNames(ctx, pattern, held, false)
}

/** The property an object pattern element reads: its key (`key: name`, a string-literal key by its exact value, never
 * the API's `text`, which drops a leading U+FEFF), or its name (`{ key }`). `refusePatternForms` admitted only these. */
function patternKey(ctx: LowerContext, key: Node): string {
  return staticPropertyKey(ctx.sf, key) ?? bug(`an object pattern key of SyntaxKind ${key.kind} has no static name`)
}
