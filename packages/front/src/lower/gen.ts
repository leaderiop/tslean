import type { Diagnostic, LocalId, LibModelId, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { Node } from "../tsapi.ts"
import { mapType, type CheckerType } from "../types.ts"
import { refuseDefaultParameter, refuseExpr, type LowerContext } from "./context.ts"
import { lowerFunctionBody, type LoweredStatements } from "./stmt.ts"
import type { Lowered } from "./expr.ts"
import { lowerExpr } from "./expr.ts"

/** Lower a `function*` body owned by a registered block-owner library entry
 * (e.g. `Effect.gen`) into the statement list of a generator lambda. `yield*`
 * expressions are allowed only here and lower to `yieldStar`; a bare `yield`
 * refuses (E252). */
export function lowerGeneratorFunction(
  ctx: LowerContext,
  generator: Node,
  lib: LibModelId,
): Lowered {
  const view = generator as unknown as {
    parameters?: readonly { name: Node; type?: Node; initializer?: Node }[]
    body?: Node
  }
  const body = view.body
  if (body === undefined) {
    return refuseExpr(ctx, "TSL-E251", generator, "generator function without a body")
  }

  const defaulted = (view.parameters ?? []).find((parameter) => parameter.initializer !== undefined)
  if (defaulted !== undefined) {
    return refuseDefaultParameter(ctx, defaulted.name, (defaulted.name as unknown as { text?: string }).text ?? "")
  }

  // Parameter scope: the generator's parameters bind before the body maps.
  const params: { id: LocalId; name: string; type: TsirType }[] = []
  for (const parameter of view.parameters ?? []) {
    const name = (parameter.name as unknown as { text?: string }).text ?? ""
    const id: LocalId = `l:${name}`
    ctx.scope.set(name, id)
    let paramType: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }
    if (parameter.type !== undefined) {
      const declared = ctx.checker.getTypeAtLocation([parameter.type])[0]
      if (declared !== undefined) paramType = mapType(ctx.types, declared, parameter.type, 0) as TsirType
    }
    params.push({ id, name, type: paramType })
  }

  // Owned generator body: yield* lowers to yieldStar (the statement
  // lowering consults genDepth), and the result is wrapped in the genBlock
  // statement that carries the owning library model.
  ctx.genDepth.value += 1
  const lowered = lowerFunctionBody(ctx, body)
  ctx.genDepth.value -= 1
  if (isDiagnosticStatements(lowered)) return lowered

  const genBlock: TsirStmt = { k: "genBlock", lib, body: lowered as readonly TsirStmt[] }
  return {
    k: "lambda",
    params,
    body: [genBlock],
    captures: [],
    type: typeOfHandle(ctx, generator),
    span: ctxSpan(ctx, generator),
  }
}

function isDiagnosticStatements(
  value: LoweredStatements,
): value is Diagnostic {
  return "code" in value
}

function typeOfHandle(ctx: LowerContext, node: Node): TsirType {
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) throw new Error("lower: generator has no checker type")
  return mapType(ctx.types, type as CheckerType, node, 0) as TsirType
}

function ctxSpan(ctx: LowerContext, node: Node) {
  const { spanOf } = spanDeps()
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

function spanDeps(): { spanOf: (node: Node, sf: import("../tsapi.ts").SourceFile, repoRoot: string) => import("@ts-lean/tsir").SourceSpan } {
  return { spanOf: spanOfImported }
}

import { spanOf as spanOfImported } from "../span.ts"

/** Lower a `yield* expr` statement: the only yield form inside a generator
 * block. Bare `yield` refuses with TSL-E252. */

