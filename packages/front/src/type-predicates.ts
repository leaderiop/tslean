import type { Assumption, SourceSpan } from "@ts-lean/tsir"
import { conditionOf, isQuiet, Proof } from "./predicate-proof.ts"
import { PredicateUses } from "./predicate-uses.ts"
import { allAround, textOf } from "./lower/syntax-shape.ts"
import { spanOf } from "./span.ts"
import { certain, CheckerPanicError, SyntaxKind, type CheckerAdapter, type Node, type SourceFile } from "./tsapi.ts"

/* The type predicates that a program writes (T-P6-592). TypeScript takes the word of `s is Item`, and never looks whether the body gives `true`
 * for an `Item` alone. What reads `s.tag` behind it rests on that word, as behind a cast. So each one is an assumption, unless its body is one
 * of the few forms that are read here and proves it. All that is not known here proves nothing. */

interface Written {
  readonly body?: Node
  readonly type?: Node
  readonly parameters?: readonly { readonly name: Node; readonly initializer?: Node }[]
}
interface Predicate {
  readonly assertsModifier?: Node
  readonly parameterName: Node
  readonly type?: Node
}
/** What the body does not show of the claim. An assertion claims nothing of the values that it throws for. */
interface Open {
  /** The values for which the answer `true` is not shown to be right, by name where that says more than the type; `undefined`: it is shown. */
  readonly whenTrue: readonly string[] | undefined
  readonly whenFalse: readonly string[] | undefined
}
const SHOWN: Open = { whenTrue: undefined, whenFalse: undefined }

const listed = (names: readonly string[] | undefined): string => (names === undefined || names.length === 0 ? "" : ` (${names.join(", ")})`)

function openOf(fn: Written, predicate: Predicate, adapter: CheckerAdapter): Open {
  const { parameterName, type, assertsModifier } = predicate
  const parameter = fn.parameters?.find(({ name }) => name.kind === SyntaxKind.Identifier && parameterName.kind === SyntaxKind.Identifier && textOf(name) === textOf(parameterName))
  const isAssertion = assertsModifier !== undefined
  const asked = parameter === undefined ? undefined : conditionOf(fn.body!, isAssertion)
  const nothing: Open = { whenTrue: [], whenFalse: isAssertion ? undefined : [] }
  // A default takes the place of `undefined`, and a default or a pattern can write another parameter: the body asks another value then.
  if (asked === undefined || fn.parameters!.some(({ name, initializer }) => initializer !== undefined || name.kind !== SyntaxKind.Identifier)) return nothing
  const [condition, isTrue] = asked
  try {
    if (!isQuiet(condition, adapter)) return nothing
    const symbol = certain(() => adapter.symbolAt(parameter!.name))
    const declared = symbol === undefined ? undefined : certain(() => adapter.typeOfSymbol(symbol))
    const claimed = type === undefined ? undefined : certain(() => adapter.typeAt(type))
    if (declared === undefined || (type !== undefined && claimed === undefined)) return nothing
    const proof = new Proof(adapter, (parameterName as unknown as { readonly text: string }).text)
    const wrong = proof.wrong(condition, isTrue, declared, claimed)
    const missed = isAssertion ? [] : proof.missed(condition, claimed!)
    return { whenTrue: wrong.length === 0 ? undefined : proof.named(wrong, claimed), whenFalse: missed.length === 0 ? undefined : proof.named(missed, undefined) }
  } catch (error) {
    // The checker could not answer: nothing is proved.
    if (!(error instanceof CheckerPanicError)) throw error
    return nothing
  }
}

/** `extracted`: where the extracted declarations of each file stand.
 *
 * The assumptions about the type predicates that extracted code has: one for each that it writes, and those of
 * `predicate-uses.ts`, one in each declaration for each value. In the order of the source. Nothing of the model rests on refused code. */
export function predicateAssumptions(sourceFile: SourceFile, adapter: CheckerAdapter, repoRoot: string, extracted: ReadonlyMap<string, readonly SourceSpan[]>): Assumption[] {
  const found: { readonly span: SourceSpan; readonly note: string }[] = []
  const calls: Node[] = []
  const around = allAround(extracted.get(spanOf(sourceFile, sourceFile, repoRoot).file) ?? [])
  const outerOf = (span: SourceSpan): SourceSpan | undefined => around(span)[0]
  const walk = (node: Node): void => {
    const { body, type } = node as unknown as Written
    if (body !== undefined && type?.kind === SyntaxKind.TypePredicate) {
      const span = spanOf(type, sourceFile, repoRoot)
      const predicate = type as unknown as Predicate
      const { whenTrue, whenFalse } = outerOf(span) === undefined ? SHOWN : openOf(node as unknown as Written, predicate, adapter)
      if (whenTrue !== undefined || whenFalse !== undefined) {
        const claimed = predicate.type === undefined ? undefined : spanOf(predicate.type, sourceFile, repoRoot)
        const type = claimed === undefined ? undefined : `of the type \`${sourceFile.text.slice(claimed.start, claimed.end)}\``
        const other = type === undefined ? "a falsy value" : `a value that is not ${type}`
        const doubts = predicate.assertsModifier !== undefined ? [`return for ${other}${listed(whenTrue)}`] : [...(whenTrue === undefined ? [] : [`answer \`true\` for ${other}${listed(whenTrue)}`]), ...(whenFalse === undefined ? [] : [`answer \`false\` for a value ${type}${listed(whenFalse)}`])]
        found.push({ span, note: `the type predicate \`${sourceFile.text.slice(span.start, span.end)}\` is assumed to be true: TypeScript does not check it, and the body may ${doubts.join(", or ")}` })
      }
    }
    if ((node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression) && outerOf(spanOf(node, sourceFile, repoRoot)) !== undefined) calls.push(node)
    node.forEachChild(walk)
  }
  sourceFile.forEachChild(walk)
  const seen = new Set<string>()
  for (const { at, says, symbol } of new PredicateUses(adapter).of(calls)) {
    const span = spanOf(at, sourceFile, repoRoot)
    const text = sourceFile.text.slice(span.start, span.end)
    const key = `${outerOf(span)?.start} ${symbol === undefined ? "" : adapter.symbolId(symbol)} ${text} ${says}`
    if (seen.has(key)) continue
    seen.add(key)
    found.push({ span, note: `\`${text}\` ${says}` })
  }
  return found.sort((a, b) => a.span.start - b.span.start).map(({ span, note }, i) => ({ id: `a:predicate.${i + 1}`, k: "cast", span, note }))
}
