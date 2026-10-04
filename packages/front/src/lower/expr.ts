import type {
  ArrayItem,
  Diagnostic,
  ExprField,
  ExternalId,
  ObjectSource,
  LocalId,
  SourceSpan,
  TsirExpr,
  TsirStmt,
  TsirType,
  TsirTypeDecl,
  TypeId,
} from "@ts-lean/tsir"
import { SymbolFlags, SyntaxKind, TypeFlags } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"
import { isEsGlobalAt, resolveOrigin } from "../origin.ts"
import { declarations, exactStringLiteralOf, mapType, type CheckerType } from "../types.ts"
import { spanOf } from "../span.ts"
import { assignedIdentifiers, lateCapturedWrite, type BindingRef } from "../ownership/captures.ts"
import { checkIdentityEquality, isPrimitiveIdentityType } from "../ownership/identity.ts"
import { lowerFunctionBody } from "./stmt.ts"
import { lowerGeneratorFunction } from "./gen.ts"
import { libraryCallFlowRefusal } from "./call-flows.ts"
import { exactLiteralText, staticPropertyKey } from "./literal-text.ts"
import { lowerEffectCall, lowerTagReference, lowerYieldStar, refuseDataClassMember, refuseEffectMember } from "../adapters/effect.ts"
import { realmOperationRefusal } from "../ownership/realm.ts"
import { bindLocal, findEmbeddedDiagnostic, freshAssumption, localOf, localSourceName, moduleDeclId, refuseDefaultParameter, refuseExpr, resolveModuleDecl, withLocalScope, type LowerContext } from "./context.ts"

/** The result of lowering one expression: a typed TSIR expression, or the
 * recorded refusal diagnostic (also pushed into the context's sink). */
export type Lowered = TsirExpr | Diagnostic

function isDiagnostic(value: Lowered): value is Diagnostic {
  return "code" in value
}

/** Map the checker type at a node through the shared type mapper. */
function typeAt(ctx: LowerContext, node: Node): TsirType {
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0) as TsirType
}

function ctxSpan(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

/** The ES library's constant values, by the global they are read through (a
 * bare identifier, or the global namespace object a qualified name starts
 * with). A spelling is only a candidate: `libConstOf` checks by the checker's
 * symbol that the global really is the library's (a local, a parameter or an
 * import named `NaN`, `Math` or `Number` is not; T-P0-54). Every entry has a
 * translator row (`LIB_CONST_VALUES`, packages/translate/src/expr.ts). */
export const LIB_CONSTS: ReadonlyMap<string, string> = new Map<string, string>([
  ["NaN", "lib:es/NaN#value"],
  ["Infinity", "lib:es/Infinity#value"],
  ["undefined", "lib:es/undefined#value"],
  ["Number.NaN", "lib:es/Number#NaN"],
  ["Number.POSITIVE_INFINITY", "lib:es/Number#POSITIVE_INFINITY"],
  ["Number.NEGATIVE_INFINITY", "lib:es/Number#NEGATIVE_INFINITY"],
  ["Number.MAX_SAFE_INTEGER", "lib:es/Number#MAX_SAFE_INTEGER"],
  ["Number.MIN_SAFE_INTEGER", "lib:es/Number#MIN_SAFE_INTEGER"],
  ["Number.EPSILON", "lib:es/Number#EPSILON"],
  ["Math.PI", "lib:es/Math#PI"],
  ["Math.E", "lib:es/Math#E"],
])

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
      return lowerIdentifier(ctx, node)
    case SyntaxKind.PropertyAccessExpression:
      return lowerPropertyAccess(ctx, node)
    case SyntaxKind.ElementAccessExpression:
      return lowerElementAccess(ctx, node)
    case SyntaxKind.CallExpression:
    case SyntaxKind.NewExpression:
      return lowerCall(ctx, node)
    case SyntaxKind.BinaryExpression:
      return lowerBinary(ctx, node)
    case SyntaxKind.PrefixUnaryExpression:
      return lowerPrefixUnary(ctx, node)
    case SyntaxKind.PostfixUnaryExpression:
      return refuseExpr(ctx, "TSL-E215", node, "postfix update desugars at statement level")
    case SyntaxKind.ConditionalExpression:
      return lowerConditional(ctx, node)
    case OBJECT_LITERAL_EXPRESSION: // runtime value of SyntaxKind.ObjectLiteralExpression (the unstable declaration disagrees)
      return lowerObjectLiteral(ctx, node)
    case SyntaxKind.ArrayLiteralExpression:
      return lowerArrayLiteral(ctx, node)
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.FunctionExpression:
      return lowerLambda(ctx, node)
    case SyntaxKind.AsExpression:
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
      const type = typeAt(ctx, node)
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
      return refuseExpr(ctx, "TSL-E211", node, "`this` outside a method")
    case SyntaxKind.SuperKeyword:
      return refuseExpr(ctx, "TSL-E211", node, "`super` outside a method")
    case SyntaxKind.RegularExpressionLiteral:
      return refuseExpr(ctx, "TSL-E208", node, "regular expression literal")
    default:
      return refuseExpr(ctx, "TSL-E214", node, `unsupported expression form (SyntaxKind ${node.kind})`)
  }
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
  const type = typeAt(ctx, node)
  return { k: "lit", value, type, span: ctxSpan(ctx, node) }
}

function bigintLit(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text: string }).text
  const type = typeAt(ctx, node)
  return { k: "lit", value: { bigint: text.replace(/n$/, "") }, type, span: ctxSpan(ctx, node) }
}

function lowerIdentifier(ctx: LowerContext, node: Node): Lowered {
  const text = (node as unknown as { text?: string }).text ?? ""
  // At a shorthand property `{ name }` the checker's symbol at the name is the
  // PROPERTY; the value it reads is the shorthand's value symbol.
  const parent = node.parent
  const shorthand = parent !== undefined && parent.kind === SHORTHAND_PROPERTY_ASSIGNMENT ? parent : undefined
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
    const type = typeAt(ctx, node)
    return { k: "var", ref: declId, type, span: ctxSpan(ctx, node) }
  }
  const local = localOf(ctx, node, shorthand)
  if (local !== undefined) {
    let type = typeAt(ctx, node)
    if (isTypeDiagnostic(type as TsirType | Diagnostic)) {
      // Flow narrowing can leave a type with no TSIR shape (`T & {}` after
      // `x === undefined` on a `T`). Narrowing is not modelled (the frontier
      // report records it), so the reference keeps its DECLARED type.
      // A reference with no mappable declared type either (`unknown`) keeps
      // the diagnostic-shaped type: `typeof x === "…"` tests are legal over
      // it, and the function-level guard in `lowerFunctionLike` refuses any
      // function that still carries one.
      const declared = declaredTypeOf(ctx, node)
      if (declared !== undefined) type = declared
    }
    return { k: "var", ref: local, type, span: ctxSpan(ctx, node) }
  }
  const model = libConstOf(ctx, text, node)
  if (model !== undefined) return libConst(ctx, node, model)
  return refuseExpr(ctx, "TSL-E213", node, unresolvedDetail(ctx, node, shorthand, `identifier ${text}`))
}

/** The library constant a (possibly qualified) name reads, when its root
 * identifier is the ES library's own global by symbol (`isEsGlobalAt`). */
function libConstOf(ctx: LowerContext, qualified: string, node: Node): string | undefined {
  const model = LIB_CONSTS.get(qualified)
  if (model === undefined) return undefined
  let root = node
  for (;;) {
    const expression = (root as unknown as { expression?: Node }).expression
    if (root.kind !== SyntaxKind.PropertyAccessExpression || expression === undefined) break
    root = expression
  }
  return isEsGlobalAt(ctx.adapter, root) ? model : undefined
}

/** Why a reference resolves to nothing the program holds: an ambient value
 * (declared in a `.d.ts` or with `declare`: the host provides it, its value is
 * not in the program), a local outside its TSIR scope (a binding read from
 * another `case`, or in its own initializer), or none of these. */
function unresolvedDetail(ctx: LowerContext, node: Node, shorthand: Node | undefined, what: string): string {
  const at = shorthand === undefined ? ctx.checker.getSymbolAtLocation(node) : ctx.checker.getShorthandAssignmentValueSymbol(shorthand)
  const symbol = at === undefined ? undefined : ctx.adapter.canonicalSymbol(at)
  const declarations = symbol?.declarations ?? []
  if (declarations.length > 0 && declarations.every((d) => d.path.endsWith(".d.ts"))) {
    return `${what} names an ambient declaration (a .d.ts value the host provides): its value is not in the program`
  }
  const handle = symbol?.valueDeclaration ?? declarations[0]
  const declaration = handle?.resolve()
  // Declaration paths are the checker's canonical (case-folded) spelling.
  if (handle !== undefined && declaration !== undefined && handle.path.toLowerCase() === ctx.sf.fileName.toLowerCase()) {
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
function declaredTypeOf(ctx: LowerContext, node: Node): TsirType | undefined {
  const symbol = ctx.checker.getSymbolAtLocation(node)
  if (symbol === undefined) return undefined
  const declared = ctx.checker.getTypeOfSymbol(symbol)
  if (declared === undefined) return undefined
  const mapped = mapType(ctx.types, declared, node, 0) as TsirType | Diagnostic
  return isTypeDiagnostic(mapped) ? undefined : mapped
}

function libConst(ctx: LowerContext, node: Node, model: string): Lowered {
  const type = typeAt(ctx, node)
  return { k: "libConst", model: model as never, type, span: ctxSpan(ctx, node) }
}

function qualifiedText(node: Node): string | undefined {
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
  const obj = lowerExpr(ctx, view.expression)
  if (isDiagnostic(obj)) return obj
  const name = (view.name as unknown as { text: string }).text
  const dataMember = refuseDataClassMember(ctx, node, obj, name)
  if (dataMember !== undefined) return dataMember
  const type = typeAt(ctx, node)
  return { k: "field", obj, name, optionalChain, type, span: ctxSpan(ctx, node) }
}

function lowerElementAccess(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; argumentExpression: Node; questionDotToken?: unknown }
  const arr = lowerExpr(ctx, view.expression)
  if (isDiagnostic(arr)) return arr
  const name = recordElementKey(ctx, node, arr, view.argumentExpression)
  if (name !== undefined) {
    if (typeof name !== "string") return name
    const optionalChain = view.questionDotToken !== undefined
    return { k: "field", obj: arr, name, optionalChain, type: typeAt(ctx, node), span: ctxSpan(ctx, node) }
  }
  const index = lowerExpr(ctx, view.argumentExpression)
  if (isDiagnostic(index)) return index
  const type = typeAt(ctx, node)
  return { k: "index", arr, index, type, span: ctxSpan(ctx, node) }
}

/** An element access `o[e]` on a record (or a tagged union) reads the field
 * whose KEY `e` denotes, never a position: `o["q"]`, `o[k]` with `const k =
 * "q"` is the field `q` (T-P2-50; the array/string reads would not elaborate
 * on a record). The field name, a located refusal (a key its type does not
 * fix, a key the record does not declare, an enum value), or `undefined` when
 * `obj` is not a record, union or enum value. Shared by reads and by
 * assignment targets (`o["q"] = v`, `stmt.ts`). */
export function recordElementKey(ctx: LowerContext, node: Node, obj: TsirExpr, keyNode: Node): string | Diagnostic | undefined {
  const holder = declaredHolder(ctx, obj.type.k === "option" ? obj.type.some : obj.type)
  if (holder === undefined) return undefined
  if (holder.k === "enum") return refuseExpr(ctx, "TSL-E214", node, "element access on a string-enum value")
  const name = literalKeyOf(ctx, keyNode, "element access key on a record")
  if (typeof name !== "string") return name
  if (holder.k === "record" && !holder.fields.some((field) => field.name === name)) {
    return refuseExpr(ctx, "TSL-E214", keyNode, `element access reads the key ${JSON.stringify(name)}, which the record ${holder.name} does not declare`)
  }
  return refuseDataClassMember(ctx, node, obj, name) ?? name
}

/** The record, union or enum declaration a value of `type` is (through
 * aliases), or `undefined` for anything else (an array, a string, a map…). */
function declaredHolder(ctx: LowerContext, type: TsirType): Exclude<TsirTypeDecl, { readonly k: "alias" }> | undefined {
  const seen = new Set<string>()
  let current = type
  while (current.k === "ref" && !seen.has(current.decl)) {
    seen.add(current.decl)
    const decl = declarations(ctx.types).get(current.decl)
    if (decl === undefined) return undefined
    if (decl.k !== "alias") return decl
    current = decl.target
  }
  return undefined
}

/** Array.isArray(x) lowers to a typeTest; every other call resolves through
 * the callee origin: a collected user function → `call`, a registry hit →
 * `libCall`, an external package/library symbol → `extCall`. */
function lowerCall(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; arguments: readonly Node[] }
  const callee = view.expression
  // The library's own `Array`/`Object`, by symbol: a local or an import of
  // that name is an ordinary value, and its member an ordinary call (T-P0-54).
  const globalRoot = callee.kind === SyntaxKind.PropertyAccessExpression && isEsGlobalAt(ctx.adapter, (callee as unknown as { expression: Node }).expression)
  if (globalRoot) {
    const qualified = qualifiedText(callee)
    if (qualified === "Array.isArray") {
      const arg = view.arguments[0]
      if (arg === undefined) return refuseExpr(ctx, "TSL-E214", node, "Array.isArray without an argument")
      const inner = lowerExpr(ctx, arg)
      if (isDiagnostic(inner)) return inner
      const type = typeAt(ctx, node)
      return { k: "typeTest", op: "isArray", arg: inner, value: null, type, span: ctxSpan(ctx, node) }
    }
    if (qualified === "Object.is") {
      return refuseExpr(ctx, "TSL-E207", node, "Object.is")
    }
  }

  const calleeText = (callee as unknown as { text?: string }).text ?? ""
  if (calleeText === "eval") {
    return refuseExpr(ctx, "TSL-E209", callee, "eval")
  }

  // The Effect adapter's calls (T-P5-02, EL-COMP-011 §4/§5): admitted rows,
  // service-tag members, port operations, and the refusal of every other
  // Effect export (Schema excepted: §6 is the type mapper's).
  const adapted = lowerEffectCall(ctx, node)
  if (adapted !== undefined) return isDiagnostic(adapted) ? adapted : (libraryCallFlowRefusal(ctx, node, qualifiedText(callee) ?? "an adapter call") ?? adapted)

  const origin = resolveOrigin(ctx.adapter, ctx.program, callee)

  // Realm operations refuse before anything else touches the call (T-BUG-05,
  // T-P3-12, spec 007 §10): TSL-E310 wins over whatever later refusal would
  // otherwise fire first (`Reflect.get`: an `any` result or TSL-E101;
  // `Reflect.set`: TSL-E313, a receiver-mutation refusal; `new Proxy`:
  // TSL-E214, from its handler-object argument). Recognised by resolved
  // origin only (ADR-EL-005), never callee text. A bare global identifier
  // (`new Proxy(...)`, not `Proxy.revocable`) resolves to no origin through
  // `resolveOrigin`, the same reason `new Map`/`new Set` use `isEsGlobalAt`.
  if (origin?.k === "lib") {
    const realmMessage = realmOperationRefusal(origin.name)
    if (realmMessage !== undefined) return refuseExpr(ctx, "TSL-E310", node, realmMessage)
  }
  if (node.kind === SyntaxKind.NewExpression && qualifiedText(callee) === "Proxy" && isEsGlobalAt(ctx.adapter, callee)) {
    const realmMessage = realmOperationRefusal("es/Proxy#constructor")
    if (realmMessage !== undefined) return refuseExpr(ctx, "TSL-E310", node, realmMessage)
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

  const args: TsirExpr[] = []
  for (const arg of view.arguments) {
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    args.push(lowered)
  }

  // A non-record argument where the callee's resolved signature expects a
  // record (T-P3-15): the external's Lean signature follows the call site, so
  // only the checker still knows the parameter types.
  if (node.kind === SyntaxKind.NewExpression || origin?.k === "lib" || origin?.k === "package") {
    const refused = libraryCallFlowRefusal(ctx, node, origin?.k === "lib" ? origin.name : origin?.k === "package" ? `${origin.pkg}/${origin.module}#${origin.export}` : qualifiedText(callee) ?? "a library constructor")
    if (refused !== undefined) return refused
  }

  if (node.kind === SyntaxKind.NewExpression) {
    const target = qualifiedText(callee)
    if ((target === "Map" || target === "Set") && isEsGlobalAt(ctx.adapter, callee)) {
      const type = typeAt(ctx, node)
      return {
        k: "libCall",
        model: `lib:es/${target}#constructor` as never,
        receiver: null,
        args,
        type,
        span: ctxSpan(ctx, node),
      }
    }
    return refuseExpr(ctx, "TSL-E205", node, `new ${target ?? "<unresolved>"}`)
  }

  if (origin !== undefined) {
    // eval is a library symbol; it refuses instead of becoming an external.
    if (origin.k === "lib" && origin.name === "eval") {
      return refuseExpr(ctx, "TSL-E209", callee, "eval")
    }
    // A `modelled` registry entry has a translator row onto the TsLean facade;
    // an `opaque` one (no faithful row yet) is an external like any library
    // symbol. A call SHAPE the facade form does not model (`thisArg`, a callback
    // that observes the index or the array, `reduce` without an initial value, a
    // `flat` depth, an element type the equality rows do not cover) stays an
    // OPAQUE external as before the facade rows existed (T-P0-29/T-P0-30):
    // never the short form, which would be a different program.
    const entry = model === undefined ? undefined : ctx.registry.get(model)
    const facade =
      model !== undefined &&
      entry?.status === "modelled" &&
      unmodelledCallShape(ctx, model, view.arguments) === undefined
    // The receiver is lowered once, whichever form the call takes.
    let receiverNode: Node | undefined
    let receiver: TsirExpr | null = null
    if (facade) {
      // A static library member (`Math.max`) is called on the global namespace
      // object, which is a qualifier and not a value: it has no receiver and
      // the callee is NOT lowered as an identifier (that would refuse the
      // library object itself with TSL-E213). Only instance members
      // (`es/Array#prototype.map`) carry the value they are called on. A user
      // namespace never reaches here (its origin is `local`, and the plain
      // identifier path still refuses namespace member calls).
      const staticLibraryMember = origin.k === "lib" && !origin.name.includes("#prototype.")
      if (!staticLibraryMember && callee.kind === SyntaxKind.PropertyAccessExpression) {
        receiverNode = (callee as unknown as { expression: Node }).expression
        const lowered = lowerExpr(ctx, receiverNode)
        if (isDiagnostic(lowered)) return lowered
        receiver = lowered
      }
      if (typedShapeRejection(ctx, model!, receiver, args) === undefined) {
        const type = typeAt(ctx, node)
        return { k: "libCall", model: model!, receiver, args, type, span: ctxSpan(ctx, node) }
      }
    }
    if (origin.k === "package" || origin.k === "lib") {
      const type = typeAt(ctx, node)
      const name =
        origin.k === "package"
          ? `${origin.pkg}/${origin.module}#${origin.export}`
          : origin.name
      // A member call keeps the value it is called on (`xs.find(f)` must not
      // become `find(f)`): the searched collection is part of the meaning.
      const extReceiverNode = extCallReceiverNode(ctx, callee, origin)
      if (extReceiverNode === undefined) {
        return { k: "extCall", ext: `x:${name}` as ExternalId, args, type, span: ctxSpan(ctx, node) }
      }
      const extReceiver = extReceiverNode === receiverNode && receiver !== null ? receiver : lowerExpr(ctx, extReceiverNode)
      if (isDiagnostic(extReceiver)) return extReceiver
      return { k: "extCall", ext: `x:${name}` as ExternalId, receiver: extReceiver, args, type, span: ctxSpan(ctx, node) }
    }
  }

  // User functions: the callee names a collected declaration or a local.
  if (callee.kind === SyntaxKind.Identifier) {
    const text = calleeText
    // Monomorphized instance call (T-P0-19): the plan pre-resolved this
    // call site's type-argument tuple; the callee is the instance id.
    const instance = ctx.mono?.instanceByCall.get(node)
    if (instance !== undefined) {
      const type = typeAt(ctx, node)
      return { k: "call", callee: instance.id, args, type, span: ctxSpan(ctx, node) }
    }
    const named = moduleDeclId(ctx, callee)
    if (named !== undefined && ctx.mono?.genericDeclIds.has(named) === true) {
      return refuseExpr(ctx, "TSL-E122", callee, `call to ${text} has no resolvable type-argument tuple (higher-rank or polymorphically recursive)`)
    }
    const declId = resolveModuleDecl(ctx, callee)
    if (declId !== undefined) {
      const type = typeAt(ctx, node)
      return { k: "call", callee: declId, args, type, span: ctxSpan(ctx, node) }
    }
    const local = localOf(ctx, callee)
    if (local !== undefined) {
      const type = typeAt(ctx, node)
      return { k: "call", callee: local, args, type, span: ctxSpan(ctx, node) }
    }
    return refuseExpr(ctx, "TSL-E213", callee, unresolvedDetail(ctx, callee, undefined, `callee ${text}`))
  }
  return refuseExpr(ctx, "TSL-E213", callee, "callee does not resolve to a local or a collected declaration")
}

/** What a callback value can observe: how many parameters its (single) call
 * signature declares and whether one of them is a rest parameter. JavaScript
 * calls an array callback with `(value, index, array)` (and `reduce`'s with
 * `(accumulator, value, index, array)`), so a callback declaring more
 * parameters than the facade passes, an optional one included, or a rest
 * parameter, reads an argument the facade form does not supply. It is read from
 * the checker's signature, not from the syntax: a function literal and an
 * identifier bound to a function are the same thing here. `undefined` when the
 * value has no single call signature (a union, an overload set, a non-function). */
function callbackShape(ctx: LowerContext, node: Node): { readonly parameters: number; readonly rest: boolean } | undefined {
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) return undefined
  const checker = ctx.checker as unknown as {
    readonly getSignaturesOfType?: (t: unknown, kind: number) => readonly unknown[]
  }
  const signatures = checker.getSignaturesOfType?.(type, 0) ?? []
  if (signatures.length !== 1) return undefined
  const signature = signatures[0] as { readonly parameters?: readonly unknown[]; readonly flags?: number }
  if (signature.parameters === undefined) return undefined
  // SignatureFlags.HasRestParameter is bit 0.
  return { parameters: signature.parameters.length, rest: ((signature.flags ?? 0) & 1) !== 0 }
}

/** The facade rows and the exact call shape each one models (T-P0-29,
 * T-P0-30). Undefined when the syntactic shape is modelled; otherwise the
 * reason. The receiver and argument TYPES are checked afterwards
 * (`typedShapeRejection`). */
function unmodelledCallShape(ctx: LowerContext, model: string, args: readonly Node[]): string | undefined {
  const m = /^lib:es\/(?:Readonly)?Array#prototype\.(map|filter|find|some|every|reduce|flat|slice|concat|includes|indexOf|sort)$/.exec(model)
  if (m === null) return undefined
  const method = m[1]!
  switch (method) {
    case "sort": {
      // `sort()` (the default string-key order) or `sort(cmp)`; JavaScript
      // calls the comparator with exactly `(x, y)` (ECMA-262 §23.1.3.30.2).
      if (args.length === 0) return undefined
      if (args.length !== 1) return "`sort` with more than one argument"
      const shape = callbackShape(ctx, args[0]!)
      if (shape === undefined) return "the `sort` comparator has no single call signature (an `undefined` comparator included)"
      if (shape.rest || shape.parameters !== 2) {
        return `the \`sort\` comparator declares ${shape.rest ? "a rest parameter" : `${shape.parameters} parameter(s)`}: the facade form passes exactly the two compared elements`
      }
      return undefined
    }
    case "flat":
      return args.length === 0 ? undefined : "`flat` with a depth argument is not modelled (only the default depth 1)"
    case "slice":
      return args.length <= 2 ? undefined : "`slice` with more than two arguments"
    case "concat":
      return args.length === 1 ? undefined : "`concat` is modelled only for exactly one array argument"
    case "includes":
    case "indexOf":
      return args.length === 1 ? undefined : `\`${method}\` with a \`fromIndex\` is not modelled`
    case "reduce": {
      if (args.length !== 2) {
        return "`reduce` without an initial value throws a TypeError on an empty array, which the facade's error type cannot carry"
      }
      return callbackShapeRejection(ctx, method, args[0]!, 2)
    }
    default: {
      if (args.length !== 1) return `\`${method}\` with a \`thisArg\` is not modelled`
      return callbackShapeRejection(ctx, method, args[0]!, 1)
    }
  }
}

/** The callback arity the facade forms model: the value (`reduce`: the
 * accumulator and the value) and, optionally, the index, which the `…IdxM`
 * forms pass as `JsNum.int k` (T-P2-30). The array argument is never passed:
 * a callback declaring it (or a rest parameter) is not modelled. The index
 * parameter's TYPE is checked on the lowered callback (`typedShapeRejection`). */
function callbackShapeRejection(ctx: LowerContext, method: string, callback: Node, expected: number): string | undefined {
  const shape = callbackShape(ctx, callback)
  if (shape === undefined) return `the \`${method}\` callback has no single call signature`
  if (shape.rest || (shape.parameters !== expected && shape.parameters !== expected + 1)) {
    return `the \`${method}\` callback declares ${shape.rest ? "a rest parameter" : `${shape.parameters} parameter(s)`}: JavaScript passes (value, index, array), the facade form passes ${expected === 2 ? "(accumulator, value[, index])" : "(value[, index])"} only`
  }
  return undefined
}

const sameType = (a: TsirType, b: TsirType): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Whether a value of `type` may be `undefined` at run time (an alias is
 * followed; anything the IR does not describe precisely may). */
function mayHoldUndefined(ctx: LowerContext, type: TsirType, seen: ReadonlySet<string> = new Set()): boolean {
  switch (type.k) {
    case "undef":
    case "void":
    case "opaque":
    case "lib":
      return true
    case "option":
      return type.none !== "null"
    case "ref": {
      const decl = declarations(ctx.types).get(type.decl)
      if (decl === undefined || seen.has(type.decl)) return true
      return decl.k === "alias" ? mayHoldUndefined(ctx, decl.target, new Set([...seen, type.decl])) : false
    }
    default:
      return false
  }
}

/** The type-level part of the row shapes: which element types the equality,
 * concatenation and sort rows model. Undefined when the call is modelled. */
function typedShapeRejection(ctx: LowerContext, model: string, receiver: TsirExpr | null, args: readonly TsirExpr[]): string | undefined {
  if (model === "lib:es/Set#prototype.has" || model === "lib:es/ReadonlySet#prototype.has") {
    // The row wraps the argument in the key the ELEMENT type names, so the set
    // must hold strings, numbers or booleans and the argument must be of that
    // kind (a `Set<Role>` of records, or a union element, has no key row).
    if (receiver === null || receiver.type.k !== "set") return "the receiver is not a set value"
    const kind = receiver.type.elem.k
    if (kind !== "str" && kind !== "num" && kind !== "bool") return "a `Set.prototype.has` over an element type that is not string, number or boolean"
    return args.length === 1 && args[0]!.type.k === kind ? undefined : "a `Set.prototype.has` argument of another kind than the element type"
  }
  const cb = /^lib:es\/(?:Readonly)?Array#prototype\.(map|filter|find|some|every|reduce)$/.exec(model)
  if (cb !== null) {
    // A callback that declares the index (`(x, i)`, `reduce`'s `(acc, x, i)`)
    // receives the Number index, `JsNum.int k` in the `…IdxM` rows: the
    // parameter must be typed `number` exactly (an optional `i?: number` is
    // `number | undefined`, which the row does not pass).
    const indexAt = cb[1] === "reduce" ? 2 : 1
    const callback = args[0]?.type
    if (callback === undefined || callback.k !== "fn") return `the \`${cb[1]}\` callback is not a function value`
    if (callback.params.length === indexAt + 1 && callback.params[indexAt]!.k !== "num") {
      return `the \`${cb[1]}\` callback's index parameter is not typed \`number\``
    }
    // A predicate's result is tested for TRUTHINESS in JavaScript (`some((x, i)
    // => i)` is legal: the callback type returns `unknown`); the facade rows
    // take a Boolean predicate, so any other result type is not modelled.
    const predicate = cb[1] === "filter" || cb[1] === "find" || cb[1] === "some" || cb[1] === "every"
    const result = callback.result
    if (predicate && result.k !== "bool" && !(result.k === "lit" && typeof result.value === "boolean")) {
      return `the \`${cb[1]}\` callback does not return a boolean (JavaScript tests its truthiness)`
    }
    return undefined
  }
  const m = /^lib:es\/(?:Readonly)?Array#prototype\.(slice|concat|includes|indexOf|sort)$/.exec(model)
  if (m === null) return undefined
  if (receiver === null || receiver.type.k !== "array") return "the receiver is not an array value"
  const elem = receiver.type.elem
  switch (m[1]) {
    case "sort":
      // `undefined` elements sort last WITHOUT a comparison (ECMA-262
      // §23.1.3.30.1 SortIndexedProperties), which no facade row models; the
      // comparator-less order is modelled over the element types whose
      // `ToString` key the facade computes exactly: strings (the string
      // itself, `sortDefaultStr`) and numbers (`String(x)`, `sortDefault`).
      if (mayHoldUndefined(ctx, elem)) return "a `sort` over elements that may be `undefined`"
      if (args.length === 0) return elem.k === "str" || elem.k === "num" ? undefined : "a comparator-less `sort` over an element type that is not string or number"
      return args[0]!.type.k === "fn" ? undefined : "a `sort` comparator that is not a function value"
    case "slice":
      // `slice(undefined, 2)` or an optional bound is `number | undefined`, not `num`.
      return args.every((a) => isNumType(a.type)) ? undefined : "a `slice` bound that is not a plain number"
    case "concat": {
      // Only an array with the receiver's element type is spread; any other
      // argument is appended as one element (or spread by
      // Symbol.isConcatSpreadable), which TypeScript's own types get wrong
      // when the element type is itself an array.
      const other = args[0]?.type
      return other !== undefined && other.k === "array" && sameType(other.elem, elem) ? undefined : "`concat` of something that is not an array of the receiver's element type"
    }
    default:
      // SameValueZero (`includes`) and strict equality (`indexOf`) differ on
      // NaN and are modelled over numbers only; strings, booleans and records
      // need their own equality row (records: identity, ADR-EL-012).
      return elem.k === "num" && args[0] !== undefined && isNumType(args[0].type) ? undefined : `\`${m[1]}\` over a non-number element type`
  }
}

/** A declared type whose values are primitives for R-Identity: a string enum,
 * or an alias of a primitive (`type UserId = string`). Object-like
 * declarations are compared by reference in JavaScript, which the functional
 * translation cannot reproduce (spec 007 §5). */
function primitiveDeclaration(ctx: LowerContext, id: string, seen: ReadonlySet<string> = new Set()): boolean {
  const decl = declarations(ctx.types).get(id as TypeId)
  if (decl === undefined || seen.has(id)) return false
  if (decl.k === "enum") return true
  if (decl.k !== "alias") return false
  return isPrimitiveIdentityType(decl.target, { isEnumDecl: (next) => primitiveDeclaration(ctx, next, new Set([...seen, id])) })
}

/** `typeof x === "…"` and `x._tag === "…"` lower to typeTest nodes; numeric
 * comparisons become `num` relations; strict equality keeps operand types
 * only primitive-typed operands pass (R-Identity, TSL-E303). Loose equality
 * refuses. */
function lowerBinary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    operatorToken: { kind: SyntaxKind }
    left: Node
    right: Node
  }
  const operator = view.operatorToken.kind
  const left = view.left
  const right = view.right

  if (operator === SyntaxKind.EqualsEqualsToken || operator === SyntaxKind.ExclamationEqualsToken) {
    return refuseExpr(ctx, "TSL-E200", node, "loose equality")
  }
  if (operator === SyntaxKind.InKeyword) {
    return refuseExpr(ctx, "TSL-E201", node, "`in` operator")
  }
  if (operator === SyntaxKind.CommaToken) {
    return refuseExpr(ctx, "TSL-E204", node, "comma operator")
  }

  const l = lowerExpr(ctx, left)
  if (isDiagnostic(l)) return l
  const r = lowerExpr(ctx, right)
  if (isDiagnostic(r)) return r
  const type = typeAt(ctx, node)

  if (operator === SyntaxKind.PlusToken) {
    if (isNumType(l.type) && isNumType(r.type)) {
      return { k: "num", op: "add", args: [l, r], type, span: ctxSpan(ctx, node) }
    }
    if (isStrType(l.type) || isStrType(r.type)) {
      return { k: "strConcat", parts: [l, r], type, span: ctxSpan(ctx, node) }
    }
    return refuseExpr(ctx, "TSL-E212", node, "`+` operands are neither both numeric nor string-involved")
  }
  if (operator === SyntaxKind.AsteriskAsteriskToken) {
    // No TSIR operation denotes `**`: it lowered to `floorDiv` (`2 ** 3` was
    // `Math.floor(2 / 3)` = 0 in the model, 8 in JavaScript; T-P0-52).
    return refuseExpr(ctx, "TSL-E214", node, "exponentiation `**` has no operation in the model — compute the power with an explicit loop or a helper")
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
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, "relational comparison on non-numeric operands")
    }
    const op =
      operator === SyntaxKind.LessThanToken ? "lt" :
      operator === SyntaxKind.LessThanEqualsToken ? "le" :
      operator === SyntaxKind.GreaterThanToken ? "gt" : "ge"
    return { k: "num", op, args: [l, r], type, span: ctxSpan(ctx, node) }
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
    return { k: "logic", op, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.EqualsToken || operator === SyntaxKind.PlusEqualsToken ||
      operator === SyntaxKind.MinusEqualsToken || operator === SyntaxKind.AsteriskEqualsToken ||
      operator === SyntaxKind.SlashEqualsToken || operator === SyntaxKind.PercentEqualsToken) {
    return refuseExpr(ctx, "TSL-E215", node, "assignment desugars at statement level")
  }
  return refuseExpr(ctx, "TSL-E214", node, `unsupported binary operator (SyntaxKind ${operator})`)
}

/** The expression a member call to an external declaration is called on, or
 * `undefined` when the callee has no receiver. A library instance member
 * (`es/ReadonlyArray#prototype.find`) always has one; a static library
 * member (`Number.isFinite`) never does; a package member has one unless its
 * object is a namespace, module, class, enum or function (`Effect.succeed`,
 * `Schema.Struct`), which is a qualifier and not a value. */
function extCallReceiverNode(
  ctx: LowerContext,
  callee: Node,
  origin: { readonly k: string; readonly name?: string },
): Node | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const target = (callee as unknown as { expression: Node }).expression
  if (origin.k === "lib") return origin.name?.includes("#prototype.") === true ? target : undefined
  const symbol = ctx.checker.getSymbolAtLocation(target)
  const QUALIFIER =
    SymbolFlags.Alias | SymbolFlags.Namespace | SymbolFlags.Module | SymbolFlags.Class | SymbolFlags.Enum | SymbolFlags.Function
  if (symbol !== undefined && (symbol.flags & QUALIFIER) !== 0) return undefined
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

function lowerPrefixUnary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { operator: SyntaxKind; operand: Node }
  if (view.operator === SyntaxKind.MinusToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    const type = typeAt(ctx, node)
    return { k: "num", op: "neg", args: [operand], type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.ExclamationToken) {
    const operand = lowerExpr(ctx, view.operand)
    if (isDiagnostic(operand)) return operand
    const type = typeAt(ctx, node)
    return { k: "not", arg: operand, type, span: ctxSpan(ctx, node) }
  }
  if (view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken) {
    return refuseExpr(ctx, "TSL-E215", node, "prefix update desugars at statement level")
  }
  if (view.operator === SyntaxKind.VoidKeyword) {
    return refuseExpr(ctx, "TSL-E203", node, "void operator")
  }
  if (view.operator === SyntaxKind.TildeToken) {
    return refuseExpr(ctx, "TSL-E214", node, "bitwise not")
  }
  return refuseExpr(ctx, "TSL-E214", node, `unsupported unary operator (SyntaxKind ${view.operator})`)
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
  let type = typeAt(ctx, node)
  if (isTypeDiagnostic(type as TsirType | Diagnostic)) {
    // The checker types `c ? {} : { a }` as a union that is not a mappable
    // tagged union. The conditional's value is one of its branches, so the
    // type is the branches' common type, else the type the context demands.
    const common = JSON.stringify(thenBranch.type) === JSON.stringify(elseBranch.type) ? thenBranch.type : undefined
    const contextual = contextualType(ctx, node)
    const resolved = common !== undefined && !isTypeDiagnostic(common) ? common : contextual
    if (resolved === undefined) {
      const diagnostic = type as unknown as Diagnostic
      ctx.diagnostics.push(diagnostic)
      return diagnostic
    }
    type = resolved
  }
  return { k: "cond", test, then: thenBranch, else: elseBranch, type, span: ctxSpan(ctx, node) }
}

// Runtime SyntaxKind values of the object-literal member forms (the unstable
// declarations do not export them).
const PROPERTY_ASSIGNMENT = 303
const SHORTHAND_PROPERTY_ASSIGNMENT = 304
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
      sources.push(...inner)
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
  const fieldsOf = (source: ObjectSource): readonly ExprField[] => (source.k === "props" ? source.fields : [])
  const valueSources = sources.filter((source) => source.k !== "props")
  if (valueSources.length === 0 && sources.length <= 1) {
    return plainObject(ctx, node, sources.length === 0 ? [] : fieldsOf(sources[0]!))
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
      const type = typeAt(ctx, node)
      return { k: "spreadUpdate", base, fields: [...before, ...after], type, span: ctxSpan(ctx, node) }
    }
  }
  for (const source of spreads) {
    const refusal = checkMergeSource(ctx, source.node, source.value)
    if (refusal !== undefined) return refusal
  }
  let type = typeAt(ctx, node)
  if (isTypeDiagnostic(type)) {
    const contextual = contextualType(ctx, node)
    if (contextual === undefined) {
      const diagnostic = type as unknown as Diagnostic
      ctx.diagnostics.push(diagnostic)
      return diagnostic
    }
    type = contextual
  }
  return { k: "spreadMerge", sources, type, span: ctxSpan(ctx, node) }
}

function plainObject(ctx: LowerContext, node: Node, fields: readonly ExprField[]): Lowered {
  const type = typeAt(ctx, node)
  let decl = (type as unknown as { readonly decl?: TypeId }).decl
  if (decl === undefined) {
    // The literal's own type is not a named record (`{}` has no properties,
    // `{ xs: [] }` has an unmappable `never[]` member): the record is the one
    // the context demands (declared return type, parameter, annotation), and
    // the literal must fit it.
    decl = contextualRecordFor(ctx, node, fields.map((f) => f.name))
  }
  if (decl === undefined) {
    return refuseExpr(ctx, "TSL-E214", node, "object literal without a mapped record type")
  }
  // Every key is a field of the record: the record constructor is written
  // per declared field, so a key it does not declare would vanish (and an
  // optional field it names would read absent) — T-P2-50. The one exception
  // is the tag of a union the record is a variant of: the variant record
  // leaves it out, the union's constructor carries it.
  const record = declarations(ctx.types).get(decl)
  const tagFields = new Set<string>()
  for (const other of declarations(ctx.types).values()) {
    if (other.k === "union" && other.variants.some((v) => v.record === decl)) tagFields.add(other.tagField)
  }
  const stray = record?.k === "record" ? fields.find((f) => !tagFields.has(f.name) && !record.fields.some((slot) => slot.name === f.name)) : undefined
  if (stray !== undefined) {
    return refuseExpr(ctx, "TSL-E214", node, `object literal key ${JSON.stringify(stray.name)} is not a field of the record ${record!.name}`)
  }
  return { k: "object", decl, fields, type: { k: "ref", decl }, span: ctxSpan(ctx, node) }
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
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) return refuseExpr(ctx, "TSL-E216", node, "object spread of a value without a checker type")
  for (const property of ctx.checker.getPropertiesOfType(type)) {
    if ((property.flags & SymbolFlags.Optional) === 0) continue
    if (!optionalKeyIsAbsentOrValue(ctx, property)) {
      return refuseExpr(
        ctx,
        "TSL-E216",
        node,
        `object spread of a source whose optional key \`${property.name}\` may hold an explicit undefined (indistinguishable from an absent key)`,
      )
    }
  }
  return undefined
}

/** True when every declaration of the optional property provably declares a
 * type without `undefined`. Anything unprovable (no declaration, a
 * declaration that is not a typed property signature) counts as "may". */
function optionalKeyIsAbsentOrValue(ctx: LowerContext, property: { readonly name: string }): boolean {
  const declarations = (property as unknown as { readonly declarations?: readonly Node[] }).declarations ?? []
  if (declarations.length === 0) return false
  for (const declaration of declarations) {
    if (declaration.kind !== SyntaxKind.PropertySignature) return false
    // A symbol's declarations are handles; resolve one to its AST node to
    // read the written type annotation.
    const resolved = (declaration as unknown as { resolve?: () => Node | undefined }).resolve?.()
    const typeNode = (resolved as unknown as { readonly type?: Node } | undefined)?.type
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
      // A reference (an alias may hide `undefined`): ask the checker.
      const type = ctx.checker.getTypeAtLocation([node])[0]
      if (type === undefined) return true
      const flags = type.flags
      if ((flags & (TypeFlags.Undefined | TypeFlags.Void | TypeFlags.Any | TypeFlags.Unknown)) !== 0) return true
      if ((flags & TypeFlags.Union) === 0) return false
      const members = (type as unknown as { readonly types?: readonly CheckerType[] }).types
      return members === undefined || members.some((m) => (m.flags & (TypeFlags.Undefined | TypeFlags.Void | TypeFlags.Any | TypeFlags.Unknown)) !== 0)
    }
  }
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

/** The contextual record declaration when an object literal with exactly
 * these field names can be that record: every literal name is a field, and
 * every required field is given. */
function contextualRecordFor(ctx: LowerContext, node: Node, names: readonly string[]): TypeId | undefined {
  const mapped = contextualType(ctx, node)
  if (mapped === undefined || mapped.k !== "ref") return undefined
  const record = declarations(ctx.types).get(mapped.decl)
  if (record === undefined || record.k !== "record") return undefined
  const declared = new Set(record.fields.map((f) => f.name))
  if (names.some((n) => !declared.has(n))) return undefined
  const given = new Set(names)
  if (record.fields.some((f) => !f.optional && !given.has(f.name))) return undefined
  return mapped.decl
}

/** The mapped contextual type of an expression (declared return type,
 * parameter type, annotation), when it maps without a diagnostic. */
function contextualType(ctx: LowerContext, node: Node): TsirType | undefined {
  const contextual = ctx.checker.getContextualType(node as never)
  if (contextual === undefined) return undefined
  const mapped = mapType(ctx.types, contextual, node, 0) as TsirType | Diagnostic
  return isTypeDiagnostic(mapped) ? undefined : mapped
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
function literalKeyOf(ctx: LowerContext, expression: Node, what: string): string | Diagnostic {
  const computed = constantKeyValue(ctx, expression, 0)
  if (typeof computed === "object") {
    return refuseExpr(ctx, "TSL-E214", expression, `${what} whose value is not fixed by the program's constants: ${computed.why} — a key must be a literal, a \`const\` with such an initializer, an enum member, a member of a \`const\` object literal, or a template of these`)
  }
  const type = ctx.checker.getTypeAtLocation([expression])[0]
  const literal = type !== undefined && type.isLiteralType() ? (type as unknown as { readonly value?: unknown }).value : undefined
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

type CheckerSymbol = Parameters<LowerContext["checker"]["getAliasedSymbol"]>[0]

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
      const sf = sourceFileOf(node)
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
      const sf = sourceFileOf(node)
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
      return valueOfSymbol(ctx, node, ctx.checker.getSymbolAtLocation(node), depth)
    case SyntaxKind.PropertyAccessExpression: {
      const view = node as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
      if (view.questionDotToken !== undefined) return { why: "an optional chain" }
      // A namespace import's member (`KM.K`) or an enum member (`E.A`) is a
      // declaration of its own; any other member is a property of an object.
      const symbol = ctx.checker.getSymbolAtLocation(view.name)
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
function sourceFileOf(node: Node): SourceFile | undefined {
  return (node as unknown as { getSourceFile?: () => SourceFile | undefined }).getSourceFile?.()
}

/** The declaration a value symbol names (through import aliases), when it is
 * in the program: `undefined` for an ambient one (a `.d.ts` file, or under a
 * `declare` modifier) — the host provides its value, the program does not. */
function valueDeclarationOf(ctx: LowerContext, initial: CheckerSymbol): Node | undefined {
  const symbol = ctx.adapter.canonicalSymbol(initial)
  const handle = symbol.valueDeclaration
  if (handle === undefined || handle.path.endsWith(".d.ts")) return undefined
  const declaration = handle.resolve()
  if (declaration === undefined) return undefined
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) {
    const modifiers = (at as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
    if (modifiers.some((m) => m.kind === SyntaxKind.DeclareKeyword)) return undefined
  }
  return declaration
}

/** The value of the constant a reference (`ref`: an identifier or a member
 * read) names: a `const` declaration's initializer, or an enum member's
 * value. */
function valueOfSymbol(ctx: LowerContext, ref: Node, symbol: CheckerSymbol | undefined, depth: number): string | number | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind === SyntaxKind.EnumMember) {
    const init = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (init !== undefined) return constantKeyValue(ctx, init, depth + 1)
    // An auto-numbered member: the checker's value is the one JavaScript's
    // enum object holds (the emitted enum assigns it).
    const type = ctx.checker.getTypeAtLocation([ref])[0]
    const value = type !== undefined && type.isLiteralType() ? (type as unknown as { readonly value?: unknown }).value : undefined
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
    const init = constInitializerOf(ctx, ctx.checker.getSymbolAtLocation(node))
    return "why" in init ? init : constantObjectLiteral(ctx, init.node, depth + 1)
  }
  if (node.kind === SyntaxKind.PropertyAccessExpression) {
    // A namespace import's member (`KM.OBJ`) is a `const` of its own.
    const symbol = ctx.checker.getSymbolAtLocation((node as unknown as { readonly name: Node }).name)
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
  const sf = sourceFileOf(object.node)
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
      const init = constInitializerOf(ctx, ctx.checker.getShorthandAssignmentValueSymbol(property))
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
function constInitializerOf(ctx: LowerContext, symbol: CheckerSymbol | undefined): { readonly node: Node } | NotConstant {
  if (symbol === undefined) return { why: "a name that resolves to no declaration" }
  const declaration = valueDeclarationOf(ctx, symbol)
  if (declaration === undefined) return { why: "an ambient declaration (its value is the host's, not the program's)" }
  if (declaration.kind !== SyntaxKind.VariableDeclaration) return { why: "a name that is not a `const` or an enum member (a parameter, a function, a class…)" }
  const view = declaration as unknown as { readonly name: Node; readonly initializer?: Node; readonly parent?: Node }
  // Declaration-list NodeFlags: 2 = const (1 = let, 4 = using, 6 = await using).
  const flags = (view.parent as unknown as { readonly flags?: number } | undefined)?.flags ?? 0
  if ((flags & 7) !== 2) return { why: "a variable that is not a `const` (its value can change)" }
  if (view.name.kind !== SyntaxKind.Identifier || view.initializer === undefined) return { why: "a `const` without an initializer of its own" }
  return { node: view.initializer }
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
  let type = typeAt(ctx, node)
  if (findEmbeddedDiagnostic(type) !== undefined) {
    // `[]` is typed `never[]`, which has no TSIR type: the element type is
    // the one the context demands (`const s: State = { xs: [] }`).
    const contextual = contextualType(ctx, node)
    if (contextual === undefined || findEmbeddedDiagnostic(contextual) !== undefined) {
      const embedded = findEmbeddedDiagnostic(type)!
      ctx.diagnostics.push(embedded)
      return embedded
    }
    type = contextual
  }
  return { k: "array", items, type, span: ctxSpan(ctx, node) }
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
    parts.push(lowered)
    const text = exactLiteralText(ctx.sf, templateSpan.literal)
    if (text !== "") {
      parts.push({ k: "lit", value: text, type: { k: "str" }, span: ctxSpan(ctx, node) })
    }
  }
  const type = typeAt(ctx, node)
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
    parameters: readonly { name: Node; type?: Node; initializer?: Node }[]
    body: Node
    asteriskToken?: unknown
  }
  // Generators lower only as arguments of registered block owners (gen.ts).
  if (view.asteriskToken !== undefined) {
    return refuseExpr(ctx, "TSL-E251", node, "generator function outside a registered block owner")
  }
  // A binding pattern binds the names inside it, not one parameter named by
  // its text (T-P2-50): refused, as a declaration's pattern is (TSL-E230).
  const patterned = view.parameters.find((parameter) => parameter.name.kind !== SyntaxKind.Identifier)
  if (patterned !== undefined) {
    return refuseExpr(ctx, "TSL-E230", patterned.name, "a destructuring lambda parameter binds several names — take the value, then read its fields")
  }
  const defaulted = view.parameters.find((parameter) => parameter.initializer !== undefined)
  if (defaulted !== undefined) return refuseDefaultParameter(ctx, defaulted.name, (defaulted.name as unknown as { readonly text: string }).text)
  const blockBody = view.body.kind === SyntaxKind.Block
  const params: { id: LocalId; name: string; type: TsirType }[] = []
  // The lambda's own scope: its parameters and locals end with it.
  const body = withLocalScope(ctx, (): TsirExpr | readonly TsirStmt[] | Diagnostic => {
    for (const parameter of view.parameters) {
      const name = (parameter.name as unknown as { readonly text: string }).text
      const id = bindLocal(ctx, parameter.name, name)
      const declared = ctx.checker.getTypeAtLocation([parameter.name])[0]
      const paramType = (declared === undefined
        ? refuseExpr(ctx, "TSL-E214", parameter.name, "parameter has no checker type")
        : mapType(ctx.types, declared, parameter.name, 0)) as TsirType
      params.push({ id, name, type: paramType })
    }
    return blockBody ? lowerFunctionBody(ctx, view.body) : lowerExpr(ctx, view.body)
  })

  if ("code" in body) return body

  // Captures and the late-write check read the ENCLOSING scope (the lambda's
  // own bindings are gone again).
  const captures = collectCaptures(view.body, ctx)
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
    const foreign = foreignWrite(body as readonly TsirStmt[], new Set(params.map((p) => p.id)))
    if (foreign !== undefined) {
      const name = localSourceName(foreign.root)
      return foreign.viaParameter
        ? refuseExpr(ctx, "TSL-E230", view.body, `the lambda assigns its own parameter "${name}" or a field of it; bind a new local (\`const y = …\`) and return it`)
        : refuseExpr(ctx, "TSL-E302", view.body, `the lambda writes through the captured local "${name}": JS mutates the shared object, the model would mutate a copy inside the callback`)
    }
  }

  const type = typeAt(ctx, node)
  return { k: "lambda", params, body: body as TsirExpr | TsirStmt[], captures, type, span: ctxSpan(ctx, node) }
}

/** The checker binding an identifier names: the symbol id and the declaration
 * node (a shorthand property value resolves to the variable, not the property). */
function bindingOf(ctx: LowerContext, identifier: Node): BindingRef | undefined {
  const parent = identifier.parent
  const shorthand = parent !== undefined && parent.kind === SyntaxKind.ShorthandPropertyAssignment && (parent as unknown as { name: Node }).name === identifier
  const symbol = shorthand ? ctx.checker.getShorthandAssignmentValueSymbol(parent) : ctx.checker.getSymbolAtLocation(identifier)
  if (symbol === undefined) return undefined
  const declaration = (symbol.valueDeclaration ?? symbol.declarations[0])?.resolve()
  return { id: symbol.id, declaration: declaration as never }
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
  return origin !== undefined && origin.k === "lib" && origin.name.includes("Array#prototype.")
}

/** The first `assign` statement under `body` (nested lambdas included) whose
 * place is rooted at a local that is not declared under `body` (a capture) or
 * at one of the lambda's own parameters. */
function foreignWrite(body: readonly TsirStmt[], own: ReadonlySet<LocalId>): { readonly root: LocalId; readonly viaParameter: boolean } | undefined {
  const declared = new Set<string>()
  const writes: LocalId[] = []
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) return value.forEach(walk)
    const node = value as Record<string, unknown>
    if (node["k"] === "let") declared.add(String(node["id"]))
    if (node["k"] === "forOf") declared.add(String(node["binding"]))
    if (node["k"] === "try" && node["catchBinding"] !== null && node["catchBinding"] !== undefined) declared.add(String(node["catchBinding"]))
    if (node["k"] === "assign") {
      let place = node["target"] as { k: string; base?: unknown; local?: LocalId }
      while (place.k !== "local") place = place.base as typeof place
      writes.push(place.local!)
    }
    for (const key of Object.keys(node)) walk(node[key])
  }
  walk(body)
  for (const root of writes) {
    if (own.has(root)) return { root, viaParameter: true }
    if (!declared.has(String(root))) return { root, viaParameter: false }
  }
  return undefined
}

/** The enclosing locals a lambda body reads or writes, in source order: the
 * identifiers under `node` whose checker symbol (the value's, at a shorthand
 * property) is a binding of the scope the lambda is created in. By symbol, so
 * a property name, the lambda's own parameter or local of the same spelling,
 * or a name some earlier function bound, is never a capture (T-P0-54). */
function collectCaptures(node: Node, ctx: LowerContext): LocalId[] {
  const captures: LocalId[] = []
  const outerNames = new Set([...ctx.locals.values()].map(localSourceName))
  node.forEachChild(function visit(child: Node) {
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
  })
  return captures
}

function lowerAsCast(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; type: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  const declaredCast = ctx.checker.getTypeAtLocation([view.type])[0]
  if (declaredCast === undefined) {
    return refuseExpr(ctx, "TSL-E214", view.type, "cast target has no checker type")
  }
  const mapped = mapType(ctx.types, declaredCast, view.type, 0) as TsirType
  const assumption = freshAssumption(ctx, node, "cast", "`as` cast recorded for TSL-S4")
  return { k: "assumeCast", arg: inner, to: mapped, assumption, type: mapped, span: ctxSpan(ctx, node) }
}

function lowerNonNull(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  const assumption = freshAssumption(ctx, node, "nonNull", "`!` non-null assertion recorded for TSL-S4")
  const mapped = mapType(ctx.types, typeAtHandle(ctx, node), node, 0) as TsirType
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
  const type = ctx.checker.getTypeAtLocation([node])[0]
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
