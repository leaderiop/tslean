/** Where the source writes a `Match` of effect (EL-COMP-011 §4.1, T-P6-825): `effect-match.ts` reads its arms. */
import type { Diagnostic } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node } from "../tsapi.ts"
import { refuseExpr } from "../lower/context.ts"
import type { LowerContext } from "../lower/context.ts"
import { skipParentheses } from "./async.ts"
import { n, textOf } from "./effect-syntax.ts"
import { effectNameAt } from "./effect-types.ts"
import type { EffectName } from "./effect-types.ts"

/** A `Match.type<T>()` or `Match.value(x)` with its `.pipe(…)`. `of`: the node of `T`, or `x`. */
interface Matcher {
  readonly kind: "type" | "value"
  readonly of: Node
  readonly steps: readonly Node[]
}

export const argumentsOf = (call: Node): readonly Node[] => (n(call)["arguments"] as readonly Node[] | undefined) ?? []
export const calleeOf = (call: Node): Node => n(call)["expression"] as Node

/** The name of the export of `Match` that `node` reads, or that it calls. */
export function matchName({ adapter }: Pick<LowerContext, "adapter">, node: Node): string | undefined {
  const name = effectNameAt(adapter, node.kind === SyntaxKind.CallExpression ? calleeOf(node) : node)
  return name?.module === "match" ? name.name : undefined
}

/** The `Match` that the value of `node` is, when it begins as one: `Match.type<T>().pipe(…)` or `Match.value(x).pipe(…)`. */
export function matcherAt(ctx: Pick<LowerContext, "adapter">, node: Node): Matcher | undefined {
  if (node.kind !== SyntaxKind.CallExpression) return undefined
  const pipe = calleeOf(node)
  if (pipe.kind !== SyntaxKind.PropertyAccessExpression || textOf(n(pipe)["name"] as Node) !== "pipe") return undefined
  const made = skipParentheses(calleeOf(pipe))
  if (made.kind !== SyntaxKind.CallExpression) return undefined
  const kind = matchName(ctx, made)
  if (kind !== "type" && kind !== "value") return undefined
  const of = kind === "value" ? argumentsOf(made)[0] : (n(made)["typeArguments"] as readonly Node[] | undefined)?.[0]
  return of === undefined ? undefined : { kind, of, steps: argumentsOf(node) }
}

export const refuse = (ctx: LowerContext, node: Node, why: string): Diagnostic => refuseExpr(ctx, "TSL-E401", node, why)

/** Is `node` a `Match.type<T>().pipe(…)`: a function, whose arms nobody else can reach? */
export const isMatcherFunction = (adapter: CheckerAdapter, node: Node): boolean => matcherAt({ adapter }, node)?.kind === "type"

/** A call of `Match` at any other place. */
export function refuseMisplacedMatch(ctx: LowerContext, node: Node, name: EffectName): Diagnostic | undefined {
  const matcher = matcherAt(ctx, node)
  if (matcher === undefined && name.module !== "match") return undefined
  return refuse(ctx, node, matcher?.kind === "type"
    ? "a `Match.type<T>().pipe(…)` is read as the value of a constant of a module"
    : matcher?.kind === "value"
      ? "a `Match.value(x).pipe(…)` is read where its value is returned: give it a function of its own"
      : `\`Match.${name.name}\` is read in the \`.pipe(…)\` of a \`Match.value(x)\` or a \`Match.type<T>()\``)
}
