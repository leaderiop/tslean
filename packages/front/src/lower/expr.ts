import { builtinConstants, builtinRef, builtinRefOfOrigin, builtinRow, canonicalModelId, constantBySpelling, constructorModelId, constructorRefusalReason, constructorOriginName, declResolver, formById, globalOriginName, memberResultOf, selectForm, ERROR_VALUE_TYPE, GLOBAL_OWNER, NATIVE_ERROR_CONSTRUCTORS, isDateValueType, isErrorValueType } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, BuiltinRow, CallForm, CallShapeFacts, FormCall, FormId, TypeResolver } from "@ts-lean/tsir/builtins"
import { compileRegex, isRegexRefusal, isRegExpValueType, REGEX_ARGUMENT_FORM_IDS, REGEX_RECEIVER_FORM_IDS, REGEXP_LITERAL_MODEL, REGEXP_MATCH_LIST_TYPE, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import type {
  ArrayItem,
  DeclId,
  Diagnostic,
  ExprField,
  ExternalId,
  ObjectSource,
  LocalId,
  SourceSpan,
  TsirExpr,
  TsirField,
  TsirStmt,
  TsirTag,
  TsirType,
  TsirTypeDecl,
  TsirVariant,
  TypeId,
} from "@ts-lean/tsir"
import { UNKNOWN_TYPE, alignFunctionParams, fieldValueType, idModule, idName, isDateMember, isUnknownType, memberKindOf, pushAll, recordOf, recordsOf, stmtParts, typeTable, typeofTagOfMember, unaliased } from "@ts-lean/tsir"
import { SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { IndexInfo, MemberDeclaration, Node, SourceFile, SymbolRef, TypeFact } from "../tsapi.ts"
import { declarationPackage, isEsGlobalAt, isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { modelIdForOrigin } from "../registry/index.ts"
import { declarations, exactStringLiteralOf, isErrorClassShape, isRecordClassRefusal, mapType, programClassOf, recordClassOf, recordClassShape, restListOf, variantTagFields, withDetachedMapper, type CheckerType, type DetachedMapper, type RecordClassMembers } from "../types.ts"
import { variantClassesOf } from "../types/context.ts"
import { declaredUnionOf, mapNamedUnion, mapUnion } from "../types/map-type.ts"
import { absentKinds } from "../types/naming.ts"
import { throughSubstitution, unionMembers } from "../types/substitution.ts"
import { spanOf } from "../span.ts"
import { assignedIdentifiers, lateCapturedWrite, type BindingRef } from "../ownership/captures.ts"
import { checkIdentityEquality, isPrimitiveIdentityType } from "../ownership/identity.ts"
import { lowerFunctionBody } from "./stmt.ts"
import { lowerGeneratorFunction } from "./gen.ts"
import { lowerOpaqueCall } from "./call-flows.ts"
import { JUDGED_FORMS, claimKey, refuseBrokenClaim, withUnreadParameters } from "./claimed-results.ts"
import { exactLiteralText, staticPropertyKey } from "./literal-text.ts"
import { NEVER, effectChannels, lowerEffectCall, lowerTagReference, lowerYieldStar, refuseDataClassMember, refuseEffectMember } from "../adapters/effect.ts"
import { realmOperationRefusal } from "../ownership/realm.ts"
import { RelatedPairs, holdsOpenRecord, noteArgumentNarrowings, openRecordOf, typeKey, type ArgumentNarrowing } from "../ownership/exact.ts"
import { jsonParseCallType } from "../adapters/json.ts"
import { asyncLambdaRefusal, awaitedCallType, awaitedContextualType, crossAwaitStateRefusal, lowerAwait, schedulingRefusal } from "../adapters/async.ts"
import { bindCarrierName, bindLocal, carrierNameType, elementNameType, findEmbeddedDiagnostic, flagEvidence, freshAssumption, localOf, localSourceName, moduleDeclId, refuseExpr, refuseOtherRestParameter, refuseTupleRestCall, refuseTupleRestParameter, resolveModuleDecl, valueDeclId, withLocalScope, type ElementOption, type LowerContext } from "./context.ts"
import { refuseUnknownUse, unknownUseReason } from "./unknown-uses.ts"
import { lowerDefaultParameter, lowerPatternParameter, prependHeadBindings } from "./default-params.ts"

/** The result of lowering one expression: a typed TSIR expression, or the
 * recorded refusal diagnostic (also pushed into the context's sink). */
export type Lowered = TsirExpr | Diagnostic

function isDiagnostic(value: Lowered): value is Diagnostic {
  return "code" in value
}

/** The checker type at a node, through the shared type mapper: the mapped type, or the mapper's refusal.
 * A refusal is never a `TsirType` (T-BLT-24, C03.22): a type with a refused part anywhere inside it
 * (`Map<string | number, number>`'s key) is a refusal too, so no caller can hand a diagnostic-shaped type
 * to `selectForm` or into the IR. */
type TypeAt = { readonly type: TsirType } | { readonly refusal: Diagnostic }

function typeAt(ctx: LowerContext, node: Node): TypeAt {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  const mapped = mapType(ctx.types, type, node, 0)
  if ("code" in mapped) return { refusal: mapped }
  const embedded = findEmbeddedDiagnostic(mapped)
  return embedded === undefined ? { type: mapped } : { refusal: embedded }
}

/** The DEFERRED refusal (TSL-S1): a site with no fallback of its own keeps the mapper's refusal in the node's type
 * slot, because a consumer may still replace that type (a `null` literal under an annotation, an `unknown` local
 * under `typeof`), and the declaration-level guard (`findEmbeddedDiagnostic` in `lowerFunctionLike` and the module
 * constant path) refuses any declaration that still carries one. This is the one place a `Diagnostic` stands in a
 * `TsirType` slot; a site that DECIDES on the type (`selectForm`, the constructor forms) reads the tagged `TypeAt`
 * instead and never sees it (T-BLT-24, C03.22). */
function deferredType(typed: TypeAt): TsirType {
  return "type" in typed ? typed.type : (typed.refusal as unknown as TsirType)
}

/** Refuse the expression with the type mapper's own refusal (its code, its reason), recorded like `refuseExpr`. */
function refuseType(ctx: LowerContext, typed: { readonly refusal: Diagnostic }): Diagnostic {
  ctx.diagnostics.push(typed.refusal)
  return typed.refusal
}

function ctxSpan(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

function isNumType(type: TsirType): boolean {
  // Number literal types (e.g. the type of `2`) are numeric operands.
  return type.k === "num" || (type.k === "lit" && typeof type.value === "number")
}
function isStrType(type: TsirType): boolean {
  // String literal types are string operands for `+`.
  return type.k === "str" || (type.k === "lit" && typeof type.value === "string")
}

/** Lower one expression node to a typed TSIR expression, or record and
 * return a refusal diagnostic. Compound assignments and `++`/`--` are
 * refused here; the statement lowering desugars them through
 * `desugarCompoundAssignment`. */
export function lowerExpr(ctx: LowerContext, node: Node): Lowered {
  // T-P6-67: a value of a wider record type at a record class type is refused before it is lowered.
  const wider = WIDER_VALUE_KINDS.has(node.kind) ? widerRecordClassValue(ctx, node) : undefined
  if (wider !== undefined) return wider
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
      return lit(ctx, node, exactLiteralText(ctx.sf, node))
    case SyntaxKind.NumericLiteral:
      return lit(ctx, node, Number((node as unknown as { text: string }).text))
    case SyntaxKind.BigIntLiteral:
      return bigintLit(ctx, node)
    case SyntaxKind.TrueKeyword:
      return lit(ctx, node, true)
    case SyntaxKind.FalseKeyword:
      return lit(ctx, node, false)
    case SyntaxKind.NullKeyword:
      return lit(ctx, node, null)
    case SyntaxKind.NoSubstitutionTemplateLiteral:
      return lit(ctx, node, exactLiteralText(ctx.sf, node))
    case SyntaxKind.TemplateExpression:
      return lowerTemplate(ctx, node)
    case SyntaxKind.Identifier:
      return atUnknownPlace(ctx, node, lowerIdentifier(ctx, node))
    case SyntaxKind.PropertyAccessExpression:
      return atUnknownPlace(ctx, node, lowerPropertyAccess(ctx, node))
    case SyntaxKind.ElementAccessExpression:
      return atUnknownPlace(ctx, node, lowerElementAccess(ctx, node))
    case SyntaxKind.CallExpression:
    case SyntaxKind.NewExpression:
      return lowerCall(ctx, node)
    case SyntaxKind.BinaryExpression:
      return lowerBinary(ctx, node)
    case SyntaxKind.PrefixUnaryExpression:
      return lowerPrefixUnary(ctx, node)
    case SyntaxKind.PostfixUnaryExpression:
      return refuseExpr(ctx, "TSL-E215", node, "`++`/`--` whose value is used here: " + VALUE_POSITION)
    case SyntaxKind.ConditionalExpression:
      return lowerConditional(ctx, node)
    case OBJECT_LITERAL_EXPRESSION: // runtime value of SyntaxKind.ObjectLiteralExpression (the unstable declaration disagrees)
      return lowerObjectLiteral(ctx, node)
    case SyntaxKind.ArrayLiteralExpression:
      return lowerArrayLiteral(ctx, node)
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.FunctionExpression:
      // An async lambda's promise is a value (the async adapter, T-P5-05: TSL-E406).
      return asyncLambdaRefusal(ctx, node) ?? lowerLambda(ctx, node)
    case SyntaxKind.AwaitExpression:
      // `await` is bind (the async adapter, T-P5-05, EL-COMP-011 §11): the awaited call, typed by the awaited type.
      return lowerAwait(ctx, node)
    case SyntaxKind.AsExpression:
    case SyntaxKind.TypeAssertionExpression:
      // `<T>x` is the angle spelling of `x as T` (T-FLOW-23, D-02): the same `expression` and `type` children, the same
      // cast (and `<const>x` is `x as const`).
      return lowerAsCast(ctx, node)
    case SyntaxKind.NonNullExpression:
      return lowerNonNull(ctx, node)
    case SyntaxKind.SatisfiesExpression:
      // `satisfies` is erased: it only checks, never converts.
      return lowerExpr(ctx, childOf(node, 0))
    case SyntaxKind.ParenthesizedExpression:
      return lowerExpr(ctx, childOf(node, 0))
    case SyntaxKind.TypeOfExpression: {
      const operand = lowerExpr(ctx, childOf(node, 0))
      if (isDiagnostic(operand)) return operand
      const type = deferredType(typeAt(ctx, node))
      return { k: "typeTest", op: "typeof", arg: operand, value: null, type, span: ctxSpan(ctx, node) }
    }
    case 216: // SyntaxKind.TaggedTemplate — present at runtime, not in the static declarations
    case SyntaxKind.YieldExpression:
    case SyntaxKind.TaggedTemplateExpression: {
      // The static declarations collide YieldExpression and TaggedTemplate
      // Expression; the node itself tells them apart: a tagged template has a
      // `tag` (T-P5-02 — the earlier backtick test took `yield* f(`…`)`, a
      // yield whose operand holds a template literal, for a tagged template).
      if ((node as unknown as { tag?: unknown }).tag !== undefined) {
        return refuseExpr(ctx, "TSL-E206", node, "tagged template literal")
      }
      // `yield*` lowers to yieldStar and is legal only inside generator
      // bodies owned by a registered block owner (gen.ts); bare yield
      // refuses with TSL-E252.
      const yieldView = node as unknown as { asteriskToken?: unknown; expression?: Node }
      if (yieldView.asteriskToken === undefined || yieldView.expression === undefined) {
        return refuseExpr(ctx, "TSL-E252", node, "bare `yield` is outside v0 generator blocks")
      }
      const arg = lowerExpr(ctx, yieldView.expression)
      if (isDiagnostic(arg)) return arg
      // The Effect adapter types the bound value by the operand's success
      // channel and checks its channels against the block's (T-P5-02).
      return lowerYieldStar(ctx, node, arg)
    }
    case SyntaxKind.TaggedTemplateExpression:
      return refuseExpr(ctx, "TSL-E206", node, "tagged template literal")
    case SyntaxKind.VoidExpression:
    case 115: // SyntaxKind.VoidKeyword — the keyword token kind, not the expression
      return refuseExpr(ctx, "TSL-E203", node, "void operator")
    case SyntaxKind.ThisKeyword:
      return lowerThis(ctx, node)
    case SyntaxKind.SuperKeyword:
      return refuseExpr(ctx, "TSL-E211", node, "`super` outside a method")
    case SyntaxKind.RegularExpressionLiteral:
      return lowerRegexLiteral(ctx, node)
    default:
      return refuseExpr(ctx, "TSL-E214", node, `unsupported expression form (SyntaxKind ${node.kind})`)
  }
}

/** A literal's token text split into its pattern and flags (`/p/f`: the flags follow the last `/`). */
function regexLiteralParts(node: Node): { readonly pattern: string; readonly flags: string } {
  const text = (node as unknown as { text: string }).text
  const close = text.lastIndexOf("/")
  return { pattern: text.slice(1, close), flags: text.slice(close + 1) }
}

/** A regular-expression literal `/p/f` (T-P6-07, EL-COMP-012 §6.1): the `RegExp.literal` form of the constructor row,
 * `new RegExp("p", "f")` (a fresh object at each evaluation, ECMA-262 §13.2.7.3), its two arguments the pattern and the
 * flags as written. The pattern is compiled here by the translator's own compiler (`compileRegex`), so a literal the
 * front admits is one the translator can emit; what the model does not carry is TSL-E247, naming the construct and its
 * offset in the literal. */
function lowerRegexLiteral(ctx: LowerContext, node: Node): Lowered {
  const { pattern, flags } = regexLiteralParts(node)
  const compiled = compileRegex(pattern, flags)
  if (isRegexRefusal(compiled)) return refuseExpr(ctx, "TSL-E247", node, `${compiled.refused}, at offset ${compiled.offset + 1} of \`/${pattern}/${flags}\``)
  const span = ctxSpan(ctx, node)
  const text = (value: string): TsirExpr => ({ k: "lit", value, type: { k: "lit", value }, span })
  const libCall = { model: REGEXP_LITERAL_MODEL, form: "RegExp.literal" as const, receiver: null, args: [text(pattern), text(flags)], type: REGEXP_VALUE_TYPE }
  return lowerOpaqueCall(ctx, { synthesized: "a regular-expression literal (its two arguments are its own pattern and flags texts: nothing lands at a record)" }, { libCall }, node, "a regular-expression literal")
}

/** Where a regular expression at a call comes from (`CallShapeFacts.regexReceiver`/`regexArgument`, T-P6-07), read from
 * the syntax: a literal at the call is `fresh`; a `const` binding (resolved through imports) whose initializer is a
 * literal is `stateless` without `g` and `global` with it (a `const` is never rebound and a literal's flags never change:
 * `compile` is refused as a receiver mutation). Anything else is unknown (`undefined`): a parameter, a field, a call
 * result or a `let` may hold a value the model does not represent. */
function regexSourceOf(ctx: LowerContext, expression: Node): "fresh" | "stateless" | "global" | undefined {
  return regexSourceAt(ctx.adapter, expression)
}

/** {@link regexSourceOf} over the checker adapter alone: the one reading of a regular expression's source, shared by the
 * lowering and the module-state scan (`module-init.ts`, T-P6-44), so a `RegExp#test`/`exec` call the lowering selects as
 * writing nothing is the call the scan counts as writing nothing. */
export function regexSourceAt(adapter: LowerContext["adapter"], expression: Node): "fresh" | "stateless" | "global" | undefined {
  const unwrapped = stripParens(expression)
  if (unwrapped.kind === SyntaxKind.RegularExpressionLiteral) return "fresh"
  if (unwrapped.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => adapter.symbolAt(unwrapped))
  const declaration = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(adapter.canonicalSymbol(symbol)))
  if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return undefined
  const list = declaration.parent
  if (list === undefined || list.kind !== SyntaxKind.VariableDeclarationList || bindingKind(list) !== "const") return undefined
  const initializer = (declaration as unknown as { initializer?: Node }).initializer
  if (initializer === undefined) return undefined
  const literal = stripParens(initializer)
  if (literal.kind !== SyntaxKind.RegularExpressionLiteral) return undefined
  return regexLiteralParts(literal).flags.includes("g") ? "global" : "stateless"
}

function stripParens(node: Node): Node {
  return node.kind === SyntaxKind.ParenthesizedExpression ? stripParens(childOf(node, 0)) : node
}

/** Children in source order; the RPC AST exposes them through forEachChild. */
function childOf(node: Node, index: number): Node {
  const kids: Node[] = []
  node.forEachChild(function visit(child) {
    kids.push(child)
  })
  const kid = kids[index]
  if (kid === undefined) throw new Error(`lower: expected child ${index} of SyntaxKind ${node.kind}`)
  return kid
}

function lit(ctx: LowerContext, node: Node, value: string | number | boolean | null): Lowered {
  const type = deferredType(typeAt(ctx, node))
  return { k: "lit", value, type, span: ctxSpan(ctx, node) }
}

function bigintLit(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text: string }).text
  const type = deferredType(typeAt(ctx, node))
  return { k: "lit", value: { bigint: text.replace(/n$/, "") }, type, span: ctxSpan(ctx, node) }
}

function lowerIdentifier(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text?: string }).text ?? ""
  // At a shorthand property `{ name }` the checker's symbol at the name is the
  // PROPERTY; the value it reads is the shorthand's value symbol.
  const shorthand = shorthandOf(node)
  if (text === "eval") return refuseExpr(ctx, "TSL-E209", node, "eval")
  if (text === "arguments") return refuseExpr(ctx, "TSL-E210", node, "the `arguments` object")
  // A Context.Service tag: a port read under `yield*`, a refusal elsewhere
  // (Effect adapter, EL-COMP-011 §5, T-P5-02).
  const tag = lowerTagReference(ctx, node)
  if (tag !== undefined) return tag
  // A module-level declaration is named by its symbol (through imports,
  // aliases and re-exports), never by the identifier's text.
  const declId = resolveModuleDecl(ctx, node, shorthand)
  if (declId !== undefined) {
    // A module-level mutable binding is shared state across an `await` (T-P5-05: TSL-E308).
    const shared = crossAwaitStateRefusal(ctx, node)
    if (shared !== undefined) return shared
    const type = wholeAtOpenRecord(ctx, node, deferredType(typeAt(ctx, node)))
    return { k: "var", ref: declId, type, span: ctxSpan(ctx, node) }
  }
  const local = localOf(ctx, node, shorthand)
  if (local !== undefined) {
    // A name bound to an index read with `noUncheckedIndexedAccess` off (T-P6-90): the checker types every read of it as
    // the element, which is evidence only where the program tested that the name is not `undefined`.
    const held = elementNameType(ctx, local)
    if (held !== undefined && !provenPresent(ctx, node, local)) {
      return useTakesAbsent(ctx, node) ? { k: "var", ref: local, type: held, span: ctxSpan(ctx, node) } : refuseElementName(ctx, node)
    }
    const typed = typeAt(ctx, node)
    // Flow narrowing can leave a type with no TSIR shape (`T & {}` after
    // `x === undefined` on a `T`, `string & { … }` after a type predicate). Narrowing is not modelled (the frontier
    // report records it), so the reference keeps its DECLARED type, without the nils that are gone (T-P6-253).
    // A reference with no mappable declared type either (`unknown`) keeps
    // the deferred refusal: `typeof x === "…"` tests are legal over it, and
    // the function-level guard in `lowerFunctionLike` refuses any function
    // that still carries one.
    // A local the lowering bound to an `unknown` value or to a list of them holds that, whatever the checker inferred for it.
    const declared = carrierNameType(ctx, local) ?? declaredTypeOf(ctx, node, shorthand)
    // A local declared `unknown` read where the checker narrowed it (T-P0-45): at the kind the narrowing proved, which
    // the translator extracts by a match on the carrier's constructor.
    if (declared !== undefined && isUnknownType(declared)) {
      const read = unknownReadType(ctx, node, typed)
      return "code" in read ? read : { k: "var", ref: local, type: read, span: ctxSpan(ctx, node) }
    }
    const type = "type" in typed ? typed.type : declared === undefined ? deferredType(typed) : withoutLostNils(ctx, declared, typeAtHandle(ctx, node))
    return { k: "var", ref: local, type: wholeAtOpenRecord(ctx, node, type), span: ctxSpan(ctx, node) }
  }
  const model = libConstOf(ctx, text, node)
  if (model !== undefined) return libConst(ctx, node, model)
  return refuseExpr(ctx, "TSL-E213", node, unresolvedDetail(ctx, node, shorthand, `identifier ${text}`))
}

/** The type a read of a local declared `unknown` is lowered at (T-P0-45): the kind the checker narrowed it to when that
 * kind is one constructor of the carrier `TsLean.Unknown` (a string, a number, a boolean, `null`, `undefined`, a literal of
 * one of them), a list of `unknown` when it is an array whose elements the checker types `any` or `unknown`
 * (`Array.isArray` narrows to `any[]`, whose elements are values of any kind: the carrier's own `arr` payload), else the
 * carrier itself (`object`, `object | null`, a `Record<string, unknown>` after a type predicate: still an `unknown` value,
 * inspected again or read as an object).
 *
 * An array whose elements the checker types otherwise (`v is number[]`, a user predicate) is refused TSL-E101 at a value
 * read: the carrier's list holds `unknown` elements, so an element read typed `number` would be an ill-typed `Unknown` in
 * Lean, and no check of the elements' kind is modelled. A value read narrowed to a union of primitive kinds (`string |
 * number`, after a predicate or after `typeof v === "string" || typeof v === "number"`) is refused TSL-E101 too: no one
 * constructor holds it. Neither refusal applies to an INSPECTION operand (`inspectionOperand`): an inspection reads the
 * value at the carrier, whatever the narrowing, so it keeps `UNKNOWN_TYPE`. */
function unknownReadType(ctx: LowerContext, node: Node, typed: TypeAt): TsirType | Diagnostic {
  if ("type" in typed) {
    const t = typed.type
    if (t.k === "str" || t.k === "num" || t.k === "bool" || t.k === "null" || t.k === "undef" || t.k === "lit" || isUnknownType(t)) return t
    if (t.k === "array") return isUnknownType(t.elem) ? t : inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseTypedArrayNarrowing(ctx, node)
    if (plainObjectSlotRead(ctx, node, t)) return t
  }
  const checker = certain(() => ctx.adapter.typeAt(node))
  // A union of kinds (`v is string | number`, `v is "a" | "b"`, `v is boolean | undefined`): no one constructor of the
  // carrier holds it, so a value read can be neither extracted at a kind nor kept as the carrier (the value would reach
  // a slot of that union, which has no conversion from the carrier). An inspection of it reads the carrier.
  if (checker !== undefined && primitiveUnion(ctx, checker)) return inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseUnionNarrowing(ctx, node)
  // The `array` fact is lazy (a native round trip): asked inside `certain`, a lost read keeps the carrier.
  const plainArray = checker === undefined ? undefined : certain(() => ctx.adapter.typeFacts(checker).has("array") && !ctx.adapter.typeFacts(checker).has("union"))
  if (checker === undefined || plainArray !== true) return UNKNOWN_TYPE
  // Only `any[]` (or `unknown[]`) is the carrier's list: the element type is read as one type argument, `any` or
  // `unknown`; anything else (or an unanswered query) is a typed array the carrier does not hold.
  const args = certain(() => ctx.adapter.typeArguments(checker))
  const element = args !== undefined && args.length === 1 ? args[0] : undefined
  const elementFacts = element === undefined ? undefined : certain(() => [...ctx.adapter.typeFacts(element)])
  const anyElements = elementFacts !== undefined && (elementFacts.includes("any") || elementFacts.includes("unknown")) && !elementFacts.includes("error")
  return anyElements ? { k: "array", elem: UNKNOWN_TYPE, readonly: false } : inspectionOperand(ctx, node) ? UNKNOWN_TYPE : refuseTypedArrayNarrowing(ctx, node)
}

/** Is the read `node`, narrowed by the checker to `Record<string, unknown>` (`t`: the plain `map` of the carrier, after a
 * user predicate `(v: unknown): v is Record<string, unknown>`), taken where the context demands that same plain object
 * (an argument of a parameter, a binding, a return typed `Record<string, unknown>`), T-P6-74? Then it is read at the plain object, which the translator
 * extracts from the carrier's `obj` constructor (`TsLean.Unknown.asObj`, a wrong narrowing a model failure). Every other
 * read keeps the carrier: an inspection, an own-key read (`Object.keys(v)`, `v[k]`) and a pass at `unknown` read the
 * value as it is. */
function plainObjectSlotRead(ctx: LowerContext, node: Node, t: TsirType): boolean {
  if (t.k !== "map" || t.plain !== true || t.key.k !== "str" || !isUnknownType(t.value)) return false
  // The checker's contextual type of a parenthesised read is its parentheses' own (`sizeOf((c))`, row `sizeIfPlainParen`).
  const slot = contextualType(ctx, node)
  return slot !== undefined && JSON.stringify(typeResolverOf(ctx).resolve(slot)) === JSON.stringify(t)
}

/** Is the read `node` the operand of an INSPECTION, a use that reads the value at the carrier whatever kind the checker
 * narrowed it to (T-P0-45, review F8): the operand of `typeof`, an operand of `===` / `!==` whose other operand is `null`
 * or `undefined`, or a value taken where the context accepts any value (an argument of `Array.isArray`, of a parameter
 * typed `unknown` or `any` such as a user predicate's or `includes` on a list of `unknown`, a value returned from a
 * function whose result is `unknown`, a member of a literal or an arm of a conditional that lands at `unknown`, T-P6-204,
 * T-P6-218: {@link landsAtUnknown}, as the checker gives a member of a literal at `unknown` no contextual type), or
 * the value of a `const`, which holds the carrier (`stmt.ts` `carriedType`, T-P6-215): the uses of the name are judged.
 * Parentheses are looked through. Any other read (a return at the narrowed type, the value of a
 * `let`, an argument of a typed parameter, a numeric or string operand) is a value read. */
function inspectionOperand(ctx: LowerContext, node: Node): boolean {
  let site = node
  let parent = certain(() => ctx.adapter.parentOf(site))
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    site = parent
    parent = certain(() => ctx.adapter.parentOf(site))
  }
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.TypeOfExpression) return true
  if (parent.kind === SyntaxKind.VariableDeclaration) return parent.parent !== undefined && bindingKind(parent.parent) === "const"
  if (parent.kind === SyntaxKind.BinaryExpression) {
    const view = parent as unknown as { operatorToken: { kind: SyntaxKind }; left: Node; right: Node }
    const operator = view.operatorToken.kind
    if (operator !== SyntaxKind.EqualsEqualsEqualsToken && operator !== SyntaxKind.ExclamationEqualsEqualsToken) return false
    const other = sameNode(view.left, site) ? view.right : view.left
    const otherType = certain(() => ctx.adapter.typeAt(other))
    if (otherType === undefined) return false
    const facts = ctx.adapter.typeFacts(otherType)
    return facts.has("null") || facts.has("undefined")
  }
  if (landsAtUnknown(ctx, node)) return true
  if (!takesTheValue(parent, site)) return false
  const contextual = certain(() => ctx.adapter.contextualType(site))
  return contextual !== undefined && ctx.adapter.typeFacts(contextual).has("any")
}

/** The checker's facts of a primitive kind: a string, a number, a boolean, a bigint, a symbol, `null`, `undefined`, or a
 * literal or enum member of one of them. */
const PRIMITIVE_FACTS: readonly TypeFact[] = [
  "string", "number", "boolean", "bigint", "literal", "null", "undefined", "void", "enum", "esSymbol",
  "stringLike", "numberLike", "booleanLike", "bigintLike", "enumLike", "esSymbolLike", "templateLiteral", "stringMapping",
]

/** Is `type` a union whose every member is of a primitive kind (`string | number`, `"a" | "b"`, `boolean | undefined`)?
 * A union with an object member (`object | null`, `{} | null`, `Record<string, unknown> | null`) is not: it is still
 * the carrier, inspected again. An unanswered query is no union of kinds (the read keeps the carrier). */
function primitiveUnion(ctx: LowerContext, type: CheckerType): boolean {
  // The flag facts are decoded eagerly (no native round trip: only `tuple` / `array` are lazy), so they need no `certain`.
  if (!ctx.adapter.typeFacts(type).has("union")) return false
  const parts = certain(() => ctx.adapter.unionParts(type))
  if (parts === undefined || parts.length === 0) return false
  return parts.every((part) => {
    const facts = ctx.adapter.typeFacts(part)
    return PRIMITIVE_FACTS.some((fact) => facts.has(fact))
  })
}

/** TSL-E101 for a value read of an `unknown` local narrowed to a union of primitive kinds (`string | number`). */
function refuseUnionNarrowing(ctx: LowerContext, node: Node): Diagnostic {
  return refuseUnknownUse(ctx, {
    reason: "an `unknown` value read as a value where it is narrowed to a union of kinds (`string | number`, `\"a\" | \"b\"`): the carrier extracts one kind at a time, so a value read (a return, a binding, a typed argument or operand) is admitted only where the value is narrowed to one kind (a string, a number, a boolean, `null`, `undefined` or one literal); an inspection (`typeof`, `=== null` / `=== undefined`, `Array.isArray`, a pass to an `unknown` parameter) reads it at any narrowing",
    span: ctxSpan(ctx, node),
  })
}

/** TSL-E101 for a value read of an `unknown` local narrowed to an array of typed elements (`v is number[]`). */
function refuseTypedArrayNarrowing(ctx: LowerContext, node: Node): Diagnostic {
  return refuseUnknownUse(ctx, {
    reason: "an `unknown` value read where a type predicate narrowed it to an array of typed elements (`v is number[]`): the carrier's list holds `unknown` elements, so only the `any[]` of `Array.isArray` is admitted",
    span: ctxSpan(ctx, node),
  })
}

/** The library constant a (possibly qualified) name reads, when its root
 * identifier is the ES library's own global by symbol (`isEsGlobalAt`). */
function libConstOf(ctx: LowerContext, qualified: string, node: Node): string | undefined {
  const model = constantBySpelling(qualified)?.id
  if (model === undefined) return undefined
  let root = node
  for (;;) {
    const expression = (root as unknown as { expression?: Node }).expression
    if (root.kind !== SyntaxKind.PropertyAccessExpression || expression === undefined) break
    root = expression
  }
  return isEsGlobalAt(ctx.adapter, root) ? model : undefined
}

/** The library constant that `receiver[keyNode]` reads at `key`, the string the program fixes (`Math["PI"]`, T-P6-235): the one
 * `receiver.key` reads ({@link libConstOf}). `undefined` when that names none. */
function libConstByKey(ctx: LowerContext, node: Node, receiver: Node, key: string, keyNode: Node): Lowered | undefined {
  const qualifier = qualifiedText(receiver)
  const model = qualifier === undefined ? undefined : libConstOf(ctx, `${qualifier}.${key}`, receiver)
  if (model === undefined) return undefined
  const name = literalKeyOf(ctx, keyNode, LIBRARY_KEY)
  return typeof name === "string" ? libConst(ctx, node, model) : name
}

/** Why a reference resolves to nothing the program holds: an ambient value
 * (declared in a `.d.ts` or with `declare`: the host provides it, its value is
 * not in the program), a local outside its TSIR scope (a binding read from
 * another `case`, or in its own initializer), or none of these. */
function unresolvedDetail(ctx: LowerContext, node: Node, shorthand: Node | undefined, what: string): string {
  const at = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))
  const symbol = at === undefined ? undefined : certain(() => ctx.adapter.canonicalSymbol(at))
  const paths = symbol === undefined ? [] : ctx.adapter.declarationPaths(symbol)
  if (paths.length > 0 && paths.every((path) => path.endsWith(".d.ts"))) {
    return `${what} names an ambient declaration (a .d.ts value the host provides): its value is not in the program`
  }
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  // Declaration paths are the checker's canonical (case-folded) spelling.
  if (declaration !== undefined && certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.toLowerCase() === ctx.sf.fileName.toLowerCase()) {
    const local =
      declaration.kind === SyntaxKind.Parameter ||
      declaration.kind === SyntaxKind.BindingElement ||
      (declaration.kind === SyntaxKind.VariableDeclaration && declaration.parent?.parent?.parent?.kind !== SyntaxKind.SourceFile)
    if (local) return `${what} names a local outside the scope its lowered binding has (read in its own initializer, or from another switch case)`
  }
  return `${what} does not resolve to a local or a collected declaration`
}

/** The declared (un-narrowed) type of the symbol an identifier names, when it
 * maps without a diagnostic. */
function declaredTypeOf(ctx: LowerContext, node: Node, shorthand?: Node): TsirType | undefined {
  // At a shorthand property `{ x }` the symbol at the name is the PROPERTY, typed as the narrowed value: the local's
  // own symbol is the shorthand's value symbol.
  const symbol = certain(() => (shorthand === undefined ? ctx.adapter.symbolAt(node) : ctx.adapter.shorthandValueSymbol(shorthand)))
  return symbol === undefined ? undefined : declaredSymbolType(ctx, symbol, node)
}

/** The type a read `node` of a field (by its name or by a key of a union) or of an element is recorded at: the checker's (`typed`),
 * or, where the checker narrowed the place to a type with no TSIR shape, the type `declared` the place is declared at, without the
 * nils that are gone (T-P6-253), as for a name. The operand of a `!` is one too: its value is the operand's (`x!` on a
 * `T | undefined` is a `T & {}`). A type that holds `any`, what `Array.isArray` leaves of an `object`, is refused as an `any`
 * (ADR-EL-006 clause (d)). */
function placeReadType(ctx: LowerContext, node: Node, typed: TypeAt, declared: TsirType | undefined): TsirType {
  if ("type" in typed || declared === undefined || typed.refusal.code === "TSL-E100") return deferredType(typed)
  return withoutLostNils(ctx, declared, typeAtHandle(ctx, node))
}

/** The type the read `obj.name` is declared at, by the record `obj` is of: the field's, with the `undefined` of an optional chain.
 * `undefined` where the variants of a union declare it at different types, and for an `unknown`, whose reads have a rule of their
 * own ({@link unknownReadType}). */
function declaredFieldType(ctx: LowerContext, obj: TsirExpr, name: string, optionalChain: boolean): TsirType | undefined {
  if (isTypeDiagnostic(obj.type)) return undefined
  const fields = recordsOf(presentType(ctx, obj.type), declarations(ctx.types)).map((record) => record.fields.find((field) => field.name === name))
  return agreedRead(fields.map((field) => (field === undefined ? undefined : fieldValueType(field))), optionalChain)
}

/** The type a read of one of several places is declared at ({@link declaredRead}), where all of them are declared at one type. */
function agreedRead(places: readonly (TsirType | undefined)[], mayBeAbsent: boolean): TsirType | undefined {
  const [first] = places
  if (first === undefined || places.some((place) => place === undefined || typeKey(place) !== typeKey(first))) return undefined
  return declaredRead(first, mayBeAbsent)
}

/** The type the read `arr[index]` is declared at: a member of a tuple, an element of an array or a code unit of a text, which is
 * `undefined` out of range. `undefined` for any other receiver, and for an `unknown`. */
function declaredElementType(ctx: LowerContext, arr: TsirExpr, index: TsirExpr, optionalChain: boolean): TsirType | undefined {
  if (isTypeDiagnostic(arr.type)) return undefined
  const receiver = presentType(ctx, arr.type)
  if (receiver.k === "tuple") {
    const member = index.k === "lit" && typeof index.value === "number" ? receiver.elems[index.value] : undefined
    return member === undefined ? undefined : declaredRead(member, optionalChain)
  }
  if (receiver.k === "array") return declaredRead(receiver.elem, true)
  return receiver.k === "str" ? declaredRead(receiver, true) : undefined
}

/** The type of a read of a place that holds `held`, or `undefined` where it may be absent; `undefined` for an `unknown`. */
function declaredRead(held: TsirType, mayBeAbsent: boolean): TsirType | undefined {
  if (isUnknownType(optionPayload(held))) return undefined
  return mayBeAbsent ? orUndefined(held) : held
}

/** The type `declared` of a place, without each nil that no value of `narrowed`, the checker's type of a read of the place, is
 * (T-P6-253): the read of `string | undefined` where a predicate claims `string & { … }` is one of the present value, as where
 * it claims `string`, and a false claim is a model failure. */
function withoutLostNils(ctx: LowerContext, declared: TsirType, narrowed: CheckerType): TsirType {
  // An option of an option (`T | undefined`, `T` bound to `string | undefined`) has no emission: the translator refuses the read.
  if (declared.k !== "option" || absentKinds(declared.some).size > 0) return declared
  const undef = declared.none !== "null" && admitsNil(ctx, narrowed, "undefined")
  const nul = declared.none !== "undef" && admitsNil(ctx, narrowed, "null")
  return undef || nul ? { ...declared, none: undef && nul ? "both" : undef ? "undef" : "null" } : declared.some
}

/** Can a value of the checker type `type` be `nil`? Asked of the whole type, whatever its kind: a value of a union is one of some
 * member, and a value of an intersection is one of every member, so `T & {}` and `string & { … }` hold no nil. A type parameter
 * holds what it is bound to in the instance being lowered. `never` (nothing is known of the value) and a form the checker left
 * unresolved may hold it. */
function admitsNil(ctx: LowerContext, type: CheckerType, nil: "undefined" | "null"): boolean {
  const { adapter } = ctx
  const whole = throughSubstitution(adapter, type)
  const facts = adapter.typeFacts(whole)
  if (facts.has("union")) return certain(() => adapter.unionParts(whole)).some((part) => admitsNil(ctx, part, nil))
  if (facts.has("intersection")) return certain(() => adapter.intersectionParts(whole)).every((part) => admitsNil(ctx, part, nil))
  if (facts.has("typeParameter")) {
    const symbol = certain(() => adapter.typeSymbol(whole))
    const bound = symbol === undefined ? undefined : ctx.types.typeBindings?.get(adapter.symbolId(symbol))
    return bound === undefined || absentKinds(bound).has(nil === "null" ? "null" : "undef")
  }
  return facts.has(nil) || NIL_UNDECIDED.some((fact) => facts.has(fact))
}

/** The facts of a type that does not say whether a value of it is a nil. An error type has the `any` fact too. */
const NIL_UNDECIDED: readonly TypeFact[] = ["void", "any", "unknown", "never", "indexedAccess", "conditional"]

/** The type `symbol` is declared at, mapped at `node`; `undefined` where it has no TSIR shape. */
function declaredSymbolType(ctx: LowerContext, symbol: SymbolRef, node: Node): TsirType | undefined {
  const declared = certain(() => ctx.adapter.typeOfSymbol(symbol))
  if (declared === undefined) return undefined
  const mapped = mapType(ctx.types, declared, node, 0)
  return isTypeDiagnostic(mapped) ? undefined : mapped
}

function libConst(ctx: LowerContext, node: Node, model: string): Lowered {
  const type = deferredType(typeAt(ctx, node))
  return { k: "libConst", model: model as never, type, span: ctxSpan(ctx, node) }
}

export function qualifiedText(node: Node): string | undefined {
  const view = node as unknown as {
    text?: string
    expression?: Node
    name?: Node
  }
  if (view.text !== undefined) return view.text
  if (view.expression !== undefined && view.name !== undefined) {
    const base = qualifiedText(view.expression)
    const prop = qualifiedText(view.name)
    if (base !== undefined && prop !== undefined) return `${base}.${prop}`
  }
  return undefined
}

function lowerPropertyAccess(ctx: LowerContext, node: Node): Lowered {
  const qualified = qualifiedText(node)
  if (qualified !== undefined) {
    const model = libConstOf(ctx, qualified, node)
    if (model !== undefined) return libConst(ctx, node, model)
  }
  // Effect module values and service-tag members (Effect adapter, T-P5-02).
  const effectMember = refuseEffectMember(ctx, node)
  if (effectMember !== undefined) return effectMember
  const view = node as unknown as { expression: Node; name: Node; questionDotToken?: unknown }
  const optionalChain = view.questionDotToken !== undefined
  const name = (view.name as unknown as { text: string }).text
  // A property access reaches here only as a VALUE read: a call of a built-in method never lowers its callee as an expression
  // (`lowerCall` reads the row), so a method of the library read here is a detached one (T-FLOW-17).
  const detached = detachedLibraryMethod(ctx, node, name)
  if (detached !== undefined) return refuseExpr(ctx, "TSL-E214", node, detached)
  const obj = lowerExpr(ctx, view.expression)
  if (isDiagnostic(obj)) return obj
  return lowerMemberRead(ctx, node, view.expression, obj, name, optionalChain)
}

/** The read `node` of the member `name` of `receiver`, lowered to `obj`: `x.length` and `x?.length`, and of a value of the library
 * `x["length"]`, `x?.["length"]` and `x[K]` too (T-P6-235). */
function lowerMemberRead(ctx: LowerContext, node: Node, receiver: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered {
  const errorRead = refuseErrorValueRead(ctx, node, obj, name)
  if (errorRead !== undefined) return errorRead
  const functionProperty = refuseFunctionProperty(ctx, node, obj, name)
  if (functionProperty !== undefined) return functionProperty
  const plainRead = refusePlainObjectRead(ctx, node, obj, name, optionalChain)
  if (plainRead !== undefined) return plainRead
  // A read of a union of primitive members (T-P6-22): only `length`, shared by a string and an array, lowers.
  if (optionalTypeofUnion(ctx, obj.type)) return refuseExpr(ctx, "TSL-E214", node, `\`?.${name}\` read on an optional union of primitive members: test it against \`undefined\` first, then read the member`)
  const union = typeofUnionDeclOf(ctx, obj.type)
  if (union !== undefined) {
    if (name !== "length") return refuseExpr(ctx, "TSL-E214", node, `\`.${name}\` read on a union of primitive members: only \`length\` of a union of a string and an array of strings is read without narrowing; narrow it with \`typeof\` or \`Array.isArray\` first`)
    // `x?.length` on the union itself (never absent) reads as `x.length`.
    return lowerSharedMemberRead(ctx, node, obj, union, deferredType(typeAt(ctx, node)), (member, type) => ({ k: "field", obj: member, name, optionalChain: false, type, span: ctxSpan(ctx, node) }))
  }
  const accessor = lowerAccessorRead(ctx, node, receiver, obj, name, optionalChain)
  if (accessor !== undefined) return accessor
  const dataMember = refuseDataClassMember(ctx, node, obj, name)
  if (dataMember !== undefined) return dataMember
  // A property of a string-keyed plain object (T-P2-158) is read through its index signature: with
  // `noUncheckedIndexedAccess` off the checker types `m.k` as the value, as it types `m[k]`, so the read follows the
  // element read's rule (T-P6-27).
  if (plainObjectReceiver(ctx, obj) && !flagEvidence(ctx).indexReads) {
    const type = deferredType(typeAt(ctx, node))
    const read = uncheckedIndexReadType(ctx, node, obj, type, () => useTakesAbsent(ctx, node))
    if (read !== type && "code" in read) return read
    return { k: "field", obj, name, optionalChain, type: read, span: ctxSpan(ctx, node) }
  }
  return lowerFieldRead(ctx, node, receiver, obj, name, optionalChain)
}

/** The member `name` that the member access `node` reads. The checker has a symbol for a name only: a key is looked up in the type of
 * the receiver, its nils left out, as the checker looks a name up (`propertyNamed`, the library's type of a primitive included). */
function memberRead(ctx: LowerContext, node: Node, name: string): SymbolRef | undefined {
  if (node.kind === SyntaxKind.PropertyAccessExpression) return certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
  const receiver = presentReceiver(ctx, (node as unknown as { readonly expression: Node }).expression)
  return receiver === undefined ? undefined : certain(() => ctx.adapter.propertyNamed(receiver, name))
}

/** The built-in the member access `node` reads as `name`, by the resolved origin of the member. */
function builtinRead(ctx: LowerContext, node: Node, name: string): BuiltinRef | undefined {
  const member = node.kind === SyntaxKind.PropertyAccessExpression ? undefined : memberRead(ctx, node, name)
  const origin = resolveOrigin(ctx.adapter, ctx.program, node, member)
  return origin === undefined ? undefined : builtinRefOfOrigin(origin)
}

/** The read `node` of the field `name` of a record, `obj` the lowered `receiver`: the one rule of `o.f`, `o?.f`, `o["f"]` and
 * `o?.["f"]` (T-P6-214). A field that is the `unknown` carrier (T-P0-79, `frame.value` of `{ readonly value: unknown; … }`) is
 * read like a local declared `unknown`, at the kind the checker narrowed it to, through a `?.` too (T-P6-210). Any other field is
 * read at the checker's type of it, or at the type it is declared at ({@link placeReadType}). */
function lowerFieldRead(ctx: LowerContext, node: Node, receiver: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered {
  if (carrierField(ctx, obj, name)) {
    const read = unknownReadType(ctx, node, typeAt(ctx, node))
    return "code" in read ? read : { k: "field", obj, name, optionalChain, type: read, span: ctxSpan(ctx, node) }
  }
  const type = placeReadType(ctx, node, typeAt(ctx, node), declaredFieldType(ctx, obj, name, optionalChain))
  return { k: "field", obj: atOpenRecord(ctx, receiver, obj, name, type), name, optionalChain, type: wholeAtOpenRecord(ctx, node, type), span: ctxSpan(ctx, node) }
}

/** The symbol that declares the place `node` reads (parentheses skipped): a name's, or a member's ({@link memberSymbol}). */
function placeSymbol(ctx: LowerContext, node: Node): SymbolRef | undefined {
  const place = stripParens(node)
  return place.kind === SyntaxKind.Identifier ? certain(() => ctx.adapter.symbolAt(place)) : memberSymbol(ctx, place)
}

/** The checker's type of the receiver `expression` of a member access, its nils left out. */
function presentReceiver(ctx: LowerContext, expression: Node): CheckerType | undefined {
  const receiver = certain(() => ctx.adapter.typeAt(expression))
  return receiver === undefined ? undefined : certain(() => ctx.adapter.nonNullable(receiver))
}

/** The property `name` of the receiver of a member access, its nils left out; `undefined` where its type declares none, and for a
 * member of a tuple, which the checker lists as a property and which is no field. */
function receiverProperty(ctx: LowerContext, expression: Node, name: string): SymbolRef | undefined {
  const record = presentReceiver(ctx, expression)
  if (record === undefined || certain(() => ctx.adapter.typeFacts(record).has("tuple"))) return undefined
  return certain(() => ctx.adapter.properties(record)).find((property) => ctx.adapter.symbolName(property) === name)
}

/** The property the member access `node` reads, by its name (`o.f`, `o?.f`) or by a key the program fixes (`o["f"]`, `o?.[K]`,
 * T-P6-214): the checker narrows both spellings as one place, but has a symbol for a name only, so the key is looked up in the
 * receiver's type, its nils left out. `undefined` for any other node, a key the receiver declares no property at (an element of an
 * array), and a member of a tuple, which the checker lists as a property and which is no field. */
function memberSymbol(ctx: LowerContext, node: Node): SymbolRef | undefined {
  if (node.kind === SyntaxKind.PropertyAccessExpression) return certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
  if (node.kind !== SyntaxKind.ElementAccessExpression) return undefined
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const key = constantKeyValue(ctx, view.argumentExpression, 0)
  return typeof key === "object" ? undefined : receiverProperty(ctx, view.expression, String(key))
}

/** The properties the member access `node` may read: {@link memberSymbol}'s, or each one a key of a union of literals names
 * (`t[k]` with `k: "a" | "b"`, T-P6-224). */
function memberSymbols(ctx: LowerContext, node: Node): readonly SymbolRef[] {
  const one = memberSymbol(ctx, node)
  if (one !== undefined || node.kind !== SyntaxKind.ElementAccessExpression) return one === undefined ? [] : [one]
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node }
  const keys = literalUnionMembers(ctx, view.argumentExpression)
  return typeof keys === "string" ? [] : keys.flatMap((key) => receiverProperty(ctx, view.expression, String(key)) ?? [])
}

/** The open record the place `node` reads is declared at, absent or not, alone or beside primitives (T-P6-160). */
function declaredOpenRecord(ctx: LowerContext, node: Node): ReturnType<typeof openRecordOf> {
  const place = placeSymbol(ctx, node)
  const declared = place === undefined ? undefined : declaredSymbolType(ctx, place, node)
  return declared === undefined ? undefined : openRecordOf(declared, declarations(ctx.types))
}

/** The type of the whole read `node`, which the checker types `type`: the open record its place is declared at (records with no
 * tag, T-P6-160) where the checker narrowed it to a member and the context takes the union itself, so that nothing reads the
 * narrowing: `f(x)` with `f: (x: StyleObj) => …` after `const x: StyleObj = { date }` (T-P6-178). Else `type`, as for the
 * value an object spread takes ({@link isSpread}). */
function wholeAtOpenRecord(ctx: LowerContext, node: Node, type: TsirType): TsirType {
  const decls = declarations(ctx.types)
  const record = isTypeDiagnostic(type) ? undefined : recordOf(type, decls)
  const open = record === undefined ? undefined : declaredOpenRecord(ctx, node)
  if (record === undefined || open === undefined || open.id === record.id || isSpread(ctx, node)) return type
  const context = contextualType(ctx, node)
  return context !== undefined && openRecordOf(context, decls)?.id === open.id ? { k: "ref", decl: open.id } : type
}

/** Is the value of `node` what an object spread takes: `{ ...x }`, also under parentheses, `satisfies`, `!`, a conditional or
 * an operator that gives an operand's value? The checker gives `x` there the contextual type of the literal, but it types the
 * literal from the narrowed `x`, so the narrowing is read: the literal has the keys of the member only (T-P6-178). An `as`
 * types the value anew and ends the search. */
function isSpread(ctx: LowerContext, node: Node): boolean {
  const { parent } = useOf(ctx, node)
  switch (parent?.kind) {
    case SyntaxKind.SpreadAssignment:
      return true
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.NonNullExpression:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.BinaryExpression:
      return isSpread(ctx, parent)
    default:
      return false
  }
}

/** The receiver `obj` of a read `node.name` typed `read`, at the open record the place is declared at (records with no tag,
 * T-P6-160) where the checker narrowed it: `x.date` after `"date" in x`, after `const x: StyleObj = { date }` or after a type
 * predicate (T-P6-178). The narrowed member has no value of its own in the model, so the field is read from the record, as
 * the present field: the translator unwraps it, and a wrong narrowing is a model failure. Any other receiver, one
 * that may be absent (`x?.f`), and a read at another type than the field's, is returned as it is (`narrowedOpenRecord`, `ownership/exact.ts`, refuses it). */
function atOpenRecord(ctx: LowerContext, node: Node, obj: TsirExpr, name: string, read: TsirType): TsirExpr {
  if (isTypeDiagnostic(obj.type) || isTypeDiagnostic(read) || recordOf(obj.type, declarations(ctx.types)) === undefined) return obj
  const open = declaredOpenRecord(ctx, node)
  const slot = open?.fields.find((field) => field.name === name)
  if (open === undefined || slot === undefined) return obj
  const held = slot.optional ? optionPayload(fieldValueType(slot)) : slot.type
  return typeKey(held) === typeKey(read) ? { ...obj, type: { k: "ref", decl: open.id } } : obj
}

/** Is `node` (`o.f`, `o?.["f"]`, {@link memberSymbol}) a read of a property DECLARED as a required `unknown`, the field the type
 * mapper maps to the carrier in a holder record (T-P0-79)? Judged on the property's declaration, without lowering `o`: where `o`'s
 * type is no holder record (an interface, an alias), it is refused TSL-E101 when `o` lowers. A key of a union that names one such
 * property reads an `unknown` value, whatever the others are ({@link literalUnionKeyedRead}, T-P6-224). */
function carrierFieldDeclared(ctx: LowerContext, node: Node): boolean {
  const symbols = memberSymbols(ctx, node)
  return symbols.some((symbol) => {
    if (ctx.adapter.symbolFacts(symbol).has("optional")) return false
    const declared = propertyType(ctx, symbol)
    return declared !== undefined && ctx.adapter.typeFacts(declared).has("unknown")
  })
}

/** The checker's type of a property, no test counted. */
function propertyType(ctx: LowerContext, property: SymbolRef): CheckerType | undefined {
  return certain(() => ctx.adapter.typeOfSymbol(property))
}

/** Is `obj.name` a field the type mapper typed as the `unknown` carrier (a required field typed exactly `unknown` of an
 * anonymous record, `types.ts#mapPropertyField`, T-P0-79)? The record may be absent, under an optional chain: the read is
 * then `undefined`, one of the carrier's own values (T-P6-210). */
function carrierField(ctx: LowerContext, obj: TsirExpr, name: string): boolean {
  if ("code" in obj.type) return false
  const decls = declarations(ctx.types)
  const held = unaliased(obj.type, decls)
  const record = recordOf(held.k === "option" ? unaliased(held.some, decls) : held, decls)
  const field = record?.fields.find((f) => f.name === name)
  return field !== undefined && isUnknownType(field.type)
}

/** A read of a property of a function value (`f.length`, `f.name`, `f["v"]`, `g?.length`) is refused, located
 * (T-P0-68): the model holds a function as a Lean function, which has no properties, so the read has no meaning to emit
 * (the projection `f.v` does not elaborate). The ES properties of a function instance (`length`, `name`, `prototype`)
 * are not modelled, and a TypeScript expando property (`f.v = 5` at module level) is module state the model does not
 * hold: a model of the read would read one value of it, where JavaScript reads the last one written. A call of a
 * method of the function (`f.call`, `f.bind`) never lowers its callee here. */
function refuseFunctionProperty(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Diagnostic | undefined {
  if ("code" in obj.type) return undefined
  const decls = declarations(ctx.types)
  const receiver = unaliased(obj.type, decls)
  const fn = receiver.k === "option" ? unaliased(receiver.some, decls) : receiver
  if (fn.k !== "fn") return undefined
  const what = name === undefined ? "an element" : `\`.${name}\``
  return refuseExpr(ctx, "TSL-E214", node, `${what} read as a property of a function value: the model holds a function as a function, without properties (\`length\`, \`name\` and properties assigned to a function are not modelled)`)
}

/** The `map` a receiver holds (aliases followed, through an option), or `undefined` when it holds none. */
function heldMap(ctx: LowerContext, obj: TsirExpr): Extract<TsirType, { readonly k: "map" }> | undefined {
  if ("code" in obj.type) return undefined
  const decls = declarations(ctx.types)
  const receiver = unaliased(obj.type, decls)
  const held = receiver.k === "option" ? unaliased(receiver.some, decls) : receiver
  return held.k === "map" ? held : undefined
}

/** Is the receiver a string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`: a `map` marked `plain`,
 * T-P2-158), or an option of one through an optional chain? */
function plainObjectReceiver(ctx: LowerContext, obj: TsirExpr): boolean {
  return heldMap(ctx, obj)?.plain === true
}

/** A property read of a receiver whose TSIR type is a `map` (T-P2-143, T-P2-158). On a string-keyed plain object
 * (`Record<string, V>` or an index signature `{ [k: string]: V }`, the `map` marked `plain`), `m[k]`, `m.k`, `m?.[k]`
 * and `m?.k` are modelled own-property reads (`TsLean.JsMap.ownGetM`): an own key reads its value, and a key the object
 * does not own that `Object.prototype` defines (`toString`, `constructor`, `__proto__`, …) is a model failure, never
 * `undefined`. On an ES `Map` (no marker) the only read kept is a built-in instance member (`Map#size`), selected by
 * resolved origin, never by spelling; any other is refused, located: a `Map` holds its entries apart from its
 * properties. */
function refusePlainObjectRead(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined, optionalChain: boolean): Diagnostic | undefined {
  const held = heldMap(ctx, obj)
  if (held === undefined || held.plain === true) return refuseAddedMember(ctx, node, obj, name)
  const ref = name === undefined ? undefined : builtinRead(ctx, node, name)
  if (ref !== undefined && ref.placement === "instance") return undefined
  const spelled = name === undefined ? (optionalChain ? "`?.[…]`" : "`[…]`") : `\`${optionalChain ? "?." : "."}${name}\``
  return refuseExpr(
    ctx,
    "TSL-E214",
    node,
    `${spelled} read as a property of an ES \`Map\`: a \`Map\` holds its entries apart from its properties, and of an ES \`Map\` only the built-in members are read (\`get\`, \`has\`, \`size\`, …)`,
  )
}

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

/** Does the model hold a field `name` in every record a value of type `type` is: one record, or each variant of a union? The tag of a
 * union is a field of each of its variants, which their records leave to the union. */
function declaresField(ctx: LowerContext, type: TsirType, name: string): boolean {
  const records = recordsOf(type, declarations(ctx.types))
  return records.length > 0 && records.every((record) => record.fields.some((field) => field.name === name) || variantTagFields(ctx.types, record.id).has(name))
}

/** A read of a member that the program, or a package, adds to a type of the ES library or of another package (`xs.isEmpty` after
 * `interface Array<T> { isEmpty: boolean }` merges with the library's, T-P6-206), refused, located: the value is made without such a
 * member, so the read has no meaning to emit (the projection `xs.isEmpty` would be Lean's own). On an object of the program it is a
 * member of `Object`, which the value's own type does not have ({@link memberSources}). */
function refuseAddedMember(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Diagnostic | undefined {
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

/** The key of an element read `m[k]` of a string-keyed plain object (T-P2-158) is a property name: a string. A key of
 * another type (`m[0]`, which JavaScript converts with ToPropertyKey) is refused, located at the key. */
function refusePlainObjectKey(ctx: LowerContext, obj: TsirExpr, keyNode: Node, key: TsirExpr): Diagnostic | undefined {
  if (!plainObjectReceiver(ctx, obj) || "code" in key.type) return undefined
  const decls = declarations(ctx.types)
  const resolved = unaliased(key.type, decls)
  if (resolved.k === "str" || (resolved.k === "lit" && typeof resolved.value === "string")) return undefined
  return refuseExpr(ctx, "TSL-E214", keyNode, "an element read of a string-keyed plain object (`Record<string, V>`) at a key that is not a string: JavaScript converts the key to a property name (ToPropertyKey), which the model does not")
}

/** The reason `node` is refused when it names an instance METHOD of the ES library and is read as a value instead of
 * called (`const p = xs.indexOf; p(1)`, `ys.map(xs.indexOf)`), or `undefined` when it is not one. JavaScript binds
 * `this` at the call (`p(1)` throws a `TypeError`: `this` is undefined), the model has no receiver to bind, and the
 * Lean projection `xs.indexOf` does not exist, so the read has no meaning to emit. Selected by the resolved origin
 * and the symbol's kind, never by spelling: a user record's field of function type, a library property
 * (`length`) and a static member are not this (T-FLOW-17). */
function detachedLibraryMethod(ctx: LowerContext, node: Node, name: string): string | undefined {
  const ref = builtinRead(ctx, node, name)
  if (ref === undefined || ref.placement !== "instance") return undefined
  const symbol = memberRead(ctx, node, name)
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("method")) return undefined
  return `\`.${ref.member}\` read as a value: a built-in method is bound to its receiver only at the call, so a detached method has no meaning in the model`
}

/** A member read of the modelled error value (`new Error(m).message`, `e["name"]`, T-P6-17) is refused, located: the value
 * is the error record's `tsl-value/0` view (an opaque TSIR type, carried as `TsLean.TslValue`), which no field projection
 * reads; the record's `name` and `message` are what a thrown error carries out of the function. */
/** The own properties of a match array (ECMA-262 §22.2.7.2 steps 22–24, §22.2.7.8 `indices`), which the carrier does not
 * hold (T-P6-44). */
const MATCH_ARRAY_PROPERTIES: ReadonlySet<string> = new Set(["index", "input", "groups", "indices"])

function refuseErrorValueRead(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Lowered | undefined {
  if (isRegExpValueType(obj.type)) {
    // A member read of the modelled regular expression (`/a/.source`, `re.lastIndex`, `re["flags"]`, T-P6-07) is refused the
    // same way: the value is opaque to TSIR (`TsLean.RegExp`), no field projection reads it, and its members the model runs
    // are call forms (EL-COMP-012 §6.1).
    return refuseExpr(ctx, "TSL-E214", node, `a member read${name === undefined ? "" : ` (\`.${name}\`)`} of a regular expression: the modelled value is read only by its call forms (\`test\`, and \`replace\`/\`split\` taking it)`)
  }
  if (name !== undefined && MATCH_ARRAY_PROPERTIES.has(name)) {
    // A match array's own properties (`m.index`, `m.input`, `m.groups`, `m.indices`, T-P6-44): the carrier is the array of
    // the match and its captures (`REGEXP_MATCH_ARRAY_TYPE`), without them. An array has no property of these names, so
    // the read is a match array's (or a user type's the mapper made an array, which has none either).
    const decls = declarations(ctx.types)
    const resolved = unaliased(obj.type, decls)
    const payload = resolved.k === "option" ? unaliased(resolved.some, decls) : resolved
    if (payload.k === "array") {
      return refuseExpr(ctx, "TSL-E214", node, `a read of \`.${name}\` of a match array: the model carries the matched substring and the captures, not the array's \`index\`, \`input\`, \`groups\` and \`indices\` properties`)
    }
  }
  if (!isErrorValueType(obj.type)) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `a member read${name === undefined ? "" : ` (\`.${name}\`)`} of an error value \`new Error(...)\` built: the error record is thrown, not read in the program`)
}

/** The subject of the `TSL-E214` details of a key of a value of the library. */
const LIBRARY_KEY = "element access key on a value of the library"

/** Is `obj` a value whose members its own type declares, and are not those of a type of the library: a record, a union of records, a
 * plain object, or an `unknown` value (whose keys are read as properties, T-P0-45)? */
function hasOwnKeys(ctx: LowerContext, obj: TsirExpr): boolean {
  if (isTypeDiagnostic(obj.type)) return true
  const holder = declaredHolder(ctx, presentType(ctx, obj.type))
  return (holder !== undefined && holder.k !== "enum" && holder.k !== "typeofUnion") || plainObjectReceiver(ctx, obj) || isUnknownType(presentType(ctx, obj.type))
}

/** Can a value of `type` be a string: a key of that type names a property. */
function holdsText(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return false
  const members = typeofUnionDeclOf(ctx, type)?.members ?? [unaliased(type, declarations(ctx.types))]
  return members.some((member) => typeofTagOfMember(member, (id) => declarations(ctx.types).get(id)?.k === "enum") === "string")
}

/** The number whose text `key` is (`"0"`, `"-1"`): JavaScript makes a text of every key (ECMA-262 ToPropertyKey), so `xs["0"]` is
 * `xs[0]`. `undefined` for any other text (`"length"`, `"01"`), which names a member. */
function numberOfKey(key: string): number | undefined {
  const value = Number(key)
  return Number.isFinite(value) && String(value) === key ? value : undefined
}

/** The member `name` of the value `obj` of the library, which `node` reads by a key: the read with a dot. */
function lowerKeyedMember(ctx: LowerContext, node: Node, obj: TsirExpr, name: string): Lowered {
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node; readonly questionDotToken?: unknown }
  const detached = detachedLibraryMethod(ctx, node, name)
  if (detached !== undefined) return refuseExpr(ctx, "TSL-E214", node, detached)
  // `xs["NaN"]`: the checker takes it for a number, and it names no member.
  if (memberRead(ctx, node, name) === undefined) return refuseExpr(ctx, "TSL-E214", view.argumentExpression, `${LIBRARY_KEY} that names no member of it: ${JSON.stringify(name)}`)
  return lowerMemberRead(ctx, node, view.expression, obj, name, view.questionDotToken !== undefined)
}

/** The index of an element read of a value of the library: the number a string `key` is the text of, else the lowered key, which is
 * refused where it may be a string. */
function lowerLibraryIndex(ctx: LowerContext, keyNode: Node, key: string | number | NotConstant): Lowered {
  const position = typeof key === "string" ? numberOfKey(key) : undefined
  if (position !== undefined) return { k: "lit", value: position, type: { k: "lit", value: position }, span: ctxSpan(ctx, keyNode) }
  const index = lowerExpr(ctx, keyNode)
  if (isDiagnostic(index) || typeof key !== "object" || !holdsText(ctx, index.type)) return index
  return refuseExpr(ctx, "TSL-E214", keyNode, `${LIBRARY_KEY} that may be a string the program's constants do not fix: ${key.why} — a string names a member, and which one is not known`)
}

/** `x[e]`. Where the program fixes `e` as a string, a value of the library has one rule for both spellings (T-P6-235): the text of a
 * number reads the element at that number ({@link lowerLibraryIndex}), and any other text names the member that the same read with a
 * dot names ({@link lowerKeyedMember}). A string the program does not fix may name any member, and is refused at the key, as on a record. */
function lowerElementAccess(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; argumentExpression: Node; questionDotToken?: unknown }
  const key = constantKeyValue(ctx, view.argumentExpression, 0)
  if (typeof key === "string") {
    const constant = libConstByKey(ctx, node, view.expression, key, view.argumentExpression)
    if (constant !== undefined) return constant
  }
  const arr = lowerExpr(ctx, view.expression)
  if (isDiagnostic(arr)) return arr
  // An opaque value is refused whatever the key, before any query of its type.
  const errorRead = refuseErrorValueRead(ctx, node, arr, typeof key === "string" ? key : undefined)
  if (errorRead !== undefined) return errorRead
  const isLibraryValue = !hasOwnKeys(ctx, arr)
  if (isLibraryValue && typeof key === "string") {
    const name = literalKeyOf(ctx, view.argumentExpression, LIBRARY_KEY)
    if (typeof name !== "string") return name
    if (numberOfKey(name) === undefined) return lowerKeyedMember(ctx, node, arr, name)
  }
  const functionProperty = refuseFunctionProperty(ctx, node, arr, undefined)
  if (functionProperty !== undefined) return functionProperty
  const plainRead = refusePlainObjectRead(ctx, node, arr, undefined, view.questionDotToken !== undefined)
  if (plainRead !== undefined) return plainRead
  // An element read of a union of a string and an array of strings (T-P6-22): a code unit or an element, per member.
  if (optionalTypeofUnion(ctx, arr.type)) return refuseExpr(ctx, "TSL-E214", node, "`?.[…]` read on an optional union of primitive members: test it against `undefined` first, then read the element")
  const union = typeofUnionDeclOf(ctx, arr.type)
  if (union !== undefined) {
    const index = lowerLibraryIndex(ctx, view.argumentExpression, key)
    return isDiagnostic(index) ? index : lowerSharedElementRead(ctx, node, arr, union, index)
  }
  const keyed = literalUnionKeyedRead(ctx, node, arr, view.expression, view.argumentExpression, view.questionDotToken !== undefined)
  if (keyed !== undefined) return keyed
  const name = recordElementKey(ctx, node, arr, view.argumentExpression, READ_KEY_ALSO)
  if (name !== undefined) {
    if (typeof name !== "string") return name
    return lowerFieldRead(ctx, node, view.expression, arr, name, view.questionDotToken !== undefined)
  }
  const index = isLibraryValue ? lowerLibraryIndex(ctx, view.argumentExpression, key) : lowerExpr(ctx, view.argumentExpression)
  if (isDiagnostic(index)) return index
  const plainKey = refusePlainObjectKey(ctx, arr, view.argumentExpression, index)
  if (plainKey !== undefined) return plainKey
  const checked = elementReadType(ctx, node, arr, index, view.questionDotToken !== undefined)
  if (checked.refused !== undefined) return checked.refused
  const read: TsirExpr = { k: "index", arr, index, type: checked.type, span: ctxSpan(ctx, node) }
  if (flagEvidence(ctx).indexReads) return read
  const type = uncheckedIndexReadType(ctx, node, arr, checked.type, () => useTakesAbsent(ctx, node))
  return type !== checked.type && "code" in type ? type : { ...read, type }
}

/** The type of the read `arr[index]` at `node` (an element access, or a name of an array pattern). A place that holds an
 * `unknown` value by the type of the receiver ({@link readsUnknownPlace}: an element of the list that `Array.isArray` leaves of
 * one included, T-P6-215) is read like a local declared `unknown`: at the kind the checker narrowed it to, else as the carrier.
 * What the checker types such a read is its image of the narrowing (`any`, `any[]`, `{}`), no type of the model. `refused`: the
 * read is refused, and recorded. Any other read has the checker's type of it, or the type the place is declared at ({@link placeReadType}). */
function elementReadType(ctx: LowerContext, node: Node, arr: TsirExpr, index: TsirExpr, optionalChain: boolean): { readonly type: TsirType; readonly refused?: undefined } | { readonly refused: Diagnostic } {
  const typed = typeAt(ctx, node)
  if (!readsUnknownPlace(ctx, arr, index)) return { type: placeReadType(ctx, node, typed, declaredElementType(ctx, arr, index, optionalChain)) }
  const read = unknownReadType(ctx, node, typed)
  return "code" in read ? { refused: read } : { type: read }
}

/** A list of `unknown` values: the carrier's own `arr` payload. */
const UNKNOWN_LIST_TYPE: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: false }

/** The shorthand property `{ x }` the name `node` is, if it is one. */
function shorthandOf(node: Node): Node | undefined {
  return node.parent?.kind === SHORTHAND_PROPERTY_ASSIGNMENT ? node.parent : undefined
}

/** Does the checker type `node` as an array of `any`, what `Array.isArray` narrows an `unknown` value to? */
function narrowedToAnyList(ctx: LowerContext, node: Node): boolean {
  const narrowed = certain(() => ctx.adapter.typeAt(node))
  const item = narrowed === undefined ? undefined : arrayElementType(ctx, narrowed)
  return item !== undefined && ctx.adapter.typeFacts(item).has("any")
}

/** Does the element access `node` read an `unknown` value, judged without lowering it: an element or a tuple member (at a literal
 * index) DECLARED `unknown`, by the checker's type of the receiver, or an element of a list that {@link yieldsUnknownElements}? An
 * element declared `any` is not one, and keeps its refusal. */
function readsUnknownElement(ctx: LowerContext, node: Node): boolean {
  const view = node as unknown as { expression: Node; argumentExpression: Node }
  if (yieldsUnknownElements(ctx, view.expression)) return true
  const receiver = certain(() => ctx.adapter.typeAt(view.expression))
  if (receiver === undefined) return false
  const element = arrayElementType(ctx, receiver) ?? tupleMemberType(ctx, receiver, view.argumentExpression)
  return element !== undefined && ctx.adapter.typeFacts(element).has("unknown")
}

/** The checker's type of the elements of the array `type`; `undefined` for any other type. */
function arrayElementType(ctx: LowerContext, type: CheckerType): CheckerType | undefined {
  // The `array` fact is lazy (a native round trip): asked inside `certain`.
  const array = certain(() => ctx.adapter.typeFacts(type).has("array"))
  return array === true ? certain(() => ctx.adapter.typeArguments(type))?.[0] : undefined
}

/** The checker's type of the member of the tuple `type` at `key`, a numeric literal or a string the program fixes to the text of a
 * number (`t["0"]`, T-P6-235); `undefined` for any other type or key. */
function tupleMemberType(ctx: LowerContext, type: CheckerType, key: Node): CheckerType | undefined {
  const elements = certain(() => ctx.adapter.tupleElements(type))
  if (elements === undefined) return undefined
  if (key.kind === SyntaxKind.NumericLiteral) return elements[Number((key as unknown as { text: string }).text)]?.type
  const text = constantKeyValue(ctx, key, 0)
  const position = typeof text === "string" ? numberOfKey(text) : undefined
  return position === undefined ? undefined : elements[position]?.type
}

// --- reads shared by the members of a union of a string and an array (T-P6-22) --------------------------

/** `x[i]` on a union of a string and an array of strings (T-P6-22): the key is lowered once, then the read is the
 * member's own read ({@link lowerSharedMemberRead}): a string's UTF-16 code unit (ADR-EL-009), an array's element. The
 * read's type is decided as for any index read (with `noUncheckedIndexedAccess` off, the option where the use takes
 * `undefined`, refused `TSL-E246` where it needs the element: an out-of-range read is `undefined` for both members, so
 * each member's existing rule is the union's, and no third is made). `x?.[i]` on the union itself (never absent) is
 * `x[i]`. */
function lowerSharedElementRead(ctx: LowerContext, node: Node, arr: TsirExpr, union: TypeofUnionDecl, index: TsirExpr): Lowered {
  const checked = deferredType(typeAt(ctx, node))
  const type = flagEvidence(ctx).indexReads ? checked : uncheckedIndexReadType(ctx, node, arr, checked, () => useTakesAbsent(ctx, node))
  if (type !== checked && "code" in type) return type
  return lowerSharedMemberRead(ctx, node, arr, union, type, (receiver, t) => ({ k: "index", arr: receiver, index, type: t, span: ctxSpan(ctx, node) }))
}

/** A read every member of a union of a string and an array of strings has (`x.length`, `x[i]`; T-P6-22, `tsir/0.16`),
 * lowered to the match over the union the checker's types imply: `typeof x === "string" ? read(x as string) : read(x as
 * the array member)`, each arm reading its member as that member's own read does (`read` builds it at the narrowed
 * receiver). The receiver is a variable, read once per arm with no evaluation in between, so the test and the arm read
 * the same value. Refused `TSL-E214` when the union has a member that is neither a string nor the array (`string |
 * number`: no read is shared), or when the receiver is not a variable (bind it to a local first). */
function lowerSharedMemberRead(ctx: LowerContext, node: Node, obj: TsirExpr, union: TypeofUnionDecl, type: TsirType, read: (receiver: TsirExpr, type: TsirType) => TsirExpr): Lowered {
  const isEnum = (id: string): boolean => declarations(ctx.types).get(id)?.k === "enum"
  const stringMember = union.members.find((m) => typeofTagOfMember(m, isEnum) === "string")
  const arrayMember = union.members.find((m) => m.k === "array")
  // Unreachable on a checked program (the checker types `.length` and `[i]` of a union only when every member has
  // them), kept so a TSIR read is never built over a member without it.
  if (stringMember === undefined || arrayMember === undefined || union.members.length !== 2) {
    return refuseExpr(ctx, "TSL-E214", node, `a member read on the union \`${union.name}\`: only a union of a string and an array of strings has members its kinds share; narrow it with \`typeof\` first`)
  }
  if (obj.k !== "var") return refuseExpr(ctx, "TSL-E214", node, "a member read on a union of a string and an array whose receiver is not a variable: bind it to a local, whose kind is then tested once per read")
  const span = ctxSpan(ctx, node)
  const test: TsirExpr = { k: "typeTest", op: "typeof", arg: obj, value: "string", type: { k: "bool" }, span: obj.span }
  return { k: "cond", test, then: read({ ...obj, type: stringMember }, type), else: read({ ...obj, type: arrayMember }, type), type, span }
}

// --- reads of a destructuring declaration (T-P6-19) --------------------------

/** What a binding pattern of a local declaration destructures, by the TSIR type of the value (through aliases): an
 * array or a tuple for an array pattern, a record or a union for an object pattern; `undefined` for anything else (a
 * string, a map, a set, an option, a library or opaque value, a function), which the caller refuses. A string is not
 * read by index: its iterator yields code points where `s[i]` reads code units (ADR-EL-009); a map, a set or any
 * other iterable runs the iterator protocol, which the model does not have. */
export function patternReceiver(ctx: LowerContext, type: TsirType): "array" | "tuple" | "record" | undefined {
  const resolved = unaliased(type, declarations(ctx.types))
  if (resolved.k === "array" || resolved.k === "tuple") return resolved.k
  const holder = declaredHolder(ctx, resolved)
  return holder !== undefined && holder.k !== "enum" ? "record" : undefined
}

/** The read of the element at `index` of an array binding pattern, located at the element's name `at`: exactly the
 * read `arr[index]` a hand-written `const name = arr[index]` lowers to (T-P6-19). Its type is the checker's at the
 * name; with `noUncheckedIndexedAccess` off, an ARRAY element read whose type does not admit `undefined` is refused
 * `TSL-E246` under a nested pattern, and read as `T | undefined` under a name, whose uses are then judged one by one
 * (T-P6-90, `stmt.ts` `bindName`) as those of the hand-written declaration; a tuple member is read as it is. */
export function lowerPatternElementRead(ctx: LowerContext, at: Node, arr: TsirExpr, index: number): Lowered {
  const span = ctxSpan(ctx, at)
  const key: TsirExpr = { k: "lit", value: index, type: { k: "lit", value: index }, span }
  const checked = elementReadType(ctx, at, arr, key, false)
  if (checked.refused !== undefined) return checked.refused
  const type = flagEvidence(ctx).indexReads ? checked.type : uncheckedIndexReadType(ctx, at, arr, checked.type, () => at.kind === SyntaxKind.Identifier)
  if (type !== checked.type && "code" in type) return type
  return { k: "index", arr, index: key, type, span }
}

/** The read of the property `name` of an object binding pattern, located at the binding's name `at`: exactly the
 * read `obj.name` a hand-written `const local = obj.name` lowers to (T-P6-19), with the checker's type at the name.
 * The receiver is a record or a union ({@link patternReceiver}), so no function property can be read here; a data class member
 * outside the declared fields is refused as in `lowerPropertyAccess`. Any other property the record does not declare is
 * refused, located (T-P6-206): a member of `Object`, the library's or one the program adds, a method, a get accessor. The
 * model's value has its record's fields alone. */
export function lowerPatternPropertyRead(ctx: LowerContext, at: Node, obj: TsirExpr, name: string): Lowered {
  const dataMember = refuseDataClassMember(ctx, at, obj, name)
  if (dataMember !== undefined) return dataMember
  if (!declaresField(ctx, obj.type, name)) return refuseExpr(ctx, "TSL-E214", at, `a destructuring reads \`${name}\`, which is no field of the record: a member of \`Object\`, a method and a get accessor are not fields the model holds`)
  return { k: "field", obj, name, optionalChain: false, type: deferredType(typeAt(ctx, at)), span: ctxSpan(ctx, at) }
}

/** ADR-EL-006 clause (e) with `noUncheckedIndexedAccess` off (T-P6-27): the checker types `xs[i]` and `s[i]` as the
 * element, where JavaScript reads `undefined` out of range, so that type is not evidence. The read is lowered from the
 * model instead: option-typed exactly as with the flag on (EL-COMP-014: out of range is `none`) where its use takes the
 * absent value ({@link useTakesAbsent}), and refused `TSL-E246` where the use needs the element (no in-range obligation
 * exists yet: a later ADR-EL-001 construct). Two elements are refused whatever the use. A `null` element: no TSIR type is
 * `null | undefined` (`TSL-E103` with the flag on). A `T | null` element: a limit of this lowering, which builds only
 * `T | undefined`; the type of the read exists (an option with `none: "both"`, what the flag on gives), and an option
 * around the element's own would be another type. The type is kept as it is, and is evidence, when it admits `undefined` or
 * the element is declared to ({@link elementDeclaredAbsent}: `unknown`, `T | undefined`): what the flag adds is in it, so
 * the checker types and narrows the read alike with the flag on and off (T-P6-100, T-P6-217). It is kept too when the
 * receiver is a tuple (a fixed member is not read through an index signature), and when it is a deferred refusal (the
 * declaration is refused anyway). */
function uncheckedIndexReadType(ctx: LowerContext, node: Node, arr: TsirExpr, type: TsirType, takesAbsent: () => boolean): TsirType | Diagnostic {
  if ("code" in type) return type
  const decls = declarations(ctx.types)
  const receiver = unaliased(arr.type.k === "option" ? arr.type.some : arr.type, decls)
  if (receiver.k === "tuple") return type
  if (admitsUndefined(ctx, type) || elementDeclaredAbsent(ctx, node, receiver)) return type
  const element = unaliased(type, decls)
  if (element.k !== "option" && element.k !== "null" && takesAbsent()) return { k: "option", some: type, none: "undef" }
  return refuseExpr(
    ctx,
    "TSL-E246",
    node,
    "an index read whose use needs the element, with `noUncheckedIndexedAccess` off: the checker types it as the element, but JavaScript reads `undefined` out of range",
  )
}

/** Is `undefined` a value of `type`: `unknown`, an option whose absent value is `undefined`, `undefined`, `void`? */
function admitsUndefined(ctx: LowerContext, type: TsirType): boolean {
  const resolved = unaliased(type, declarations(ctx.types))
  return isUnknownType(resolved) || resolved.k === "undef" || resolved.k === "void" || (resolved.k === "option" && resolved.none !== "null")
}

/** Does the element that `node` (`xs[i]`, `d[k]`, `d.k`) reads of `receiver`, a list or a plain object, have a DECLARED type that
 * admits `undefined`, whatever a test narrowed the read to (T-P6-217)? For a union (`string | (string | undefined)[]`) one of the
 * declared types is enough, since the read has the union of them. The evidence is the checker's type: the model's own list may
 * say more (a match array holds `string | undefined`, where the library declares `string`), so it only says when to ask. */
function elementDeclaredAbsent(ctx: LowerContext, node: Node, receiver: TsirType): boolean {
  const held = (typeofUnionDeclOf(ctx, receiver)?.members ?? [receiver]).map((holder) => (holder.k === "array" ? holder.elem : holder.k === "map" ? holder.value : holder))
  if (!held.some((element) => admitsUndefined(ctx, element))) return false
  if (node.kind !== SyntaxKind.ElementAccessExpression && node.kind !== SyntaxKind.PropertyAccessExpression) return false
  const declared = unionMembers(ctx.adapter, typeAtHandle(ctx, (node as unknown as { readonly expression: Node }).expression)).flatMap((holder) => {
    const item = arrayElementType(ctx, holder)
    return item === undefined ? indexSignaturesOf(ctx, holder).map((info) => info.value) : [item]
  })
  return declared.some((element) => unionMembers(ctx.adapter, element).some((part) => ABSENT_FACTS.some((fact) => ctx.adapter.typeFacts(part).has(fact))))
}

const indexSignaturesOf = (ctx: LowerContext, type: CheckerType): readonly IndexInfo[] => certain(() => ctx.adapter.indexInfos(type))

/** The checker's facts of a type that `undefined` is a value of. */
const ABSENT_FACTS: readonly TypeFact[] = ["unknown", "any", "undefined"]

/** The use of an index read takes the absent value `undefined` as JavaScript produces it, so the option-typed read means
 * what JavaScript does. The rule (T-P6-27, T-P6-88): JavaScript defines the use on `undefined` without the element, and
 * no checker type around the read is computed from the (weakened) element. So: the left operand of `??`; an operand of a
 * strict comparison `===`/`!==`; the operand of a non-null assertion `!` (recorded as an assumption, as with the flag on);
 * the operand of `typeof` (typed by the operator alone), except a `typeof` that is the scrutinee of a `switch` without a
 * `default` ({@link isScrutineeWithoutDefault}); a thrown value; an interpolation of a template literal typed `string`;
 * a test of truthiness ({@link isTested}, {@link negationTakesAbsent}); a place typed `unknown` ({@link landsUnread},
 * T-P6-217); or a position whose contextual type admits `undefined` (a returned value, an argument, an arrow body, the
 * operand of `as T`; not an item of an enclosing literal or conditional), an argument whose parameter is declared `any`
 * included (`Number(value?: any)`). The initializer of a local takes it too: every use of the name is then judged by this
 * same rule (T-P6-90, `stmt.ts` `bindName`).
 * Not the value of an assignment to a variable declared `T | undefined`: the checker narrows the variable to the
 * value's (weakened) type there, so a later read of it would rest on that type. Parentheses are looked through. */
function useTakesAbsent(ctx: LowerContext, node: Node): boolean {
  // `unknown` holds `undefined`.
  if (landsUnread(ctx, node)) return true
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind === SyntaxKind.NonNullExpression) return true
  // Any value is thrown, and the checker types nothing by it.
  if (parent?.kind === SyntaxKind.ThrowStatement) return true
  if (parent?.kind === SyntaxKind.TypeOfExpression) return !isScrutineeWithoutDefault(ctx, parent)
  // A template literal is typed `string`, or a literal type built from the element's (`as const`, a contextual literal
  // union: `x-${ks[i]}` is `"x-a" | "x-b"`), which is then the weakened type.
  if (parent?.kind === SyntaxKind.TemplateSpan) {
    const template = useOf(ctx, parent).parent
    return template !== undefined && mappedKind(typeAt(ctx, template)) === "str"
  }
  if (isTested(ctx, node)) return true
  if (parent?.kind === SyntaxKind.PrefixUnaryExpression) return negationTakesAbsent(ctx, parent)
  if (parent?.kind === SyntaxKind.BinaryExpression) {
    const view = parent as unknown as { operatorToken: { kind: SyntaxKind }; left: Node; right: Node }
    const operator = view.operatorToken.kind
    // `a ?? d` is typed as `a` alone, since the checker takes the element never to be absent: that is its type only when
    // `d` is an element too.
    if (operator === SyntaxKind.QuestionQuestionToken) return sameNode(view.left, site) && assignableAt(ctx, view.right, node)
    // A strict comparison reads the absent element as JavaScript does: `undefined` equals only `undefined`, so an
    // out-of-range read compared with an element is unequal in both, and compared with `undefined` (or an option that
    // is `none`) equal in both. Where the checker gives the read one value (`"a"[]`, a `boolean` tested before), it takes
    // `v !== xs[i]` to say that `v` is not that value, which an absent element does not say: only a comparison with a
    // literal or `undefined`, which narrows nothing but the read, is taken then.
    if (operator === SyntaxKind.EqualsEqualsEqualsToken || operator === SyntaxKind.ExclamationEqualsEqualsToken) {
      return constantOperand(ctx, sameNode(view.left, site) ? view.right : view.left) !== undefined || mappedKind(typeAt(ctx, node)) !== "lit"
    }
    // An assignment narrows a target declared as a union to the type of the value (the weakened element type): a later
    // read of the target would rest on it. One declared `unknown` is not narrowed, and was taken above.
    if (operator === SyntaxKind.EqualsToken) return false
  }
  // The initializer of a declaration: the name holds the absent value, and each of its uses is judged. A module constant
  // is read by other declarations, so it is not one.
  if (parent?.kind === SyntaxKind.VariableDeclaration) {
    return parent.parent?.parent?.parent?.kind !== SyntaxKind.SourceFile
  }
  // A contextual type is the read's type only where nothing around the read is typed from it: a returned value, an
  // argument, an arrow function's expression body, the operand of `as T`, which is a `T` whatever it holds. Inside an
  // array or object literal, a conditional branch or any
  // other enclosing expression, the checker types the enclosing expression from the weakened element (`[xs[i]]` is
  // `number[]` even into `(number | undefined)[]`), so an option-typed item would sit in a weakened TSIR type: refused.
  if (!contextualTypeIsTheRead(parent, site) && !isAssertion(parent)) return false
  // A parameter declared `any` or `unknown` says that it takes `undefined`. A type parameter is not one: the checker
  // instantiates it with the weakened element.
  if ((isArgument(parent, site) || isAssertion(parent)) && contextTakesAnyValue(ctx, site)) return true
  const contextual = contextualType(ctx, site)
  if (contextual === undefined) return false
  const resolved = unaliased(contextual, declarations(ctx.types))
  return resolved.k === "option" && resolved.none === "undef"
}

/** The checker's type at `value` is assignable to its type at `target`. A query it cannot answer is no. */
function assignableAt(ctx: LowerContext, value: Node, target: Node): boolean {
  const source = certain(() => ctx.adapter.typeAt(value))
  const wanted = certain(() => ctx.adapter.typeAt(target))
  return source !== undefined && wanted !== undefined && certain(() => ctx.adapter.isAssignable(source, wanted)) === true
}

// --- names bound to an index read (T-P6-90) ---------------------------------------------------------------

/** The type `T | undefined` of `value`, the read at `node` (an initializer, or a name of a binding pattern), when it may
 * be absent and the checker types it `T` (T-P6-90): an index read, or a read of a name that holds one. `undefined` for
 * any other value, whose checker type is evidence, and so for every value with `noUncheckedIndexedAccess` on. */
export function absentElementType(ctx: LowerContext, node: Node, value: TsirExpr): ElementOption | undefined {
  if (value.type.k !== "option" || !testsElementOption(ctx, value)) return undefined
  return value.k === "var" || mappedKind(typeAt(ctx, node)) !== "option" ? value.type : undefined
}

/** The refusal of a read of a name bound to an index read, where it needs the element and no test proves it present. */
function refuseElementName(ctx: LowerContext, node: Node): Diagnostic {
  return refuseExpr(
    ctx,
    "TSL-E246",
    node,
    "a name bound to an index read, used where the element is needed and no enclosing or earlier test proves it present, with `noUncheckedIndexedAccess` off: the checker types it as the element, but JavaScript reads `undefined` out of range",
  )
}

/** Does a test of the program prove, at `node`, that the local `name` is not `undefined` (T-P6-90)? The checker's own
 * narrowing does not say: it types the name as the element everywhere. The name is never assigned again
 * (`stmt.ts` `bindName`), so a test that ran before `node` still holds at it, in a closure too: the condition of an
 * enclosing `if`, `?:`, `while` or `for`, the left operand of an enclosing `&&` or `||`, or an earlier `if` of the same
 * statement list whose other branch leaves it. Any other way to know it (a test held in a variable, a type predicate) is
 * not followed. A read proved present that is absent all the same fails the model, as every narrowed read does. */
export function provenPresent(ctx: LowerContext, node: Node, name: LocalId): boolean {
  const proves = (condition: Node, truth: boolean): boolean => provesPresent(ctx, condition, truth, name)
  for (let child = node, parent = node.parent; parent !== undefined; child = parent, parent = parent.parent) {
    const at = parent as unknown as {
      readonly expression: Node
      readonly thenStatement: Node
      readonly condition?: Node
      readonly whenTrue: Node
      readonly statement: Node
      readonly operatorToken: { readonly kind: SyntaxKind }
      readonly left: Node
      readonly right: Node
      readonly statements: readonly Node[]
    }
    switch (parent.kind) {
      case SyntaxKind.IfStatement:
        if (!sameNode(child, at.expression) && proves(at.expression, sameNode(child, at.thenStatement))) return true
        break
      case SyntaxKind.ConditionalExpression:
        if (!sameNode(child, at.condition!) && proves(at.condition!, sameNode(child, at.whenTrue))) return true
        break
      case SyntaxKind.WhileStatement:
        if (sameNode(child, at.statement) && proves(at.expression, true)) return true
        break
      case SyntaxKind.ForStatement:
        // The body and the update run after the test; the initializer and the test itself do not.
        if (at.condition !== undefined && child.pos > at.condition.pos && proves(at.condition, true)) return true
        break
      case SyntaxKind.BinaryExpression: {
        const operator = at.operatorToken.kind
        if (operator !== SyntaxKind.AmpersandAmpersandToken && operator !== SyntaxKind.BarBarToken) break
        if (sameNode(child, at.right) && proves(at.left, operator === SyntaxKind.AmpersandAmpersandToken)) return true
        break
      }
      case SyntaxKind.Block:
      case SyntaxKind.CaseClause:
      case SyntaxKind.DefaultClause:
        for (const earlier of at.statements) {
          if (earlier.pos >= child.pos) break
          if (earlier.kind !== SyntaxKind.IfStatement) continue
          const test = earlier as unknown as { readonly expression: Node; readonly thenStatement: Node; readonly elseStatement?: Node }
          if (leaves(test.thenStatement) && proves(test.expression, false)) return true
          if (test.elseStatement !== undefined && leaves(test.elseStatement) && proves(test.expression, true)) return true
        }
        break
      default:
        break
    }
  }
  return false
}

/** Does `condition` evaluating to a value of truthiness `truth` prove that the local `name` is not `undefined`? A read of
 * the name is truthy; it is compared (`===`, `!==`) with `undefined` or a literal; its `typeof` is compared with a
 * string; through `!`, `&&`, `||` and parentheses. */
function provesPresent(ctx: LowerContext, condition: Node, truth: boolean, name: LocalId): boolean {
  const test = stripParens(condition)
  if (isNameRead(ctx, test, name)) return truth
  if (test.kind === SyntaxKind.PrefixUnaryExpression) {
    const { operator, operand } = test as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
    return operator === SyntaxKind.ExclamationToken && provesPresent(ctx, operand, !truth, name)
  }
  if (test.kind !== SyntaxKind.BinaryExpression) return false
  const { operatorToken, left, right } = test as unknown as { readonly operatorToken: { readonly kind: SyntaxKind }; readonly left: Node; readonly right: Node }
  const operator = operatorToken.kind
  if (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken) {
    // `a && b` is truthy when both are, and `a || b` falsy when both are: one of them is enough. The other way round
    // either operand may have decided, so both must prove it.
    const both = (operator === SyntaxKind.AmpersandAmpersandToken) === truth
    const first = provesPresent(ctx, left, truth, name)
    return both ? first || provesPresent(ctx, right, truth, name) : first && provesPresent(ctx, right, truth, name)
  }
  if (operator !== SyntaxKind.EqualsEqualsEqualsToken && operator !== SyntaxKind.ExclamationEqualsEqualsToken) return false
  const equal = (operator === SyntaxKind.EqualsEqualsEqualsToken) === truth
  return [[left, right], [right, left]].some(([subject, other]) => {
    const constant = constantOperand(ctx, other!)
    if (constant === undefined) return false
    const read = stripParens(subject!)
    if (isNameRead(ctx, read, name)) return equal === (constant !== ABSENT)
    if (read.kind !== SyntaxKind.TypeOfExpression || !isNameRead(ctx, stripParens(childOf(read, 0)), name)) return false
    return equal === (constant !== "undefined")
  })
}

function isNameRead(ctx: LowerContext, node: Node, name: LocalId): boolean {
  return node.kind === SyntaxKind.Identifier && localOf(ctx, node) === name
}

/** The global `undefined` as an operand ({@link constantOperand}). */
const ABSENT = Symbol("undefined")

/** The constant an operand of a comparison is, by syntax: a string, number or boolean literal, or the global
 * `undefined` ({@link ABSENT}). `undefined` for any other operand. */
function constantOperand(ctx: LowerContext, operand: Node): string | number | boolean | typeof ABSENT | undefined {
  const node = stripParens(operand)
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
      return (node as unknown as { readonly text: string }).text
    case SyntaxKind.NumericLiteral:
      return Number((node as unknown as { readonly text: string }).text)
    case SyntaxKind.TrueKeyword:
      return true
    case SyntaxKind.FalseKeyword:
      return false
    case SyntaxKind.Identifier:
      return libConstOf(ctx, (node as unknown as { readonly text: string }).text, node) === constantBySpelling("undefined")!.id ? ABSENT : undefined
    default:
      return undefined
  }
}

/** Does `statement`, a branch of an `if`, always leave the statement list the `if` is in: it ends in `return`, `throw`,
 * `break` or `continue` on every path? `false` when that is not plain from its form. */
function leaves(statement: Node): boolean {
  switch (statement.kind) {
    case SyntaxKind.ReturnStatement:
    case SyntaxKind.ThrowStatement:
    case SyntaxKind.BreakStatement:
    case SyntaxKind.ContinueStatement:
      return true
    case SyntaxKind.Block:
      return (statement as unknown as { readonly statements: readonly Node[] }).statements.some(leaves)
    case SyntaxKind.IfStatement: {
      const { thenStatement, elseStatement } = statement as unknown as { readonly thenStatement: Node; readonly elseStatement?: Node }
      return elseStatement !== undefined && leaves(thenStatement) && leaves(elseStatement)
    }
    default:
      return false
  }
}

/** `node` is directly the scrutinee of a `switch` with no `default` clause (T-P6-88). For `switch (typeof xs[i])` the checker
 * decides from the weakened element that the clauses are exhaustive: it takes the path that matches none, the one
 * `undefined` takes, as unreachable, and narrows by it every variable the clauses assign. A parenthesized `typeof` is not
 * the scrutinee the checker looks for, and a `default` clause leaves no such path. */
function isScrutineeWithoutDefault(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind !== SyntaxKind.SwitchStatement || !sameNode(site, node)) return false
  const { clauses } = (parent as unknown as { caseBlock: { clauses: readonly Node[] } }).caseBlock
  return !clauses.some((clause) => clause.kind === SyntaxKind.DefaultClause)
}

/** The use of the value of `node`: the outermost parentheses around it (the node itself when there are none), and their
 * parent. */
function useOf(ctx: LowerContext, node: Node): { readonly site: Node; readonly parent: Node | undefined } {
  let site = node
  let parent = certain(() => ctx.adapter.parentOf(site))
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    site = parent
    parent = certain(() => ctx.adapter.parentOf(site))
  }
  return { site, parent }
}

/** The contextual type of `site` is `unknown` or `any`: it takes every value, `undefined` included. */
function contextTakesAnyValue(ctx: LowerContext, site: Node): boolean {
  const contextual = checkerContextualType(ctx, site)
  if (contextual === undefined) return false
  const facts = ctx.adapter.typeFacts(contextual)
  return facts.has("unknown") || facts.has("any")
}

/** The kind of the TSIR type a checker type maps to, or `undefined` when it does not map. */
function mappedKind(typed: ReturnType<typeof typeAt>): TsirType["k"] | undefined {
  return "type" in typed ? typed.type.k : undefined
}

/** Is only the truthiness of `node` read (ECMA-262 ToBoolean, defined on `undefined`), its value never an operand's or a
 * result's (T-P6-88)? The test of `if`, `while`, `do`, `for` and `?:`, and an operand of `!`, `&&` and `||` that is itself
 * tested. The value of `xs[i] || d` is not a test: the checker types it from the weakened element (`O`, never `O | D`). */
function isTested(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  switch (parent?.kind) {
    case SyntaxKind.IfStatement:
    case SyntaxKind.WhileStatement:
    case SyntaxKind.DoStatement:
      return sameNode((parent as unknown as { expression: Node }).expression, site)
    case SyntaxKind.ForStatement:
    case SyntaxKind.ConditionalExpression: {
      const condition = (parent as unknown as { condition?: Node }).condition
      return condition !== undefined && sameNode(condition, site)
    }
    case SyntaxKind.PrefixUnaryExpression:
      return (parent as unknown as { operator: SyntaxKind }).operator === SyntaxKind.ExclamationToken && isTested(ctx, parent)
    case SyntaxKind.BinaryExpression: {
      const operator = (parent as unknown as { operatorToken: { kind: SyntaxKind } }).operatorToken.kind
      return (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken) && isTested(ctx, parent)
    }
    default:
      return false
  }
}

/** Does the test `e` (through `!`, `&&` and `||`) read an element that may be absent (T-P6-88)? With
 * `noUncheckedIndexedAccess` off the checker types an enclosing `&&` / `||` from the weakened element (`xs[i] || c` of an
 * object element is typed as the element alone), so that type is no evidence, and {@link truthOf} replaces it. A name bound
 * to such a read is one too (T-P6-90). */
function testsElementOption(ctx: LowerContext, e: TsirExpr): boolean {
  if (e.k === "not") return testsElementOption(ctx, e.arg)
  if (e.k === "logic" && e.op !== "nullish") return testsElementOption(ctx, e.l) || testsElementOption(ctx, e.r)
  if (e.k === "var") return e.type.k === "option" && elementNameType(ctx, e.ref) !== undefined
  // A read of a union of a string and an array of strings is a `cond` over the two member reads (T-P6-22).
  return e.type.k === "option" && (e.k === "index" || e.k === "field" || e.k === "cond")
}

/** ToBoolean of an operand of a tested `&&` / `||` (T-P6-88): JavaScript reads nothing else of it (ECMA-262 §13.13.1, the
 * test's own ToBoolean), so `a && b` tested is `!!a && !!b`, typed `boolean` with no part of the checker's type. */
function truthOf(e: TsirExpr): TsirExpr {
  if (e.type.k === "bool") return e
  const bool: TsirType = { k: "bool" }
  return { k: "not", arg: { k: "not", arg: e, type: bool, span: e.span }, type: bool, span: e.span }
}

/** A `!e` that is not tested takes the absent value of `e` where it is a `boolean` (T-P6-88). For an element that is always
 * truthy (an object) the checker types `!xs[i]` as the literal `false`, a type computed from the weakened element: it is
 * taken only at a returned value or an argument declared `boolean`, where nothing else is typed from it. The result of any
 * other prefix operator (`-xs[i]`) is no boolean and lands at none. */
function negationTakesAbsent(ctx: LowerContext, negation: Node): boolean {
  if (mappedKind(typeAt(ctx, negation)) === "bool") return true
  const { site, parent } = useOf(ctx, negation)
  return contextualTypeIsTheRead(parent, site) && contextualType(ctx, site)?.k === "bool"
}

/** The parent takes the read's value at its contextual type without typing an enclosing expression from it (T-P6-27,
 * review F5): a `return`, an argument of a call or `new` (not its callee), the expression body of an arrow function. */
function contextualTypeIsTheRead(parent: Node | undefined, site: Node): boolean {
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.ReturnStatement) return true
  if (isArgument(parent, site)) return true
  if (parent.kind === SyntaxKind.ArrowFunction) return sameNode((parent as unknown as { body: Node }).body, site)
  return false
}

/** `x as T`, `<T>x`. An `as const` is written on a literal, never on a read. */
function isAssertion(node: Node | undefined): boolean {
  return node?.kind === SyntaxKind.AsExpression || node?.kind === SyntaxKind.TypeAssertionExpression
}

/** `site` is an argument of the call or `new` that is its parent, not the callee. */
function isArgument(parent: Node | undefined, site: Node): boolean {
  if (parent?.kind !== SyntaxKind.CallExpression && parent?.kind !== SyntaxKind.NewExpression) return false
  return !sameNode((parent as unknown as { expression: Node }).expression, site)
}

/** ADR-EL-006 clause (e) with `exactOptionalPropertyTypes` off (T-P6-27): an optional property `k?: T` may then be
 * present with the value `undefined`, and the model has one absent value (an `Option` field, EL-COMP-005), so an
 * observation of key presence (`Object.keys`/`values`/`entries`, `Object.hasOwn`, `Object.assign`, `hasOwnProperty`, …:
 * the `Object` rows with the `reflects` fact; a static reads its arguments, an instance member its receiver) on a value
 * whose type declares an optional property has no meaning in the model: refused `TSL-E246` at the call.
 * A value read (`o.k === undefined`) keeps its meaning. `undefined` when the call is not such an observation. */
function keyPresenceRefusal(ctx: LowerContext, node: Node, ref: BuiltinRef | undefined, callee: Node, args: readonly Node[]): Diagnostic | undefined {
  if (ref === undefined || ref.owner !== "Object" || builtinRow(ref).facts.reflects === null) return undefined
  const observed =
    ref.placement === "static"
      ? args
      : callee.kind === SyntaxKind.PropertyAccessExpression
        ? [(callee as unknown as { expression: Node }).expression]
        : []
  for (const operand of observed) {
    const optional = optionalPropertyName(ctx, operand)
    if (optional !== undefined) {
      return refuseExpr(
        ctx,
        "TSL-E246",
        node,
        `\`${ref.spelledOwner === "ObjectConstructor" ? "Object." : "."}${ref.member}\` observes key presence on a value whose optional property \`${optional}\` may hold an explicit undefined, with \`exactOptionalPropertyTypes\` off (indistinguishable from an absent key in the model)`,
      )
    }
  }
  return undefined
}

/** The name of the first optional property the checker's type of `node` declares (in any member of a union), or
 * `undefined` when it declares none. */
function optionalPropertyName(ctx: LowerContext, node: Node): string | undefined {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) return undefined
  for (const part of unionMembers(ctx.adapter, type)) {
    for (const property of certain(() => ctx.adapter.properties(part)) ?? []) {
      if (ctx.adapter.symbolFacts(property).has("optional")) return ctx.adapter.symbolName(property)
    }
  }
  return undefined
}

/** The same syntax node: identity, or the same kind over the same source range (a view may wrap a node twice). */
function sameNode(a: Node, b: Node): boolean {
  return a === b || (a.kind === b.kind && a.pos === b.pos && a.end === b.end)
}

/** An element access `o[e]` on a record (or a tagged union) reads the field
 * whose KEY `e` denotes, never a position: `o["q"]`, `o[k]` with `const k =
 * "q"` is the field `q` (T-P2-50; the array/string reads would not elaborate
 * on a record). The field name, a located refusal (a key its type does not
 * fix, a key the record does not declare, an enum value), or `undefined` when
 * `obj` is not a record, union or enum value. Shared by reads and by
 * assignment targets (`o["q"] = v`, `stmt.ts`). */
export function recordElementKey(ctx: LowerContext, node: Node, obj: TsirExpr, keyNode: Node, alsoAdmitted = ""): string | Diagnostic | undefined {
  const holder = declaredHolder(ctx, obj.type.k === "option" ? obj.type.some : obj.type)
  if (holder === undefined) return undefined
  if (holder.k === "enum") return refuseExpr(ctx, "TSL-E214", node, "element access on a string-enum value")
  const name = literalKeyOf(ctx, keyNode, "element access key on a record", alsoAdmitted)
  if (typeof name !== "string") return name
  if (holder.k === "record" && !holder.fields.some((field) => field.name === name)) {
    return refuseExpr(ctx, "TSL-E214", keyNode, `element access reads the key ${JSON.stringify(name)}, which the record ${holder.name} does not declare`)
  }
  return refuseDataClassMember(ctx, node, obj, name) ?? name
}

/** What a READ admits beyond a constant key (T-P6-23), named in its `TSL-E214` detail; a write admits only a constant. */
const READ_KEY_ALSO = "; a read of a `const` binding whose initializer is an object literal also admits a key whose type is a union of the literal's own keys"

/** Own keys of an object literal that change what the object is, or that a reader could mistake for an inherited
 * member: refused as keys of a literal-union-keyed read rather than modelled (T-P6-23). */
const PROTOTYPE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor"])

/** A READ `rec[k]` (T-P6-23) where `rec` names a `const` whose initializer is an object literal with only static keys
 * and `k`'s checker type is a union of string or number literal types, each of which is one of the literal's own keys
 * (`k: keyof typeof rec`, or an alias that spells the same keys): the lookup is total at that type, so it lowers to a match on `k`,
 * one guarded arm per member that reads its field (`k === m₁ ? rec.m₁ : … k === mₙ ? rec.mₙ : (undefined as never)`, the
 * fallback a recorded TSL-S4 assumption that fails the model, since the key's type is trusted, not checked), typed as
 * the checker types the access (the arms' field types joined). Where one of the fields is the `unknown` carrier the whole read
 * is one of it (T-P6-224), and where a test narrowed the read each arm reads what its field holds of the kinds the test left
 * ({@link memberReadTypes}). Spec 007 R-Exact: the
 * literal's runtime key set is its own keys, and each arm reads a declared field, as `rec["m"]` does.
 *
 * `undefined` when the access is not of that shape at its receiver (not a record, a key the program's constants fix,
 * a receiver that is not such a `const`): the caller lowers it as before (`recordElementKey`, which refuses a
 * non-constant key `TSL-E214`). A located `TSL-E214` when the receiver is such a `const` but the key is not total: its
 * type admits a value that is not one of the literal's keys (a `string`, a wider union: the read would be `undefined`
 * or a prototype member such as `rec["toString"]`), or the literal holds a computed name, a spread, a method, an
 * accessor or a key `__proto__`/`constructor`, or the key expression is not a plain read (each arm tests it again).
 * Writes through such a key never come here (`recordElementKey` refuses them). */
function literalUnionKeyedRead(ctx: LowerContext, node: Node, obj: TsirExpr, receiver: Node, keyNode: Node, optionalChain: boolean): Lowered | undefined {
  const holder = declaredHolder(ctx, obj.type.k === "option" ? obj.type.some : obj.type)
  if (holder === undefined || holder.k !== "record") return undefined
  if (typeof constantKeyValue(ctx, keyNode, 0) !== "object") return undefined
  const target = stripValueWrappers(receiver)
  if (target.kind !== SyntaxKind.Identifier) return undefined
  const init = constInitializerOf(ctx, certain(() => ctx.adapter.symbolAt(target)))
  if ("why" in init) return undefined
  const literal = stripValueWrappers(init.node)
  if (literal.kind !== OBJECT_LITERAL_EXPRESSION) return undefined
  const what = `element access key on the \`const\` object literal ${(target as unknown as { readonly text: string }).text}`
  const refuse = (why: string): Diagnostic => refuseExpr(ctx, "TSL-E214", keyNode, `${what}: ${why}`)
  const ownKeys = objectLiteralStaticKeys(ctx, literal)
  if (typeof ownKeys === "string") return refuse(ownKeys)
  const members = literalUnionMembers(ctx, keyNode)
  if (typeof members === "string") return refuse(`its type is not a union of the literal's own keys: ${members} — the read could be \`undefined\` or a prototype member`)
  const arms: { readonly field: TsirField; readonly value: string | number }[] = []
  for (const member of members) {
    const name = String(member)
    const field = holder.fields.find((f) => f.name === name)
    if (!ownKeys.includes(name) || field === undefined) {
      return refuse(`its type admits ${JSON.stringify(member)}, which is not one of the literal's own keys — the read would be \`undefined\` or a prototype member`)
    }
    if (field.optional) return refuse(`the field ${JSON.stringify(name)} is optional in the record ${holder.name}`)
    arms.push({ field, value: member })
  }
  const key = lowerExpr(ctx, keyNode)
  if (isDiagnostic(key)) return key
  if (!isTotalPure(key)) return refuse("a key expression that is not a plain read (the match tests it once per arm)")
  const span = ctxSpan(ctx, node)
  // A key that may name the carrier makes the whole read the carrier's (`unknown | T` is `unknown`): it is read by the rule of
  // such a field, at the kind the checker narrowed it to (T-P6-224).
  const typed = typeAt(ctx, node)
  const carried = arms.some(({ field }) => carrierField(ctx, obj, field.name)) ? unknownReadType(ctx, node, typed) : undefined
  if (carried !== undefined && "code" in carried) return carried
  const type = carried ?? placeReadType(ctx, node, typed, agreedRead(arms.map(({ field }) => field.type), optionalChain))
  // The arms in the literal's own key order (the source fixes it; the checker's union order is its type ids').
  arms.sort((a, b) => ownKeys.indexOf(a.field.name) - ownKeys.indexOf(b.field.name))
  // `rec?.[k]`: on an optional receiver each arm is the optional read `rec?.m` (the field's type, or `undefined`); on a
  // receiver that is never absent `?.` reads as `.`, so the arm is the plain read.
  const chained = optionalChain && obj.type.k === "option"
  // A field that holds no value of the kinds the read was narrowed to has no arm: its key reaches the failing fallback.
  const reads: { readonly value: string | number; readonly read: TsirExpr }[] = []
  for (const { field, value } of arms) {
    const declared = chained ? orUndefined(field.type) : field.type
    const at = carrierField(ctx, obj, field.name) ? [type] : memberReadTypes(ctx, node, receiver, field.name, declared, type)
    if ("code" in at) return at
    const read = (t: TsirType): TsirExpr => ({ k: "field", obj, name: field.name, optionalChain: chained, type: t, span })
    const [first, second] = at
    if (first === undefined) continue
    if (second === undefined) reads.push({ value, read: read(first) })
    else {
      const test: TsirExpr = { k: "eq", strict: true, negate: false, l: read(declared), r: libConstUndefined(span), type: { k: "bool" }, span }
      reads.push({ value, read: { k: "cond", test, then: read(first), else: read(second), type, span } })
    }
  }
  // Each test is the comparison `k === m` lowers to (`lowerBinary`): `num` equality on numbers, strict `eq` otherwise (a
  // string-literal key is an enum of its literals, a literal or a `str`, all primitive identity types).
  const numeric = arms.every((arm) => typeof arm.value === "number")
  if (numeric ? !isNumType(key.type) : arms.some((arm) => typeof arm.value !== "string")) {
    return refuse("a key type that mixes string and number literals")
  }
  const test = (value: string | number): TsirExpr => {
    const lit: TsirExpr = { k: "lit", value, type: { k: "lit", value }, span }
    return numeric
      ? { k: "num", op: "eq", args: [key, lit], type: { k: "bool" }, span }
      : { k: "eq", strict: true, negate: false, l: key, r: lit, type: { k: "bool" }, span }
  }
  // Every arm is guarded, the last included: nothing in the model checks that the key is a member (a string-literal
  // union is carried as its string, and a narrowing to it, such as a type predicate that lies, inserts no projection).
  // A key outside the members reads `undefined` in JS (or a prototype member); the model reads that `undefined` as a
  // `never` under a recorded TSL-S4 assumption, unwrapped like `x!` (`getDM`): a model failure, never another
  // arm's field (fail-closed, as an exhaustive `switch` ends in a model failure). A `never` lands at every type, those
  // that hold `undefined` themselves included (`unknown`, T-P6-224): no value of the read's type stands for the failure.
  const assumption = freshAssumption(ctx, node, "cast", `${what}: the key is assumed one of the literal's own keys (its literal-union type is not checked at runtime), recorded for TSL-S4`)
  const absent: TsirExpr = { ...libConstUndefined(span), type: { k: "option", some: NEVER, none: "undef" } }
  let out: TsirExpr = { k: "assumeCast", arg: absent, to: NEVER, assumption, type: NEVER, span }
  for (const { value, read } of [...reads].reverse()) out = { k: "cond", test: test(value), then: read, else: out, type, span }
  return out
}

/** The types the field `name`, declared `declared`, is read at as one member of the keyed read `node` of `receiver`, which the
 * checker types `read` (T-P6-224): the kinds of value the field holds that a test left in the read. The translator takes them out
 * of the field, and a wrong narrowing is a model failure.
 * - Every kind the field holds, or a type that does not say its kinds: the field as it is declared.
 * - None: no type, for the field is no value of the read.
 * - One kind: the field's member of it, the `string` of a `string | undefined` after `typeof t[k] === "string"`,
 *   the variant of a tagged union after a test of its tag.
 * - Several kinds: the union of the field's members of them, declared as the type mapper declares the type of `t.a` after the
 *   same test, also where the read holds a kind more than the field does (`string | number` of `{ a: string | number | boolean;
 *   b: bigint }` after `typeof t[k] !== "boolean"`).
 * - A nil beside them: an option of these. Both nils alone have no one type: `undefined`, then `null`, two reads that a test
 *   of the field tells apart. */
function memberReadTypes(ctx: LowerContext, node: Node, receiver: Node, name: string, declared: TsirType, read: TsirType): readonly TsirType[] | Diagnostic {
  const left = kindsOf(ctx, read)
  const held = kindsOf(ctx, declared)
  if (left === undefined || held === undefined) return [declared]
  const kept = [...held].filter(([kind, member]) => left.has(kind) || undecidedAgainst(member, left))
  if (kept.length === held.size) return [declared]
  const nils = (["undef", "null"] as const).filter((nil) => kept.some(([kind]) => kind === nil))
  const present = kept.filter(([kind]) => kind !== "undef" && kind !== "null")
  const [one, other] = present
  if (one === undefined) return nils.map((k) => ({ k }))
  const some = other === undefined ? one[1].type : keptUnion(ctx, node, receiver, name, new Set(present.map(([kind]) => kind)))
  if ("code" in some) return some
  const [nil, both] = nils
  return [nil === undefined ? some : { k: "option", some, none: both === undefined ? nil : "both" }]
}

/** The union of the members of the property `name` of `receiver` that are of a kind of `kept`, no nil among them, mapped as the
 * checker's type of a narrowed read is: one declaration per set of members. */
function keptUnion(ctx: LowerContext, node: Node, receiver: Node, name: string, kept: ReadonlySet<string>): TsirType | Diagnostic {
  const property = receiverProperty(ctx, receiver, name)
  const whole = property === undefined ? undefined : propertyType(ctx, property)
  const parts = whole === undefined ? [] : unionMembers(ctx.adapter, whole)
  const ofKind = parts.filter((part) => {
    const mapped = mapType(ctx.types, part, node, 0)
    return [...(kindsOf(ctx, mapped)?.keys() ?? [])].some((kind) => kept.has(kind))
  })
  const declared = declaredUnionOf(ctx.types, ofKind)
  const union = declared === undefined ? mapUnion(ctx.types, ofKind, node, 0) : mapNamedUnion(ctx.types, ofKind, node, 0, declared)
  return "code" in union ? refuseType(ctx, { refusal: union }) : union
}

/** A member of a type: its type and, where its values are objects, the family of them within which the kinds hold no common value,
 * the variants of one tag field ({@link kindsOf}). */
interface KindMember { readonly type: TsirType; readonly family?: string }

/** May a value of `member`, whose kind is none of `left`, still be a value of a type of the kinds `left`? An object may be one of
 * another family: a union that a test leaves may be told by another tag field than the union of the field is. */
function undecidedAgainst(member: KindMember, left: ReadonlyMap<string, KindMember>): boolean {
  return member.family !== undefined && [...left.values()].some((other) => other.family !== undefined && other.family !== member.family)
}

/** The members of a type, by the kind of value each holds, as the tests of the language tell them apart: a nil, a primitive, an
 * array, a `Date` or a record, or the variant of a tagged union, by its tag. An object of another type (a function, a map, a
 * tuple, a library's) is a kind of its own, named by its type. `undefined` where the type does not say what it holds (the
 * carrier, a refused type). The type mapper gives an alias as what it stands for, so no alias is looked through here; a type
 * that named one would say no kinds. */
function kindsOf(ctx: LowerContext, type: TsirType | Diagnostic): ReadonlyMap<string, KindMember> | undefined {
  if (isTypeDiagnostic(type)) return undefined
  const decls = declarations(ctx.types)
  const decl = type.k === "ref" ? decls.get(type.decl) : undefined
  if (decl?.k === "union") return new Map(decl.variants.map((variant) => variantKind(decl, variant)))
  const nils = type.k !== "option" ? [] : type.none === "both" ? (["undef", "null"] as const) : [type.none]
  const members = type.k === "option" ? [type.some] : decl?.k === "typeofUnion" ? decl.members : undefined
  if (members === undefined) {
    const kind = kindOf(type, decls)
    return kind === undefined ? undefined : new Map([kind])
  }
  const kinds = new Map<string, KindMember>(nils.map((k) => [k, { type: { k } }]))
  for (const member of members) {
    const inner = kindsOf(ctx, member)
    if (inner === undefined) return undefined
    for (const [kind, of] of inner) kinds.set(kind, of)
  }
  return kinds
}

/** The types whose values are all objects, beside a list and a record; the carrier is of the form of one. */
const OBJECT_TYPES: ReadonlySet<TsirType["k"]> = new Set(["fn", "map", "set", "tuple", "lib", "opaque"])

/** The kind of a type that is no union ({@link kindsOf}). */
function kindOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly [string, KindMember] | undefined {
  if (type.k === "undef" || type.k === "null") return [type.k, { type }]
  if (type.k === "array") return [type.k, { type, family: type.k }]
  if (OBJECT_TYPES.has(type.k)) return isUnknownType(type) ? undefined : [typeKey(type), { type, family: typeKey(type) }]
  if (type.k === "ref") {
    for (const decl of decls.values()) {
      const variant = decl.k === "union" ? decl.variants.find(({ record }) => record === type.decl) : undefined
      if (decl.k === "union" && variant !== undefined) return variantKind(decl, variant)
    }
  }
  const member = memberKindOf(type, (id) => decls.get(id)?.k)
  return member === undefined ? undefined : [member, member === "record" ? { type, family: member } : { type }]
}

/** The kind of a variant: its tag, which tells it from the other variants of any union with the same tag field. */
function variantKind(union: Extract<TsirTypeDecl, { readonly k: "union" }>, variant: TsirVariant): readonly [string, KindMember] {
  return [JSON.stringify([union.tagField, variant.tag]), { type: { k: "ref", decl: variant.record }, family: `tag ${union.tagField}` }]
}

/** `T | undefined`: an option has one absent value of each nil. */
function orUndefined(type: TsirType): TsirType {
  if (type.k !== "option") return type.k === "undef" ? type : { k: "option", some: type, none: "undef" }
  return type.none === "null" ? { ...type, none: "both" } : type
}

/** The own keys of an object literal, in source order, when every member is a plain `name: value` or shorthand `name`
 * with a static name (never a computed name, a spread, a method or an accessor) and no key is `__proto__` or
 * `constructor`; otherwise why not. */
function objectLiteralStaticKeys(ctx: LowerContext, literal: Node): string[] | string {
  const sf = sourceFileOf(ctx, literal)
  if (sf === undefined) return "an object literal whose source file is unknown"
  const keys: string[] = []
  for (const property of (literal as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) {
      return "the literal holds a spread, a method or an accessor, so its keys are not its static names"
    }
    const key = staticPropertyKey(sf, (property as unknown as { readonly name: Node }).name)
    if (key === undefined) return "the literal holds a computed or numeric name whose key is not static"
    if (PROTOTYPE_KEYS.has(key)) return `the literal holds the key ${JSON.stringify(key)}, which is not modelled as a plain field`
    if (!keys.includes(key)) keys.push(key)
  }
  return keys
}

/** The members of the key's checker type when it is a union of string or number literal types (one literal counts),
 * each with its exact value (a number is its property key `Number::toString`, as ToPropertyKey does); otherwise
 * why not. */
function literalUnionMembers(ctx: LowerContext, keyNode: Node): (string | number)[] | string {
  const type = certain(() => ctx.adapter.typeAt(keyNode))
  if (type === undefined) return "a key without a checker type"
  const members: (string | number)[] = []
  for (const part of certain(() => ctx.adapter.unionParts(type)) ?? [type]) {
    if (certain(() => ctx.adapter.stringLiteralText(part)) !== undefined) {
      const exact = exactStringLiteralOf(ctx.types, part)
      if (exact === undefined) return "a string literal member whose exact code units are unknown (U+FFFD)"
      members.push(exact)
      continue
    }
    const value = certain(() => ctx.adapter.literalValue(part))
    if (typeof value !== "number") return `a member \`${certain(() => ctx.adapter.typeText(part, keyNode)) ?? "?"}\` that is not a string or number literal`
    members.push(value)
  }
  return members
}

/** The subject of a computed `Math` member call's `TSL-E213` details (T-P6-58). */
const MATH_KEYED_CALL = "a computed `Math` member call"

/** A call `Math[k](a…)` (T-P6-58; tempo's `diffRound`: `Math[method](value)` with `method: "trunc" | "round" | "floor" |
 * "ceil"`), where `Math` is the library's own global by symbol (a local or imported `Math` is an ordinary value,
 * ADR-EL-005) and `k`'s checker type is a union of string literals each of which names a `Math` function whose catalogue
 * row has a form that admits the call: it lowers to a match on `k` whose arms are those rows' calls
 * (`k === m₁ ? Math.m₁(a…) : … k === mₙ ? Math.mₙ(a…) : (undefined as T)`), the members in code-unit order, every
 * arm guarded and the fallback a recorded TSL-S4 assumption that fails the model, as for a literal-union-keyed read
 * (T-P6-23): the key's type is trusted, not checked, and in JS a key outside it calls another function or throws. The
 * rows are chosen by the member's resolved origin `es/Math#m`, never by the callee's spelling; the arguments are
 * lowered once and evaluated in the arm that runs, after the key, as in JS.
 *
 * `undefined` when the callee is not an element access on the global `Math` (the caller lowers it as before). A located
 * `TSL-E213` (the code such a call had before this lowering) when it is one but is not admitted: an optional chain, a
 * key the program's constants fix, a key type that is not a union of string literals (a `string`), a member without a
 * modelled row or whose forms do not admit the call, or a key expression that is not a plain read. */
function lowerMathKeyedCall(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  if (callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
  const access = callee as unknown as { readonly expression: Node; readonly argumentExpression: Node; readonly questionDotToken?: unknown }
  if (esGlobalName(ctx, access.expression) !== "Math") return undefined
  const keyNode = access.argumentExpression
  const refuse = (why: string): Diagnostic => refuseExpr(ctx, "TSL-E213", callee, `${MATH_KEYED_CALL}: ${why}`)
  if (access.questionDotToken !== undefined || (node as unknown as { readonly questionDotToken?: unknown }).questionDotToken !== undefined) {
    return refuse("an optional chain (`Math?.[k]`, `Math[k]?.()`) is not modelled")
  }
  if (typeof constantKeyValue(ctx, keyNode, 0) !== "object") return refuse("a key the program's constants fix is not modelled: call the member by name (`Math.trunc(x)`)")
  const members = literalUnionMembers(ctx, keyNode)
  if (typeof members === "string") return refuse(`its key type is not a union of string literals naming modelled \`Math\` functions: ${members}`)
  // Each member names a `Math` property by its resolved origin `es/Math#m` (checked before the call's type, which the
  // checker makes `any` for a key outside `Math`'s own).
  const refs: { readonly member: string; readonly ref: BuiltinRef }[] = []
  for (const member of members) {
    if (typeof member !== "string") return refuse(`its key type admits ${member}, which names no \`Math\` function`)
    const ref = builtinRefOfOrigin({ k: "lib", name: `es/Math#${member}` })
    if (ref === undefined) return refuse(`its key type admits ${JSON.stringify(member)}, which names no \`Math\` function`)
    refs.push({ member, ref })
  }
  const typed = typeAt(ctx, node)
  if ("refusal" in typed) return refuseType(ctx, typed)
  const type = typed.type
  const arms: { readonly member: string; readonly model: ReturnType<typeof canonicalModelId>; readonly form: FormId }[] = []
  for (const { member, ref } of refs) {
    const row = builtinRow(ref)
    const selected = selectForm(row, formCallOf(ctx, node, ref, null, args, type), typeResolverOf(ctx), callShapeFacts(ctx, node, row))
    if (selected.k !== "form") return refuse(`its key type admits ${JSON.stringify(member)}, and no modelled row admits the call \`Math.${member}\`: ${selected.reason}`)
    arms.push({ member, model: canonicalModelId(ref), form: selected.form.id })
  }
  const key = lowerExpr(ctx, keyNode)
  if (isDiagnostic(key)) return key
  if (!isTotalPure(key)) return refuse("a key expression that is not a plain read (the match tests it once per arm)")
  const span = ctxSpan(ctx, node)
  // The arms in code-unit order of their members: the checker's union order is its type ids'.
  arms.sort((a, b) => (a.member < b.member ? -1 : a.member > b.member ? 1 : 0))
  const assumption = freshAssumption(ctx, node, "cast", `${MATH_KEYED_CALL}: the key is assumed one of its literal-union members (its type is not checked at runtime), recorded for TSL-S4`)
  const absent: TsirExpr = { ...libConstUndefined(span), type: { k: "option", some: type, none: "undef" } }
  let out: TsirExpr = { k: "assumeCast", arg: absent, to: type, assumption, type, span }
  for (const { member, model, form } of [...arms].reverse()) {
    const call = lowerOpaqueCall(ctx, { call: node }, { libCall: { model, form, receiver: null, args: [...args], type } }, node, `Math.${member}`)
    if (isDiagnostic(call)) return call
    const lit: TsirExpr = { k: "lit", value: member, type: { k: "lit", value: member }, span }
    out = { k: "cond", test: { k: "eq", strict: true, negate: false, l: key, r: lit, type: { k: "bool" }, span }, then: call, else: out, type, span }
  }
  return out
}

/** The record, union or enum declaration a value of `type` is (through
 * aliases of any length), or `undefined` for anything else (an array, a
 * string, a map, an unknown id, an alias cycle…). The alias walk is the
 * declaration lens's (`@ts-lean/tsir` `decls.ts`, D-10); exported for
 * `alias-chains.test.ts` only, not from the package index. */
export function declaredHolder(ctx: LowerContext, type: TsirType): Exclude<TsirTypeDecl, { readonly k: "alias" }> | undefined {
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" ? resolved.decl : undefined
}

/** The ES constructor a `new X` target names: `X` is a bare identifier that is the library's own
 * global by symbol (a local `Map` is an ordinary class, T-P0-54), and the origin is the constructor
 * row of the global (`X`'s `constructor` member). `resolveOrigin` gives a bare global no origin (it has no parent symbol), so
 * the constructor origin is built here, from the symbol's name and never from the spelling. */
function esConstructorOrigin(ctx: LowerContext, target: Node): { readonly k: "lib"; readonly name: string } | undefined {
  const name = esGlobalName(ctx, target)
  return name === undefined ? undefined : { k: "lib", name: constructorOriginName(name) }
}

// --- class members (T-P6-09) ------------------------------------------------

/** The `self` local of every method and get accessor of a record class (`lowerClass`): reserved, so no source binding
 * takes it. */
export const SELF_ID: LocalId = "l:self"

/** Whose `this` a class member's body reads (T-P6-09): an instance member's (a method or a get accessor, lowered as a
 * function over `self` of the record `selfType`), or a static method's, whose `this` is the class itself (not a value of
 * the model). `node` is the member: a `this` inside a nested `function` (its own `this`) is not the member's. */
export type ClassReceiver =
  | { readonly k: "instance"; readonly node: Node; readonly selfType: TsirType }
  | { readonly k: "static"; readonly node: Node; readonly className: string }

/** The receiver of the member being lowered, per context (kept off `LowerContext`, like `stmt.ts`'s label state). */
const classReceivers = new WeakMap<LowerContext, ClassReceiver>()

/** Lower `body` with `receiver` as the member whose `this` the lowering reads; the previous receiver is restored on exit. */
export function withClassReceiver<A>(ctx: LowerContext, receiver: ClassReceiver, body: () => A): A {
  const previous = classReceivers.get(ctx)
  classReceivers.set(ctx, receiver)
  try {
    return body()
  } finally {
    if (previous === undefined) classReceivers.delete(ctx)
    else classReceivers.set(ctx, previous)
  }
}

/** The nearest enclosing node that binds `this` for `node`: arrow functions do not (they read their enclosing `this`). */
function thisContainer(ctx: LowerContext, node: Node): Node | undefined {
  let current = certain(() => ctx.adapter.parentOf(node))
  while (current !== undefined) {
    switch (current.kind) {
      case SyntaxKind.FunctionDeclaration:
      case SyntaxKind.FunctionExpression:
      case SyntaxKind.MethodDeclaration:
      case SyntaxKind.GetAccessor:
      case SyntaxKind.SetAccessor:
      case SyntaxKind.Constructor:
      case SyntaxKind.ClassStaticBlockDeclaration:
      case SyntaxKind.PropertyDeclaration:
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
      case SyntaxKind.SourceFile:
        return current
    }
    current = certain(() => ctx.adapter.parentOf(current!))
  }
  return undefined
}

/** `this` (T-P6-09): inside an instance member of a record class (a method or a get accessor, through any arrow function)
 * it is the member's `self`; anywhere else it is refused, located (TSL-E211): a static method's `this` is the class, and
 * a nested `function` or a function outside a class has its own. */
function lowerThis(ctx: LowerContext, node: Node): Lowered {
  const receiver = classReceivers.get(ctx)
  const container = receiver === undefined ? undefined : thisContainer(ctx, node)
  if (receiver !== undefined && container !== undefined && sameNode(container, receiver.node)) {
    if (receiver.k === "instance") return { k: "var", ref: SELF_ID, type: receiver.selfType, span: ctxSpan(ctx, node) }
    return refuseExpr(ctx, "TSL-E211", node, `\`this\` in a static method of class ${receiver.className} is the class itself, which is not a value of the model`)
  }
  return refuseExpr(ctx, "TSL-E211", node, "`this` outside a method")
}

/** A read of a `get` accessor of an admitted record class (T-P6-09): the accessor is the function `Class.key` over the
 * record. Only a read that runs the class's own accessor is that call: `this.key` in a member of the class being lowered
 * (whose accessor, own or inherited, is that class's `Class.key`), and a read of a FRESH instance, `new C(…).key` or a
 * `const` bound to `new C(…)`. A value of the class type may be an object literal of that type, whose `key` is a plain
 * own field, or an instance of a subclass that overrides the accessor: such a read is refused TSL-E310 (the model would
 * run the class's accessor where JavaScript reads the value's own member). `undefined` when `name` is no accessor of the
 * receiver's record class. */
function lowerAccessorRead(ctx: LowerContext, node: Node, objNode: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered | undefined {
  const receiver = obj.type.k === "option" ? obj.type.some : obj.type
  if (receiver.k !== "ref") return undefined
  const recordClass = recordClassOf(ctx.types, receiver.decl)
  if (recordClass === undefined || !recordClass.getters.has(name)) return undefined
  const ownAccessor = !optionalChain && obj.type.k === "ref" && ((obj.k === "var" && obj.ref === SELF_ID) || freshInstanceOf(ctx, objNode, receiver.decl))
  if (!ownAccessor) {
    return refuseExpr(ctx, "TSL-E310", node, `the get accessor ${recordClass.name}.${name} read through a value of the class type: the value may be an object literal of the type, whose \`${name}\` is a plain field, or an instance of a subclass that overrides the accessor; only \`this.${name}\` in the class and a read of a fresh instance (\`new ${recordClass.name}(…)\` or a \`const\` bound to one) run the class's own accessor`)
  }
  const callee = `v:${idModule(receiver.decl)}#${idName(receiver.decl)}.${name}` as DeclId
  return { k: "call", callee, args: [obj], type: deferredType(typeAt(ctx, node)), span: ctxSpan(ctx, node) }
}

/** Is `node` a fresh instance of the record class `typeId`: `new C(…)` of that class (through parentheses), or a read
 * of a `const` declared with such an initialiser? Its accessors are then the class's own (T-P6-09). */
function freshInstanceOf(ctx: LowerContext, node: Node, typeId: string): boolean {
  let current = node
  while (current.kind === SyntaxKind.ParenthesizedExpression) current = (current as unknown as { readonly expression: Node }).expression
  if (current.kind === SyntaxKind.Identifier) {
    const symbol = certain(() => ctx.adapter.symbolAt(current))
    const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
    if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return false
    const list = certain(() => ctx.adapter.parentOf(declaration))
    const initializer = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (list === undefined || bindingKind(list) !== "const" || initializer === undefined) return false
    if ((declaration as unknown as { readonly name: Node }).name.kind !== SyntaxKind.Identifier) return false
    current = initializer
    while (current.kind === SyntaxKind.ParenthesizedExpression) current = (current as unknown as { readonly expression: Node }).expression
  }
  if (current.kind !== SyntaxKind.NewExpression) return false
  const target = constructedRecordClass(ctx, (current as unknown as { readonly expression: Node }).expression)
  return target !== undefined && `t:${target.rel}#${target.name}` === typeId
}

/** The admitted record class of the program a `new` callee names by an identifier, with its shape and its module; or
 * `undefined` (a refused class, an error class, a library class, a callee that is not the class's own name). */
function constructedRecordClass(ctx: LowerContext, callee: Node) {
  if (callee.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(callee))
  if (symbol === undefined) return undefined
  const program = programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(symbol)))
  if (program === undefined) return undefined
  const shape = recordClassShape(program.file, program.declaration, ctx)
  if (isRecordClassRefusal(shape) || isErrorClassShape(shape)) return undefined
  const name = (program.declaration as unknown as { readonly name?: { readonly text?: string } }).name?.text
  if (name === undefined) return undefined
  const rel = idModule(valueDeclId(ctx.repoRoot, program.file.fileName, name))
  return { shape, name, rel, file: program.file, declaration: program.declaration }
}

/** The fields an implicit constructor cannot build (T-P6-09): every field without an initialiser. A class with one and
 * no constructor builds an instance without that key, which its record says it holds. */
export function unbuiltFields(shape: { readonly fields: readonly { readonly key: string; readonly initializer: Node | undefined }[] }): readonly string[] {
  return shape.fields.filter((field) => field.initializer === undefined).map((field) => field.key)
}

/** `new C(…)` of an admitted record class of the program (T-P6-09): the call of its constructor function
 * `C.constructor`, which returns the record (`lowerClass`). Refused TSL-E205, located, when the class has no constructor
 * function: a derived class (its construction runs the base's through `super`), or a class without a constructor whose
 * fields are not all initialised. A constructor the lowering refused refuses its callers (TSL-E217). `undefined` for any
 * other `new`. */
function lowerClassConstruction(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  const target = constructedRecordClass(ctx, callee)
  if (target === undefined) return undefined
  const { shape, name } = target
  if (shape.derived) return refuseExpr(ctx, "TSL-E205", node, `new ${name}: ${name} extends a program class, and the construction of its base's part (\`super\`) is not modelled`)
  if (shape.ctor === undefined && unbuiltFields(shape).length > 0) {
    return refuseExpr(ctx, "TSL-E205", node, `new ${name}: class ${name} has no constructor and its field ${unbuiltFields(shape)[0]} has no initialiser, so the instance would not hold the field its record declares`)
  }
  const rest = shape.ctor === undefined ? undefined : (shape.ctor as unknown as { readonly parameters: readonly { readonly dotDotDotToken?: unknown }[] }).parameters.find((p) => p.dotDotDotToken !== undefined)
  if (rest !== undefined) return refuseExpr(ctx, "TSL-E205", node, `new ${name}: its constructor has a rest parameter, whose arguments a \`new\` does not pack`)
  const typed = userCallType(ctx, node)
  if ("refusal" in typed) return typed.refusal
  // The constructor function returns the class's record; where the instance type maps to anything else (a class imported
  // from another module is mapped structurally until T-P6-47), the call would not have the type of its callee.
  const record = `t:${target.rel}#${name}`
  if (typed.type.k !== "ref" || typed.type.decl !== record) {
    return refuseExpr(ctx, "TSL-E205", node, `new ${name}: the instance type does not map to the record ${record} here (a class type imported from another module is not its record yet)`)
  }
  return { k: "call", callee: valueDeclId(ctx.repoRoot, target.file.fileName, `${name}.constructor`), args: [...args], type: typed.type, span: ctxSpan(ctx, node) }
}

/** `C.m(…)` where `C` names a class of the program by its own identifier and `m` resolves to a `static` method declared in
 * a class of the program (T-P6-09): the call of the module function `D.m` of the declaring class `D` (`C` itself, or a
 * base it inherits the static from: a static method reads no `this`, so the inherited one is the base's). A class value
 * read through anything but the class's name (`const K = C; K.m()`, a parameter of type `typeof C`) may be a subclass
 * that overrides `m`: not this form. A method the lowering refused (or a refused class, which has none) refuses its
 * callers (TSL-E217). `undefined` for any other call. */
function lowerStaticMethodCall(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const view = callee as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
  if (view.expression.kind !== SyntaxKind.Identifier || view.questionDotToken !== undefined) return undefined
  const classSymbol = certain(() => ctx.adapter.symbolAt(view.expression))
  if (classSymbol === undefined || programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(classSymbol))) === undefined) return undefined
  const memberSymbol = certain(() => ctx.adapter.symbolAt(view.name))
  const member = memberSymbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(memberSymbol))
  if (member === undefined || member.kind !== SyntaxKind.MethodDeclaration) return undefined
  if (!((member as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((m) => m.kind === SyntaxKind.StaticKeyword)) return undefined
  const owner = certain(() => ctx.adapter.parentOf(member))
  const ownerName = owner === undefined ? undefined : (owner as unknown as { readonly name?: { readonly text?: string } }).name?.text
  const ownerFile = owner === undefined ? undefined : certain(() => ctx.adapter.sourceFileOf(owner))
  if (owner === undefined || owner.kind !== SyntaxKind.ClassDeclaration || ownerName === undefined || ownerFile === undefined || !ctx.sourceFiles.includes(ownerFile)) return undefined
  const key = staticPropertyKey(ownerFile, (member as unknown as { readonly name: Node }).name)
  if (key === undefined) return undefined
  const rest = (member as unknown as { readonly parameters: readonly { readonly dotDotDotToken?: unknown }[] }).parameters.find((p) => p.dotDotDotToken !== undefined)
  if (rest !== undefined) return refuseExpr(ctx, "TSL-E214", node, `the static method ${ownerName}.${key} has a rest parameter, whose arguments a member call does not pack`)
  const typed = userCallType(ctx, node)
  if ("refusal" in typed) return typed.refusal
  return { k: "call", callee: valueDeclId(ctx.repoRoot, ownerFile.fileName, `${ownerName}.${key}`), args: [...args], type: typed.type, span: ctxSpan(ctx, node) }
}

/** The constructor row `new C(…)` runs when `C` is an error class of the program (T-P6-06, `recordClassShape`): a class that
 * extends `Error` or a NativeError, directly or through other such classes, and adds nothing to the instance. Its
 * implicit (or only forwarding) constructor runs the native constructor's steps with the native prototype's `name`
 * (ECMA-262 §20.5.1.1, §10.2.1.3 step 6.a: a derived class's constructor calls its base's), so the call is the native
 * constructor's call and builds the same modelled error value. `undefined` for any other callee. */
function errorClassConstructorOrigin(ctx: LowerContext, callee: Node): { readonly k: "lib"; readonly name: string } | undefined {
  if (callee.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(callee))
  if (symbol === undefined) return undefined
  const program = programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(symbol)))
  if (program === undefined) return undefined
  const shape = recordClassShape(program.file, program.declaration, ctx)
  return isErrorClassShape(shape) ? { k: "lib", name: constructorOriginName(shape.error) } : undefined
}

/** The name of the ES library global a bare identifier is, by its symbol (`isEsGlobalAt`), never by its spelling; `undefined`
 * for any other node (a local, an import, a member access). */
function esGlobalName(ctx: LowerContext, target: Node): string | undefined {
  if (target.kind !== SyntaxKind.Identifier || !isEsGlobalAt(ctx.adapter, target)) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(target))
  if (symbol === undefined) return undefined
  const canonical = certain(() => ctx.adapter.canonicalSymbol(symbol))
  return ctx.adapter.symbolName(canonical)
}

/** The global function a bare callee names (`parseInt(s)`, `String(n)`, T-P6-18): the callee is an identifier that is the
 * library's own global by symbol (a local or imported `parseInt` is an ordinary function, ADR-EL-005), and the origin is
 * the row of the global object named by the symbol's name, never by the spelling. Only a row the catalogue gives a form
 * is reached: every other global binding (`encodeURI`, `Date()`, …) keeps its `TSL-E213` refusal. `resolveOrigin` gives
 * a global function no origin (it has no parent symbol), so the origin is built here. */
function esGlobalFunctionOrigin(ctx: LowerContext, callee: Node): { readonly k: "lib"; readonly name: string } | undefined {
  const name = esGlobalName(ctx, callee)
  if (name === undefined) return undefined
  const origin = { k: "lib" as const, name: globalOriginName(name) }
  const ref = builtinRefOfOrigin(origin)
  return ref !== undefined && builtinRow(ref).forms.length > 0 ? origin : undefined
}

/** Alias refs of the program's types followed, for the catalogue's form selection (D-03 §7). */
export function typeResolverOf(ctx: LowerContext): TypeResolver {
  return declResolver(declarations(ctx.types))
}

/** The checker's own shape of every callback argument a form of `row` expects: how many parameters its
 * (single) call signature declares and whether one is a rest parameter. JavaScript calls an array
 * callback with `(value, index, array)`, so a callback declaring more parameters than the form passes,
 * an optional one included, or a rest parameter, reads an argument the form does not supply. It is read
 * from the checker's signature, not from the syntax: a function literal and an identifier bound to a
 * function are the same thing here. `"no-single-signature"` when the value has none or several (a
 * union, an overload set, a non-function, `undefined`). The only checker-dependent input of
 * `selectForm` (D-03 §7). */
export function callShapeFacts(ctx: LowerContext, node: Node, row: BuiltinRow): CallShapeFacts {
  const args = (node as unknown as { arguments?: readonly Node[] }).arguments ?? []
  const callbacks = new Map<number, { readonly params: number; readonly rest: boolean } | "no-single-signature">()
  for (const form of row.forms) {
    const position = formById(form.id as FormId).callback?.arg
    if (position === undefined || callbacks.has(position) || args[position] === undefined) continue
    const type = certain(() => ctx.adapter.typeAt(args[position]!))
    // A contained panic would read as "no rest parameter": the form accepted.
    const signatures = type === undefined ? [] : certain(() => ctx.adapter.callSignatures(type))
    if (signatures.length !== 1) {
      callbacks.set(position, "no-single-signature")
      continue
    }
    const shape = ctx.adapter.signatureShape(signatures[0]!)
    callbacks.set(position, certain(() => ({ params: shape.parameters.length, rest: shape.rest })))
  }
  const callee = (node as unknown as { expression?: Node }).expression
  if (row.forms.some((form) => REGEX_RECEIVER_FORM_IDS.has(form.id)) && callee !== undefined && callee.kind === SyntaxKind.PropertyAccessExpression) {
    const regexReceiver = regexSourceOf(ctx, (callee as unknown as { expression: Node }).expression)
    if (regexReceiver === "fresh" || regexReceiver === "stateless") return { callbacks, regexReceiver }
  }
  if (row.forms.some((form) => REGEX_ARGUMENT_FORM_IDS.has(form.id)) && args[0] !== undefined) {
    const regexArgument = regexSourceOf(ctx, args[0])
    if (regexArgument !== undefined) return { callbacks, regexArgument }
  }
  return { callbacks }
}

/** Lower a call or `new`. The callee's origin decides (ADR-EL-005): a collected user function →
 * `call`; an ES built-in → the catalogue row picks the form once (`selectForm`), and the call is a
 * `libCall` (accepted form), the opaque external (an unmodelled method), `typeTest`
 * (`Array.isArray`) or TSL-E205 (an unmodelled constructor); an external package/library symbol →
 * `extCall`. */
/** Whether a call is part of an optional chain (what the parser's optional-chain node flag says, decoded from the
 * syntax): a `?.` on the left spine of its callee, through member accesses, element accesses, calls and `!`, never
 * through parentheses (`(o?.a).f()` ends the chain). `o?.a.f(x)`, `o.a?.f(x)` and `xs?.f(x)` are; `o.a.f(x)` is not. */
function isOptionalChainCall(node: Node): boolean {
  let link = (node as unknown as { expression: Node }).expression
  for (;;) {
    if (link.kind !== SyntaxKind.PropertyAccessExpression && link.kind !== SyntaxKind.ElementAccessExpression && link.kind !== SyntaxKind.CallExpression && link.kind !== SyntaxKind.NonNullExpression) return false
    if ((link as unknown as { questionDotToken?: unknown }).questionDotToken !== undefined) return true
    link = (link as unknown as { expression: Node }).expression
  }
}

/** The call `selectForm` judges (T-BLT-31, C03.38). A member call that is part of an optional chain on an option-typed
 * receiver is judged on the PAYLOAD (the row is applied to the value the chain found, D-03 §3), and against the member's
 * own result (`memberResultOf`, never the chain's `U | undefined`). The recorded node keeps the chain as its receiver and
 * the chain's type as its type (no schema change, D-10 §5). An option receiver outside an optional chain is judged as it
 * is, so no form accepts it. */
function formCallOf(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): FormCall {
  const argTypes = args.map((a) => a.type)
  if (receiver !== null && isOptionalChainCall(node)) {
    const types = typeResolverOf(ctx)
    const resolved = types.resolve(receiver.type)
    if (resolved.k === "option") {
      const payload = types.resolve(resolved.some)
      return { receiver: payload, args: argTypes, result: memberResultOf({ ref }, payload, argTypes, type, types), argExprs: args }
    }
  }
  // The argument expressions too: `JSON.stringify` of a record reads how the value was built (its key order, T-P5-10).
  return { receiver: receiver === null ? null : receiver.type, args: argTypes, result: type, argExprs: args }
}

/** `s.matchAll(re)` where its iterator is consumed at once (T-P6-73): the list of its match arrays
 * (`REGEXP_MATCH_LIST_TYPE`), which `String.matchAll:regexp` accepts. TSIR has no iterator value, and an iterator is
 * spent by its one pass (a second `for…of` over the same iterator sees nothing), so the list stands for it only where
 * the call itself is that one pass: the iterable of a `for…of` (a `for await` is refused before its iterable is lowered,
 * `forAwaitRefusal`) or the operand of a spread in an array literal, through parentheses. Any other use keeps the checker's iterator type, which no form accepts. `undefined` for
 * every other call. */
function matchAllCallType(node: Node, ref: BuiltinRef): TypeAt | undefined {
  if (ref.owner !== "String" || ref.member !== "matchAll" || ref.placement !== "instance") return undefined
  let at = node
  while (at.parent !== undefined && at.parent.kind === SyntaxKind.ParenthesizedExpression) at = at.parent
  const parent = at.parent
  if (parent === undefined) return undefined
  // A call whose parent is a `for…of` is its iterable: the head's other part is a declaration list or an assignment
  // target, which a call is not (TS2364 refuses the file), and the body is a statement.
  const consumed =
    parent.kind === SyntaxKind.ForOfStatement || (parent.kind === SyntaxKind.SpreadElement && parent.parent !== undefined && parent.parent.kind === SyntaxKind.ArrayLiteralExpression)
  return consumed ? { type: REGEXP_MATCH_LIST_TYPE } : undefined
}

/** The flow site of an opaque call whose operand lands at no declared record, by the form's `site` fact (the catalogue
 * row, `CallForm.site`): the non-record relation has nothing to relate there (spec 007 §6). */
const FORM_SITES: Readonly<Record<NonNullable<CallForm["site"]>, (callee: string) => string>> = {
  "unknown-own-keys": (callee) => `${callee} of an \`unknown\` value (an own-key read: nothing lands at a record)`,
  "record-object": (callee) =>
    `${callee} of a string-keyed plain object or its \`[string, V]\` pairs (T-P6-46: the operand lands at the lib's \`{ [s: string]: T }\` or \`Iterable<readonly [PropertyKey, T]>\` with \`T\` the object's own value type, no declared record)`,
  "regexp-protocol": (callee) =>
    `${callee} with a regular expression (T-P6-07: the engine value lands at the lib's \`Symbol.replace\`/\`Symbol.split\`/\`Symbol.match\`/\`Symbol.search\` protocol type, no declared record; the other operands are primitives)`,
}

/** `Object.values(v)` of an `unknown` value `v` (T-P0-45): a list of `unknown` values. The checker types it `any[]` (the
 * `values(o: {})` overload), which the mapper refuses (`any`, ADR-EL-006 clause (d)); the values of an object of unknown
 * shape are values of any kind, the carrier's own. `undefined` for every other call. */
function unknownValuesType(ref: BuiltinRef, args: readonly TsirExpr[]): TypeAt | undefined {
  if (ref.owner !== "Object" || ref.member !== "values" || ref.placement !== "static" || args.length !== 1 || !isUnknownType(args[0]!.type)) return undefined
  return { type: { k: "array", elem: UNKNOWN_TYPE, readonly: false } }
}

/** The list `receiver.filter(…)` gives, when the elements it keeps are `unknown` values the checker types `any` (T-P6-215): the
 * call has a form that keeps the receiver's own elements (`unknownOperands: "kept"`). `undefined` for every other call. */
function keptUnknownsType(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null): TypeAt | undefined {
  if (receiver === null || isTypeDiagnostic(receiver.type) || !keepsElements(ref) || !narrowedToAnyList(ctx, node)) return undefined
  const list = presentType(ctx, receiver.type)
  return list.k === "array" && isUnknownType(list.elem) ? { type: UNKNOWN_LIST_TYPE } : undefined
}

/** Does a form of the member `ref` give a list of the receiver's own elements? */
const keepsElements = (ref: BuiltinRef): boolean => builtinRow(ref).forms.some((form) => formById(form.id as FormId)?.unknownOperands === "kept")

/** Does the value of `node` come from a place that holds an `unknown` value, by what the program declares and the lowering bound,
 * whatever the checker narrowed it to: a local, a carrier field of a holder record (T-P0-79, by its name or by a key, T-P6-214),
 * an element or a tuple member (T-P6-173)? */
function readsUnknownValue(ctx: LowerContext, node: Node): boolean {
  const place = stripParens(node)
  switch (place.kind) {
    case SyntaxKind.Identifier: {
      const local = localOf(ctx, place)
      const held = local === undefined ? undefined : (carrierNameType(ctx, local) ?? declaredTypeOf(ctx, place))
      return held !== undefined && isUnknownType(held)
    }
    case SyntaxKind.PropertyAccessExpression:
      return carrierFieldDeclared(ctx, place)
    case SyntaxKind.ElementAccessExpression:
      return carrierFieldDeclared(ctx, place) || readsUnknownElement(ctx, place)
    default:
      return false
  }
}

/** Does `receiver` (the object of a member call or of an element read) yield a list of `unknown` values the checker types `any`
 * (T-P0-45)? A place that holds an `unknown` value ({@link readsUnknownValue}) narrowed to an array (`Array.isArray(v)`: `any[]`),
 * a local bound to such a list, `Object.values(v)` of such a place, or the elements a call keeps of such a list
 * (`v.filter(…)`, T-P6-215). A callback's unannotated parameter over them is the carrier, not `any`. Judged on the syntax and the
 * declared types, without lowering the receiver twice: a callback is lowered before the receiver of its call. */
function yieldsUnknownElements(ctx: LowerContext, receiver: Node): boolean {
  const list = stripParens(receiver)
  if (list.kind !== SyntaxKind.CallExpression) {
    const local = list.kind === SyntaxKind.Identifier ? localOf(ctx, list) : undefined
    return narrowedToAnyList(ctx, list) && ((local !== undefined && carrierNameType(ctx, local)?.k === "array") || readsUnknownValue(ctx, list))
  }
  const call = list as unknown as { expression: Node; arguments: readonly Node[] }
  const origin = resolveOrigin(ctx.adapter, ctx.program, call.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined) return false
  if (ref.owner === "Object" && ref.member === "values" && ref.placement === "static") return call.arguments.length === 1 && readsUnknownValue(ctx, call.arguments[0]!)
  if (call.expression.kind !== SyntaxKind.PropertyAccessExpression || !keepsElements(ref)) return false
  return yieldsUnknownElements(ctx, (call.expression as unknown as { expression: Node }).expression)
}

/** The carrier for an unannotated callback parameter the checker types `any` because the callback is passed to a member
 * of a list of `unknown` values (`xs.some((x) => …)` after `Array.isArray(xs)`, T-P0-45); `undefined` otherwise. */
function unknownCallbackParam(ctx: LowerContext, lambda: Node, parameter: { readonly type?: Node }): TsirType | undefined {
  if (parameter.type !== undefined) return undefined
  const call = lambda.parent
  if (call === undefined || call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (!view.arguments.includes(lambda) || view.expression.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  return yieldsUnknownElements(ctx, (view.expression as unknown as { expression: Node }).expression) ? UNKNOWN_TYPE : undefined
}

/** Why a `Date` call that selects no form is refused (T-P6-52), by what the call would read: the host time zone,
 * a string parse, an implementation-defined string, or an operand the form does not take. The local-time members without a
 * form that build no string are Annex B's two-digit-year pair; the others are the forms `Date.getLocal` / `Date.setLocal`
 * over the parametric zone, refused with the form's reason. */
function dateRefusal(ref: BuiltinRef, arity: number, args: readonly TsirExpr[], reason: string): string {
  if (ref.placement === "constructor") {
    if (arity >= 2) return "`new Date(year, month, …)` reads its fields in the host time zone (LocalTime, realm.8, T-P6-54)"
    return `\`new Date(v)\`: ${reason}`
  }
  if (ref.placement === "static") return `\`Date.${ref.member}(v)\`: ${reason}`
  const row = builtinRow(ref)
  if (ref.member.startsWith("to")) return `\`Date#${ref.member}\` builds a string whose format (and, for the local forms, time-zone name) the model does not have`
  if (row.facts.readsLocalTime && row.forms.length === 0) return `\`Date#${ref.member}\` reads the host time zone and has no model (Annex B §B.2.3; realm.8, T-P6-54)`
  return `\`Date#${ref.member}\`: ${reason}`
}

/** Why `JSON.stringify` of a value of `type` may answer `undefined`, `undefined` when it always answers a string (or throws):
 * SerializeJSONProperty (ECMA-262 §25.5.2.2) answers `undefined` for `undefined`, a function and a symbol (which has no
 * TSIR type, `TSL-E102`). An element or a field that may be `undefined` is not this case: the text of the array or the
 * record is a string. A type the model holds only by name (a library's, `unknown`) is taken to be able to be one. */
function unserializedValue(type: TsirType, types: TypeResolver): string | undefined {
  const resolved = types.resolve(type)
  switch (resolved.k) {
    case "undef":
    case "void":
      return "is `undefined`"
    case "option":
      return resolved.none === "null" ? unserializedValue(resolved.some, types) : "may be `undefined`"
    case "fn":
      return "is a function"
    case "lib":
    case "opaque":
      return "has a type the model holds only by name, so it may be `undefined` as far as the model can tell"
    default:
      return undefined
  }
}

/** Refuse a `JSON.stringify` call no form models whose result may be `undefined` (T-P6-94): the ES library declares the
 * result `string`, so the opaque external would type it `TsLean.JsString`, and `JSON.stringify(v) === undefined` would be
 * the constant `false`. TSL-E214, located at the argument that decides it: a value that may be `undefined` or is a
 * function, an instance of a class with a `toJSON` (SerializeJSONProperty step 2 serializes what it returns), or a replacer
 * function whose result may be one of these (step 3: it is called on the whole value too). `undefined` when the result is a
 * string: the call stays the opaque external. A value whose type is refused, or is `unknown`, keeps that refusal. */
function refuseUnserialized(ctx: LowerContext, args: readonly TsirExpr[], nodes: readonly Node[]): Diagnostic | undefined {
  const types = typeResolverOf(ctx)
  const declared = "`JSON.stringify` then answers `undefined`, which its declared type `string` does not say"
  const [value, replacer] = args
  if (value !== undefined && !isUnknownType(value.type)) {
    const why = unserializedValue(value.type, types)
    if (why !== undefined) return refuseExpr(ctx, "TSL-E214", nodes[0]!, `the argument of \`JSON.stringify\` ${why}: ${declared}; test the value first, or serialize it inside an array or a record`)
    // The record of a class does not say which methods an instance has: the checker does. A record that holds a function is
    // not exact (R-Exact, `TSL-E305`), so only an instance can bring a `toJSON` here.
    const record = types.resolve(value.type)
    if (record.k === "ref" && recordClassOf(ctx.types, record.decl) !== undefined) {
      const instance = certain(() => ctx.adapter.typeAt(nodes[0]!))
      if (instance === undefined || certain(() => ctx.adapter.properties(instance)).some((p) => certain(() => ctx.adapter.symbolName(p)) === "toJSON")) {
        return refuseExpr(ctx, "TSL-E214", nodes[0]!, `the argument of \`JSON.stringify\` is an instance of a class with a \`toJSON\`, whose result is serialized in its place and may be \`undefined\`: ${declared}`)
      }
    }
  }
  if (replacer === undefined) return undefined
  const resolved = types.resolve(replacer.type)
  const called = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  const why = called.k === "fn" ? unserializedValue(called.result, types) : undefined
  return why === undefined ? undefined : refuseExpr(ctx, "TSL-E214", nodes[1]!, `the replacer of \`JSON.stringify\` is called on the whole value too, and its result ${why}: ${declared}`)
}

function lowerCall(ctx: LowerContext, node: Node): Lowered {
  const call = node as unknown as { expression: Node; arguments?: readonly Node[] }
  // `new Date` without an argument list is `new Date()` (ECMA-262 §13.3.5.1.1 step 4.a): its node has no `arguments`.
  const view = { expression: call.expression, arguments: call.arguments ?? [] }
  const callee = view.expression
  const isNew = node.kind === SyntaxKind.NewExpression

  const calleeText = (callee as unknown as { text?: string }).text ?? ""
  if (calleeText === "eval") {
    return refuseExpr(ctx, "TSL-E209", callee, "eval")
  }

  // The Effect adapter's calls (T-P5-02, EL-COMP-011 §4/§5): admitted rows,
  // service-tag members, port operations, and the refusal of every other
  // Effect export (Schema excepted: §6 is the type mapper's).
  const adapted = lowerEffectCall(ctx, node)
  if (adapted !== undefined) return adapted

  // A `new` target resolves through the constructor row of its global; every other callee through the checker's declaration.
  const origin = (isNew ? (esConstructorOrigin(ctx, callee) ?? errorClassConstructorOrigin(ctx, callee)) : undefined) ?? resolveOrigin(ctx.adapter, ctx.program, callee) ?? (isNew ? undefined : esGlobalFunctionOrigin(ctx, callee))
  const ref: BuiltinRef | undefined = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined

  // Scheduling the sequential model does not run (the async adapter, T-P5-05): `Promise.race`, `then`, `new Promise`,
  // the timers (TSL-E407), and a `Promise.all` that is not awaited (TSL-E406).
  const scheduled = schedulingRefusal(ctx, node, ref, isNew)
  if (scheduled !== undefined) return scheduled

  // The library's own `Object.is`, by resolved origin: a local or an import of that name is an ordinary value (T-P0-54).
  if (ref !== undefined && ref.owner === "Object" && ref.member === "is" && ref.placement === "static") {
    return refuseExpr(ctx, "TSL-E207", node, "Object.is")
  }

  // ADR-EL-006 clause (e) with `exactOptionalPropertyTypes` off (T-P6-27): a key-presence observation of a value with
  // an optional property, by resolved origin.
  const presence = flagEvidence(ctx).optionalPresence ? undefined : keyPresenceRefusal(ctx, node, ref, callee, view.arguments)
  if (presence !== undefined) return presence

  // Realm operations refuse before anything else touches the call (T-BUG-05,
  // T-P3-12, T-BLT-05, spec 007 §10): the catalogue row's `facts.realm`.
  // TSL-E310 wins over whatever later refusal would otherwise fire first
  // (`Reflect.get`: an `any` result or TSL-E101; `Reflect.set`: TSL-E313, a
  // receiver-mutation refusal; `new Proxy`: TSL-E214, from its handler-object
  // argument). The row is selected by resolved origin only (ADR-EL-005),
  // never callee text.
  if (ref !== undefined && builtinRow(ref).facts.realm === "refused") {
    return refuseExpr(ctx, "TSL-E310", node, realmOperationRefusal(ref))
  }

  const model = origin === undefined ? undefined : ctx.registry.lookup(origin)

  // Block-owner entries (e.g. Effect.gen) take a generator function; the
  // generator argument lowers through gen.ts BEFORE the general argument
  // lowering, because a generator node would refuse with E251 there.
  if (model !== undefined) {
    const entry = ctx.registry.get(model)
    if (entry?.status === "block-owner") {
      if (view.arguments.length === 0) {
        return refuseExpr(ctx, "TSL-E214", node, "block owner without a generator argument")
      }
      return lowerGeneratorFunction(ctx, node, view.arguments, model)
    }
  }

  if (ref !== undefined && ref.owner === "Array" && ref.member === "isArray" && ref.placement === "static" && view.arguments.length === 0) {
    return refuseExpr(ctx, "TSL-E214", node, "Array.isArray without an argument")
  }

  // A call of a user function whose signature has a REST parameter packs its trailing arguments into the one list the
  // function takes (`tsir/0.6`, T-CHK-25): here and nowhere else. Every other call lowers its arguments one for one.
  const restCall = isNew || (origin !== undefined && origin.k !== "local") || callee.kind !== SyntaxKind.Identifier ? undefined : restCallOf(ctx, node)
  const args: TsirExpr[] = []
  if (restCall !== undefined) {
    const packed = lowerRestArguments(ctx, node, view.arguments, restCall, calleeText)
    if ("code" in packed) return packed
    for (const arg of packed) args.push(arg)
  } else {
    // T-P6-70: a wider record value at an argument of a program function is judged after lowering, by the callee.
    const deferrable = deferrableProgramCall(ctx, node, callee) ? view.arguments : []
    for (const arg of deferrable) DEFERRABLE_ARGUMENTS.add(arg)
    try {
      for (const arg of view.arguments) {
        const lowered = lowerExpr(ctx, arg)
        if (isDiagnostic(lowered)) return lowered
        args.push(lowered)
      }
    } finally {
      for (const arg of deferrable) DEFERRABLE_ARGUMENTS.delete(arg)
    }
  }

  // T-P6-88: `Number(o)` of an option: the absent value converts to NaN before the form is selected.
  if (ref?.owner === GLOBAL_OWNER && ref.member === "Number" && args[0] !== undefined) args[0] = numberArgument(ctx, args[0])

  // T-P6-58: `Math[k](…)`, the library's own `Math` by symbol and a key that is not a constant: a match on the key whose
  // arms call the modelled `Math` rows (`lowerMathKeyedCall`). Such a callee has no origin (the checker gives a computed
  // member no symbol), so it never reaches the library path below.
  if (!isNew && origin === undefined) {
    const keyed = lowerMathKeyedCall(ctx, node, callee, args)
    if (keyed !== undefined) return keyed
  }

  // The callee's name for a relation refusal (T-P3-15): every opaque node is
  // built by `lowerOpaqueCall`, which relates the arguments to the resolved
  // signature (T-FLOW-08).
  const calleeName = origin?.k === "lib" ? origin.name : origin?.k === "package" ? `${origin.pkg}/${origin.module}#${origin.export}` : qualifiedText(callee) ?? "a library constructor"

  // T-P6-09: `new C(…)` of an admitted record class of the program is the call of its constructor function, and
  // `C.m(…)` of a static method of one is the call of the module function `C.m`.
  const classCall = isNew ? lowerClassConstruction(ctx, node, callee, args) : lowerStaticMethodCall(ctx, node, callee, args)
  if (classCall !== undefined) return classCall

  // Only an ES constructor row is a `new` target the lowering models or names; every other `new` refuses.
  if (isNew && ref?.placement !== "constructor") {
    return refuseExpr(ctx, "TSL-E205", node, `new ${qualifiedText(callee) ?? "<unresolved>"}`)
  }

  if (origin !== undefined) {
    // eval is a library symbol; it refuses instead of becoming an external.
    if (origin.k === "lib" && origin.name === "eval") {
      return refuseExpr(ctx, "TSL-E209", callee, "eval")
    }
    // The receiver is lowered once, whichever form the call takes. Only an instance member
    // (`Array.map`) carries the value it is called on; a static member (`Math.max`) is called
    // on the global namespace object, which is a qualifier and not a value: it has no receiver and the
    // callee is NOT lowered as an identifier (that would refuse the library object itself with TSL-E213).
    // A user namespace never reaches here (its origin is `local`). A package member has a receiver unless
    // its object is a qualifier (`extCallReceiverNode`).
    let receiverNode: Node | undefined
    let receiver: TsirExpr | null = null
    if (ref !== undefined && ref.placement === "instance" && callee.kind === SyntaxKind.PropertyAccessExpression) {
      receiverNode = (callee as unknown as { expression: Node }).expression
      const lowered = lowerExpr(ctx, receiverNode)
      if (isDiagnostic(lowered)) return lowered
      receiver = lowered
    }

    if (ref !== undefined && origin.k === "lib") {
      // The form is selected ONCE, here, from the row and the lowered types (D-03 §3 "Decide once").
      const row = builtinRow(ref)
      // A constructor no row models never needs the result type (the reason is fixed).
      // `JSON.parse(s)` (the JSON adapter, T-P5-09): its `any` result is typed at the call site, `unknown` where the context
      // takes an `unknown` value and `T` under the cast `JSON.parse(s) as T` (`adapters/json.ts`).
      // `new Error(m)` and the NativeErrors build the one modelled error value, whatever TypeScript names its type (T-P6-17:
      // the lib's `Error` interface is not that record, and `TypeError` and `Error` must be one thrown type).
      const errorValue = ref.placement === "constructor" && NATIVE_ERROR_CONSTRUCTORS.includes(ref.owner)
      const typed =
        ref.placement === "constructor" && row.forms.length === 0
          ? undefined
          : errorValue
          ? { type: ERROR_VALUE_TYPE }
          : unknownValuesType(ref, args) ?? keptUnknownsType(ctx, node, ref, receiver) ?? matchAllCallType(node, ref) ?? jsonParseCallType(ctx, node, ref) ?? emptyFromEntriesUnknownType(ctx, node) ?? typeAt(ctx, node)
      // `selectForm` never sees a refused result type (T-BLT-24, C03.22): it decides before any form is tried.
      // A Map or Set constructor with an argument is refused TSL-E205 naming the argument's kind (C03.26:
      // `new Map(null)`, `new Map(setValue)`, `new Map<string | number, number>(m)`); one with nothing to name
      // (`new Map<string | number, number>()`) is refused by the mapper's own kind and code. Any other call
      // is no form's call, so it stays the opaque external below (its type deferred).
      const refused = typed !== undefined && "refusal" in typed ? typed : undefined
      if (refused !== undefined && ref.placement === "constructor") {
        const reason = ref.owner === "Map" || ref.owner === "Set" ? constructorRefusalReason(ref.owner, args.map((a) => a.type), typeResolverOf(ctx)) : undefined
        return reason === undefined ? refuseType(ctx, refused) : refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: ${reason}`)
      }
      const type = typed !== undefined && "type" in typed ? typed.type : undefined
      const selected =
        refused !== undefined
          ? ({ k: "unmodelled", reason: "the call's result type has no TSIR form" } as const)
          : type === undefined
          ? ({ k: "unmodelled", reason: "no facade row models this call" } as const)
          : selectForm(row, formCallOf(ctx, node, ref, receiver, args, type), typeResolverOf(ctx), callShapeFacts(ctx, node, row))
      if (selected.k === "form") {
        if (selected.form.typeTest !== undefined) {
          return { k: "typeTest", op: selected.form.typeTest, arg: args[0]!, value: null, type: type!, span: ctxSpan(ctx, node) }
        }
        if (ref.placement === "constructor") {
          if (ref.owner === "Map" || ref.owner === "Set") {
            return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: constructorModelId(ref.owner), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
          }
          if (errorValue) {
            return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: canonicalModelId(ref), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
          }
          // `new Date(t)` / `new Date(d)` (T-P6-52, realm.7), `new Date()` (a clock read, T-P6-60): a fresh `Date` cell. `Date(…)` without `new` returns a string
          // (§21.4.2.1 step 1), never the cell: it selects no form (its result is no `Date`).
          if (ref.owner === "Date" && isNew) {
            return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: canonicalModelId(ref), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
          }
          return refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: no lowering for the ${selected.form.id} form`)
        }
        const site = selected.form.site === undefined ? { call: node } : { synthesized: FORM_SITES[selected.form.site](calleeName) }
        const modelled = lowerOpaqueCall(ctx, site, { libCall: { model: modelIdForOrigin(origin)!, form: selected.form.id, receiver, args, type: type! } }, node, calleeName)
        return isDiagnostic(modelled) || !JUDGED_FORMS.has(claimKey(ref)) ? modelled : (brokenClaim(ctx, ref, node, view.arguments, receiver, args, type!) ?? modelled)
      }
      // A `Date` no form models (T-P6-52) is refused, located, by what it reads (`TSL-E214`): never an opaque external,
      // which would be one fixed function of its arguments.
      // The statics are those of a `neverExternal` form: `Date.now` and `Date.parse` (T-P6-55: the `ToString` of an argument
      // that is not a string runs a conversion). `Date.UTC` reads no host state and keeps its external.
      if (ref.owner === "Date" && (ref.placement === "instance" || (ref.placement === "constructor" && isNew) || (ref.placement === "static" && row.forms.some((form) => formById(form.id as FormId).neverExternal === true)))) {
        return refuseExpr(ctx, "TSL-E214", node, dateRefusal(ref, view.arguments.length, args, selected.reason))
      }
      // `JSON.stringify` of a value it may answer `undefined` for (T-P6-94) is refused: never an external typed `string`.
      if (ref.owner === "JSON" && ref.member === "stringify") {
        const refusal = refuseUnserialized(ctx, args, view.arguments)
        if (refusal !== undefined) return refusal
      }
      // A constructor no form accepts refuses with the form's own reason (T-P2-59: never an ill-typed `libCall`).
      if (ref.placement === "constructor") return refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: ${selected.reason}`)
      // `String(o)` / `Number(o)` of a value that is not primitive run its own `toString` / `valueOf` (ECMA-262 ToPrimitive,
      // §7.1.1), code the model does not run: refused at the argument like the implicit ToString (T-P6-18, T-P0-41).
      if (ref.owner === GLOBAL_OWNER && (ref.member === "String" || ref.member === "Number") && args[0] !== undefined) {
        const refusal = refuseExplicitConversion(ctx, ref.member, args[0], view.arguments[0]!)
        if (refusal !== undefined) return refusal
      }
      // A global function call no form accepts (`String(n)` with `n: number | undefined`, `parseInt(s, r)` with an optional
      // radix) is refused, located: the global has no external signature to stand for it (T-P6-18).
      if (ref.owner === GLOBAL_OWNER) return refuseExpr(ctx, "TSL-E214", node, `the global \`${ref.member}\` call: ${selected.reason}`)
    }

    // A call SHAPE no form models (`thisArg`, a callback that observes the index or the array, `reduce`
    // without an initial value, a `flat` depth, an element type the equality rows do not cover) and a
    // member the catalogue has no form for stay an OPAQUE external: never the short form, which would be
    // a different program (T-P0-29/T-P0-30).
    if (origin.k === "package" || origin.k === "lib") {
      const type = deferredType(typeAt(ctx, node))
      // What the library's declaration only claims of the call is no fact (T-P6-301): a call that breaks the claim is refused, after
      // the rules of an opaque call, which keep their codes.
      const believed = (external: Lowered): Lowered => (isDiagnostic(external) || ref === undefined ? external : (brokenClaim(ctx, ref, node, view.arguments, receiver, args, type) ?? (external.k === "extCall" ? withUnreadParameters(external, ctx) : external)))
      const name =
        origin.k === "package"
          ? `${origin.pkg}/${origin.module}#${origin.export}`
          : origin.name
      // A member call keeps the value it is called on (`xs.find(f)` must not
      // become `find(f)`): the searched collection is part of the meaning.
      const extReceiverNode = extCallReceiverNode(ctx, callee, origin, ref)
      if (extReceiverNode === undefined) {
        return believed(lowerOpaqueCall(ctx, { call: node }, { extCall: { ext: `x:${name}` as ExternalId, args, type } }, node, calleeName))
      }
      const extReceiver = extReceiverNode === receiverNode && receiver !== null ? receiver : lowerExpr(ctx, extReceiverNode)
      if (isDiagnostic(extReceiver)) return extReceiver
      return believed(lowerOpaqueCall(ctx, { call: node }, { extCall: { ext: `x:${name}` as ExternalId, receiver: extReceiver, args, type } }, node, calleeName))
    }
  }

  // User functions: the callee names a collected declaration or a local.
  if (callee.kind === SyntaxKind.Identifier) {
    const text = calleeText
    // Monomorphized instance call (T-P0-19): the plan pre-resolved this
    // call site's type-argument tuple; the callee is the instance id.
    const instance = ctx.mono?.instanceByCall.get(node)
    if (instance !== undefined) {
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      return { k: "call", callee: instance.id, args, type, span: ctxSpan(ctx, node) }
    }
    const named = moduleDeclId(ctx, callee)
    if (named !== undefined && ctx.mono?.genericDeclIds.has(named) === true) {
      return refuseExpr(ctx, "TSL-E122", callee, `call to ${text} has no resolvable type-argument tuple (higher-rank or polymorphically recursive)`)
    }
    const declId = resolveModuleDecl(ctx, callee)
    if (declId !== undefined) {
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      const call = { k: "call", callee: declId, args, type, span: ctxSpan(ctx, node) } as const
      noteNarrowedArguments(view.arguments, call)
      return shortCircuitOptionalCall(ctx, node, call)
    }
    const local = localOf(ctx, callee)
    if (local !== undefined) {
      if (elementNameType(ctx, local) !== undefined && !provenPresent(ctx, callee, local)) return refuseElementName(ctx, callee)
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      return shortCircuitOptionalCall(ctx, node, { k: "call", callee: local, args, type, span: ctxSpan(ctx, node) })
    }
    return refuseExpr(ctx, "TSL-E213", callee, unresolvedDetail(ctx, callee, undefined, `callee ${text}`))
  }
  // A callee that reads a function-typed record field (`h.run(n)`, `o.a.run(n)`, `h.run?.(n)`, `BOX.run(n)`,
  // `h["run"](n)`) resolves: it is classified by its type (D-09, T-CHK-42), not reported as unresolved. TSIR has no
  // call of a value (a `call` names a declaration or a local), so it is refused as a form, naming the local form.
  const field = functionFieldCallee(ctx, callee)
  if (field !== undefined) {
    return refuseExpr(ctx, "TSL-E214", callee, `callee ${field} reads a function-typed record field, and a call names a declaration or a local only: read the field into a local first (\`const f = ${field}; f(…)\`)`)
  }
  return refuseExpr(ctx, "TSL-E213", callee, "callee does not resolve to a local or a collected declaration")
}

/** The type of a call of a user function (a declaration, an instance or a local): the call's own, deferred, except
 * that the operand of an `await` is typed by the awaited type and a promise that is not awaited is refused (the async
 * adapter, T-P5-05, TSL-E406). */
function userCallType(ctx: LowerContext, node: Node): { readonly type: TsirType } | { readonly refusal: Diagnostic } {
  const typed = typeAt(ctx, node)
  const awaited = awaitedCallType(ctx, node, "type" in typed)
  if (awaited === undefined) return { type: deferredType(typed) }
  return "code" in awaited ? { refusal: awaited } : { type: awaited }
}

/** The source text of a callee that is a property or element access reading a FIELD (a property, not a method, an
 * accessor or a namespace member) whose type, without `undefined`/`null`, has a call signature; `undefined` otherwise.
 * A checker panic propagates (`certain`), as on every other query of the lowering. */
function functionFieldCallee(ctx: LowerContext, callee: Node): string | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression && callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
  // The checker answers the field's symbol at the access (`h.run`), or at the key of an element access (`h["run"]`).
  const symbol = certain(() => ctx.adapter.symbolAt(callee)) ?? (callee.kind === SyntaxKind.ElementAccessExpression ? certain(() => ctx.adapter.symbolAt((callee as unknown as { argumentExpression: Node }).argumentExpression)) : undefined)
  if (symbol === undefined) return undefined
  const facts = ctx.adapter.symbolFacts(symbol)
  // `property` is exclusive of `method`, the accessors, functions, variables and namespace members (one flag per kind).
  if (!facts.has("property")) return undefined
  const type = certain(() => ctx.adapter.typeAt(callee))
  const callable = type === undefined ? undefined : certain(() => ctx.adapter.nonNullable(type))
  if (callable === undefined || certain(() => ctx.adapter.callSignatures(callable)).length === 0) return undefined
  return certain(() => ctx.adapter.nodeText(callee))
}

/** The REST parameter of the signature a call resolves to: how many parameters come before it, and its symbol. `undefined`
 * for a call whose signature has none (or none the checker resolved). */
interface RestCall {
  readonly fixed: number
  readonly symbol: SymbolRef
}

function restCallOf(ctx: LowerContext, node: Node): RestCall | undefined {
  const signature = certain(() => ctx.adapter.resolvedSignature(node))
  if (signature === undefined) return undefined
  const shape = ctx.adapter.signatureShape(signature)
  if (certain(() => shape.rest) !== true) return undefined
  const parameters = certain(() => shape.parameters)
  const symbol = parameters[parameters.length - 1]
  return symbol === undefined ? undefined : { fixed: parameters.length - 1, symbol }
}

/** The arguments of a call of a rest signature, packed (`tsir/0.6`, T-CHK-25): the arguments at the fixed parameters one
 * for one (an omitted OPTIONAL one is the `undefined` constant, so the list keeps its position), then ONE `array` for the rest
 * parameter whose items are the trailing arguments in order and whose spread items are the `...ys` arguments (`sum(1, 2, 3)`
 * is `[1, 2, 3]`, `sum()` is `[]`, `sum(...ys)` is `[...ys]`, `sum(1, ...ys)` is `[1, ...ys]`). The list type is the rest
 * parameter's own (the instantiated one for a generic callee). A spread at a fixed parameter, and a spread of a value that is
 * not a list (a tuple, a Set, a string), are refused, as is a tuple rest (its members are separate arguments). */
function lowerRestArguments(ctx: LowerContext, node: Node, argumentNodes: readonly Node[], rest: RestCall, calleeText: string): TsirExpr[] | Diagnostic {
  const declared = certain(() => ctx.adapter.typeOfSymbol(rest.symbol))
  if (declared === undefined) return refuseExpr(ctx, "TSL-E214", node, `call of ${calleeText}: the rest parameter has no checker type`)
  const mapped = mapType(ctx.types, declared, node, 0)
  if ("code" in mapped) return mapped
  const list = restListOf(ctx.types, mapped)
  if (list.k === "tuple") return refuseTupleRestCall(ctx, (node as unknown as { expression: Node }).expression, calleeText)
  if (list.k === "other") return refuseExpr(ctx, "TSL-E230", node, `call of ${calleeText}, whose rest parameter is neither an array nor a tuple`)
  const out: TsirExpr[] = []
  for (const [index, arg] of argumentNodes.slice(0, rest.fixed).entries()) {
    if (arg.kind === SyntaxKind.SpreadElement) return refuseExpr(ctx, "TSL-E214", arg, `a spread argument at parameter ${index + 1} of ${calleeText}: only the rest parameter takes a spread`)
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    out.push(lowered)
  }
  // An omitted optional parameter before the rest list: the list must keep its own position.
  for (let index = argumentNodes.length; index < rest.fixed; index++) out.push(libConstUndefined(ctxSpan(ctx, node)))
  const items: ArrayItem[] = []
  const decls = declarations(ctx.types)
  for (const arg of argumentNodes.slice(rest.fixed)) {
    if (arg.kind === SyntaxKind.SpreadElement) {
      const lowered = lowerExpr(ctx, (arg as unknown as { expression: Node }).expression)
      if (isDiagnostic(lowered)) return lowered
      if (unaliased(lowered.type, decls).k !== "array") return refuseExpr(ctx, "TSL-E214", arg, `a spread argument of ${calleeText} that is not an array (a tuple, a Set or a string): only a list can be packed into the rest parameter`)
      items.push({ k: "spread", value: lowered })
      continue
    }
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    items.push({ k: "item", value: lowered })
  }
  out.push({ k: "array", items, type: list.type, span: ctxSpan(ctx, node) })
  return out
}

/** `g?.(x)` (ECMA-262 §13.3.9 OptionalExpression): when `g` is `null` or `undefined` the whole call, the evaluation of
 * its arguments included, is skipped and the value is `undefined`; otherwise it is the plain call. TSIR has no
 * optional-call marker (no schema change, T-FLOW-17), and the call node alone is the plain call typed `R | undefined`,
 * which an emitter cannot tell from a narrowed call whose result is an option. So the front lowers it to the node the
 * model already has for the same program, `g === undefined ? undefined : g(x)` (a `cond`: its arms are evaluated only
 * on their own path, so the arguments are bound inside the present arm). The comparison is with the callee's own absent
 * value (`null` for `F | null`, `undefined` for `F | undefined`: an option's `none` stands for exactly one of them).
 * The call node of the present arm keeps the callee's function result as its type (the optional call's own type is
 * that result or `undefined`, and the plain call returns the first).
 *
 * A callee the checker types as never nullish at this point (a function, a parameter that is not optional, a callee
 * narrowed earlier) makes the `?.` a no-op: the plain call, whose type is the checker's own. A callee whose function
 * type TSIR cannot see (an opaque or library value) is refused: the call node could not be typed. */
function shortCircuitOptionalCall(ctx: LowerContext, node: Node, call: Extract<TsirExpr, { readonly k: "call" }>): Lowered {
  if ((node as unknown as { readonly questionDotToken?: unknown }).questionDotToken === undefined) return call
  const callee = (node as unknown as { readonly expression: Node }).expression
  const value = lowerExpr(ctx, callee)
  if (isDiagnostic(value)) return value
  const types = typeResolverOf(ctx)
  const held = types.resolve(value.type)
  if (held.k !== "option") return call
  const fn = types.resolve(held.some)
  if (fn.k !== "fn") return refuseExpr(ctx, "TSL-E214", node, "an optional call `f?.(…)` of a callee whose function type the model cannot see")
  if (held.none === "both") return refuseExpr(ctx, "TSL-E214", callee, "an optional callee that may be `null` or `undefined` (`T | null | undefined`, T-P6-56) has no call emission")
  const span = ctxSpan(ctx, node)
  const absent: TsirExpr = held.none === "null" ? { k: "lit", value: null, type: { k: "null" }, span } : libConstUndefined(span)
  const test: TsirExpr = { k: "eq", strict: true, negate: false, l: value, r: absent, type: { k: "bool" }, span }
  return { k: "cond", test, then: libConstUndefined(span), else: { ...call, type: fn.result }, type: call.type, span }
}

function libConstUndefined(span: SourceSpan): TsirExpr {
  return { k: "libConst", model: constantBySpelling("undefined")!.id as never, type: { k: "undef" }, span }
}

/** A declared type whose values are primitives for R-Identity: a string enum, a union of primitive members
 * (`string | number`, a `typeofUnion`: compared by kind, then by value, T-P6-08),
 * or an alias of a primitive (`type UserId = string`), through alias chains of
 * any length (the lens resolves them). Object-like declarations are compared
 * by reference in JavaScript, which the functional translation cannot
 * reproduce (spec 007 §5). A record, a union, an unknown id and an alias cycle
 * are not primitive. Exported for `alias-chains.test.ts` only. */
export function primitiveDeclaration(ctx: LowerContext, id: string): boolean {
  const types = typeTable(declarations(ctx.types))
  // Iterative, so a chain or a ring of any number of declarations is total (a recursion per declaration
  // overflows the stack at a few thousand). The lens does every alias resolution; this loop only follows
  // what a resolved structural type holds: an option peels to its payload, and a reference payload is one
  // more declaration to decide. It is not an alias walk (no declaration is read here). An option can hold a
  // ref back to its own alias (`X = option(ref X)`, or a ring `A = option(ref B)`, `B = option(ref A)`),
  // which the decoder accepts: an id met again is not primitive.
  const decided = new Set<string>()
  let next = id
  for (;;) {
    if (decided.has(next)) return false
    decided.add(next)
    const resolved = types.resolve({ k: "ref", decl: next as TypeId })
    // A union with an array member (`string | string[]`, T-P6-22) or a `Date` member (`string | Date`, T-P6-57) holds an
    // object, compared by reference: not primitive. Nor is one with a record member (`string | Options`, T-P6-108): its
    // only reference is to that record or to an enum.
    if (resolved.k === "decl") return resolved.decl.k === "enum" || (resolved.decl.k === "typeofUnion" && !resolved.decl.members.some((m) => m.k === "array" || isDateMember(m) || (m.k === "ref" && types.decl(m.decl)?.k !== "enum")))
    if (resolved.k === "unresolved") return false
    let held: TsirType = resolved.ty
    while (held.k === "option") held = held.some
    if (held.k !== "ref") return isPrimitiveIdentityType(held)
    next = held.decl
  }
}

/** {@link implicitToStringKind}'s answer for a union of primitive members (`string | number`, T-P6-08). */
const TYPEOF_UNION_OPERAND = "a union of primitive members"

/** The kind of a non-primitive operand of an implicit ToString, or `undefined` when its ToString is primitive
 * (T-P0-51). A template literal `${v}`, a string `+` and a string `+=` convert their operand with ToString (ECMA-262
 * §7.1.17); on an object that is ToPrimitive (§7.1.1), which calls the object's own `toString` / `valueOf`: user or
 * library code the model does not run (a record's `[object Object]`, an array's `join`, a function's source text).
 * Primitives (numbers, strings, booleans, bigints, `undefined`, `null`, literals), options of them, string enums and
 * aliases of any of these are kept; the translator converts them (`stringPart`). An operand whose type the mapper
 * refused carries that refusal (`deferredType`): the declaration guard reports it with its own code. */
function implicitToStringKind(ctx: LowerContext, type: TsirType): string | undefined {
  if ("code" in type) return undefined
  const types = typeTable(declarations(ctx.types))
  // An option peels to its payload and an alias resolves to its target; an id met again is a ring through an option
  // (`X = option(ref X)`, which the decoder accepts and a checked program does not spell): never primitive.
  const seen = new Set<string>()
  let held: TsirType = type
  for (;;) {
    while (held.k === "option") held = held.some
    if (held.k !== "ref") return structuralToStringKind(held)
    if (seen.has(held.decl)) return "a value of a recursive optional type"
    seen.add(held.decl)
    const resolved = types.resolve(held)
    if (resolved.k === "unresolved") return "a value whose type does not resolve"
    if (resolved.k === "decl") {
      return resolved.decl.k === "enum" ? undefined
        : resolved.decl.k === "union" ? "a union"
        : resolved.decl.k === "typeofUnion" ? TYPEOF_UNION_OPERAND
        : "a record"
    }
    held = resolved.ty
  }
}

function structuralToStringKind(type: Exclude<TsirType, { readonly k: "ref" | "option" }>): string | undefined {
  switch (type.k) {
    case "num":
    case "bigint":
    case "str":
    case "bool":
    case "undef":
    case "null":
    case "void":
    case "lit":
      return undefined
    case "array":
      return "an array"
    case "tuple":
      return "a tuple"
    case "map":
      return "a Map"
    case "set":
      return "a Set"
    case "fn":
      return "a function"
    case "lib":
    case "opaque":
      return "an object the model cannot see into"
  }
}

/** Refuse an operand of an implicit ToString (a template literal part, a string `+` or `+=` operand) whose type is not
 * primitive: TSL-E219, located at the operand (T-P0-51). `undefined` when the operand converts in the model. */
export function refuseImplicitToString(ctx: LowerContext, operand: TsirExpr, node: Node): Diagnostic | undefined {
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason("the operand of an implicit ToString"), span: ctxSpan(ctx, node) })
  const kind = implicitToStringKind(ctx, operand.type)
  if (kind === undefined) return undefined
  // T-P6-08: a union of primitive members converts by the kind it holds, which the operand's type does not fix.
  if (kind === TYPEOF_UNION_OPERAND) return refuseExpr(ctx, "TSL-E219", node, "the implicit ToString of a union of primitive members depends on the kind of value it holds: narrow it to one kind with `typeof` first")
  return refuseExpr(ctx, "TSL-E219", node, `the implicit ToString of ${kind} calls its \`toString\` / \`valueOf\` (ECMA-262 ToPrimitive), which the model does not run`)
}

/** Refuse the argument of an explicit `String(v)` / `Number(v)` whose type is not primitive, or is a union of primitive
 * members (T-P6-18): TSL-E219, as for the implicit ToString, located at the argument. `undefined` when the implicit
 * ToString would accept the argument (a primitive, an option of one: no form reads an option, `TSL-E214` follows). */
function refuseExplicitConversion(ctx: LowerContext, name: "String" | "Number", operand: TsirExpr, node: Node): Diagnostic | undefined {
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason(`the argument of \`${name}(…)\``), span: ctxSpan(ctx, node) })
  const kind = implicitToStringKind(ctx, operand.type)
  if (kind === undefined) return undefined
  // T-P6-08: a union of primitive members converts by the kind it holds, which the operand's type does not fix.
  if (kind === TYPEOF_UNION_OPERAND) return refuseExpr(ctx, "TSL-E219", node, `\`${name}(…)\` of a union of primitive members depends on the kind of value it holds: narrow it to one kind with \`typeof\` first`)
  return refuseExpr(ctx, "TSL-E219", node, `\`${name}(…)\` of ${kind} calls its \`toString\` / \`valueOf\` (ECMA-262 ToPrimitive), which the model does not run`)
}

/** The global `NaN`: the catalogue's constant (`lib:es/NaN#value`). */
const GLOBAL_NAN = canonicalModelId({ owner: "NaN", member: "value", placement: "value" })

/** The argument of `Number(v)` with its absent value converted (T-P6-88): ToNumber(`undefined`) is NaN (ECMA-262 §7.1.4), so
 * a number that may be `undefined` is `v ?? NaN`, and a string that may be is `v ?? "NaN"` (StringToNumber, §7.1.4.1.1),
 * exactly the reads a program writes by hand. Any other argument is returned as it is: `Number(null)` is 0, and a boolean
 * that may be `undefined` has no absent value of its own kind (the form refuses both, `TSL-E214`). */
function numberArgument(ctx: LowerContext, value: TsirExpr): TsirExpr {
  if ("code" in value.type) return value
  const decls = declarations(ctx.types)
  const option = unaliased(value.type, decls)
  if (option.k !== "option" || option.none !== "undef") return value
  const some = unaliased(option.some, decls)
  if (some.k !== "num" && some.k !== "str") return value
  const absent: TsirExpr =
    some.k === "num"
      ? { k: "libConst", model: GLOBAL_NAN, type: { k: "num" }, span: value.span }
      : { k: "lit", value: "NaN", type: { k: "lit", value: "NaN" }, span: value.span }
  return { k: "logic", op: "nullish", l: value, r: absent, type: some, span: value.span }
}

/** `typeof x === "…"` and `x._tag === "…"` lower to typeTest nodes; numeric
 * comparisons become `num` relations; strict equality keeps operand types
 * only primitive-typed operands pass (R-Identity, TSL-E303). Loose equality
 * refuses. */
/** The model of `a ** b`: the catalogue's `Math.pow` row (`lib:es/Math#pow`). */
const MATH_POW = canonicalModelId({ owner: "Math", member: "pow", placement: "static" })

/** The model of a `Date`'s number-hint coercion: the catalogue's `Date#valueOf` row (`lib:es/Date#valueOf`, T-P6-52). */
const DATE_VALUE_OF = canonicalModelId({ owner: "Date", member: "valueOf", placement: "instance" })

/** The number-hint coercion of a `Date` operand (T-P6-52, D-17 §5): unary `+` and `-`, the relational operators and
 * every arithmetic operator but binary `+` apply ToPrimitive with hint number (ECMA-262 §7.1.1, §7.1.4), which for a
 * `Date` calls `Date.prototype[@@toPrimitive]("number")` (§21.4.4.45), i.e. OrdinaryToPrimitive's `valueOf` first: under
 * realm.1 and realm.7 the intrinsic one, the time value. The operand becomes that `valueOf` call (the `Date.timeValue`
 * form), which carries the call's realm.7 reliance like any member call. Any other operand is returned unchanged. The
 * default and string hints (binary `+`, `==` with a primitive, a template literal, `String(d)`) stay refused where they
 * are judged. */
function dateNumberHint(ctx: LowerContext, operand: TsirExpr, node: Node, operator: string): Lowered {
  if (isTypeDiagnostic(operand.type) || !isDateValueType(operand.type)) return operand
  return lowerOpaqueCall(ctx, { synthesized: `the number-hint coercion of a \`Date\` by ${operator}` }, { libCall: { model: DATE_VALUE_OF, form: "Date.timeValue", receiver: operand, args: [], type: { k: "num" } } }, node, operator)
}

/** Where an update's value may be used (`stmt.ts` `lowerUpdateValue`). */
const VALUE_POSITION = "only the whole initializer of a declaration, the whole returned value or the whole right-hand side of an assignment statement is hoisted before its statement (T-P0-61); write the update as its own statement"

/** The model of `k in v` over the `unknown` carrier: the catalogue's `Reflect.has` row (`lib:es/Reflect#has`, T-P0-77). */
const REFLECT_HAS = canonicalModelId({ owner: "Reflect", member: "has", placement: "static" })

/** Is `node` (parentheses skipped) a read of a local (a parameter, a `const`, a `let`)? */
function isLocalRead(ctx: LowerContext, node: Node): boolean {
  if (node.kind === SyntaxKind.ParenthesizedExpression) return isLocalRead(ctx, childOf(node, 0))
  return node.kind === SyntaxKind.Identifier && localOf(ctx, node) !== undefined
}

/** `k in v` (ECMA-262 §13.10.1) where `v` is a local read as the `unknown` carrier, which the checker narrowed to an
 * object, and `k` a string (T-P0-77): HasProperty of the carrier at the key, the `Reflect.has:unknown` form
 * (`TsLean.Unknown.hasProperty`: an own key or a key of `Object.prototype`, a model failure where the carrier erased the
 * answer: an array, an `other` object). The checker's own narrowing proves `v` an object (`in` over a value that may be a
 * primitive does not type-check), as for `Object.hasOwn`; `v` keeps the carrier type in the branch the `in` narrows. The
 * key is lowered only once the object is known to be the carrier, so every other `in` keeps its TSL-E201 alone. The
 * operands are passed object first, key second (`Reflect.has`'s order): the object is a read of a local, so the swap
 * reorders no effect. `undefined` for every other `in` (an object that is no local, or no carrier: a record, a value
 * narrowed to an array; a number or symbol key): TSL-E201 at the caller. */
function lowerInOfUnknown(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  if (!isLocalRead(ctx, right)) return undefined
  const object = lowerExpr(ctx, right)
  if (isDiagnostic(object)) return object
  if (!isUnknownType(object.type)) return undefined
  const key = lowerExpr(ctx, left)
  if (isDiagnostic(key)) return key
  const type = deferredType(typeAt(ctx, node))
  const selected = selectForm(builtinRow(builtinRef(REFLECT_HAS)!), { receiver: null, args: [object.type, key.type], result: type }, typeResolverOf(ctx))
  if (selected.k !== "form") return undefined
  const site = { synthesized: "`in` of an `unknown` value (a key-presence read: nothing lands at a record)" }
  return lowerOpaqueCall(ctx, site, { libCall: { model: REFLECT_HAS, form: selected.form.id, receiver: null, args: [object, key], type } }, node, "`in`")
}

/** `"f" in x` (ECMA-262 §13.10.1) where `x` is records with no tag (T-P6-160) and `f` a field that some members require and
 * the others leave out (T-P6-178): the presence of the field in the open record, `x.f !== undefined`. The field admits no nil
 * (`mapUntaggedRecords`), so a present one is never `undefined`. A value typed as a member without `f` may still hold an `f`,
 * where HasProperty is `true`: `ownership/exact.ts` locates the reliance that excludes it. The key is a constant and is read
 * after no effect. `undefined` for every other `in`: another key (one no member declares, one that every member requires, one
 * optional where it is declared, whose own `undefined` is present), another object: TSL-E201 at the caller. */
function lowerInOfUntagged(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  const name = constantKeyValue(ctx, left, 0)
  if (typeof name !== "string") return undefined
  const symbol = placeSymbol(ctx, right)
  const declared = symbol === undefined ? certain(() => ctx.adapter.typeAt(right)) : certain(() => ctx.adapter.typeOfSymbol(symbol))
  if (declared === undefined) return undefined
  const mapped = mapType(ctx.types, declared, right, 0)
  const open = isTypeDiagnostic(mapped) ? undefined : openRecordOf(mapped, declarations(ctx.types))
  const slot = open?.fields.find((field) => field.name === name)
  if (open === undefined || slot?.optional !== true) return undefined
  const declaring = (certain(() => ctx.adapter.unionParts(declared)) ?? [declared]).flatMap((part) => certain(() => ctx.adapter.properties(part)).filter((prop) => ctx.adapter.symbolName(prop) === name))
  if (declaring.length === 0 || declaring.some((prop) => ctx.adapter.symbolFacts(prop).has("optional"))) return undefined
  const object = lowerExpr(ctx, right)
  if (isDiagnostic(object)) return object
  const span = ctxSpan(ctx, node)
  const obj: TsirExpr = symbol === undefined ? object : { ...object, type: { k: "ref", decl: open.id } }
  const field: TsirExpr = { k: "field", obj, name, optionalChain: false, type: fieldValueType(slot), span }
  return { k: "eq", strict: true, negate: true, l: field, r: libConstUndefined(span), type: { k: "bool" }, span }
}

/** The TSL-E200 detail: the loose equalities that stay refused (T-P6-68). */
const LOOSE_EQUALITY_REFUSAL = "loose equality whose operands are not both of one primitive type (`number`, `string` or `boolean`, literals included) coerces (ECMA-262 §7.2.14 steps 2-14): use `===` / `!==`"

/** The primitive a loose-equality operand's mapped checker type is, or `undefined` for any other type (a union of
 * several primitives, an option, `null`, `undefined`, `bigint`, an object, `unknown`) or a refusal. A literal counts as
 * its primitive (the mapper inlines an alias of a primitive or a literal); a reference to an `enum` declaration (a union
 * of string literals, a string enum: the mapper admits no other enum, TSL-E114) is a string. */
function loosePrimitiveOf(ctx: LowerContext, typed: TypeAt): "num" | "str" | "bool" | undefined {
  if (!("type" in typed)) return undefined
  const type = typed.type
  if (type.k === "ref") {
    const resolved = typeTable(declarations(ctx.types)).resolve(type)
    return resolved.k === "decl" && resolved.decl.k === "enum" ? "str" : undefined
  }
  if (type.k === "num" || type.k === "str" || type.k === "bool") return type.k
  if (type.k !== "lit") return undefined
  return typeof type.value === "number" ? "num" : typeof type.value === "string" ? "str" : "bool"
}

/** T-P6-68: `a == b` / `a != b` whose operands' mapped checker types are one primitive type. ECMA-262 §7.2.14
 * IsLooselyEqual step 1: when `Type(x)` is `Type(y)` it is IsStrictlyEqual(x, y), so no coercion runs and the operator
 * lowers as its strict counterpart. Decided on the checker types, never on spelling. */
function sameTypeLooseEquality(ctx: LowerContext, left: Node, right: Node): boolean {
  const l = loosePrimitiveOf(ctx, typeAt(ctx, left))
  return l !== undefined && l === loosePrimitiveOf(ctx, typeAt(ctx, right))
}

/** The binary operators whose operands are converted with ToPrimitive hint number (ECMA-262 §13.6-§13.10: `**`, `*`, `/`,
 * `%`, `-` by ApplyStringOrNumericBinaryOperator's ToNumeric, the relational operators by IsLessThan), by spelling for
 * the coercion's site name (T-P6-52). Binary `+` (hint default) and the equalities are not among them. */
const NUMBER_HINT_OPERATORS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.AsteriskAsteriskToken, "`**`"],
  [SyntaxKind.AsteriskToken, "`*`"],
  [SyntaxKind.SlashToken, "`/`"],
  [SyntaxKind.PercentToken, "`%`"],
  [SyntaxKind.MinusToken, "`-`"],
  [SyntaxKind.LessThanToken, "`<`"],
  [SyntaxKind.LessThanEqualsToken, "`<=`"],
  [SyntaxKind.GreaterThanToken, "`>`"],
  [SyntaxKind.GreaterThanEqualsToken, "`>=`"],
])

/** Does the type hold a `Date` value: the ES-lib `Date` itself, or a union of primitive members with a `Date` member
 * (`string | Date`, `tsir/0.17`, T-P6-57; `string | Date | Options`, T-P6-108), its `undefined` / `null` side removed? */
function mayHoldDate(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return false
  const payload = optionPayload(type)
  return isDateValueType(payload) || (typeofUnionDeclOf(ctx, payload)?.members.some(isDateMember) ?? false)
}

/** `x instanceof Date` (ECMA-262 §13.10.2, T-P6-57) where `Date` is the ES-lib constructor, by origin, and `x` is typed
 * `Date` or a union of primitive members and `Date`, absent or not: OrdinaryHasInstance (§7.3.21) is `false` for a
 * primitive, `undefined` and `null`, and `true` for the `Date`, whose prototype chain holds %Date.prototype% by realm
 * assumption 7: the `typeTest` `instanceof`, which carries its located reliance (`ownership/realm.ts`). Beside a record
 * member (T-P6-108) it is `false` for the record, by realm assumption 6, located too (`ownership/exact.ts`). `undefined` for
 * every other `instanceof` (another constructor, an operand with an object member that is no `Date`): the caller refuses
 * it as before. The operand's type is read before it is lowered, so nothing is lowered twice. */
function lowerInstanceofDate(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  if (esGlobalName(ctx, right) !== "Date") return undefined
  const typed = typeAt(ctx, left)
  if (!("type" in typed) || !mayHoldDate(ctx, typed.type)) return undefined
  const operand = lowerExpr(ctx, left)
  if (isDiagnostic(operand)) return operand
  return { k: "typeTest", op: "instanceof", arg: operand, value: "Date", type: { k: "bool" }, span: ctxSpan(ctx, node) }
}

function lowerBinary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    operatorToken: { kind: SyntaxKind }
    left: Node
    right: Node
  }
  const written = view.operatorToken.kind
  const left = view.left
  const right = view.right

  if (written === SyntaxKind.EqualsEqualsToken || written === SyntaxKind.ExclamationEqualsToken) {
    if (!sameTypeLooseEquality(ctx, left, right)) return refuseExpr(ctx, "TSL-E200", node, LOOSE_EQUALITY_REFUSAL)
  }
  // T-P6-68: an admitted loose equality takes the strict path below (one code path, one emission).
  const operator =
    written === SyntaxKind.EqualsEqualsToken ? SyntaxKind.EqualsEqualsEqualsToken :
    written === SyntaxKind.ExclamationEqualsToken ? SyntaxKind.ExclamationEqualsEqualsToken : written
  if (operator === SyntaxKind.InKeyword) {
    return lowerInOfUnknown(ctx, node, left, right) ?? lowerInOfUntagged(ctx, node, left, right) ?? refuseExpr(ctx, "TSL-E201", node, "`in` operator")
  }
  if (operator === SyntaxKind.CommaToken) {
    return refuseExpr(ctx, "TSL-E204", node, "comma operator")
  }
  if (operator === SyntaxKind.InstanceOfKeyword) {
    const test = lowerInstanceofDate(ctx, node, left, right)
    if (test !== undefined) return test
  }

  const lowerL = lowerExpr(ctx, left)
  if (isDiagnostic(lowerL)) return lowerL
  const lowerR = lowerExpr(ctx, right)
  if (isDiagnostic(lowerR)) return lowerR
  const type = deferredType(typeAt(ctx, node))
  // T-P6-52: a `Date` operand of a number-hint operator is its time value; every other operator sees the `Date` itself.
  const numberHint = NUMBER_HINT_OPERATORS.get(operator)
  const l = numberHint === undefined ? lowerL : dateNumberHint(ctx, lowerL, left, numberHint)
  if (isDiagnostic(l)) return l
  const r = numberHint === undefined ? lowerR : dateNumberHint(ctx, lowerR, right, numberHint)
  if (isDiagnostic(r)) return r

  if (operator === SyntaxKind.PlusToken) {
    if (isNumType(l.type) && isNumType(r.type)) {
      return { k: "num", op: "add", args: [l, r], type, span: ctxSpan(ctx, node) }
    }
    if (isStrType(l.type) || isStrType(r.type)) {
      const refusal = refuseImplicitToString(ctx, l, left) ?? refuseImplicitToString(ctx, r, right)
      if (refusal !== undefined) return refusal
      return { k: "strConcat", parts: [l, r], type, span: ctxSpan(ctx, node) }
    }
    return refuseExpr(ctx, "TSL-E212", node, "`+` operands are neither both numeric nor string-involved")
  }
  if (operator === SyntaxKind.AsteriskAsteriskToken) {
    // `a ** b` on numbers is `Math.pow(a, b)` (ECMA-262 §13.6.1 and §21.3.2.26 both apply Number::exponentiate to the
    // operands in the same order), so it is the `Math.pow` libCall: one TSIR spelling, one `JsNum.pow` (T-P0-62; it
    // lowered to `floorDiv` until T-P0-52, then was refused TSL-E214). BigInt exponentiation is not modelled.
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, "`**` on operands that are not both numbers (BigInt exponentiation is not modelled)")
    }
    return lowerOpaqueCall(ctx, { synthesized: "**" }, { libCall: { model: MATH_POW, form: "Math.pow", receiver: null, args: [l, r], type } }, node, "`**`")
  }
  if (operator === SyntaxKind.MinusToken || operator === SyntaxKind.AsteriskToken ||
      operator === SyntaxKind.SlashToken || operator === SyntaxKind.PercentToken) {
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, "arithmetic on non-numeric operands")
    }
    const op =
      operator === SyntaxKind.MinusToken ? "sub" :
      operator === SyntaxKind.AsteriskToken ? "mul" :
      operator === SyntaxKind.SlashToken ? "div" : "mod"
    return { k: "num", op, args: [l, r], type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.LessThanToken || operator === SyntaxKind.LessThanEqualsToken ||
      operator === SyntaxKind.GreaterThanToken || operator === SyntaxKind.GreaterThanEqualsToken) {
    const op =
      operator === SyntaxKind.LessThanToken ? "lt" :
      operator === SyntaxKind.LessThanEqualsToken ? "le" :
      operator === SyntaxKind.GreaterThanToken ? "gt" : "ge"
    if (isNumType(l.type) && isNumType(r.type)) return { k: "num", op, args: [l, r], type, span: ctxSpan(ctx, node) }
    // T-P6-20: two strings compare by UTF-16 code units, and a string, a number or a union of string and number members
    // by ECMA-262 IsLessThan (`rel`, `tsir/0.13`); any other operand keeps TSL-E212.
    const refusal = relOperandRefusal(ctx, l.type) ?? relOperandRefusal(ctx, r.type)
    if (refusal !== undefined) return refuseExpr(ctx, "TSL-E212", node, `relational comparison on non-numeric operands: ${refusal}`)
    return { k: "rel", op, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.EqualsEqualsEqualsToken || operator === SyntaxKind.ExclamationEqualsEqualsToken) {
    const negate = operator === SyntaxKind.ExclamationEqualsEqualsToken
    const typeTest = typeTestFromComparison(l, r, negate)
    if (typeTest !== undefined) return typeTest
    if (isNumType(l.type) && isNumType(r.type)) {
      return { k: "num", op: negate ? "ne" : "eq", args: [l, r], type, span: ctxSpan(ctx, node) }
    }
    const identity = checkIdentityEquality(l.type, r.type, { isEnumDecl: (decl) => primitiveDeclaration(ctx, decl) })
    if (!identity.ok) return refuseExpr(ctx, "TSL-E303", node, identity.reason)
    return { k: "eq", strict: true, negate, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken ||
      operator === SyntaxKind.QuestionQuestionToken) {
    const op =
      operator === SyntaxKind.AmpersandAmpersandToken ? "and" :
      operator === SyntaxKind.BarBarToken ? "or" : "nullish"
    if (op !== "nullish" && !flagEvidence(ctx).indexReads && (testsElementOption(ctx, l) || testsElementOption(ctx, r)) && isTested(ctx, node)) {
      return { k: "logic", op, l: truthOf(l), r: truthOf(r), type: { k: "bool" }, span: ctxSpan(ctx, node) }
    }
    return { k: "logic", op, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.AsteriskAsteriskEqualsToken) {
    return refuseExpr(ctx, "TSL-E215", node, "`**=` is not lowered: write the assignment `x = x ** e`")
  }
  if (operator === SyntaxKind.EqualsToken || operator === SyntaxKind.PlusEqualsToken ||
      operator === SyntaxKind.MinusEqualsToken || operator === SyntaxKind.AsteriskEqualsToken ||
      operator === SyntaxKind.SlashEqualsToken || operator === SyntaxKind.PercentEqualsToken ||
      operator === SyntaxKind.AmpersandAmpersandEqualsToken || operator === SyntaxKind.BarBarEqualsToken ||
      operator === SyntaxKind.QuestionQuestionEqualsToken) {
    return refuseExpr(ctx, "TSL-E215", node, "an assignment whose target is not a local or a field or element path rooted at one, or whose value is used here: " + VALUE_POSITION)
  }
  return refuseExpr(ctx, "TSL-E214", node, `unsupported binary operator (SyntaxKind ${operator})`)
}

/** The expression a member call to an external declaration is called on, or
 * `undefined` when the callee has no receiver. A library instance member
 * (`ReadonlyArray.find`, `ref.placement === "instance"`) always has
 * one; a static library member (`Number.isFinite`) never does; a package member
 * has one unless its object is a namespace, module, class, enum or function
 * (`Effect.succeed`, `Schema.Struct`), which is a qualifier and not a value. A
 * library origin outside the catalogue's id grammar has one unless its object is
 * the library's own global (a namespace object). */
export function extCallReceiverNode(
  ctx: LowerContext,
  callee: Node,
  origin: { readonly k: string },
  ref: BuiltinRef | undefined,
): Node | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const target = (callee as unknown as { expression: Node }).expression
  if (origin.k === "lib") {
    if (ref !== undefined) return ref.placement === "instance" ? target : undefined
    return isEsGlobalAt(ctx.adapter, target) ? undefined : target
  }
  const symbol = certain(() => ctx.adapter.symbolAt(target))
  if (symbol !== undefined) {
    const facts = ctx.adapter.symbolFacts(symbol)
    // A qualifier (an alias, a namespace or module, a class, an enum, a function), not a value.
    if (["alias", "module", "valueModule", "class", "enum", "function"].some((fact) => facts.has(fact as never))) return undefined
  }
  return target
}

/** `typeof x === "number"` and `x._tag === "…"` become typeTest nodes;
 * negated comparisons wrap the test in `not`. */
function typeTestFromComparison(
  l: TsirExpr,
  r: TsirExpr,
  negate: boolean,
): TsirExpr | undefined {
  const literalText = (expr: TsirExpr): string | undefined =>
    expr.k === "lit" && typeof expr.value === "string" ? expr.value : undefined

  if (l.k === "typeTest" && l.op === "typeof" && r.k === "lit" && typeof r.value === "string") {
    const test: TsirExpr = { k: "typeTest", op: "typeof", arg: l.arg, value: r.value, type: { k: "bool" }, span: r.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: r.span } : test
  }
  if (r.k === "typeTest" && r.op === "typeof" && l.k === "lit" && typeof l.value === "string") {
    const test: TsirExpr = { k: "typeTest", op: "typeof", arg: r.arg, value: l.value, type: { k: "bool" }, span: l.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: l.span } : test
  }
  const tagOf = (expr: TsirExpr): TsirExpr | undefined =>
    expr.k === "field" && expr.name === "_tag" ? expr.obj : undefined
  const lTag = tagOf(l)
  const rValue = literalText(r)
  if (lTag !== undefined && rValue !== undefined) {
    const test: TsirExpr = { k: "typeTest", op: "tagEq", arg: lTag, value: rValue, type: { k: "bool" }, span: r.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: r.span } : test
  }
  const rTag = tagOf(r)
  const lValue = literalText(l)
  if (rTag !== undefined && lValue !== undefined) {
    const test: TsirExpr = { k: "typeTest", op: "tagEq", arg: rTag, value: lValue, type: { k: "bool" }, span: l.span }
    return negate ? { k: "not", arg: test, type: { k: "bool" }, span: l.span } : test
  }
  return undefined
}

/** Why the model does not compare an operand of `<`, `<=`, `>`, `>=` whose other operand is not also a number (T-P6-20),
 * or `undefined` when it does: a string (`string`, a string literal, a string enum), a number, or a union of primitive
 * members that are all strings or numbers (T-P6-08), through aliases. ECMA-262 IsLessThan (§7.2.13) on two strings
 * compares their code units and otherwise converts both with ToNumeric; on a boolean, a bigint, `undefined`, `null` or an
 * object (ToPrimitive calls its `valueOf`) it is not modelled. */
function relOperandRefusal(ctx: LowerContext, type: TsirType): string | undefined {
  if ("code" in type) return "an operand whose type does not map"
  const types = typeTable(declarations(ctx.types))
  const resolved = types.resolve(type)
  if (resolved.k === "unresolved") return "an operand whose type does not resolve"
  const isEnum = (id: string): boolean => types.decl(id)?.k === "enum"
  if (resolved.k === "decl") {
    if (resolved.decl.k === "enum") return undefined
    if (resolved.decl.k !== "typeofUnion") return `a value of the ${resolved.decl.k} \`${resolved.decl.name}\``
    const other = resolved.decl.members.map((m) => memberKindOf(m, (id) => types.decl(id)?.k)).find((kind) => kind !== "string" && kind !== "number")
    return other === undefined ? undefined : `a union with a \`${other}\` member (only string and number members are compared)`
  }
  const tag = typeofTagOfMember(resolved.ty, isEnum)
  if (tag === "string" || tag === "number") return undefined
  if (tag !== undefined) return `a \`${tag}\` operand`
  return resolved.ty.k === "option" ? "an optional operand (`undefined` or `null` is not compared)" : `a \`${resolved.ty.k}\` operand`
}

/** The type is an option whose payload names a union of primitive members (`(string | string[]) | undefined`, through
 * aliases): an optional-chain read of it has no member read to apply (T-P6-22). */
function optionalTypeofUnion(ctx: LowerContext, type: TsirType): boolean {
  if ("code" in type) return false
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "type" && resolved.ty.k === "option" && holdsTypeofUnion(ctx, resolved.ty.some)
}

type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** The union of primitive members a type names (a `typeofUnion` declaration, through aliases; T-P6-22), or `undefined`. */
function typeofUnionDeclOf(ctx: LowerContext, type: TsirType): TypeofUnionDecl | undefined {
  if ("code" in type || type.k !== "ref") return undefined
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" && resolved.decl.k === "typeofUnion" ? resolved.decl : undefined
}

/** The type names a union of primitive members (a `typeofUnion` declaration, through aliases; T-P6-08). */
function holdsTypeofUnion(ctx: LowerContext, type: TsirType): boolean {
  if ("code" in type || type.k !== "ref") return false
  const resolved = typeTable(declarations(ctx.types)).resolve(type)
  return resolved.k === "decl" && resolved.decl.k === "typeofUnion"
}

function lowerPrefixUnary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { operator: SyntaxKind; operand: Node }
  if (view.operator === SyntaxKind.MinusToken) {
    const lowered = lowerExpr(ctx, view.operand)
    if (isDiagnostic(lowered)) return lowered
    // T-P6-52: `-d` negates the time value of a `Date` (ToNumeric, hint number).
    const operand = dateNumberHint(ctx, lowered, view.operand, "unary `-`")
    if (isDiagnostic(operand)) return operand
    // T-P6-08: `-x` on `number | bigint` negates whichever kind `x` holds; the model's `neg` is the number operation.
    if (holdsTypeofUnion(ctx, operand.type)) return refuseExpr(ctx, "TSL-E212", node, "arithmetic on a union of primitive members: narrow it to one kind with `typeof` first")
    // T-P6-183: `-x` of a string, a boolean or a string enum negates its ToNumber, the one unary `+` lowers to.
    const number = lowerToNumber(ctx, node, operand, "-")
    if (isDiagnostic(number)) return number
    const type = deferredType(typeAt(ctx, node))
    return { k: "num", op: "neg", args: [number], type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.ExclamationToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    const checked = deferredType(typeAt(ctx, node))
    // T-P6-88: `!xs[i]` of an object element, which the checker types `false` from the weakened element (and `!!xs[i]`,
    // `true`), is a `boolean`.
    const type: TsirType = testsElementOption(ctx, operand) ? { k: "bool" } : checked
    return { k: "not", arg: operand, type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken) {
    return refuseExpr(ctx, "TSL-E215", node, "`++`/`--` whose value is used here: " + VALUE_POSITION)
  }
  if (view.operator === SyntaxKind.VoidKeyword) {
    return refuseExpr(ctx, "TSL-E203", node, "void operator")
  }
  if (view.operator === SyntaxKind.TildeToken) {
    return refuseExpr(ctx, "TSL-E214", node, "bitwise not")
  }
  if (view.operator === SyntaxKind.PlusToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    // T-P6-52: `+d` is the time value of a `Date` (ToNumber, hint number).
    if (!isTypeDiagnostic(operand.type) && isDateValueType(operand.type)) return dateNumberHint(ctx, operand, view.operand, "unary `+`")
    return lowerToNumber(ctx, node, operand, "+")
  }
  return refuseExpr(ctx, "TSL-E214", node, `unsupported unary operator (SyntaxKind ${view.operator})`)
}

/** The origin of the global `Number` (`lib:es/globalThis#Number`): unary `+` and `-` are its ToNumber (T-P6-30, T-P6-183). */
const NUMBER_ORIGIN = { k: "lib" as const, name: globalOriginName("Number") }

/** The number `+e` is, and the one `-e` negates. `+e` (ECMA-262 §13.5.4: ToNumber of the operand's value) is `Number(e)`
 * called as a function (§21.1.1.1: ToNumeric, then the number), which differ only on a bigint (`+1n` throws a TypeError,
 * `Number(1n)` is 1). So the operand is judged by the `globalThis.Number` row's own form, the one judge of `Number(e)`
 * (T-P6-18), and lowers to that form's `libCall`: one construct, one ToNumber model (StringToNumber §7.1.4.1.1 for a
 * string: `+"  12  "` is 12, `+""` 0, `+"1_000"` NaN). A number operand is its own value (`+n` is `n`, `-0` included). Any
 * other operand (an object, whose ToPrimitive runs its `valueOf`; a bigint; an option; a union of primitive members,
 * whose conversion depends on the kind it holds) is refused `TSL-E214`, located at the sign, naming the operand's kind
 * (T-P6-30); an operand whose type has no TSIR form keeps the type mapper's own refusal.
 * `-e` (§13.5.5: ToNumeric) is `-(+e)` except on a bigint, which it negates and the model's `neg` does not (T-P6-183). */
function lowerToNumber(ctx: LowerContext, node: Node, operand: TsirExpr, sign: "+" | "-"): Lowered {
  // An operand whose type the mapper refused (`+JSON.parse(s)`: `any`) is refused with that refusal, its own code.
  if (isTypeDiagnostic(operand.type)) return refuseType(ctx, { refusal: operand.type })
  if (isUnknownType(operand.type)) return refuseUnknownUse(ctx, { reason: unknownUseReason(`the operand of unary \`${sign}\``), span: ctxSpan(ctx, node) })
  const what = toNumberRefusal(ctx, operand.type, sign)
  if (what !== undefined) return refuseExpr(ctx, "TSL-E214", node, `unary \`${sign}\` on ${what}`)
  if (isNumType(operand.type)) return operand
  const type = deferredType(typeAt(ctx, node))
  const row = builtinRow(builtinRefOfOrigin(NUMBER_ORIGIN)!)
  const selected = selectForm(row, { receiver: null, args: [operand.type], result: type }, typeResolverOf(ctx))
  if (selected.k !== "form") return refuseExpr(ctx, "TSL-E214", node, `unary \`${sign}\`: ${selected.reason}`)
  return lowerOpaqueCall(ctx, { synthesized: `unary ${sign}` }, { libCall: { model: modelIdForOrigin(NUMBER_ORIGIN)!, form: selected.form.id, receiver: null, args: [operand], type } }, node, `unary \`${sign}\``)
}

/** Why `+e` or `-e` is refused before the `Number` form is asked, by the operand's kind; `undefined` when the form decides. */
function toNumberRefusal(ctx: LowerContext, type: TsirType, sign: "+" | "-"): string | undefined {
  if (type.k === "bigint") return `a bigint (${sign === "+" ? "ToNumber of a bigint throws a TypeError" : "the model negates numbers only"})`
  const kind = implicitToStringKind(ctx, type)
  if (kind === TYPEOF_UNION_OPERAND) return "a union of primitive members: its conversion depends on the kind of value it holds; narrow it to one kind with `typeof` first"
  if (kind !== undefined) return `${kind}: its ToPrimitive calls its \`valueOf\` / \`toString\`, which the model does not run`
  return undefined
}

/** `mapType` returns a diagnostic for an unmappable type; `typeAt` casts it
 * to a type, so a node whose type must be inspected checks for it here. */
function isTypeDiagnostic(type: TsirType | Diagnostic): type is Diagnostic {
  return (type as Diagnostic).code !== undefined
}

function lowerConditional(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { condition: Node; whenTrue: Node; whenFalse: Node }
  const test = lowerExpr(ctx, view.condition)
  if (isDiagnostic(test)) return test
  const thenBranch = lowerExpr(ctx, view.whenTrue)
  if (isDiagnostic(thenBranch)) return thenBranch
  const elseBranch = lowerExpr(ctx, view.whenFalse)
  if (isDiagnostic(elseBranch)) return elseBranch
  const typed = builtTypeAt(ctx, node, (demanded) => demanded)
  let type: TsirType
  const landed = landedType(ctx, node, [thenBranch, elseBranch])
  if (landed !== undefined) {
    type = landed
  } else if ("refusal" in typed) {
    // The checker types `c ? {} : { a }` as a union that is not a mappable
    // tagged union. The conditional's value is one of its branches, so the
    // type is the branches' common type, else the type the context demands.
    const common = JSON.stringify(thenBranch.type) === JSON.stringify(elseBranch.type) ? thenBranch.type : undefined
    const resolved = common !== undefined && !isTypeDiagnostic(common) ? common : contextualType(ctx, node)
    if (resolved === undefined) return refuseType(ctx, typed)
    type = resolved
  } else {
    type = typed.type
  }
  return landsIf(landed !== undefined, { k: "cond", test, then: nilsAt(thenBranch, type), else: nilsAt(elseBranch, type), type, span: ctxSpan(ctx, node) })
}

/** An arm of a conditional of type `type` that is itself a conditional between `null` and `undefined`, at `type` (T-P6-152).
 * The checker types such an arm `null | undefined`, which does not map, so it is lowered at the type its context demands,
 * the declared `U | null | undefined`; the enclosing conditional has the checker's type, which holds only the variant its
 * other arm builds (`UA | null | undefined`), and a `U` does not convert to that. The arm holds no value but nils, and
 * `type` holds each of them, for the checker's type of a conditional holds its arms'. Every other arm is returned as it is. */
function nilsAt(arm: TsirExpr, type: TsirType): TsirExpr {
  if (arm.k !== "cond" || !holdsOnlyNils(arm)) return arm
  return { ...arm, then: nilsAt(arm.then, type), else: nilsAt(arm.else, type), type }
}

function holdsOnlyNils(e: TsirExpr): boolean {
  return e.k === "cond" ? holdsOnlyNils(e.then) && holdsOnlyNils(e.else) : e.type.k === "null" || e.type.k === "undef"
}

// Runtime SyntaxKind values of the object-literal member forms (the unstable
// declarations do not export them).
const PROPERTY_ASSIGNMENT = 303
const SHORTHAND_PROPERTY_ASSIGNMENT = 304
const SPREAD_ASSIGNMENT = 305
const OBJECT_LITERAL_EXPRESSION = 211

function isRefusal(value: readonly ObjectSource[] | Diagnostic): value is Diagnostic {
  return !Array.isArray(value)
}

/** The object-literal members of `node`, in JavaScript order, as TSIR sources
 * (CCR-EL-142): consecutive explicit properties form one `props` group, a
 * spread of a value is a `spread`, the spread of a conditional is a `when`, and
 * the spread of an object literal is flattened (`{ ...{ a: 1 } }` is `{ a: 1 }`).
 * `spreads` collects every `spread` value's node for the merge checks. */
function collectSources(
  ctx: LowerContext,
  node: Node,
  spreads: { readonly node: Node; readonly value: TsirExpr }[],
): ObjectSource[] | Diagnostic {
  const view = node as unknown as { properties: readonly Node[] }
  const sources: ObjectSource[] = []
  let pending: ExprField[] = []
  const flush = (): void => {
    if (pending.length > 0) sources.push({ k: "props", fields: pending })
    pending = []
  }
  for (const property of view.properties) {
    // 305 is the runtime SpreadAssignment kind (object spread).
    if (property.kind === SyntaxKind.SpreadElement || property.kind === 305) {
      flush()
      const expression = (property as unknown as { expression: Node }).expression
      const inner = spreadSources(ctx, expression, spreads)
      if (isRefusal(inner)) return inner
      pushAll(sources, inner)
      continue
    }
    // tsgo property views do not expose `.name`/`.initializer` reliably; the
    // meaningful children are the property name and the value expression.
    const kids: Node[] = []
    property.forEachChild(function visitChild(child: Node) {
      kids.push(child)
    })
    if (property.kind === SHORTHAND_PROPERTY_ASSIGNMENT && kids.length >= 1) {
      // `{ a }` is `{ a: a }`: the single child is the name, and it is also
      // the value reference (it resolves through the same local scope).
      const nameNode = kids[0]!
      const value = lowerExpr(ctx, nameNode)
      if (isDiagnostic(value)) return value
      const name = objectKey(ctx, nameNode)
      if (typeof name !== "string") return name
      pending.push({ name, value })
      continue
    }
    if (property.kind !== PROPERTY_ASSIGNMENT || kids.length < 2) {
      // Methods, accessors and any other member form must never vanish from
      // the record silently (KPI TSL-S1: refuse, never guess).
      return refuseExpr(ctx, "TSL-E214", property, `unsupported object literal member (SyntaxKind ${property.kind})`)
    }
    const nameNode = kids[0]!
    const init = kids[kids.length - 1]!
    // JavaScript evaluates a computed key before the value (ECMA-262
    // §13.2.5.5); a key `literalKeyOf` accepts is a pure read, so only the
    // refusal order matters, and the key's comes first.
    const name = objectKey(ctx, nameNode)
    if (typeof name !== "string") return name
    // `__proto__: v` (an identifier or string-literal name, not computed, not
    // shorthand) sets the object's prototype and defines no own property
    // (ECMA-262 §13.2.5.5 PropertyDefinitionEvaluation, B.3.1); read as the
    // field `__proto__` it would be a value JavaScript never stores.
    if (name === "__proto__" && nameNode.kind !== SyntaxKind.ComputedPropertyName) {
      return refuseExpr(ctx, "TSL-E214", nameNode, "`__proto__: v` in an object literal sets the prototype, it defines no property — write `[\"__proto__\"]: v` for the field")
    }
    const value = lowerExpr(ctx, init)
    if (isDiagnostic(value)) return value
    pending.push({ name, value })
  }
  flush()
  return sources
}

/** The sources one spread expression contributes. */
function spreadSources(
  ctx: LowerContext,
  expression: Node,
  spreads: { readonly node: Node; readonly value: TsirExpr }[],
): ObjectSource[] | Diagnostic {
  if (expression.kind === SyntaxKind.ParenthesizedExpression) {
    return spreadSources(ctx, childOf(expression, 0), spreads)
  }
  if (expression.kind === OBJECT_LITERAL_EXPRESSION) return collectSources(ctx, expression, spreads)
  if (expression.kind === SyntaxKind.ConditionalExpression) {
    // `...(c ? a : b)` spreads one branch. The test stays where JavaScript
    // evaluates it (after every earlier source, before every later one).
    const view = expression as unknown as { condition: Node; whenTrue: Node; whenFalse: Node }
    const test = lowerExpr(ctx, view.condition)
    if (isDiagnostic(test)) return test
    const thenSources = spreadSources(ctx, view.whenTrue, spreads)
    if (isRefusal(thenSources)) return thenSources
    const elseSources = spreadSources(ctx, view.whenFalse, spreads)
    if (isRefusal(elseSources)) return elseSources
    return [{ k: "when", test, then: thenSources, else: elseSources }]
  }
  const value = lowerExpr(ctx, expression)
  if (isDiagnostic(value)) return value
  spreads.push({ node: expression, value })
  return [{ k: "spread", value }]
}

/** Expressions that cannot fail and have no effect, so evaluating them before
 * or after a spread source is unobservable. */
function isTotalPure(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "lit":
    case "libConst":
    case "var":
      return true
    case "field":
      return isTotalPure(expr.obj)
    case "not":
      return isTotalPure(expr.arg)
    case "eq":
    case "logic":
      return isTotalPure(expr.l) && isTotalPure(expr.r)
    case "cond":
      return isTotalPure(expr.test) && isTotalPure(expr.then) && isTotalPure(expr.else)
    case "strConcat":
      return expr.parts.every(isTotalPure)
    default:
      return false
  }
}

function lowerObjectLiteral(ctx: LowerContext, node: Node): Lowered {
  const spreads: { readonly node: Node; readonly value: TsirExpr }[] = []
  const sources = collectSources(ctx, node, spreads)
  if (isRefusal(sources)) return sources
  const memberOwnProperty = recordClassMemberProperty(ctx, node, sources)
  if (memberOwnProperty !== undefined) return memberOwnProperty
  // T-P6-67: a spread gives the literal the keys of its value's type (`{ ...o }` with `o: { x; y; z }` at a `Pt`).
  const widerSpread = spreads.length === 0 ? undefined : widerRecordClassValue(ctx, node)
  if (widerSpread !== undefined) return widerSpread
  const fieldsOf = (source: ObjectSource): readonly ExprField[] => (source.k === "props" ? source.fields : [])
  const valueSources = sources.filter((source) => source.k !== "props")
  if (valueSources.length === 0) {
    // The properties of a literal spread into this one are defined in their turn, as its own are.
    const fields = sources.flatMap(fieldsOf)
    const keyed = stringKeyedLiteral(ctx, node, fields)
    if (keyed !== undefined) return keyed
    if (sources.length <= 1) return plainObject(ctx, node, fields)
  }
  // `spreadUpdate` (one base, then the explicit fields over it) is exact for
  // one spread source whose value is not overridden by an earlier property
  // and whose earlier properties cannot observe the reordering.
  const only = valueSources.length === 1 ? valueSources[0]! : undefined
  if (only !== undefined && only.k === "spread") {
    const spreadIndex = sources.indexOf(only)
    const base = only.value
    const before = sources.slice(0, spreadIndex).flatMap(fieldsOf)
    const after = sources.slice(spreadIndex + 1).flatMap(fieldsOf)
    if (before.every((f) => isTotalPure(f.value)) && (before.length === 0 || !spreadMayOverride(ctx, base.type, before.map((f) => f.name)))) {
      const fields = [...before, ...after]
      const { typed, demanded } = literalRecordType(ctx, node, sources)
      const span = ctxSpan(ctx, node)
      if (demanded === undefined || recordOf(base.type, declarations(ctx.types)) === undefined) return { k: "spreadUpdate", base, fields, type: deferredType(typed), span }
      const type = updatedRecord(ctx, base.type, demanded, fields)
      // Where a copied field has another type in the demanded record, the merge converts each one. No earlier property has a key
      // of the spread value, so a key that holds `undefined` overrides nothing ({@link checkMergeSource}).
      return landsIf(true, type !== undefined ? { k: "spreadUpdate", base, fields, type, span } : { k: "spreadMerge", sources, type: demanded, span })
    }
  }
  for (const source of spreads) {
    const refusal = checkMergeSource(ctx, source.node, source.value)
    if (refusal !== undefined) return refusal
  }
  const { typed, demanded } = literalRecordType(ctx, node, sources)
  if (demanded === undefined && "refusal" in typed) return refuseType(ctx, typed)
  return landsIf(demanded !== undefined, { k: "spreadMerge", sources, type: demanded ?? deferredType(typed), span: ctxSpan(ctx, node) })
}

/** The record an object literal is lowered at, with a spread or without (T-P6-263): the checker's own type of it, unless that
 * is not the type of the record built. It is not when it has no TSIR type (`{ ...r, kids: [] }` has a `never[]` member) or one that names no record (`{}`), when it
 * holds records with no tag that only inference wrote (T-P6-160), or when a part of the literal is lowered at the type its
 * position demands ({@link LANDED}). The literal is then the record its own position demands, `demanded`; `undefined` where
 * the position demands none that these sources make. What holds a literal of a demanded type is typed by its position too. */
function literalRecordType(ctx: LowerContext, node: Node, sources: readonly ObjectSource[]): { readonly typed: TypeAt; readonly demanded: TsirType | undefined } {
  const typed = typeAt(ctx, node)
  const landed = holdsLanded(writtenValues(sources))
  const built = "type" in typed && typed.type.k === "ref" && !landed && !holdsOpenRecord(typed.type, declarations(ctx.types))
  return { typed, demanded: built ? undefined : demandedRecord(ctx, contextualType(ctx, node), sources) }
}

/** The record that an object literal with these sources is at a position of type `context`: the record itself, also under a nil,
 * the record member of a union of kinds (T-P6-108), or the variant its tag names. It declares every key the literal writes (a
 * cast may name one that does not, T-P6-160), and the literal gives each of its required fields. */
function demandedRecord(ctx: LowerContext, context: TsirType | undefined, sources: readonly ObjectSource[]): TsirType | undefined {
  if (context === undefined) return undefined
  const decls = declarations(ctx.types)
  const present = presentType(ctx, context)
  const decl = present.k === "ref" ? decls.get(present.decl) : undefined
  switch (decl?.k) {
    case "typeofUnion":
      return decl.members.map((member) => demandedRecord(ctx, member, sources)).find((record) => record !== undefined)
    case "union": {
      const tag = writtenTag(ctx, sources, decl)
      const variant = decl.variants.find((each) => each.tag === tag)
      return variant === undefined ? undefined : demandedRecord(ctx, { k: "ref", decl: variant.record }, sources)
    }
    case "record": {
      const given = givenKeys(ctx, sources)
      const tags = variantTagFields(ctx.types, decl.id)
      const declares = ownKeysOf(sources).every((key) => tags.has(key) || decl.fields.some((field) => field.name === key))
      return declares && decl.fields.every((field) => field.optional || given.has(field.name)) ? present : undefined
    }
    default:
      return undefined
  }
}

/** The tag these sources give a value of the tagged union `union`: that of the last one that has it. `null` when the program does
 * not fix it: a value that is no literal, a spread of a value that may not have it, or of a conditional whose sides differ.
 * `undefined` when none of them has it. */
function writtenTag(ctx: LowerContext, sources: readonly ObjectSource[], union: Extract<TsirTypeDecl, { readonly k: "union" }>): TsirTag | null | undefined {
  const literalOf = (type: TsirType): TsirTag | null => (!isTypeDiagnostic(type) && type.k === "lit" && typeof type.value !== "number" ? type.value : null)
  const tagOf = (source: ObjectSource): TsirTag | null | undefined => {
    if (source.k === "when") {
      const [then, other] = [writtenTag(ctx, source.then, union), writtenTag(ctx, source.else, union)]
      return then === other ? then : null
    }
    if (source.k === "props") {
      const written = source.fields.findLast((field) => field.name === union.tagField)
      return written === undefined ? undefined : literalOf(written.value.type)
    }
    const record = recordOf(source.value.type, declarations(ctx.types))
    if (record === undefined) return undefined
    const field = record.fields.find((each) => each.name === union.tagField)
    if (field !== undefined) return field.optional ? null : literalOf(field.type)
    // The record of a variant, of this union or of another, leaves its tag out.
    if (!variantTagFields(ctx.types, record.id).has(union.tagField)) return undefined
    for (const decl of declarations(ctx.types).values()) {
      const variant = decl.k === "union" && decl.tagField === union.tagField ? decl.variants.find((each) => each.record === record.id) : undefined
      if (variant !== undefined) return variant.tag
    }
    return undefined
  }
  return sources.map(tagOf).findLast((tag) => tag !== undefined)
}

/** The keys an object literal with these sources has in every run: a property written in it, a required field of a value it
 * spreads (and the tag its record leaves out), and what both sides of a conditional spread give. */
function givenKeys(ctx: LowerContext, sources: readonly ObjectSource[]): ReadonlySet<string> {
  const keys = new Set<string>()
  for (const source of sources) {
    if (source.k === "props") for (const field of source.fields) keys.add(field.name)
    else if (source.k === "spread") {
      const record = recordOf(source.value.type, declarations(ctx.types))
      if (record === undefined) continue
      for (const field of record.fields) if (!field.optional) keys.add(field.name)
      for (const tag of variantTagFields(ctx.types, record.id)) keys.add(tag)
    } else {
      const other = givenKeys(ctx, source.else)
      for (const key of givenKeys(ctx, source.then)) if (other.has(key)) keys.add(key)
    }
  }
  return keys
}

/** The values written in an object literal, those of the literals it spreads included. */
function writtenValues(sources: readonly ObjectSource[]): TsirExpr[] {
  return sources.flatMap((source) => (source.k === "props" ? source.fields.map((field) => field.value) : source.k === "when" ? [...writtenValues(source.then), ...writtenValues(source.else)] : []))
}

/** The record that a value of the record `base` is with `fields` written over it, each other field copied as it is: the record of
 * the value, when it has each written field at the type of what is written, or else `demanded`, when the two have the same other
 * fields (a key `demanded` does not declare is seen by the merge, whose value is not exact). `undefined` when it is neither. */
function updatedRecord(ctx: LowerContext, base: TsirType, demanded: TsirType, fields: readonly ExprField[]): TsirType | undefined {
  const fieldsOf = (type: TsirType): readonly TsirField[] => recordOf(type, declarations(ctx.types))?.fields ?? []
  const own = new Map(fieldsOf(base).map((field) => [field.name, typeKey(field.type)] as const))
  if (fields.every((written) => own.get(written.name) === typeKey(written.value.type))) return base
  const copied = (type: TsirType): string[] =>
    fieldsOf(type)
      .filter((field) => !fields.some((written) => written.name === field.name))
      .map((field) => JSON.stringify([field.name, typeKey(fieldValueType(field))]))
      .sort()
  return JSON.stringify(copied(base)) === JSON.stringify(copied(demanded)) ? demanded : undefined
}

/** T-P6-62: an object literal at the type of an admitted record class (T-P6-05, T-P6-09) whose own property is a member of
 * the class that is not a field of its record (a `get` accessor, a method, own or inherited): the class type declares the
 * member, so TypeScript's excess-property check does not fire, and the record of the class would drop the own property
 * JavaScript keeps (`{ w: 1, h: 2, area: 7 }` returned as a `Rect` keeps `area`). Refused TSL-E214, located at the
 * property. The classes are the record-class parts of the literal's contextual type (`Rect`, `Rect | undefined`, an async
 * result's `Rect | PromiseLike<Rect>`, `TagA | TagC`, and `NoInfer` of or in any of them, T-P6-65); a key is judged by the members of the class's shape, so a literal
 * of another part of a union is not refused for a key that class does not declare. `undefined` when the literal gives no
 * such property. */
function recordClassMemberProperty(ctx: LowerContext, node: Node, sources: readonly ObjectSource[]): Diagnostic | undefined {
  const contextual = certain(() => ctx.adapter.contextualType(node))
  if (contextual === undefined) return undefined
  const keys = ownKeysOf(sources)
  for (const part of unionMembers(ctx.adapter, contextual)) {
    const symbol = certain(() => ctx.adapter.typeSymbol(part))
    // The symbol of a type is its declaration's own (an import binding is an alias of it only at a reference).
    const program = symbol === undefined ? undefined : programClassOf(ctx, symbol)
    if (program === undefined) continue
    const mapped = mapType(ctx.types, part, node, 0)
    const recordClass = isTypeDiagnostic(mapped) || mapped.k !== "ref" ? undefined : recordClassOf(ctx.types, mapped.decl)
    const shape = recordClass === undefined ? undefined : recordClassShape(program.file, program.declaration, ctx)
    if (recordClass === undefined || shape === undefined || isRecordClassRefusal(shape) || isErrorClassShape(shape)) continue
    // The instance members that are not fields of the record (a field is no method or accessor: TypeScript refuses both).
    const members = new Set([...shape.methods, ...shape.getters].map((member) => member.key))
    const stray = keys.find((key) => members.has(key))
    if (stray === undefined) continue
    const kind = recordClass.getters.has(stray) ? "a get accessor" : "a member that is not a field (a method)"
    return refuseExpr(
      ctx,
      "TSL-E214",
      literalPropertyNamed(ctx, node, stray) ?? node,
      `object literal of class type ${recordClass.name} with its own property \`${stray}\`, ${kind} of the class: the record of ${recordClass.name} holds only its readonly fields (${[...recordClass.fields].join(", ")}), so it would drop the own property the object keeps; build the value with \`new ${recordClass.name}(…)\`, or give the literal an interface or alias type`,
    )
  }
  return undefined
}

/** The own keys an object literal's explicit properties give, in source order (both branches of a conditional spread of a
 * literal); a spread of a value gives the keys of its type, which the record check of the spread judges. */
function ownKeysOf(sources: readonly ObjectSource[]): string[] {
  const keys: string[] = []
  for (const source of sources) {
    if (source.k === "props") for (const field of source.fields) keys.push(field.name)
    else if (source.k === "when") for (const key of [...ownKeysOf(source.then), ...ownKeysOf(source.else)]) keys.push(key)
  }
  return keys
}

/** The property of the literal `node` (not inside a spread) whose static name is `key`, for the location of a refusal. */
function literalPropertyNamed(ctx: LowerContext, node: Node, key: string): Node | undefined {
  for (const property of (node as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) continue
    const kids: Node[] = []
    property.forEachChild((child: Node) => {
      kids.push(child)
    })
    // A computed name has no static key (`staticPropertyKey`): its refusal sits at the literal.
    if (kids[0] !== undefined && staticPropertyKey(ctx.sf, kids[0]) === key) return property
  }
  return undefined
}

/** T-P6-67: the expression kinds whose value is judged by `widerRecordClassValue` before it is lowered. A literal
 * (object, array), a conditional and a parenthesized or `satisfies` expression are not: their parts are judged where they
 * are lowered, at the part's own position (an element, a branch), and an object literal after its own members
 * (`lowerObjectLiteral`), so T-P6-62's located refusal of a member key stays first. A binary expression is not either:
 * TypeScript gives its operands (`a ?? b`, `a || b`, `p = o`, `(f(), o)`) the contextual type, so each is judged. Nor
 * `new`: a `new C(…)` at a record class type is the class itself or a subclass, whose construction is refused TSL-E205.
 * A function literal is judged too, after its body (`lowerLambda`, `lowerFunctionLike` of a constant, T-P6-103): what it
 * returns is judged at the returned expression, but its parameters' annotations, and a result annotation, are types of its
 * own. */
const WIDER_VALUE_KINDS: ReadonlySet<number> = new Set<number>([
  SyntaxKind.Identifier,
  SyntaxKind.PropertyAccessExpression,
  SyntaxKind.ElementAccessExpression,
  SyntaxKind.CallExpression,
  SyntaxKind.AwaitExpression,
  SyntaxKind.AsExpression,
  SyntaxKind.TypeAssertionExpression,
  SyntaxKind.NonNullExpression,
])

/** One own property a record class's record would drop: the class, the value's type, the key, and where below the
 * value (`""` the value itself, `[]` an element, `.f` a field, `(param n)` an argument a function takes, `()` its result,
 * `(success)` an Effect's success value). `below`: a value that drops a key itself (`path` is `""`) and has a flow below it
 * too, the first one (T-P6-83). */
interface WiderRecordFlow {
  readonly cls: RecordClassMembers
  readonly key: string
  readonly path: string
  readonly below?: WiderRecordFlow
}

/** T-P6-67: a value whose type is a record with a key beyond the fields of an admitted record class (T-P6-05, T-P6-09),
 * flowing to a position of that class type, is refused TSL-E214, located at the value. TypeScript does not excess-check
 * a value that is not a fresh literal, so `const o = { x: 1, y: 2, z: 3 }; return o` type-checks as a `Pt`, and the
 * translation would convert `o` to the record of `Pt`, dropping `z`, an own property the JavaScript object keeps (the DRT
 * compares an instance of a record class by its own data properties, T-P6-49). The position is the value's contextual
 * type (a return, an argument, an annotated binding, an assignment, a field, an element, an assertion), so one check
 * judges every syntax site; below it the flow is followed through an option, an array, a tuple, a `Set`, a `Map`'s
 * values, a function's parameters and result, an Effect's success value, a record's fields and the variant of a union a
 * record is rebuilt as (T-P6-95). Each part of the value's type is related only to the parts of the
 * contextual type it is assignable to (`TagB` is no `TagA` of `TagA | TagB`). The types are mapped in a detached session,
 * so the check registers no declaration. A key beyond the record is a field of the value's record, or the tag of a union
 * it is a variant of (the variant record leaves the tag out; the object holds it). `undefined` when nothing is dropped. */
export function widerRecordClassValue(ctx: LowerContext, node: Node): Diagnostic | undefined {
  const flows = widerRecordClassFlows(ctx, node)
  const found = flows[0]
  if (found === undefined) return undefined
  const messageOf = ({ cls, key, path }: WiderRecordFlow, type: string): string => {
    const where = path === "" ? "" : ` (at \`${path}\` of the value)`
    return `a value of type \`${type}\` with its own property \`${key}\`${where} flows to the class type ${cls.name}: TypeScript does not excess-check a value that is not a fresh literal, and the record of ${cls.name} holds only its readonly fields (${[...cls.fields].join(", ")}), so it would drop the own property the object keeps; build the value with \`new ${cls.name}(…)\`, or give the position an interface or alias type`
  }
  const message = messageOf(found, found.type)
  // T-P6-70: the value itself (no flow below it) at an argument of a program function's call is judged after lowering,
  // by the callee's TSIR (`argumentNarrowingRefusals`, `ownership/exact.ts`): not refused here, a refusal cannot be withdrawn.
  // A flow below such a value is not excused by the callee (T-P6-83), as it is not when the value itself drops nothing.
  if (DEFERRABLE_ARGUMENTS.has(node) && flows.every((flow) => flow.path === "")) {
    const below = flows.flatMap((flow) => (flow.below === undefined ? [] : [messageOf(flow.below, flow.type)]))[0]
    PENDING_NARROWINGS.set(node, { message, span: ctxSpan(ctx, node), ...(below === undefined ? {} : { below }) })
    return undefined
  }
  return refuseExpr(ctx, "TSL-E214", node, message)
}

/** T-P6-67: every flow of the value at `node` to a record class (`widerRecordFlow`), one per union part of the value and
 * contextual part it is assignable to, in that order; `[]` when nothing is dropped. */
function widerRecordClassFlows(ctx: LowerContext, node: Node): readonly (WiderRecordFlow & { readonly type: string })[] {
  const contextual = certain(() => ctx.adapter.contextualType(node))
  if (contextual === undefined) return []
  const value = certain(() => ctx.adapter.typeAt(node))
  if (value === undefined) return []
  return withDetachedMapper(ctx.types, (scratch): (WiderRecordFlow & { readonly type: string })[] => {
    const found: (WiderRecordFlow & { readonly type: string })[] = []
    const targets = unionMembers(ctx.adapter, contextual)
    for (const part of unionMembers(ctx.adapter, value)) {
      for (const target of targets) {
        if (certain(() => ctx.adapter.isAssignable(part, target)) !== true) continue
        const to = scratch.map(target, node) ?? elementwiseTarget(ctx, scratch, target, node) ?? signatureParts(ctx, scratch, target, node)
        const from = to === undefined ? undefined : scratch.map(part, node) ?? signatureParts(ctx, scratch, part, node)
        if (to === undefined || from === undefined) continue
        const flow = widerRecordFlow(ctx, from, to, declarations(ctx.types), "", new RelatedPairs())
        if (flow !== undefined) found.push({ ...flow, type: certain(() => ctx.adapter.typeText(part, node)) })
      }
    }
    return found
    // A part that holds an `unknown` is related too (T-P6-103): the predicate `filter` takes answers `unknown`.
  }, true)
}

/** T-P6-70: the argument nodes of the call being lowered whose wider record value is judged after lowering: every
 * argument of a call that `lowerCall` turns into a `call` of a program function declaration (`deferrableProgramCall`). */
const DEFERRABLE_ARGUMENTS = new WeakSet<Node>()

/** T-P6-70: a deferrable argument found wider (`widerRecordClassValue`), until its call node is built: its refusal text
 * and its span, and the refusal text of a flow below it (T-P6-83). */
const PENDING_NARROWINGS = new WeakMap<Node, Omit<ArgumentNarrowing, "callee" | "index">>()

/** T-P6-70: whether `lowerCall` lowers the call `node`, of no rest parameter (its caller's branch: a rest call's arguments
 * are packed), to a `call` of a program function declaration with its arguments one for one: a call whose callee is an
 * identifier naming a collected module-level declaration (a function or a variable: never a class, so a `new` is never
 * one), of no monomorphized instance (a generic's argument is judged at lowering, as before). Exactly the conditions of the `resolveModuleDecl` arm of `lowerCall`, so a deferred argument always reaches a
 * call node that carries it (`noteNarrowedArguments`), or the call is refused. */
function deferrableProgramCall(ctx: LowerContext, node: Node, callee: Node): boolean {
  if (callee.kind !== SyntaxKind.Identifier) return false
  if (ctx.mono?.instanceByCall.get(node) !== undefined) return false
  return resolveModuleDecl(ctx, callee) !== undefined
}

/** T-P6-70: hands the deferred arguments of `argumentNodes` to the post-lowering judgement, on the call node built. */
function noteNarrowedArguments(argumentNodes: readonly Node[], call: Extract<TsirExpr, { readonly k: "call" }>): void {
  const narrowings: Omit<ArgumentNarrowing, "callee">[] = []
  for (const [index, arg] of argumentNodes.entries()) {
    const pending = PENDING_NARROWINGS.get(arg)
    if (pending === undefined) continue
    PENDING_NARROWINGS.delete(arg)
    narrowings.push({ index, ...pending })
  }
  noteArgumentNarrowings(call, narrowings)
}

/** The iterable library types an unmappable contextual part is read through as its first type argument's array
 * (`elementwiseTarget`). */
const ITERABLE_REFERENCES: ReadonlySet<string> = new Set(["Iterable", "IterableIterator", "IteratorObject", "Iterator", "ArrayIterator", "SetIterator", "MapIterator", "Generator", "AsyncIterable", "AsyncIterableIterator", "AsyncGenerator"])

/** T-P6-67: a contextual part the mapper has no TSIR type for, read as the array a conversion to it builds, so the wider
 * value is still judged: a type with a number index (`ConcatArray<T>` of `Array#concat`, `ArrayLike<T>` of `Array.from`)
 * as a `readonly T[]` of its index's value, an iterable (`Iterable<T>` of `Array.from`) as a `readonly T[]` of its type
 * argument. The lowering converts the value to the external's or library call's own parameter type, which holds `T`, so
 * a record class `T` drops what a wider element keeps (`ps.concat(os)` with `os: W[]`). `undefined` for any other
 * unmappable part: a value can only flow through a part it is assignable to, and every other unmappable contextual type
 * (a type parameter, a mapped or conditional type, an object with call signatures) is one the call is refused at already. */
function elementwiseTarget(ctx: LowerContext, scratch: DetachedMapper, target: CheckerType, node: Node): TsirType | undefined {
  const index = certain(() => ctx.adapter.indexInfos(target)).find((info) => info.key === "number")
  const iterated = index !== undefined ? undefined : ITERABLE_REFERENCES.has(certain(() => ctx.adapter.libraryTypeName(target)) ?? "") ? certain(() => ctx.adapter.typeArguments(target))?.[0] : undefined
  const elem = index?.value ?? iterated
  const mapped = elem === undefined ? undefined : scratch.map(elem, node)
  return mapped === undefined ? undefined : { k: "array", elem: mapped, readonly: true }
}

/** T-P6-103: a function type the mapper has no TSIR type for as a whole, read as its parameters and its result (the
 * awaited type of a promise), so a part the value narrows is still judged: the callback of `Array#flatMap` answers a
 * `U | readonly U[]`, a union that is not discriminated, and an async function a `Promise`, which only `await` reads. A
 * part that does not map is an `unknown`, to which nothing is related. */
function signatureParts(ctx: LowerContext, scratch: DetachedMapper, type: CheckerType, node: Node): TsirType | undefined {
  const signature = certain(() => ctx.adapter.callSignatures(type))[0]
  if (signature === undefined) return undefined
  const parameters = certain(() => ctx.adapter.signatureShape(signature).parameters)
  const rest = certain(() => ctx.adapter.signatureShape(signature).rest)
  const returned = certain(() => ctx.adapter.signatureShape(signature).returnType)
  const promise = returned !== undefined && certain(() => ctx.adapter.libraryTypeName(returned)) === "Promise"
  const result = promise ? certain(() => ctx.adapter.typeArguments(returned))?.[0] : returned
  const mapped = (part: CheckerType | undefined): TsirType => (part === undefined ? undefined : scratch.map(part, node)) ?? UNKNOWN_TYPE
  const params = parameters.map((parameter) => mapped(certain(() => ctx.adapter.typeOfSymbol(parameter))))
  return { k: "fn", params, result: mapped(result), throws: null, ...(rest ? { rest: true } : {}) }
}

/** The first key the conversion of a value of type `from` to `to` would drop at a record class (T-P6-67), or `undefined`.
 * A walk relates a pair of types once (`pairs`, new for each walk), so a recursive type ends it and no depth does (T-P6-82).
 * A record class's fields are related as a plain record's are (T-P6-83). A key dropped at the value itself can be excused
 * (T-P6-70), one below it cannot: `below` is what a new walk finds from the fields, where the value's own pair can recur.
 * A function's arguments are narrowed too, from the target's parameter types to the value's (T-P6-95): refused whatever the
 * function does with them, since its type does not say whether it lets one out. */
function widerRecordFlow(ctx: LowerContext, from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, path: string, pairs: RelatedPairs): WiderRecordFlow | undefined {
  const source = unaliased(from, decls)
  const target = unaliased(to, decls)
  if (!pairs.firstVisit(source, target)) return undefined
  switch (target.k) {
    case "ref": {
      if (source.k !== "ref" || source.decl === target.decl) return undefined
      const record = decls.get(source.decl)
      const into = decls.get(target.decl)
      // An Effect's success is the one place below a value where a union is rebuilt as a record, each variant in turn.
      if (record?.k === "union" && into?.k === "record") {
        for (const variant of record.variants) {
          const flow = widerRecordFlow(ctx, { k: "ref", decl: variant.record }, target, decls, path, pairs)
          if (flow !== undefined) return flow
        }
      }
      // A union with a record member lands in another one (T-P6-108): its record is that one's.
      if (record?.k === "typeofUnion") {
        const member = record.members.find((m) => m.k === "ref" && decls.get(m.decl)?.k === "record")
        return member === undefined ? undefined : widerRecordFlow(ctx, member, target, decls, path, pairs)
      }
      if (record?.k !== "record") return undefined
      if (into?.k === "union") {
        for (const variant of variantsForRecord(record, into, decls)) {
          // The variant's record names no class: the union's members do (T-P6-103).
          const flow = droppedKey(ctx, record, variantClassesOf(ctx.types, into.id, variant.tag), path) ?? widerRecordFlow(ctx, source, { k: "ref", decl: variant.record }, decls, path, pairs)
          if (flow !== undefined) return flow
        }
        return undefined
      }
      // Into the record member of a union of primitive members (`string | Options`, T-P6-108), which is the record itself.
      if (into?.k === "typeofUnion") {
        const member = into.members.find((m) => m.k === "ref" && decls.get(m.decl)?.k === "record")
        return member === undefined ? undefined : widerRecordFlow(ctx, source, member, decls, path, pairs)
      }
      const cls = recordClassOf(ctx.types, target.decl)
      const own = cls === undefined ? undefined : droppedKey(ctx, record, [cls], path)
      if (own !== undefined && path !== "") return own
      if (into?.k !== "record") return own
      const walk = own === undefined ? pairs : new RelatedPairs()
      for (const field of into.fields) {
        const given = record.fields.find((f) => f.name === field.name)
        const flow = given === undefined ? undefined : widerRecordFlow(ctx, given.type, field.type, decls, `${path}.${field.name}`, walk)
        if (flow !== undefined) return own === undefined ? flow : { ...own, below: flow }
      }
      return own
    }
    case "option":
      return widerRecordFlow(ctx, source.k === "option" ? source.some : source, target.some, decls, path, pairs)
    case "array":
      if (source.k === "array") return widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs)
      // A `Set` or a `Map` at an iterable (`elementwiseTarget`): its elements, or its `[key, value]` entries.
      if (source.k === "set") return widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs)
      if (source.k === "map") return widerRecordFlow(ctx, { k: "tuple", elems: [source.key, source.value], readonly: true }, target.elem, decls, `${path}[]`, pairs)
      if (source.k !== "tuple") return undefined
      for (const elem of source.elems) {
        const flow = widerRecordFlow(ctx, elem, target.elem, decls, `${path}[]`, pairs)
        if (flow !== undefined) return flow
      }
      return undefined
    case "tuple":
      if (source.k !== "tuple") return undefined
      for (const [index, elem] of source.elems.entries()) {
        const into = target.elems[index]
        const flow = into === undefined ? undefined : widerRecordFlow(ctx, elem, into, decls, `${path}[${index}]`, pairs)
        if (flow !== undefined) return flow
      }
      return undefined
    case "set":
      return source.k === "set" ? widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs) : undefined
    case "map":
      return source.k === "map" ? widerRecordFlow(ctx, source.value, target.value, decls, `${path}[]`, pairs) : undefined
    case "fn":
      if (source.k !== "fn") return undefined
      for (const pair of alignFunctionParams(source, target)) {
        const flow = widerRecordFlow(ctx, pair.dst, pair.src, decls, `${path}${pair.label}`, pairs)
        if (flow !== undefined) return flow
      }
      return widerRecordFlow(ctx, source.result, target.result, decls, `${path}()`, pairs)
    case "lib": {
      // An Effect into another Effect type: the success value is the only channel converted. Any other library type's
      // arguments are no part a conversion rebuilds: an opaque one is passed as it is, or the translator refuses it.
      const given = effectChannels(source)?.[0]
      const into = effectChannels(target)?.[0]
      return given === undefined || into === undefined ? undefined : widerRecordFlow(ctx, given, into, decls, `${path}(success)`, pairs)
    }
    default:
      return undefined
  }
}

/** The first own property of a value of the record `record` that the record of one of `classes` would drop, or `undefined`. */
function droppedKey(ctx: LowerContext, record: Extract<TsirTypeDecl, { readonly k: "record" }>, classes: readonly RecordClassMembers[], path: string): WiderRecordFlow | undefined {
  for (const cls of classes) {
    const key = [...record.fields.map((field) => field.name), ...variantTagFields(ctx.types, record.id)].find((name) => !cls.fields.has(name))
    if (key !== undefined) return { cls, key, path }
  }
  return undefined
}

type UnionTypeDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** T-P6-95: the variants of `union` a record of another declaration can be rebuilt as below a value: the one its
 * discriminant names, which is its own literal field or, when it is itself a variant record (it leaves its tag out), the
 * tag it has in its union; every variant when neither names one. The tag, which the variant's record leaves out, is no
 * dropped key: the union's constructor holds it. */
function variantsForRecord(record: Extract<TsirTypeDecl, { readonly k: "record" }>, union: UnionTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>): UnionTypeDecl["variants"] {
  const own = record.fields.find((field) => field.name === union.tagField)?.type
  const tags = own?.k === "lit" ? [own.value] : [...decls.values()].flatMap((decl) => (decl.k === "union" ? decl.variants.filter((variant) => variant.record === record.id).map((variant) => variant.tag) : []))
  return tags.length === 0 ? union.variants : union.variants.filter((variant) => tags.includes(variant.tag))
}

/** The model of an object literal at a string-keyed plain object: the catalogue's `Object.fromEntries` row (T-P6-185). */
const OBJECT_FROM_ENTRIES = canonicalModelId({ owner: "Object", member: "fromEntries", placement: "static" })

/** T-P6-185: an object literal whose position demands a string-keyed plain object (`Record<string, V>`, an index signature:
 * the `map` marked `plain`) is the map of its entries, `Object.fromEntries` of its `[key, value]` pairs in source order. The
 * two build one object: each property is defined in order by CreateDataPropertyOrThrow (ECMA-262 §13.2.5.5, §20.1.2.7), so
 * the values are evaluated in source order, the last value of a repeated key stays at the key's first place, and the own keys
 * are in [[OwnPropertyKeys]] order. A `__proto__: v`, which defines no property, is refused before (`collectSources`).
 * At a place typed `unknown` it is the plain object of `unknown` values, the carrier's own `obj` (T-P6-218): the keys of a literal
 * are those the program writes, which the type of a record held by a name does not promise.
 * `undefined` when the position demands no such object, or keeps the literal's own type: the literal is a record there. */
function stringKeyedLiteral(ctx: LowerContext, node: Node, fields: readonly ExprField[]): Lowered | undefined {
  const held = landsThere(ctx, unknownPlaceOf(ctx, node)) ? UNKNOWN_OBJECT_TYPE : demandedPlainObject(ctx, node)
  if (held === undefined) return undefined
  const span = ctxSpan(ctx, node)
  const pair: TsirType = { k: "tuple", elems: [{ k: "str" }, held.value], readonly: false }
  const pairs: TsirType = { k: "array", elem: pair, readonly: false }
  const items = fields.map(({ name, value }): ArrayItem => {
    const key: TsirExpr = { k: "lit", value: name, type: { k: "str" }, span }
    return { k: "item", value: { k: "array", items: [{ k: "item", value: key }, { k: "item", value }], type: pair, span } }
  })
  const selected = selectForm(builtinRow(builtinRef(OBJECT_FROM_ENTRIES)!), { receiver: null, args: [pairs], result: held }, typeResolverOf(ctx))
  if (selected.k !== "form") return undefined
  const flow = { synthesized: "an object literal at a string-keyed plain object: each value lands at the object's value type, in the list of pairs" }
  const map = lowerOpaqueCall(ctx, flow, { libCall: { model: OBJECT_FROM_ENTRIES, form: selected.form.id, receiver: null, args: [{ k: "array", items, type: pairs, span }], type: held } }, node, "an object literal")
  return isDiagnostic(map) ? map : landsIf(true, map)
}

/** The string-keyed plain object the position of the literal `node` demands, if it demands one. */
function demandedPlainObject(ctx: LowerContext, node: Node): Extract<TsirType, { readonly k: "map" }> | undefined {
  const site = demandingSite(ctx, node)
  // Asked of the checker first: mapping any other demanded type here would name its declarations at this literal.
  const checker = site === undefined ? undefined : checkerContextualType(ctx, site)
  const keyed = checker !== undefined && unionMembers(ctx.adapter, checker).some((part) => indexSignaturesOf(ctx, part).some((info) => info.key === "string"))
  const demanded = keyed ? contextualType(ctx, site!) : undefined
  if (demanded === undefined) return undefined
  const held = presentType(ctx, demanded)
  return held.k === "map" && held.plain === true ? held : undefined
}

/** The plain object of `unknown` values: the carrier's own `obj` payload. */
const UNKNOWN_OBJECT_TYPE: Extract<TsirType, { readonly k: "map" }> = { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true }

/** The read `read` of `node` at the type of the place it lands at, when it reads an `unknown` value and that place takes one
 * (T-P6-204): `{ v: xs[0] }` at `{ readonly v: unknown }` after `xs[0] !== null`. The checker types the read by the test
 * (`{}`, `{} | null`, a union of kinds), and each literal, conditional or function around it by the read; the value is the
 * carrier still, which the test does not convert. So the read is the carrier, noted as landed ({@link LANDED}): what holds
 * it has the type its position demands. A read at one kind of the carrier is extracted
 * at it, which checks the claim, and lands as that kind. */
function atUnknownPlace(ctx: LowerContext, node: Node, read: Lowered): Lowered {
  if (isDiagnostic(read)) return read
  // An element that may be absent, which the checker types as if it were not (T-P6-217): what holds it is typed by the place.
  if (absentElementType(ctx, node, read) !== undefined) return landsIf(true, read)
  if (!isUnknownType(read.type) || !landsAtUnknown(ctx, node)) return read
  // Where the checker narrowed nothing, it types what holds the read by `unknown` too.
  return landsIf(!ctx.adapter.typeFacts(typeAtHandle(ctx, node)).has("unknown"), read)
}

/** Does `arr[index]` read an element of a list, a member of a tuple or a property that is `unknown` by the type of the
 * receiver, whatever the checker types the read? */
function readsUnknownPlace(ctx: LowerContext, arr: TsirExpr, index: TsirExpr): boolean {
  if (isTypeDiagnostic(arr.type)) return false
  const receiver = presentType(ctx, arr.type)
  if (receiver.k !== "tuple") return isUnknownType(receiver) || (receiver.k === "array" && isUnknownType(receiver.elem))
  const member = index.k === "lit" && typeof index.value === "number" ? receiver.elems[index.value] : undefined
  return member !== undefined && isUnknownType(member)
}

/** Does the value of `node` land at a place of type `unknown` (T-P6-204)? */
const landsAtUnknown = (ctx: LowerContext, node: Node): boolean => unknownPlaceOf(ctx, node) !== undefined

/** The value whose place makes the place of `node` one of type `unknown`: `node`, when the checker's context gives its position that
 * type and the position takes the value as it is ({@link takesTheValue}), or the literal or conditional around it that lands at such
 * a place. A member of a literal at an `unknown` place is itself at one (T-P6-218), where the checker, which gives a member of
 * `unknown` no contextual type, says nothing. `undefined` when `node` lands at no `unknown` place. */
function unknownPlaceOf(ctx: LowerContext, node: Node): Node | undefined {
  const { site, parent } = valueUseOf(ctx, node)
  const holder = holderOf(parent, site)
  const around = holder === undefined ? undefined : (unknownPlaceOf(ctx, holder) ?? (holder.kind === SyntaxKind.ArrayLiteralExpression ? unknownListPlaceOf(ctx, holder) : undefined))
  if (around !== undefined) return around
  if (!takesTheValue(parent, site)) return undefined
  const contextual = checkerContextualType(ctx, site)
  return contextual !== undefined && ctx.adapter.typeFacts(contextual).has("unknown") ? site : undefined
}

/** {@link unknownPlaceOf} for a list of `unknown` values: the place of a list whose elements each land at an `unknown` place. A list
 * spread into a literal, or into the arguments of a rest parameter, lands where its elements do. */
function unknownListPlaceOf(ctx: LowerContext, node: Node): Node | undefined {
  const { site, parent } = valueUseOf(ctx, node)
  if (parent?.kind === SyntaxKind.SpreadElement) return unknownPlaceOf(ctx, parent)
  const around = parent?.kind === SyntaxKind.ConditionalExpression && holderOf(parent, site) !== undefined ? unknownListPlaceOf(ctx, parent) : undefined
  if (around !== undefined) return around
  if (!takesTheValue(parent, site)) return undefined
  const contextual = checkerContextualType(ctx, site)
  const present = contextual === undefined ? [] : unionMembers(ctx.adapter, contextual).filter((part) => !ctx.adapter.typeFacts(part).has("undefined") && !ctx.adapter.typeFacts(part).has("null"))
  const element = present.length === 1 ? arrayElementType(ctx, present[0]!) : undefined
  return element !== undefined && ctx.adapter.typeFacts(element).has("unknown") ? site : undefined
}

/** The use of the value of `node`, the parentheses, the `satisfies` and the `as const` around it looked through: each gives the
 * value as it is, and only checks or types it. */
function valueUseOf(ctx: LowerContext, node: Node): { readonly site: Node; readonly parent: Node | undefined } {
  let use = useOf(ctx, node)
  while (use.parent !== undefined && (use.parent.kind === SyntaxKind.SatisfiesExpression || isConstAssertion(ctx, use.parent))) use = useOf(ctx, use.parent)
  return use
}

/** The literal that `parent` makes its child `site` a member of, or the conditional `site` is an arm of. An object literal spread into
 * another gives it its members. */
function holderOf(parent: Node | undefined, site: Node): Node | undefined {
  switch (parent?.kind) {
    case SyntaxKind.ArrayLiteralExpression:
      return parent
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
      return parent.parent
    case SPREAD_ASSIGNMENT:
      return site.kind === OBJECT_LITERAL_EXPRESSION ? parent.parent : undefined
    case SyntaxKind.ConditionalExpression:
      return sameNode((parent as unknown as { readonly condition: Node }).condition, site) ? undefined : parent
    default:
      return undefined
  }
}

/** Is `place`, the place of a literal ({@link unknownPlaceOf}), the one it lands at? Not where the value that holds it keeps the type the
 * checker gives it: `const o = { a: { k: 1 } } satisfies { a: unknown }` is typed `{ a: { k: number } }`. */
const landsThere = (ctx: LowerContext, place: Node | undefined): boolean => place !== undefined && demandingSite(ctx, place) !== undefined

/** Does `parent` take the value of its child `site` as it is: a `return`, an argument, the body of an arrow function, a
 * declaration (whose contextual type is its annotation), or an expression that holds it, a property or an item of a literal, or a conditional (of whose children only the arms have a
 * contextual type)? An operand of an operator (`a ?? b`), of `!` or of a cast is read by it. */
function takesTheValue(parent: Node | undefined, site: Node): boolean {
  switch (parent?.kind) {
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.VariableDeclaration:
      return true
    default:
      return contextualTypeIsTheRead(parent, site)
  }
}

/** Does the value of `node` land at a place of type `unknown` ({@link landsAtUnknown}, or an assignment to one), with no
 * expression around it read at the type the checker makes from it (T-P6-217)? Such a place is never narrowed by what is
 * stored in it, and each literal, conditional and function that holds the value on its way there is lowered at the type of the
 * place ({@link LANDED}). The checker's own type of the holder is read below a `satisfies` or an `as const`
 * ({@link demandingSite}), and by what reads the value of an assignment, `(o = { v: xs[0] }).v`. */
function landsUnread(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  const contextual = isAssignment(parent) ? checkerContextualType(ctx, site) : undefined
  if (!landsAtUnknown(ctx, node) && !(contextual !== undefined && ctx.adapter.typeFacts(contextual).has("unknown"))) return false
  if (demandingSite(ctx, node) === undefined) return false
  for (let at = node, holder: Node | undefined = node.parent; holder !== undefined; at = holder, holder = holder.parent) {
    if (isAssignment(holder)) return isDiscarded(ctx, holder)
    // The function that returns it, as in `demandingSite`.
    while (holder !== undefined && at.kind === SyntaxKind.ReturnStatement && holder.kind !== SyntaxKind.ArrowFunction && holder.kind !== SyntaxKind.FunctionExpression) holder = holder.parent
    if (holder === undefined || (holder.kind !== SyntaxKind.ReturnStatement && !isPartOfValue(holder))) return true
  }
  return true
}

/** Is `node` an assignment `a = b`? A read is lowered of its right operand alone: the left one is written. */
function isAssignment(node: Node | undefined): boolean {
  return node?.kind === SyntaxKind.BinaryExpression && (node as unknown as { readonly operatorToken: { readonly kind: SyntaxKind } }).operatorToken.kind === SyntaxKind.EqualsToken
}

/** Is the value of the expression `node` read by nothing: a statement of its own, or the initializer or the update of a `for`? */
function isDiscarded(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind === SyntaxKind.ExpressionStatement) return true
  if (parent?.kind !== SyntaxKind.ForStatement) return false
  const { condition } = parent as unknown as { readonly condition?: Node }
  return condition === undefined || !sameNode(condition, site)
}

/** The expressions lowered at the type their position demands, not at the checker's own type of them (T-P6-185): an object
 * literal that is a map, an empty list and a record the checker gives no type ({@link literalRecordType}, T-P6-263), a read of
 * an `unknown` value at an `unknown` place ({@link atUnknownPlace}), and each literal, conditional or function that holds one. The checker types the holder by the literal's own type (`{ m: { k: n } }` at a
 * `Holder` is `{ m: { k: number } }`), in which the map has no place. */
const LANDED = new WeakSet<TsirExpr>()

const holdsLanded = (parts: readonly TsirExpr[]): boolean => parts.some((part) => LANDED.has(part))

/** `expr`, noted as landed when `lands`. */
function landsIf(lands: boolean, expr: TsirExpr): TsirExpr {
  if (lands) LANDED.add(expr)
  return expr
}

/** The type the position of `node` demands, when a part of it is landed ({@link LANDED}); else `undefined`. */
function landedType(ctx: LowerContext, node: Node, parts: readonly TsirExpr[]): TsirType | undefined {
  const demanded = !holdsLanded(parts) ? undefined : landsAtUnknown(ctx, node) ? UNKNOWN_TYPE : unknownListPlaceOf(ctx, node) !== undefined ? UNKNOWN_LIST_TYPE : contextualType(ctx, node)
  return demanded === undefined || findEmbeddedDiagnostic(demanded) !== undefined ? undefined : demanded
}

/** `type` without its aliases and its nil sides. */
function presentType(ctx: LowerContext, type: TsirType): TsirType {
  const decls = declarations(ctx.types)
  let present = unaliased(type, decls)
  while (present.k === "option") present = unaliased(present.some, decls)
  return present
}

/** The type of an array literal that holds a landed value: the list, or the tuple of its length, its position demands. */
function landedListType(ctx: LowerContext, node: Node, items: readonly ArrayItem[]): TsirType | undefined {
  const demanded = landedType(ctx, node, items.map((item) => item.value))
  const present = demanded === undefined ? undefined : presentType(ctx, demanded)
  return present?.k === "array" || (present?.k === "tuple" && present.elems.length === items.length) ? present : undefined
}

/** The list of `unknown` values the array literal `node` is, where it lands at an `unknown` place or at a list of them: each item is
 * converted to the carrier where it stands. The checker's own type of the literal is the union of its items' kinds. */
function unknownListType(ctx: LowerContext, node: Node): TsirType | undefined {
  return landsThere(ctx, unknownPlaceOf(ctx, node) ?? unknownListPlaceOf(ctx, node)) ? UNKNOWN_LIST_TYPE : undefined
}

/** The type of a function that returns a landed value: its parameters as they are lowered, which are those of its signature,
 * and the result its position demands. The checker's own type of it is not asked: when the literals have different keys
 * (`(x) => (x > 0 ? { k: x } : { l: x })`) its result is a union of records with no tag, which has no TSIR type. A
 * function with a result annotation keeps its own type: what it returns lands at the annotation. */
function landedFunctionType(ctx: LowerContext, node: Node, params: readonly { readonly type: TsirType; readonly rest?: true }[], body: TsirExpr | readonly TsirStmt[]): TsirType | undefined {
  if ((node as unknown as { readonly type?: Node }).type !== undefined) return undefined
  const demanded = landedType(ctx, node, Array.isArray(body) ? returnedValues(body as readonly TsirStmt[]) : [body as TsirExpr])
  const present = demanded === undefined ? undefined : presentType(ctx, demanded)
  if (present?.k !== "fn") return undefined
  return { k: "fn", params: params.map((p) => p.type), result: present.result, throws: null, ...(params.some((p) => p.rest === true) ? { rest: true } : {}) }
}

/** The values the statements return, those of a nested function left out. */
function returnedValues(statements: readonly TsirStmt[]): TsirExpr[] {
  return statements.flatMap((s) => {
    if (s.k === "return") return s.value === null || s.value === undefined ? [] : [s.value]
    return stmtParts(s).flatMap((part) => (Array.isArray(part) ? returnedValues(part as readonly TsirStmt[]) : []))
  })
}

/** The expression whose contextual type is the type the literal `node` lands at: `node` itself, or the parentheses and
 * `satisfies` around it (`satisfies` only checks: its operand lands where the whole expression does). `undefined` when the
 * checker's contextual type of the literal is not where it lands: below a `satisfies` or an `as const` the enclosing value
 * keeps the literal's own type (`{ a: { k: n } } satisfies { a: Record<string, number> }` is typed `{ a: { k: number } }`). */
function demandingSite(ctx: LowerContext, node: Node): Node | undefined {
  const parentOf = (at: Node): Node | undefined => certain(() => ctx.adapter.parentOf(at))
  let site = node
  let parent = parentOf(site)
  while (parent !== undefined && (parent.kind === SyntaxKind.ParenthesizedExpression || parent.kind === SyntaxKind.SatisfiesExpression)) {
    site = parent
    parent = parentOf(site)
  }
  for (; parent !== undefined; parent = parentOf(parent)) {
    if (parent.kind === SyntaxKind.ReturnStatement) {
      // The function that returns it; a declaration or a method is no part of an expression, and is climbed to the module.
      while (parent !== undefined && parent.kind !== SyntaxKind.ArrowFunction && parent.kind !== SyntaxKind.FunctionExpression) parent = parentOf(parent)
      if (parent === undefined) return site
    }
    if ((parent.kind === SyntaxKind.SatisfiesExpression && !satisfiesItsPlace(ctx, parent)) || isConstAssertion(ctx, parent)) return undefined
    if (!isPartOfValue(parent)) return site
  }
  return site
}

/** Does the `satisfies` expression `node` name the type of the place it lands at (`box({ v: { n: 1 } } satisfies Box)`)? The
 * contextual types below it are then those of the place. */
function satisfiesItsPlace(ctx: LowerContext, node: Node): boolean {
  const demanded = checkerContextualType(ctx, node)
  const named = checkerContextualType(ctx, childOf(node, 0))
  return demanded !== undefined && named !== undefined && ctx.adapter.typeId(demanded) === ctx.adapter.typeId(named)
}

/** `x as const`, `<const>x`: `x` does not land at the type the assertion names (for `x as T`, `x` lands at `T`). */
function isConstAssertion(ctx: LowerContext, node: Node): boolean {
  if (node.kind !== SyntaxKind.AsExpression && node.kind !== SyntaxKind.TypeAssertionExpression) return false
  const view = node as unknown as { readonly expression: Node; readonly type: Node }
  const demanded = checkerContextualType(ctx, view.expression)
  const asserted = certain(() => ctx.adapter.typeAt(view.type))
  return demanded === undefined || asserted === undefined || ctx.adapter.typeId(demanded) !== ctx.adapter.typeId(asserted)
}

/** The node takes the type of what it holds, so a contextual type passes through it: a member of a literal, a branch, an
 * operand, what a function without a result annotation returns. */
function isPartOfValue(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.SatisfiesExpression:
    case OBJECT_LITERAL_EXPRESSION:
    case PROPERTY_ASSIGNMENT:
    case SHORTHAND_PROPERTY_ASSIGNMENT:
    case SPREAD_ASSIGNMENT:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.SpreadElement:
    case SyntaxKind.ConditionalExpression:
    case SyntaxKind.BinaryExpression:
      return true
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.FunctionExpression:
      return (node as unknown as { readonly type?: Node }).type === undefined
    default:
      return false
  }
}

function plainObject(ctx: LowerContext, node: Node, fields: readonly ExprField[]): Lowered {
  const sources: readonly ObjectSource[] = [{ k: "props", fields }]
  const { typed, demanded } = literalRecordType(ctx, node, sources)
  const type = demanded ?? ("type" in typed ? typed.type : undefined)
  const decl = type?.k === "ref" ? type.decl : undefined
  if (decl === undefined) {
    // A literal whose record type stores an `unknown` value (T-P0-45) is refused with that type's own reason.
    if ("refusal" in typed && typed.refusal.code === "TSL-E101") return refuseType(ctx, typed)
    return refuseExpr(ctx, "TSL-E214", node, "object literal without a mapped record type")
  }
  // Every key is a field of the record: the record constructor is written
  // per declared field, so a key it does not declare would vanish (and an
  // optional field it names would read absent) — T-P2-50. The one exception
  // is the tag of a union the record is a variant of: the variant record
  // leaves it out, the union's constructor carries it.
  // Both lookups are indexed (T-CHK-45): the record's slot names once per literal, and the tag fields from the mapper's
  // index of unions by variant record, not a scan of the slots per key and of every declaration per literal.
  const record = declarations(ctx.types).get(decl)
  const stray = record?.k === "record" ? strayKey(fields, record.fields, variantTagFields(ctx.types, decl)) : undefined
  if (stray !== undefined) {
    return refuseExpr(ctx, "TSL-E214", node, `object literal key ${JSON.stringify(stray.name)} is not a field of the record ${record!.name}`)
  }
  const object: TsirExpr = { k: "object", decl, fields, type: { k: "ref", decl }, span: ctxSpan(ctx, node) }
  return landsIf(demanded !== undefined, object)
}

/** The first key of the literal that is neither a slot of its record nor the tag of a union the record is a variant of. */
function strayKey(fields: readonly ExprField[], slots: readonly { readonly name: string }[], tagFields: ReadonlySet<string>): ExprField | undefined {
  const slotNames = new Set(slots.map((slot) => slot.name))
  return fields.find((f) => !tagFields.has(f.name) && !slotNames.has(f.name))
}

/** A spread source of a `spreadMerge` must be a record whose optional keys are
 * exactly "absent or a value": an optional key declared `k?: T | undefined`
 * can hold an explicit `undefined`, which overrides an earlier source in
 * JavaScript, and the `Option` carrier cannot tell it from an absent key. */
function checkMergeSource(ctx: LowerContext, node: Node, value: TsirExpr): Diagnostic | undefined {
  const decl = value.type.k === "ref" ? declarations(ctx.types).get(value.type.decl) : undefined
  if (decl === undefined || decl.k !== "record") {
    return refuseExpr(ctx, "TSL-E216", node, "object spread of a value that is not a record")
  }
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) return refuseExpr(ctx, "TSL-E216", node, "object spread of a value without a checker type")
  for (const property of certain(() => ctx.adapter.properties(type))) {
    if (!ctx.adapter.symbolFacts(property).has("optional")) continue
    if (!optionalKeyIsAbsentOrValue(ctx, property)) {
      return refuseExpr(
        ctx,
        "TSL-E216",
        node,
        `object spread of a source whose optional key \`${ctx.adapter.symbolName(property)}\` may hold an explicit undefined (indistinguishable from an absent key)`,
      )
    }
    // ADR-EL-006 clause (e) (T-P6-27): with `exactOptionalPropertyTypes` off, `k?: T` itself admits an explicit
    // `undefined`, which overrides an earlier source in JavaScript; the declared type is not evidence that it cannot.
    if (!flagEvidence(ctx).optionalPresence) {
      return refuseExpr(
        ctx,
        "TSL-E246",
        node,
        `object spread of a source whose optional key \`${ctx.adapter.symbolName(property)}\` may hold an explicit undefined with \`exactOptionalPropertyTypes\` off (indistinguishable from an absent key in the model)`,
      )
    }
  }
  return undefined
}

/** True when every declaration of the optional property provably declares a
 * type without `undefined`. Anything unprovable (no declaration, a
 * declaration that is not a typed property signature) counts as "may". */
function optionalKeyIsAbsentOrValue(ctx: LowerContext, property: SymbolRef): boolean {
  const paths = ctx.adapter.declarationPaths(property)
  const declarations = certain(() => ctx.adapter.declarationsOf(property))
  // A declaration that does not resolve is unprovable.
  if (paths.length === 0 || declarations.length !== paths.length) return false
  for (const declaration of declarations) {
    if (declaration.kind !== SyntaxKind.PropertySignature) return false
    const typeNode = (declaration as unknown as { readonly type?: Node }).type
    if (typeNode === undefined || typeNodeMayBeUndefined(ctx, typeNode)) return false
  }
  return true
}

function typeNodeMayBeUndefined(ctx: LowerContext, node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.UndefinedKeyword:
    case SyntaxKind.VoidKeyword:
    case SyntaxKind.AnyKeyword:
    case SyntaxKind.UnknownKeyword:
      return true
    case SyntaxKind.ParenthesizedType:
      return typeNodeMayBeUndefined(ctx, (node as unknown as { readonly type: Node }).type)
    case SyntaxKind.UnionType:
      return (node as unknown as { readonly types: readonly Node[] }).types.some((member) => typeNodeMayBeUndefined(ctx, member))
    case SyntaxKind.StringKeyword:
    case SyntaxKind.NumberKeyword:
    case SyntaxKind.BooleanKeyword:
    case SyntaxKind.BigIntKeyword:
    case SyntaxKind.NullKeyword:
    case SyntaxKind.LiteralType:
    case SyntaxKind.ArrayType:
    case SyntaxKind.TupleType:
    case SyntaxKind.TypeLiteral:
    case SyntaxKind.FunctionType:
      return false
    default: {
      // A reference (an alias may hide `undefined`): ask the type.
      const type = certain(() => ctx.adapter.typeAt(node))
      if (type === undefined) return true
      if (typeMayBeUndefined(ctx, type)) return true
      if (!ctx.adapter.typeFacts(type).has("union")) return false
      return certain(() => ctx.adapter.unionParts(type)).some((member) => typeMayBeUndefined(ctx, member))
    }
  }
}

/** `undefined`, `void`, `any` (an error type included) or `unknown`: a type that can hold `undefined`. */
function typeMayBeUndefined(ctx: LowerContext, type: CheckerType): boolean {
  const facts = ctx.adapter.typeFacts(type)
  return facts.has("undefined") || facts.has("void") || facts.has("any") || facts.has("error") || facts.has("unknown")
}

/** Whether the spread of a value of `type` can carry a key named in `names`.
 * Only a spread of a known record type with none of them is provably safe. */
function spreadMayOverride(ctx: LowerContext, type: TsirType, names: readonly string[]): boolean {
  if (type.k !== "ref") return true
  const record = declarations(ctx.types).get(type.decl)
  if (record === undefined || record.k !== "record") return true
  const keys = new Set(record.fields.map((f) => f.name))
  return names.some((n) => keys.has(n))
}

/** The checker's contextual type of an expression, unmapped. */
function checkerContextualType(ctx: LowerContext, node: Node): CheckerType | undefined {
  return certain(() => ctx.adapter.contextualType(node))
}

/** The mapped contextual type of an expression (declared return type,
 * parameter type, annotation), when it maps without a diagnostic. */
function contextualType(ctx: LowerContext, node: Node): TsirType | undefined {
  const contextual = checkerContextualType(ctx, node)
  if (contextual === undefined) return undefined
  const mapped = mapType(ctx.types, contextual, node, 0)
  if (!isTypeDiagnostic(mapped)) return mapped
  // Inside an async function a returned value is contextually `T | PromiseLike<T>`: the type it demands is `T` (the
  // async adapter, T-P5-05).
  const awaited = awaitedContextualType(ctx, contextual)
  if (awaited === undefined) return undefined
  const value = mapType(ctx.types, awaited, node, 0)
  return isTypeDiagnostic(value) ? undefined : value
}

/** The type at which an expression that builds its value from others (a conditional, a list) is lowered:
 * the checker's, unless that is, or holds, records with no tag (T-P6-160), which here only the checker's inference wrote. The
 * value then has the type its context demands, when there is one: `c ? a : b` returned as `{ x?: number; y?: number }` is each
 * arm at that record, where the open record of the two arms would not say which of the fields the value's type declares; and
 * `[c ? a : b, 1]` is the tuple its context names. `demanded` is the part of the context's type that the expression builds. */
function builtTypeAt(ctx: LowerContext, node: Node, demanded: (context: TsirType | undefined) => TsirType | undefined): TypeAt {
  const typed = typeAt(ctx, node)
  if (!("type" in typed) || !holdsOpenRecord(typed.type, declarations(ctx.types))) return typed
  const type = demanded(contextualType(ctx, node))
  return type === undefined ? typed : { type }
}

/** The key JavaScript gives an object-literal property name (T-P2-50): a
 * static name's key (`staticPropertyKey`: an identifier, a string literal's
 * exact value, a canonical numeric literal), and a COMPUTED name's key is its
 * expression's VALUE (`literalKeyOf`), never its text — `{ [p]: 1 }` with
 * `const p = "q"` has the key `q`. Anything else is refused, located. */
function objectKey(ctx: LowerContext, nameNode: Node): string | Diagnostic {
  if (nameNode.kind === SyntaxKind.ComputedPropertyName) {
    return literalKeyOf(ctx, (nameNode as unknown as { readonly expression: Node }).expression, "computed property name")
  }
  const key = staticPropertyKey(ctx.sf, nameNode)
  if (key !== undefined) return key
  return refuseExpr(
    ctx,
    "TSL-E214",
    nameNode,
    nameNode.kind === SyntaxKind.NumericLiteral
      ? "numeric property name whose JavaScript key (the value's Number::toString) is not the checker's name for it"
      : `property name of SyntaxKind ${nameNode.kind}`,
  )
}

/** The property key a key EXPRESSION (a computed name `[e]`, an element
 * access `o[e]`) denotes: the VALUE the expression evaluates to, never its
 * text — computed from the source (`constantKeyValue`: literals, and the
 * constants the expression reads, followed to their initializers) and then
 * checked against the checker's type, which must be that one string or number
 * literal (`exactStringLiteralOf` for a string, T-P2-48; `Number::toString`
 * for a number, as ToPropertyKey does). The type alone is not the value: an
 * assertion, an `any` or an ambient declaration upstream (`const k = s as
 * "q"`, `const k: "q" = JSON.parse(…)`, `declare const k: "q"`) makes it
 * claim a key the program never computes, and a key read from the type alone
 * would not depend on the declaration it names (a refused `k` would not
 * refuse its reader, TSL-E217). A key the constants do not fix (a parameter,
 * a `let`, a call, a getter, a union), or whose value the type disagrees
 * with, is refused, located at the key expression. */
function literalKeyOf(ctx: LowerContext, expression: Node, what: string, alsoAdmitted = ""): string | Diagnostic {
  const computed = constantKeyValue(ctx, expression, 0)
  if (typeof computed === "object") {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value is not fixed by the program's constants: ${computed.why} — a key must be a literal, a \`const\` with such an initializer, an enum member, a member of a \`const\` object literal, or a template of these${alsoAdmitted}`)
  }
  const type = certain(() => ctx.adapter.typeAt(expression))
  // The checker's own literal (a string with a lone surrogate arrives lossy as U+FFFD: checked below).
  const literal = type === undefined ? undefined : (certain(() => ctx.adapter.stringLiteralText(type)) ?? certain(() => ctx.adapter.literalValue(type)))
  if (typeof computed === "number") {
    if (literal !== computed) {
      return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${String(computed)} is not its checker type's one literal (an assertion or a widening between them)`)
    }
    return String(computed)
  }
  if (typeof literal !== "string") {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${JSON.stringify(computed)} is not its checker type's one string literal (an assertion or a widening between them)`)
  }
  const exact = exactStringLiteralOf(ctx.types, type!)
  if (exact === undefined) {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose string type holds U+FFFD, which the checker also reports for a lone surrogate, and no source literal spells it, so its exact code units are unknown`)
  }
  if (exact !== computed) {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value ${JSON.stringify(computed)} is not its checker type's literal ${JSON.stringify(exact)} (an assertion claims a value the program does not compute)`)
  }
  return computed
}

/** Why a key expression's value is not a program constant. */
interface NotConstant {
  readonly why: string
}

const KEY_DEPTH = 64

/** The value a key expression evaluates to when the program fixes it without
 * running code: a string literal (its exact source value), a numeric literal
 * (optionally signed), a template of such values, an identifier naming a
 * non-ambient `const` with an initializer (followed, across modules), an enum
 * member of a non-ambient enum, or a member read of a non-ambient `const`
 * object literal's plain property; under parentheses, `satisfies`, `as`, `<T>`
 * and `!`, which never change a value at run time. Anything else — a
 * parameter, a `let`, a call, an accessor, a spread, an optional chain — is
 * not a constant. */
function constantKeyValue(ctx: LowerContext, expression: Node, depth: number): string | number | NotConstant {
  if (depth > KEY_DEPTH) return { why: "the constants it reads nest too deeply" }
  const node = stripValueWrappers(expression)
  switch (node.kind) {
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral: {
      const sf = sourceFileOf(ctx, node)
      return sf === undefined ? { why: "a literal whose source file is unknown" } : exactLiteralText(sf, node)
    }
    case SyntaxKind.NumericLiteral: {
      const text = (node as unknown as { readonly text?: unknown }).text
      return typeof text === "string" ? Number(text) : { why: "a numeric literal without text" }
    }
    case SyntaxKind.PrefixUnaryExpression: {
      const view = node as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
      const operand = stripValueWrappers(view.operand)
      if (operand.kind !== SyntaxKind.NumericLiteral || (view.operator !== SyntaxKind.MinusToken && view.operator !== SyntaxKind.PlusToken)) {
        return { why: "a unary operation other than a sign on a numeric literal" }
      }
      const value = constantKeyValue(ctx, operand, depth + 1)
      if (typeof value !== "number") return typeof value === "object" ? value : { why: "a signed non-number" }
      return view.operator === SyntaxKind.MinusToken ? -value : value
    }
    case SyntaxKind.TemplateExpression: {
      const view = node as unknown as { readonly head: Node; readonly templateSpans: readonly { readonly expression: Node; readonly literal: Node }[] }
      const sf = sourceFileOf(ctx, node)
      if (sf === undefined) return { why: "a template whose source file is unknown" }
      let out = exactLiteralText(sf, view.head)
      for (const span of view.templateSpans) {
        const value = constantKeyValue(ctx, span.expression, depth + 1)
        if (typeof value === "object") return value
        out += String(value) + exactLiteralText(sf, span.literal)
      }
      return out
    }
    case SyntaxKind.Identifier:
      return valueOfSymbol(ctx, node, certain(() => ctx.adapter.symbolAt(node)), depth)
    case SyntaxKind.PropertyAccessExpression: {
      const view = node as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
      if (view.questionDotToken !== undefined) return { why: "an optional chain" }
      // A namespace import's member (`KM.K`) or an enum member (`E.A`) is a
      // declaration of its own; any other member is a property of an object.
      const symbol = certain(() => ctx.adapter.symbolAt(view.name))
      const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
      if (declaration !== undefined && (declaration.kind === SyntaxKind.EnumMember || declaration.kind === SyntaxKind.VariableDeclaration)) {
        return valueOfSymbol(ctx, node, symbol, depth)
      }
      const init = objectMemberInitializer(ctx, node, depth)
      return "why" in init ? init : constantKeyValue(ctx, init.node, depth + 1)
    }
    default:
      return { why: `an expression of SyntaxKind ${node.kind}, which may run code or read a value the program does not fix` }
  }
}

/** A value expression without the wrappers that never change its run-time
 * value: parentheses, `satisfies`, `as`, `<T>` and `!` (the checker's claim
 * is compared separately). */
function stripValueWrappers(node: Node): Node {
  for (;;) {
    switch (node.kind) {
      case SyntaxKind.ParenthesizedExpression:
      case SyntaxKind.SatisfiesExpression:
      case SyntaxKind.AsExpression:
      case SyntaxKind.TypeAssertionExpression:
      case SyntaxKind.NonNullExpression:
        node = (node as unknown as { readonly expression: Node }).expression
        continue
      default:
        return node
    }
  }
}

/** The source file a node is in (a key's constant may be in another module). */
function sourceFileOf(ctx: LowerContext, node: Node): SourceFile | undefined {
  return certain(() => ctx.adapter.sourceFileOf(node))
}

/** The declaration a value symbol names (through import aliases), when it is
 * in the program: `undefined` for an ambient one (a `.d.ts` file, or under a
 * `declare` modifier) — the host provides its value, the program does not. */
function valueDeclarationOf(ctx: LowerContext, initial: SymbolRef): Node | undefined {
  const symbol = certain(() => ctx.adapter.canonicalSymbol(initial))
  const declaration = certain(() => ctx.adapter.primaryDeclaration(symbol))
  if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(".d.ts") === true) return undefined
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) {
    const modifiers = (at as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
    if (modifiers.some((m) => m.kind === SyntaxKind.DeclareKeyword)) return undefined
  }
  return declaration
}

/** The value of the constant a reference (`ref`: an identifier or a member
 * read) names: a `const` declaration's initializer, or an enum member's
 * value. */
function valueOfSymbol(ctx: LowerContext, ref: Node, symbol: SymbolRef | undefined, depth: number): string | number | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind === SyntaxKind.EnumMember) {
    const init = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (init !== undefined) return constantKeyValue(ctx, init, depth + 1)
    // An auto-numbered member: the checker's value is the one JavaScript's
    // enum object holds (the emitted enum assigns it).
    const type = certain(() => ctx.adapter.typeAt(ref))
    const value = type === undefined ? undefined : certain(() => ctx.adapter.literalValue(type))
    return typeof value === "number" ? value : { why: "an enum member without a constant value" }
  }
  const init = constInitializerOf(ctx, symbol)
  return "why" in init ? init : constantKeyValue(ctx, init.node, depth + 1)
}

/** The object literal a value expression denotes, when the program fixes it:
 * an object literal, a `const` whose initializer is one, or a plain property
 * of such an object holding one. */
function constantObjectLiteral(ctx: LowerContext, expression: Node, depth: number): { readonly node: Node } | NotConstant {
  if (depth > KEY_DEPTH) return { why: "the constants it reads nest too deeply" }
  const node = stripValueWrappers(expression)
  if (node.kind === OBJECT_LITERAL_EXPRESSION) return { node }
  if (node.kind === SyntaxKind.Identifier) {
    const init = constInitializerOf(ctx, certain(() => ctx.adapter.symbolAt(node)))
    return "why" in init ? init : constantObjectLiteral(ctx, init.node, depth + 1)
  }
  if (node.kind === SyntaxKind.PropertyAccessExpression) {
    // A namespace import's member (`KM.OBJ`) is a `const` of its own.
    const symbol = certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))
    const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
    const init = declaration?.kind === SyntaxKind.VariableDeclaration ? constInitializerOf(ctx, symbol) : objectMemberInitializer(ctx, node, depth)
    return "why" in init ? init : constantObjectLiteral(ctx, init.node, depth + 1)
  }
  return { why: "a member of a value that is not a `const` object literal" }
}

/** The initializer of the property a member read `o.m` reads, when `o` is a
 * constant object literal (`constantObjectLiteral`) holding exactly one plain
 * `m: e` (or shorthand `m`) and nothing that could supply or shadow `m`
 * otherwise (a spread, a computed name, a method or an accessor). */
function objectMemberInitializer(ctx: LowerContext, access: Node, depth: number): { readonly node: Node } | NotConstant {
  const view = access as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
  if (view.questionDotToken !== undefined) return { why: "an optional chain" }
  if (view.name.kind !== SyntaxKind.Identifier) return { why: "a private member" }
  const member = (view.name as unknown as { readonly text: string }).text
  const object = constantObjectLiteral(ctx, view.expression, depth + 1)
  if ("why" in object) return object
  const sf = sourceFileOf(ctx, object.node)
  if (sf === undefined) return { why: "an object literal whose source file is unknown" }
  const found: Node[] = []
  let why: string | undefined
  for (const property of (object.node as unknown as { readonly properties: readonly Node[] }).properties) {
    if (property.kind !== PROPERTY_ASSIGNMENT && property.kind !== SHORTHAND_PROPERTY_ASSIGNMENT) {
      why = "a member of an object literal with a spread, a method or an accessor"
      continue
    }
    const kids: Node[] = []
    property.forEachChild((child: Node) => {
      kids.push(child)
    })
    const key = kids[0] === undefined ? undefined : staticPropertyKey(sf, kids[0])
    if (key === undefined) {
      why = "a member of an object literal with a computed or numeric name"
      continue
    }
    if (key !== member) continue
    if (property.kind === SHORTHAND_PROPERTY_ASSIGNMENT) {
      // `{ m }` reads the variable `m`: its initializer, when it is a `const`.
      const init = constInitializerOf(ctx, certain(() => ctx.adapter.shorthandValueSymbol(property)))
      if ("why" in init) return init
      found.push(init.node)
    } else if (kids.length >= 2) {
      found.push(kids[kids.length - 1]!)
    }
  }
  if (why !== undefined) return { why }
  if (found.length !== 1) return { why: `a member the object literal does not define exactly once (${found.length})` }
  return { node: found[0]! }
}

/** The initializer of the non-ambient `const` a value symbol names. */
function constInitializerOf(ctx: LowerContext, symbol: SymbolRef | undefined): { readonly node: Node } | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind !== SyntaxKind.VariableDeclaration) return { why: "a name that is not a `const` or an enum member (a parameter, a function, a class…)" }
  const view = declaration as unknown as { readonly name: Node; readonly initializer?: Node }
  if (declaration.parent === undefined || bindingKind(declaration.parent) !== "const") return { why: "a variable that is not a `const` (its value can change)" }
  if (view.name.kind !== SyntaxKind.Identifier || view.initializer === undefined) return { why: "a `const` without an initializer of its own" }
  return { node: view.initializer }
}

/** The refusal of a library call whose declared types JavaScript does not keep (T-P6-301), or `undefined`. */
const brokenClaim = (ctx: LowerContext, ref: BuiltinRef, node: Node, argNodes: readonly Node[], receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): Diagnostic | undefined =>
  refuseBrokenClaim(ctx, ref, { node, receiver, args, argNodes, type, types: typeResolverOf(ctx), absentOrValue: (property) => optionalKeyIsAbsentOrValue(ctx, property), definitionOf: (name) => definitionOf(ctx, name) })

/** What a name of the program always stands for: the initializer of the `const` it names, or the function declaration. */
function definitionOf(ctx: LowerContext, name: Node): Node | undefined {
  const symbol = placeSymbol(ctx, name)
  const declaration = symbol === undefined ? undefined : valueDeclarationOf(ctx, symbol)
  if (declaration?.kind === SyntaxKind.FunctionDeclaration) return declaration
  const initializer = constInitializerOf(ctx, symbol)
  return "node" in initializer ? initializer.node : undefined
}

function lowerArrayLiteral(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { elements: readonly Node[] }
  const items: ArrayItem[] = []
  for (const element of view.elements) {
    if (element.kind === SyntaxKind.SpreadElement) {
      const expression = (element as unknown as { expression: Node }).expression
      const lowered = lowerExpr(ctx, expression)
      if (isDiagnostic(lowered)) return lowered
      items.push({ k: "spread", value: lowered })
      continue
    }
    const lowered = lowerExpr(ctx, element)
    if (isDiagnostic(lowered)) return lowered
    items.push({ k: "item", value: lowered })
  }
  // T-P6-67: a spread's operand has no contextual element type of its own (`[...os]` with `os: { x; y; z }[]` at a
  // `Pt[]`): the literal, typed by its spreads, is judged as one value.
  const widerSpread = items.some((item) => item.k === "spread") ? widerRecordClassValue(ctx, node) : undefined
  if (widerSpread !== undefined) return widerSpread
  const landed = unknownListType(ctx, node) ?? landedListType(ctx, node, items)
  if (landed !== undefined) return landsIf(true, { k: "array", items, type: landed, span: ctxSpan(ctx, node) })
  const typed = builtTypeAt(ctx, node, literalListContext)
  // `[]` is typed `never[]`, which has no TSIR type: the element type is
  // the one the context demands (`const s: State = { xs: [] }`). Under an
  // optional or nullable context the literal is typed by what it IS, the
  // non-nullish list constituent, and its flow site converts it `some …`
  // (D-02 Decision 8c, T-FLOW-35).
  const contextual = "type" in typed ? undefined : (fromEntriesLiteralType(ctx, node) ?? emptyFromEntriesTupleType(ctx, view.elements, items) ?? literalListContext(contextualType(ctx, node)))
  const type = "type" in typed ? typed.type : contextual !== undefined && findEmbeddedDiagnostic(contextual) === undefined ? contextual : undefined
  if (type === undefined) return refuseType(ctx, typed as { readonly refusal: Diagnostic })
  return landsIf(contextual !== undefined, { k: "array", items, type, span: ctxSpan(ctx, node) })
}

/** The type of the empty literal `[]` that is the argument of `Object.fromEntries` (T-P6-46): the checker types it
 * `never[]`, and its contextual type is the lib's `Iterable<readonly [PropertyKey, T]>`, neither of them a TSIR type. The
 * call's own result fixes the element: a string-keyed plain object of value `V` (`Record<string, V>`, its `T` inferred
 * from the call's context) is built from `[string, V]` pairs, so the literal is the empty list of them. `undefined` for
 * every other literal, and for a call whose result is no such object (its `T` unfixed: `any` or `never`, refused at the
 * call by the mapper). The callee is the library's own `Object.fromEntries`, by resolved origin, never by spelling. */
function fromEntriesLiteralType(ctx: LowerContext, node: Node): TsirType | undefined {
  if ((node as unknown as { elements: readonly Node[] }).elements.length !== 0) return undefined
  let at: Node = node
  while (at.parent !== undefined && at.parent.kind === SyntaxKind.ParenthesizedExpression) at = at.parent
  const call = at.parent
  if (call === undefined || call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (view.arguments.length !== 1 || view.arguments[0] !== at) return undefined
  const origin = resolveOrigin(ctx.adapter, ctx.program, view.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined || ref.owner !== "Object" || ref.member !== "fromEntries" || ref.placement !== "static") return undefined
  const typed = emptyFromEntriesUnknownType(ctx, call) ?? typeAt(ctx, call)
  if (!("type" in typed)) return undefined
  const result = typeResolverOf(ctx).resolve(typed.type)
  if (result.k !== "map" || result.plain !== true) return undefined
  return { k: "array", elem: { k: "tuple", elems: [{ k: "str" }, result.value], readonly: false }, readonly: false }
}

/** The plain object of `unknown` values (`Record<string, unknown>`) of `Object.fromEntries([])` whose context takes an
 * `unknown` value (T-P6-74): `(): unknown => Object.fromEntries([])`, `[key, Object.fromEntries([])]` in a
 * `readonly [string, unknown]` slot. The checker infers the call's `T` as `never` (`{ [k: string]: never }`, no TSIR type),
 * yet the call builds the empty plain object whatever `T` is (ECMA-262 §20.1.2.7 over no entry: OrdinaryObjectCreate of
 * %Object.prototype%, no own key), so it is typed as the empty plain object of the carrier, which the one conversion point
 * (`convert.ts#plan`) widens to `TsLean.Unknown.obj []` exactly as it widens any `Record<string, unknown>` in an `unknown`
 * slot. `undefined` for every other call: another callee (by resolved origin, never by spelling), an argument that is not
 * the empty literal, a call the checker types (its own `T`), and a call with no context or another one (T-P6-46's
 * `noContext` row stays TSL-E116). */
function emptyFromEntriesUnknownType(ctx: LowerContext, call: Node): TypeAt | undefined {
  if (call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (view.arguments.length !== 1) return undefined
  let arg: Node = view.arguments[0]!
  while (arg.kind === SyntaxKind.ParenthesizedExpression) arg = childOf(arg, 0)
  if (arg.kind !== SyntaxKind.ArrayLiteralExpression || (arg as unknown as { elements: readonly Node[] }).elements.length !== 0) return undefined
  const origin = resolveOrigin(ctx.adapter, ctx.program, view.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined || ref.owner !== "Object" || ref.member !== "fromEntries" || ref.placement !== "static") return undefined
  if ("type" in typeAt(ctx, call)) return undefined
  let site: Node = call
  while (site.parent !== undefined && site.parent.kind === SyntaxKind.ParenthesizedExpression) site = site.parent
  const contextual = contextualType(ctx, site)
  if (contextual === undefined || !isUnknownType(contextual)) return undefined
  return { type: { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true } }
}

/** The type of a tuple literal holding `Object.fromEntries([])` in an `unknown` slot (T-P6-74:
 * `starOne ? [key, Object.fromEntries([])] : undefined` at a `readonly [string, unknown] | undefined` result): under that
 * context the checker infers the call's `T` as `any`, so the literal's own type holds `any` (TSL-E100) although no value
 * of it does. The literal is typed by what it IS, the tuple of its lowered items' types ({@link
 * emptyFromEntriesUnknownType} types the call as the empty plain object of the carrier), and its flow site converts it to
 * the slot's type at the one conversion point, as for a checker-typed `[key, record]`. `undefined` for every other literal:
 * a spread, or no item that is such a call (a literal whose `any` comes from elsewhere keeps its TSL-E100). */
function emptyFromEntriesTupleType(ctx: LowerContext, elements: readonly Node[], items: readonly ArrayItem[]): TsirType | undefined {
  if (items.some((item) => item.k !== "item")) return undefined
  const isEmptyFromEntries = (element: Node): boolean => {
    let at = element
    while (at.kind === SyntaxKind.ParenthesizedExpression) at = childOf(at, 0)
    return emptyFromEntriesUnknownType(ctx, at) !== undefined
  }
  if (!elements.some(isEmptyFromEntries)) return undefined
  return { k: "tuple", elems: items.map((item) => item.value.type), readonly: false }
}

/** The type an array literal without a checker type takes from its mapped
 * contextual type (T-FLOW-35, C01.29). The nullish constituents are stripped
 * (`option` unwrapped, through nested options), so `[]` into `number[] |
 * undefined` is a `List JsNum` value and the one conversion point
 * (`convert.ts#plan`, at the declaration/return/argument/field flow site)
 * wraps it `some`, exactly as it wraps the checker-typed `[n]`. When the
 * stripped type is not a list, the literal gets no type (the caller keeps the
 * located TSL-E116 refusal): a constituent is never picked silently. At an
 * `unknown` context the literal is the list of `unknown` values it builds
 * (T-P6-112: `[undefined, null]` and `[]` have no TSIR type of their own):
 * each element converts at its own flow site, where `null` and `undefined` are
 * still told apart, and the list at the literal's. Any other non-optional
 * context is returned unchanged. */
function literalListContext(contextual: TsirType | undefined): TsirType | undefined {
  if (contextual !== undefined && isUnknownType(contextual)) return { k: "array", elem: contextual, readonly: false }
  if (contextual === undefined || contextual.k !== "option") return contextual
  let inner: TsirType = contextual
  while (inner.k === "option") inner = inner.some
  return inner.k === "array" ? inner : undefined
}

function lowerTemplate(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    head: Node
    templateSpans: readonly {
      expression: Node
      literal: Node
    }[]
  }
  const parts: TsirExpr[] = []
  const head = exactLiteralText(ctx.sf, view.head)
  if (head !== "") {
    parts.push({ k: "lit", value: head, type: { k: "str" }, span: ctxSpan(ctx, node) })
  }
  for (const templateSpan of view.templateSpans) {
    // Numeric interpolations convert with the JS String() rules (the JsNum
    // conversion, including its fail cases): the raw expression feeds
    // strConcat and the translator applies the JsNum conversion.
    const lowered = lowerExpr(ctx, templateSpan.expression)
    if (isDiagnostic(lowered)) return lowered
    const refusal = refuseImplicitToString(ctx, lowered, templateSpan.expression)
    if (refusal !== undefined) return refusal
    parts.push(lowered)
    const text = exactLiteralText(ctx.sf, templateSpan.literal)
    if (text !== "") {
      parts.push({ k: "lit", value: text, type: { k: "str" }, span: ctxSpan(ctx, node) })
    }
  }
  const type = deferredType(typeAt(ctx, node))
  return { k: "strConcat", parts, type, span: ctxSpan(ctx, node) }
}

/** Lambdas lower with an expression body or a block body. A block body lowers
 * through the statement lowering (`lowerFunctionBody`) inside the lambda's own
 * scope: a `return` in it returns from the lambda (the TSIR `lambda` node
 * carries `body: TsirStmt[] | TsirExpr`, and the translator emits a statement
 * body as `fun … => do …` with its own early-return structure), and a local it
 * declares is local to it. Captures are the lambda's free identifiers that
 * resolve to enclosing locals.
 *
 * Two writes the emitted `fun … => do …` cannot carry are refused, never
 * lowered to a snapshot (R-Capture, spec 007 §9): an assignment to a CAPTURED
 * local (TSL-E302: JS mutates the shared binding, the model would mutate a
 * copy inside the callback and the enclosing function would still read the old
 * value) and an assignment to the lambda's own PARAMETER (an immutable binder
 * in Lean). Writes through a field or an element of a local object are a
 * different matter (ownership, T-P3-08) and are not touched here. */
function lowerLambda(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    parameters: readonly { name: Node; type?: Node; initializer?: Node; dotDotDotToken?: unknown }[]
    body: Node
    asteriskToken?: unknown
  }
  // Generators lower only as arguments of registered block owners (gen.ts).
  if (view.asteriskToken !== undefined) {
    return refuseExpr(ctx, "TSL-E251", node, "generator function outside a registered block owner")
  }
  const blockBody = view.body.kind === SyntaxKind.Block
  const params: { id: LocalId; name: string; type: TsirType; rest?: true }[] = []
  // The head bindings, in parameter order: T-P6-31's default (a `T | undefined` parameter and `x := x' ?? e`,
  // `default-params.ts`) and T-P6-45's pattern names (a parameter `l:pat'` and the reads of `const <pattern> = pat'`).
  const head: Extract<TsirStmt, { k: "let" }>[] = []
  // The head bindings that stand for the source's parameters: a default's name (any write into or through it is a write
  // into the lambda's parameter) and a pattern's names, not its temps (`foreignWrite`).
  const boundAsParameter = new Set<LocalId>()
  const patternNames = new Set<LocalId>()
  let nextPosition = 0
  // The lambda's own scope: its parameters and locals end with it.
  const body = withLocalScope(ctx, (): TsirExpr | readonly TsirStmt[] | Diagnostic => {
    for (const parameter of view.parameters) {
      // T-P6-45: a binding pattern binds the names inside it: one parameter `l:pat'` of the parameter's type, and a head
      // that reads each name from it as `const <pattern> = pat'` does (T-P6-19). It is never `this`.
      if (parameter.name.kind !== SyntaxKind.Identifier) {
        const destructured = lowerPatternParameter(ctx, node, nextPosition++, parameter)
        if ("code" in destructured) return destructured
        params.push(destructured.param)
        for (const binding of destructured.head) {
          head.push(binding)
          if (!binding.name.endsWith("'")) patternNames.add(binding.id)
        }
        continue
      }
      const name = (parameter.name as unknown as { readonly text: string }).text
      // A `this` parameter (`function (this: void, x) {..}`; `this` is a reserved word, so a parameter of that name is
      // always this one, and the checker allows it only first) is a type annotation, not an argument: JS never passes
      // it, and the checker's signature (so the lambda's `fn` type) omits it. Dropped, the params agree with that type
      // (T-P0-66: kept, `fun (this : Unit) (x : JsNum)` did not elaborate). A body that reads `this` is still refused
      // at the read (TSL-E211): the front end has no `this` model.
      if (name === "this") continue
      // The parameter's index in the checker's signature, which omits `this`.
      const position = nextPosition++
      if (parameter.initializer !== undefined) {
        const defaulted = lowerDefaultParameter(ctx, node, position, { name: parameter.name, initializer: parameter.initializer }, name)
        if ("code" in defaulted) return defaulted
        params.push(defaulted.param)
        head.push(defaulted.binding)
        boundAsParameter.add(defaulted.binding.id)
        continue
      }
      const id = bindLocal(ctx, parameter.name, name)
      const declared = certain(() => ctx.adapter.typeAt(parameter.name))
      if (declared === undefined) return refuseExpr(ctx, "TSL-E214", parameter.name, "parameter has no checker type")
      const mapped = mapType(ctx.types, declared, parameter.name, 0)
      // An element of a list of `unknown` values the checker types `any` (T-P0-45): the carrier.
      const carried = "code" in mapped && mapped.code === "TSL-E100" ? unknownCallbackParam(ctx, node, parameter) : undefined
      if (carried !== undefined) bindCarrierName(ctx, id, carried)
      const mappedParam = carried ?? mapped
      // A refused parameter type refuses the lambda by its kind (T-BLT-24: never a diagnostic-shaped type in the IR).
      const paramType = deferredType("code" in mappedParam ? { refusal: mappedParam } : { type: mappedParam })
      // A rest lambda is a closure of ONE list parameter flagged `rest`, as a declaration is (`tsir/0.6`, T-CHK-25, mirrors
      // module.ts); a tuple rest is refused by kind.
      if (parameter.dotDotDotToken !== undefined) {
        if ("code" in mappedParam) return mappedParam
        const list = restListOf(ctx.types, paramType)
        if (list.k === "tuple") return refuseTupleRestParameter(ctx, parameter.name, name)
        if (list.k === "other") return refuseOtherRestParameter(ctx, parameter.name, name)
        params.push({ id, name, type: list.type, rest: true })
        continue
      }
      params.push({ id, name, type: paramType })
    }
    return blockBody ? lowerFunctionBody(ctx, view.body) : lowerExpr(ctx, view.body)
  })

  if ("code" in body) return body

  // Captures and the late-write check read the ENCLOSING scope (the lambda's
  // own bindings are gone again).
  // A parameter default is read by the lowered body (its head binding `let k := k' ?? e`, T-P6-31), so its
  // enclosing locals are captures too: the initializers first, in parameter order, then the body (source order).
  const captures = collectCaptures(view.parameters.flatMap((parameter) => (parameter.initializer === undefined ? [] : [parameter.initializer])), view.body, ctx)
  const outerNames = new Set([...ctx.locals.values()].map(localSourceName))
  // The read half of R-Capture (T-P0-34): the enclosing function must not
  // assign a captured local while this closure can still be called.
  const late = lateCapturedWrite(
    node as never,
    (identifier) => bindingOf(ctx, identifier as Node),
    consumedInPlace(ctx, node),
    // A cheap pre-filter only; the check itself is by symbol.
    (name) => outerNames.has(name),
  )
  if (late !== undefined) {
    const line = ctxSpan(ctx, late.write as Node).line
    return refuseExpr(
      ctx,
      "TSL-E302",
      node,
      late.reason === "inside"
        ? `the lambda assigns the captured local "${late.name}" (line ${line}): JS mutates the shared binding, the model would mutate a copy inside the callback`
        : `the lambda reads the captured local "${late.name}", which the enclosing function assigns again at line ${line}${late.reason === "loop" ? " in a loop that also creates the lambda" : " after the lambda is created"}: JS reads the binding when the lambda runs, the model reads the value it had when the lambda was created. Bind the value to a new const before creating the lambda, or pass it as an argument`,
    )
  }
  if (blockBody) {
    // Block bodies, unlike expression bodies, can write. Refuse what the emitted
    // `fun … => do …` would mishandle instead of lowering it to a snapshot.
    // By binding first: an assignment (`n = …`, `n += …`, `n ??= …`, `n++`, a
    // destructuring or a `for…of` head) whose target's checker symbol is a
    // local of the enclosing scope (T-P0-56/T-P0-58: by name, a lambda-local
    // `let t` shadowing a captured `t` was refused when the lambda assigned it).
    const write = assignedIdentifiers(view.body as never).find((target) => {
      const ref = bindingOf(ctx, target as unknown as Node)
      return ref !== undefined && ctx.locals.has(ref.id)
    })
    if (write !== undefined) {
      return refuseExpr(ctx, "TSL-E302", view.body, `the lambda assigns the captured local "${write.text ?? ""}": JS mutates the shared binding, the model would mutate a copy inside the callback`)
    }
    // Then by place, over the lowered body: a write rooted at a local the body
    // does not declare is a write through a capture (`o.n = …`, `a[i] = …`), and
    // one rooted at the lambda's own parameter is a write through a borrowed
    // argument. Neither is an effect the function summary could carry.
    // A defaulted parameter's binding is the parameter (it may be the caller's value): its writes are refused alike.
    const foreign = foreignWrite(body as readonly TsirStmt[], new Set([...params.map((p) => p.id), ...boundAsParameter]), patternNames)
    if (foreign !== undefined) {
      const name = localSourceName(foreign.root)
      return foreign.viaParameter
        ? refuseExpr(ctx, "TSL-E230", view.body, `the lambda assigns its own parameter "${name}" or a field of it; bind a new local (\`const y = …\`) and return it`)
        : refuseExpr(ctx, "TSL-E302", view.body, `the lambda writes through the captured local "${name}": JS mutates the shared object, the model would mutate a copy inside the callback`)
    }
  }

  const typed = typeAt(ctx, node)
  // A callback over a list of `unknown` values (T-P0-45): the checker's type names `any` for the parameter the lowering
  // typed as the carrier; the lambda's type is its own parameters' and the checker's result.
  const own = "refusal" in typed && params.some((p) => isUnknownType(p.type)) ? (unknownLambdaType(ctx, node, params) ?? deferredType(typed)) : deferredType(typed)
  const landed = landedFunctionType(ctx, node, params, body as TsirExpr | readonly TsirStmt[])
  // The default bindings run first, in parameter order; an expression body becomes the block that returns it.
  const withDefaults: TsirExpr | readonly TsirStmt[] = head.length === 0
    ? (body as TsirExpr | TsirStmt[])
    : prependHeadBindings(head, blockBody ? (body as readonly TsirStmt[]) : [{ k: "return", value: body as TsirExpr }])
  // After its body, so a wider value it returns is refused where it is returned (T-P6-103).
  const wider = widerRecordClassValue(ctx, node)
  if (wider !== undefined) return wider
  return landsIf(landed !== undefined, { k: "lambda", params, body: withDefaults, captures, type: landed ?? own, span: ctxSpan(ctx, node) })
}

/** The `fn` type of a lambda whose parameters the lowering typed (an `unknown` callback parameter, T-P0-45): those
 * parameters, and the result of its single call signature as the mapper maps it; `undefined` when the result does not map. */
function unknownLambdaType(ctx: LowerContext, node: Node, params: readonly { readonly type: TsirType; readonly rest?: true }[]): TsirType | undefined {
  const own = certain(() => ctx.adapter.typeAt(node))
  const signatures = own === undefined ? [] : certain(() => ctx.adapter.callSignatures(own))
  if (signatures.length !== 1) return undefined
  const returned = certain(() => ctx.adapter.signatureShape(signatures[0]!).returnType)
  const result = returned === undefined ? undefined : mapType(ctx.types, returned, node, 0)
  if (result === undefined || "code" in result || findEmbeddedDiagnostic(result) !== undefined) return undefined
  return { k: "fn", params: params.map((p) => p.type), result, throws: null }
}

/** The checker binding an identifier names: the symbol id and the declaration
 * node (a shorthand property value resolves to the variable, not the property). */
function bindingOf(ctx: LowerContext, identifier: Node): BindingRef | undefined {
  const parent = identifier.parent
  const shorthand = parent !== undefined && parent.kind === SyntaxKind.ShorthandPropertyAssignment && (parent as unknown as { name: Node }).name === identifier
  // No symbol means "not a binding" (a late write or a capture is not tracked): a
  // contained panic must not read as that.
  const symbol = certain(() => (shorthand ? ctx.adapter.shorthandValueSymbol(parent) : ctx.adapter.symbolAt(identifier)))
  if (symbol === undefined) return undefined
  return { id: ctx.adapter.symbolId(symbol), declaration: certain(() => ctx.adapter.primaryDeclaration(symbol)) as never }
}

/** A closure that has finished running before the next statement starts: an
 * argument of a call of a JavaScript array method (every callback-taking one is
 * synchronous and does not retain it), or the callee of an immediate call. A
 * closure handed to any other function may be kept and called later. */
function consumedInPlace(ctx: LowerContext, node: Node): boolean {
  let child: Node = node
  let parent = node.parent
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    child = parent
    parent = parent.parent
  }
  if (parent === undefined || parent.kind !== SyntaxKind.CallExpression) return false
  const call = parent as unknown as { expression: Node; arguments: readonly Node[] }
  if (call.expression === child) return true
  if (!call.arguments.includes(child)) return false
  const origin = resolveOrigin(ctx.adapter, ctx.program, call.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  // Array and typed-array members: every callback-taking one runs its callback synchronously (as the old substring test on the origin name did).
  return ref !== undefined && ref.placement === "instance" && (ref.owner === "Array" || ref.family === "TypedArray")
}

/** The first `assign` statement under `body` (nested lambdas included) whose
 * place is rooted at a local that is not declared under `body` (a capture) or
 * at one of the lambda's own parameters. A name of a destructuring parameter
 * (`names`, T-P6-45) is a parameter for a write INTO it (`a = …`) and a local of
 * the lambda for a write THROUGH it (`o.f = …`): that one is left to the passes
 * that refuse it for any destructured name (`TSL-E313`/`TSL-E314`, T-P6-19). */
function foreignWrite(body: readonly TsirStmt[], own: ReadonlySet<LocalId>, names: ReadonlySet<LocalId> = new Set()): { readonly root: LocalId; readonly viaParameter: boolean } | undefined {
  const declared = new Set<string>()
  const writes: { readonly root: LocalId; readonly into: boolean }[] = []
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) return value.forEach(walk)
    const node = value as Record<string, unknown>
    if (node["k"] === "let") declared.add(String(node["id"]))
    if (node["k"] === "forOf") declared.add(String(node["binding"]))
    if (node["k"] === "try" && node["catchBinding"] !== null && node["catchBinding"] !== undefined) declared.add(String(node["catchBinding"]))
    if (node["k"] === "assign") {
      let place = node["target"] as { k: string; base?: unknown; local?: LocalId }
      const into = place.k === "local"
      while (place.k !== "local") place = place.base as typeof place
      writes.push({ root: place.local!, into })
    }
    for (const key of Object.keys(node)) walk(node[key])
  }
  walk(body)
  for (const { root, into } of writes) {
    if (own.has(root)) return { root, viaParameter: true }
    if (names.has(root)) {
      if (into) return { root, viaParameter: true }
      continue
    }
    if (!declared.has(String(root))) return { root, viaParameter: false }
  }
  return undefined
}

/** The enclosing locals a lambda reads or writes, in source order, each once: the identifiers in its parameter
 * initializers (each visited from the initializer itself, so a bare `(k = n) => …` is one; T-P6-31, the lowered head
 * binding `let k := k' ?? n` reads them) and then under its `body`, whose checker symbol (the value's, at a shorthand
 * property) is a binding of the scope the lambda is created in. By symbol, so
 * a property name, the lambda's own parameter or local of the same spelling,
 * or a name some earlier function bound, is never a capture (T-P0-54). The body is visited by its children only, as
 * before T-P6-31: a bare-identifier expression body (`() => n`) is not counted (pre-existing; reported in T-P6-31's
 * handoff, since counting it changes a committed TSIR golden another task owns). */
function collectCaptures(initializers: readonly Node[], body: Node, ctx: LowerContext): LocalId[] {
  const captures: LocalId[] = []
  const outerNames = new Set([...ctx.locals.values()].map(localSourceName))
  for (const initializer of initializers) visit(initializer)
  body.forEachChild(visit)
  return captures
  function visit(child: Node): void {
    if (child.kind === SyntaxKind.Identifier) {
      const text = (child as unknown as { text: string }).text
      // Spelling pre-filter (no checker call for a name no enclosing local has).
      if (text !== "" && outerNames.has(text)) {
        const ref = bindingOf(ctx, child)
        const id = ref === undefined ? undefined : ctx.locals.get(ref.id)
        if (id !== undefined && !captures.includes(id)) captures.push(id)
      }
    }
    child.forEachChild(visit)
  }
}

/** A type with its `undefined` / `null` side removed (an option's payload), else the type itself. */
const optionPayload = (type: TsirType): TsirType => (type.k === "option" ? type.some : type)

/** Is every value of the type a primitive (its `undefined` / `null` side removed): a primitive, a literal, an enum, or a
 * union of primitive members with no object member? A type the mapper refused carries its own refusal. */
function holdsPrimitiveOnly(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return true
  const payload = optionPayload(type)
  return payload.k === "ref" ? primitiveDeclaration(ctx, payload.decl) : isPrimitiveIdentityType(payload)
}

function lowerAsCast(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; type: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  // `[x] as const`, `x` an `unknown` value: the literal has the type of the place it lands at, which does not read the one the
  // assertion names (T-P6-218).
  if (LANDED.has(inner) && isConstAssertion(ctx, node)) return inner
  const declaredCast = certain(() => ctx.adapter.typeAt(view.type))
  if (declaredCast === undefined) {
    return refuseExpr(ctx, "TSL-E214", view.type, "cast target has no checker type")
  }
  const cast = mapType(ctx.types, declaredCast, view.type, 0)
  const mapped = deferredType("code" in cast ? { refusal: cast } : { type: cast })
  // T-P6-52 (realm.7, spec 007 §10): a cast never makes a `Date` of something else. Realm assumption 7 speaks of ES-lib
  // `Date` values by origin only; a value of another type asserted to be one has no [[DateValue]] slot the model could
  // read (`Object.create(Date.prototype).getTime()` throws a TypeError), so the flow is refused like a non-record value
  // flowing into a declared record (T-P3-15, `TSL-E305`). The source is judged with its `undefined`/`null` side removed.
  // T-P6-57: nor of a `string | Date` out of a value that is neither a primitive nor already typed with that `Date`.
  const intoDate = !isTypeDiagnostic(mapped) && isDateValueType(optionPayload(mapped)) && !isTypeDiagnostic(inner.type) && !isDateValueType(optionPayload(inner.type))
  if (intoDate || (mayHoldDate(ctx, mapped) && !mayHoldDate(ctx, inner.type) && !holdsPrimitiveOnly(ctx, inner.type))) {
    return refuseExpr(ctx, "TSL-E305", node, "a cast into `Date` of a value that is not a `Date`: realm assumption 7 speaks of ES-lib `Date` values only (spec 007 §10)")
  }
  const assumption = freshAssumption(ctx, node, "cast", "`as` cast recorded for TSL-S4")
  return { k: "assumeCast", arg: inner, to: mapped, assumption, type: mapped, span: ctxSpan(ctx, node) }
}

function lowerNonNull(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  const assumption = freshAssumption(ctx, node, "nonNull", "`!` non-null assertion recorded for TSL-S4")
  const nonNull = mapType(ctx.types, typeAtHandle(ctx, node), node, 0)
  const mapped = placeReadType(ctx, node, "code" in nonNull ? { refusal: nonNull } : { type: nonNull }, isTypeDiagnostic(inner.type) ? undefined : declaredRead(inner.type, false))
  return {
    k: "assumeCast",
    arg: inner,
    to: mapped,
    assumption,
    type: mapped,
    span: ctxSpan(ctx, node),
  }
}

function typeAtHandle(ctx: LowerContext, node: Node): CheckerType {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return type
}

/** Desugar `x += e` / `x -= e` into the assign value and the numeric
 * operation, for the statement lowering (P0-07) to assemble. */
export function desugarCompoundAssignment(
  operator: SyntaxKind,
  value: TsirExpr,
): { readonly op: "add" | "sub"; readonly value: TsirExpr } {
  return {
    op: operator === SyntaxKind.PlusEqualsToken ? "add" : "sub",
    value,
  }
}
