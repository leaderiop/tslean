import type {
  ArrayItem,
  Diagnostic,
  ExprField,
  ExternalId,
  ObjectSource,
  LocalId,
  SourceSpan,
  TsirExpr,
  TsirType,
  TypeId,
} from "@ts-lean/tsir"
import { SymbolFlags, SyntaxKind, TypeFlags } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { resolveOrigin } from "../origin.ts"
import { mapType, type CheckerType } from "../types.ts"
import { spanOf } from "../span.ts"
import { lowerGeneratorFunction } from "./gen.ts"
import { findEmbeddedDiagnostic, freshAssumption, moduleDeclId, refuseExpr, resolveModuleDecl, type LowerContext } from "./context.ts"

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

const LIB_CONSTS = new Map<string, string>([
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
      return lit(ctx, node, (node as unknown as { text: string }).text)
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
      return lit(ctx, node, (node as unknown as { text: string }).text)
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
      // The runtime enum collides: YieldExpression and TaggedTemplate
      // Expression share value 216 in the unstable declarations. The tagged
      // form carries backticks in its text.
      if (node.getText().includes("`")) {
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
      const type = typeAt(ctx, node)
      return { k: "yieldStar", arg, type, span: ctxSpan(ctx, node) }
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

function lowerIdentifier(ctx: LowerContext, node: Node, shorthand?: Node): Lowered {
  const text = (node as unknown as { text?: string }).text ?? ""
  if (text === "eval") return refuseExpr(ctx, "TSL-E209", node, "eval")
  if (text === "arguments") return refuseExpr(ctx, "TSL-E210", node, "the `arguments` object")
  // A module-level declaration is named by its symbol (through imports,
  // aliases and re-exports), never by the identifier's text.
  const declId = resolveModuleDecl(ctx, node, shorthand)
  if (declId !== undefined) {
    const type = typeAt(ctx, node)
    return { k: "var", ref: declId, type, span: ctxSpan(ctx, node) }
  }
  const local = ctx.scope.get(text)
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
  const model = LIB_CONSTS.get(text)
  if (model !== undefined) return libConst(ctx, node, model)
  return refuseExpr(ctx, "TSL-E213", node, `identifier ${text} does not resolve to a local or a collected declaration`)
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
    const model = LIB_CONSTS.get(qualified)
    if (model !== undefined) return libConst(ctx, node, model)
  }
  const view = node as unknown as { expression: Node; name: Node; questionDotToken?: unknown }
  const optionalChain = view.questionDotToken !== undefined
  const obj = lowerExpr(ctx, view.expression)
  if (isDiagnostic(obj)) return obj
  const name = (view.name as unknown as { text: string }).text
  const type = typeAt(ctx, node)
  return { k: "field", obj, name, optionalChain, type, span: ctxSpan(ctx, node) }
}

function lowerElementAccess(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; argumentExpression: Node }
  const arr = lowerExpr(ctx, view.expression)
  if (isDiagnostic(arr)) return arr
  const index = lowerExpr(ctx, view.argumentExpression)
  if (isDiagnostic(index)) return index
  const type = typeAt(ctx, node)
  return { k: "index", arr, index, type, span: ctxSpan(ctx, node) }
}

/** Array.isArray(x) lowers to a typeTest; every other call resolves through
 * the callee origin: a collected user function → `call`, a registry hit →
 * `libCall`, an external package/library symbol → `extCall`. */
function lowerCall(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; arguments: readonly Node[] }
  const callee = view.expression
  if (callee.kind === SyntaxKind.PropertyAccessExpression) {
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

  const origin = resolveOrigin(ctx.checker, ctx.program, callee)
  const model = origin === undefined ? undefined : ctx.registry.lookup(origin)

  // Block-owner entries (e.g. Effect.gen) take a generator function; the
  // generator argument lowers through gen.ts BEFORE the general argument
  // lowering, because a generator node would refuse with E251 there.
  if (model !== undefined) {
    const entry = ctx.registry.get(model)
    if (entry?.status === "block-owner") {
      const generator = view.arguments[0]
      if (generator === undefined) {
        return refuseExpr(ctx, "TSL-E214", node, "block owner without a generator argument")
      }
      return lowerGeneratorFunction(ctx, generator, model)
    }
  }

  const args: TsirExpr[] = []
  for (const arg of view.arguments) {
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    args.push(lowered)
  }

  if (node.kind === SyntaxKind.NewExpression) {
    const target = qualifiedText(callee)
    if (target === "Map" || target === "Set") {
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
    // A call shape the facade form does not model (`thisArg`, an index
    // parameter, a `flat` depth) stays an OPAQUE external, as before the
    // facade rows existed (T-P0-29): never the one-argument form, which would
    // be a different program.
    if (model !== undefined && unmodelledCallShape(model, view.arguments) === undefined && (ctx.recursiveDecl?.value === true || !model.startsWith("lib:es/ReadonlyArray#"))) {
      let receiver: TsirExpr | null = null
      // A static library member (`Math.max`) is called on the global namespace
      // object, which is a qualifier and not a value: it has no receiver and
      // the callee is NOT lowered as an identifier (that would refuse the
      // library object itself with TSL-E213). Only instance members
      // (`es/Array#prototype.map`) carry the value they are called on. A user
      // namespace never reaches here (its origin is `local`, and the plain
      // identifier path still refuses namespace member calls).
      const staticLibraryMember = origin.k === "lib" && !origin.name.includes("#prototype.")
      if (!staticLibraryMember && callee.kind === SyntaxKind.PropertyAccessExpression) {
        const lowered = lowerExpr(ctx, (callee as unknown as { expression: Node }).expression)
        if (isDiagnostic(lowered)) return lowered
        receiver = lowered
      }
      const type = typeAt(ctx, node)
      return { k: "libCall", model, receiver, args, type, span: ctxSpan(ctx, node) }
    }
    if (origin.k === "package" || origin.k === "lib") {
      const type = typeAt(ctx, node)
      const name =
        origin.k === "package"
          ? `${origin.pkg}/${origin.module}#${origin.export}`
          : origin.name
      // A member call keeps the value it is called on (`xs.find(f)` must not
      // become `find(f)`): the searched collection is part of the meaning.
      const receiverNode = extCallReceiverNode(ctx, callee, origin)
      if (receiverNode === undefined) {
        return { k: "extCall", ext: `x:${name}` as ExternalId, args, type, span: ctxSpan(ctx, node) }
      }
      const receiver = lowerExpr(ctx, receiverNode)
      if (isDiagnostic(receiver)) return receiver
      return { k: "extCall", ext: `x:${name}` as ExternalId, receiver, args, type, span: ctxSpan(ctx, node) }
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
    const local = ctx.scope.get(text)
    if (local !== undefined) {
      const type = typeAt(ctx, node)
      return { k: "call", callee: local, args, type, span: ctxSpan(ctx, node) }
    }
  }
  return refuseExpr(ctx, "TSL-E213", callee, "callee does not resolve to a local or a collected declaration")
}

/** The array methods whose facade form takes exactly the callback (or nothing):
 * `thisArg`, the `(value, index, array)` callback parameters and the `flat`
 * depth are not modelled, so a call that uses them is NOT lowered as the
 * one-argument form (T-P0-29). Undefined when the call is the modelled shape;
 * otherwise the reason. */
function unmodelledCallShape(model: string, args: readonly Node[]): string | undefined {
  const m = /^lib:es\/(?:Readonly)?Array#prototype\.(map|filter|find|some|every|flat)$/.exec(model)
  if (m === null) return undefined
  const method = m[1]!
  if (method === "flat") return args.length === 0 ? undefined : "`flat` with a depth argument is not modelled (only the default depth 1)"
  if (args.length !== 1) return `\`${method}\` with a \`thisArg\` is not modelled`
  const callback = args[0]!
  const view = callback as unknown as { parameters?: readonly unknown[] }
  const isFunctionLiteral = callback.kind === SyntaxKind.ArrowFunction || callback.kind === SyntaxKind.FunctionExpression
  if (isFunctionLiteral && (view.parameters?.length ?? 0) > 1) {
    return `\`${method}\` callback that reads the index or the array (a second parameter) is not modelled`
  }
  return undefined
}

/** `typeof x === "…"` and `x._tag === "…"` lower to typeTest nodes; numeric
 * comparisons become `num` relations; strict equality keeps operand types
 * (primitive restrictions are P3's). Loose equality refuses. */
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
  if (operator === SyntaxKind.MinusToken || operator === SyntaxKind.AsteriskToken ||
      operator === SyntaxKind.SlashToken || operator === SyntaxKind.PercentToken ||
      operator === SyntaxKind.AsteriskAsteriskToken) {
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, "arithmetic on non-numeric operands")
    }
    const op =
      operator === SyntaxKind.MinusToken ? "sub" :
      operator === SyntaxKind.AsteriskToken ? "mul" :
      operator === SyntaxKind.SlashToken ? "div" :
      operator === SyntaxKind.PercentToken ? "mod" : "floorDiv"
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
      pending.push({ name: propertyNameText(nameNode), value })
      continue
    }
    if (property.kind !== PROPERTY_ASSIGNMENT || kids.length < 2) {
      // Methods, accessors and any other member form must never vanish from
      // the record silently (KPI TSL-S1: refuse, never guess).
      return refuseExpr(ctx, "TSL-E214", property, `unsupported object literal member (SyntaxKind ${property.kind})`)
    }
    const nameNode = kids[0]!
    const init = kids[kids.length - 1]!
    const value = lowerExpr(ctx, init)
    if (isDiagnostic(value)) return value
    pending.push({ name: propertyNameText(nameNode), value })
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
  return { k: "object", decl, fields, type: { k: "ref", decl }, span: ctxSpan(ctx, node) }
}

/** A spread source of a `spreadMerge` must be a record whose optional keys are
 * exactly "absent or a value": an optional key declared `k?: T | undefined`
 * can hold an explicit `undefined`, which overrides an earlier source in
 * JavaScript, and the `Option` carrier cannot tell it from an absent key. */
function checkMergeSource(ctx: LowerContext, node: Node, value: TsirExpr): Diagnostic | undefined {
  const decl = value.type.k === "ref" ? ctx.types.decls.get(value.type.decl) : undefined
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
  const record = ctx.types.decls.get(type.decl)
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
  const record = ctx.types.decls.get(mapped.decl)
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

function propertyNameText(nameNode: Node): string {
  const direct = (nameNode as unknown as { text?: string }).text
  if (direct !== undefined) return direct
  const inner = (nameNode as unknown as { expression?: { text?: string } }).expression
  return inner?.text ?? nameNode.getText()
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
    head: { text: string }
    templateSpans: readonly {
      expression: Node
      literal: { text: string }
    }[]
  }
  const parts: TsirExpr[] = []
  if (view.head.text !== "") {
    parts.push({ k: "lit", value: view.head.text, type: { k: "str" }, span: ctxSpan(ctx, node) })
  }
  for (const templateSpan of view.templateSpans) {
    // Numeric interpolations convert with the JS String() rules (the JsNum
    // conversion, including its fail cases): the raw expression feeds
    // strConcat and the translator applies the JsNum conversion.
    const lowered = lowerExpr(ctx, templateSpan.expression)
    if (isDiagnostic(lowered)) return lowered
    parts.push(lowered)
    if (templateSpan.literal.text !== "") {
      parts.push({ k: "lit", value: templateSpan.literal.text, type: { k: "str" }, span: ctxSpan(ctx, node) })
    }
  }
  const type = typeAt(ctx, node)
  return { k: "strConcat", parts, type, span: ctxSpan(ctx, node) }
}

/** Lambdas lower with expression bodies (block bodies lower through the
 * statement lowering in P0-07, which wraps the same node). Captures are the
 * lambda's free identifiers that resolve to enclosing locals. */
function lowerLambda(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    parameters: readonly { name: Node; type?: Node }[]
    body: Node
    asteriskToken?: unknown
  }
  // Generators lower only as arguments of registered block owners (gen.ts).
  if (view.asteriskToken !== undefined) {
    return refuseExpr(ctx, "TSL-E251", node, "generator function outside a registered block owner")
  }
  if (view.body.kind === SyntaxKind.Block) {
    return refuseExpr(ctx, "TSL-E214", node, "block-bodied lambda lowers at statement level (P0-07)")
  }
  const outerScope = new Map(ctx.scope)
  const params: { id: LocalId; name: string; type: TsirType }[] = []
  for (const parameter of view.parameters) {
    const name = propertyNameText(parameter.name)
    const id: LocalId = `l:${name}`
    ctx.scope.set(name, id)
    const declared = ctx.checker.getTypeAtLocation([parameter.name])[0]
    const paramType = (declared === undefined
      ? refuseExpr(ctx, "TSL-E214", parameter.name, "parameter has no checker type")
      : mapType(ctx.types, declared, parameter.name, 0)) as TsirType
    params.push({ id, name, type: paramType })
  }
  const body = lowerExpr(ctx, view.body)
  // Restore the outer scope: lambdas do not leak parameters.
  ctx.scope.clear()
  for (const [key, value] of outerScope) ctx.scope.set(key, value)

  if (isDiagnostic(body)) return body

  const captures: LocalId[] = []
  collectCaptures(view.body, ctx, captures)

  const type = typeAt(ctx, node)
  return { k: "lambda", params, body, captures, type, span: ctxSpan(ctx, node) }
}

function collectCaptures(node: Node, ctx: LowerContext, captures: LocalId[]): void {
  const referenced = new Set<string>()
  node.forEachChild(function visit(child: Node) {
    if (child.kind === SyntaxKind.Identifier) {
      const text = (child as unknown as { text: string }).text
      if (text !== "" && ctx.scope.has(text)) referenced.add(text)
    }
    child.forEachChild(visit)
  })
  for (const text of referenced) {
    const id = ctx.scope.get(text)
    if (id !== undefined && !captures.includes(id)) captures.push(id)
  }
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
