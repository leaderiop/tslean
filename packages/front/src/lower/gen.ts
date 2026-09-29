import type { Diagnostic, LibModelId, LocalId, TsirStmt, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { mapType, type CheckerType } from "../types.ts"
import { spanOf } from "../span.ts"
import { effectChannels, enterGenBlock, leaveGenBlock } from "../adapters/effect.ts"
import { refuseExpr, type LowerContext } from "./context.ts"
import { lowerFunctionBody, type LoweredStatements } from "./stmt.ts"
import type { Lowered } from "./expr.ts"

/** Lower a call of a registered block-owner library entry (`Effect.gen`,
 * T-P0-09; EL-COMP-011 §3/§10) whose argument is an inline `function*`.
 *
 * The result is the owner's `libCall` (typed by the checker, an `Effect` for
 * `Effect.gen`) whose one argument is the generator as a zero-parameter lambda:
 * its body is the `genBlock` statement carrying the owner's model and the
 * lowered generator statements, and its type is `() => <the owner's result>`
 * (the lambda denotes the block's body, not a JavaScript generator object).
 * `yield*` lowers to `yieldStar` only inside such a body (the statement and
 * expression lowerings consult `genDepth`); a bare `yield` refuses (E252). The
 * options form `Effect.gen(options, function* …)`, a generator with
 * parameters, and a generator that is not written inline refuse (E401). */
export function lowerGeneratorFunction(
  ctx: LowerContext,
  call: Node,
  args: readonly Node[],
  lib: LibModelId,
): Lowered {
  const generator = args[0]
  if (args.length !== 1 || generator === undefined) {
    return refuseExpr(ctx, "TSL-E401", call, "Effect.gen with the options argument (`Effect.gen(options, function* …)`) is outside v0")
  }
  const view = generator as unknown as {
    asteriskToken?: unknown
    parameters?: readonly { name: Node; initializer?: Node }[]
    body?: Node
  }
  if (generator.kind !== SyntaxKind.FunctionExpression || view.asteriskToken === undefined) {
    return refuseExpr(ctx, "TSL-E401", generator, "Effect.gen takes an inline `function*` in v0 (a generator value or a non-generator function is outside the block form)")
  }
  if ((view.parameters?.length ?? 0) > 0) {
    return refuseExpr(ctx, "TSL-E401", generator, "the Effect.gen generator takes no parameters")
  }
  const body = view.body
  if (body === undefined) {
    return refuseExpr(ctx, "TSL-E251", generator, "generator function without a body")
  }

  // The block's type (an Effect). When it does not map, the body still lowers
  // first so that its own refusal (a bare `yield`, which also makes the
  // checker type `any`) is the one reported.
  const type = typeAt(ctx, call)
  const typed = !("code" in type) && effectChannels(type) !== undefined

  // The owned body: yield* lowers to yieldStar (genDepth), and each yielded
  // effect's channels are checked against this block's (enterGenBlock).
  // Locals declared in the body do not leak into the enclosing scope.
  const outerScope = new Map(ctx.scope)
  ctx.genDepth.value += 1
  if (typed) enterGenBlock(ctx, type as TsirType)
  let lowered: LoweredStatements
  try {
    lowered = lowerFunctionBody(ctx, body)
  } finally {
    if (typed) leaveGenBlock(ctx)
    ctx.genDepth.value -= 1
    ctx.scope.clear()
    for (const [key, value] of outerScope) ctx.scope.set(key, value)
  }
  if (isDiagnosticStatements(lowered)) return lowered
  if ("code" in type) return type
  if (!typed) return refuseExpr(ctx, "TSL-E401", call, "the block owner's result is not an Effect")

  const captures = tsirCaptures(lowered as readonly TsirStmt[])
  const genBlock: TsirStmt = { k: "genBlock", lib, body: lowered as readonly TsirStmt[] }
  return {
    k: "libCall",
    model: lib,
    receiver: null,
    args: [
      {
        k: "lambda",
        params: [],
        body: [genBlock],
        captures,
        type: { k: "fn", params: [], result: type, throws: null },
        span: spanOf(generator, ctx.sf, ctx.repoRoot),
      },
    ],
    type,
    span: spanOf(call, ctx.sf, ctx.repoRoot),
  }
}

/** The locals the lowered block reads but does not bind (its `let`s, loop
 * bindings, catch bindings and nested lambda parameters), in first-reference
 * order. Read off the TSIR rather than the scope map, whose names outlive the
 * function that declared them. */
function tsirCaptures(body: readonly TsirStmt[]): LocalId[] {
  const referenced: LocalId[] = []
  const bound = new Set<string>()
  const visit = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    const node = value as Record<string, unknown>
    if (node["k"] === "let" && typeof node["id"] === "string") bound.add(node["id"])
    if (node["k"] === "forOf" && typeof node["binding"] === "string") bound.add(node["binding"])
    if (node["k"] === "try" && typeof node["catchBinding"] === "string") bound.add(node["catchBinding"])
    if (node["k"] === "lambda") for (const param of (node["params"] as readonly { id: string }[] | undefined) ?? []) bound.add(param.id)
    for (const key of ["ref", "callee", "local"] as const) {
      const id = node[key]
      if (typeof id === "string" && id.startsWith("l:") && !referenced.includes(id as LocalId)) referenced.push(id as LocalId)
    }
    for (const child of Object.values(node)) visit(child)
  }
  visit(body)
  return referenced.filter((id) => !bound.has(id))
}

function isDiagnosticStatements(value: LoweredStatements): value is Diagnostic {
  return "code" in value
}

function typeAt(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) throw new Error("ts-lean internal error: a block owner call has no checker type")
  return mapType(ctx.types, type as CheckerType, node, 0)
}
