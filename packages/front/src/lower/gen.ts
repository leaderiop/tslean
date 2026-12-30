import { walkStmts, type Diagnostic, type LibModelId, type LocalId, type Place, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { certain, SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { mapType } from "../types/context.ts"
import { effectChannels } from "../adapters/effect-types.ts"
import { enterGenBlock, leaveGenBlock } from "../adapters/effect.ts"
import { refuseExpr, withLocalScope, type LowerContext } from "./context.ts"
import type { LoweredStatements } from "./lowered-statements.ts"
import { closure } from "./closure.ts"
import { lowerOpaqueCall } from "./call-flows.ts"
import type { Lowered } from "./expr/lowered.ts"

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
  ctx.genDepth.value += 1
  if (typed) enterGenBlock(ctx, type as TsirType)
  let lowered: LoweredStatements
  try {
    lowered = withLocalScope(ctx, () => ctx.lowerers.body(ctx, body))
  } finally {
    if (typed) leaveGenBlock(ctx)
    ctx.genDepth.value -= 1
  }
  if (isDiagnosticStatements(lowered)) return lowered
  if ("code" in type) return type
  if (!typed) return refuseExpr(ctx, "TSL-E401", call, "the block owner's result is not an Effect")

  const captures = tsirCaptures(lowered as readonly TsirStmt[])
  const genBlock: TsirStmt = { k: "genBlock", lib, body: lowered as readonly TsirStmt[] }
  // The block is a closure: it reads and writes the locals around it when the effect runs (T-P6-742).
  const lambda = closure(ctx, generator, { what: "generator", inPlace: ranInPlace(call) }, () => ({
    params: [],
    body: [genBlock],
    captures,
    type: { k: "fn", params: [], result: type, throws: null },
  }))
  if ("code" in lambda) return lambda
  return lowerOpaqueCall(ctx, { call }, { libCall: { model: lib, form: null, receiver: null, args: [lambda], type } }, call, "the block owner")
}

/** Whether the effect of `call` runs where it stands, to its end, before the next statement starts: `yield* Effect.gen(…)`. An effect that
 * has a name, or that is handed to a function, may run later. */
function ranInPlace(call: Node): boolean {
  let parent = call.parent
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) parent = parent.parent
  return parent !== undefined && parent.kind === SyntaxKind.YieldExpression
}

/** The locals the lowered block reads but does not bind (its `let`s, loop
 * bindings, catch bindings and nested lambda parameters), in walk order. Read
 * off the TSIR through the total walker (`@ts-lean/tsir` (`walk.ts`)). */
function tsirCaptures(body: readonly TsirStmt[]): LocalId[] {
  const referenced: LocalId[] = []
  const bound = new Set<LocalId>()
  const use = (id: string): void => {
    if (id.startsWith("l:") && !referenced.includes(id as LocalId)) referenced.push(id as LocalId)
  }
  walkStmts(body, {
    stmt: (statement) => {
      if (statement.k === "let") bound.add(statement.id)
      if (statement.k === "forOf") bound.add(statement.binding)
      if (statement.k === "try" && statement.catchBinding !== null) bound.add(statement.catchBinding)
      if (statement.k === "assign") {
        let place: Place = statement.target
        while (place.k !== "local") place = place.base
        use(place.local)
      }
    },
    expr: (expr) => {
      if (expr.k === "var") use(expr.ref)
      if (expr.k === "call") use(expr.callee)
      if (expr.k === "lambda") for (const param of expr.params) bound.add(param.id)
    },
  })
  return referenced.filter((id) => !bound.has(id))
}

function isDiagnosticStatements(value: LoweredStatements): value is Diagnostic {
  return "code" in value
}

function typeAt(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error("ts-lean internal error: a block owner call has no checker type")
  return mapType(ctx.types, type, node, 0)
}
