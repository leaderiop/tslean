import type { Assumption, AssumptionId, TsirType } from "@ts-lean/tsir"
import type { Checker, Node, SourceFile } from "./tsapi.ts"
import { SyntaxKind } from "./tsapi.ts"
import { spanOf } from "./span.ts"

/** Trust annotator (T-P0-10, TSL-S4): every silent trust point becomes an
 * explicit assumption — `@ts-ignore`/`@ts-expect-error` comments, `any`-typed
 * values, and function parameters typed `number` (whose inputs range over
 * all JS numbers). Casts (`as`) and non-null assertions (`!`) already record
 * `assumeCast` expressions during lowering; this module scans what the
 * lowering cannot see. */

let assumptionCounter = 0

/** Restart the trust assumption ids (`a:trust-1`, …) for one extraction: the
 * counter is module state, so a second extraction in the same process used to
 * continue where the first stopped and produce a different program (T-P3-08,
 * found by the in-process determinism test). */
export function resetTrustAssumptionIds(): void {
  assumptionCounter = 0
}

function nextAssumptionId(): AssumptionId {
  assumptionCounter += 1
  return `a:trust-${assumptionCounter}`
}

/** Scan the source text for `@ts-ignore` / `@ts-expect-error` markers — a
 * line scan over the whole file, since a marker may sit before any statement
 * or deep inside a function body. `@ts-expect-error` on an error-free line
 * is a compile error the loader refuses already, so nothing is double
 * reported here. */
export function scanTsIgnoreComments(sourceFile: SourceFile, checker: Checker, repoRoot: string): Assumption[] {
  void checker
  const file = relPathOf(repoRoot, sourceFile.fileName)
  const assumptions: Assumption[] = []
  const lines = sourceFile.text.split("\n")
  let offset = 0
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (line === undefined) continue
    if (!line.includes("@ts-ignore") && !line.includes("@ts-expect-error")) {
      offset += line.length + 1
      continue
    }
    assumptions.push({
      id: nextAssumptionId(),
      k: "tsIgnore",
      span: { file, start: offset, end: offset + line.length, line: index + 1, column: 1 },
      note: "type checking suppressed with a @ts-ignore/@ts-expect-error comment",
    })
    offset += line.length + 1
  }
  return assumptions
}

/** `any`-typed values are trust points: the checker's type carries no
 * information, so every consuming statement inherits unverified behavior.
 * The remote type objects expose `intrinsicName`; error types (whose flag
 * bits overlap `any`'s) report "error", so the intrinsic name is the
 * discriminator, not the flag bits. */
export function scanAnyTypedValues(sourceFile: SourceFile, checker: Checker, repoRoot: string): Assumption[] {
  const assumptions: Assumption[] = []
  const seenSpans = new Set<string>()
  const walk = (node: Node): void => {
    // Import declarations are never `any`-typed values, and querying the
    // type of a type-only import clause panics the TS 7 checker (its symbol
    // carries no value declared type — nil deref in
    // tryGetDeclaredTypeOfSymbol). Skip the subtree wholesale (T-P1-14).
    if (node.kind === SyntaxKind.ImportDeclaration || node.kind === SyntaxKind.ImportSpecifier || node.kind === SyntaxKind.ImportClause) {
      return
    }
    const type = (checker.getTypeAtLocation([node])[0] ?? {}) as { intrinsicName?: string }
    if (type.intrinsicName === "any") {
      const key = `${node.getStart(sourceFile)}:${node.getEnd()}`
      if (!seenSpans.has(key)) {
        seenSpans.add(key)
        assumptions.push({
          id: nextAssumptionId(),
          k: "any",
          span: spanOf(node, sourceFile, repoRoot),
          note: "value is typed any — its behavior is unverified",
        })
      }
    }
    node.forEachChild(walk)
  }
  sourceFile.forEachChild(walk)
  return assumptions
}

/** The number-input policy (JsNum inputs): a function whose parameters are
 * typed `number` is assumed to receive arbitrary JS numbers. Recorded ONCE
 * per function when at least one `number` parameter exists. */
export function numberInputAssumption(
  fnName: string,
  paramTypes: readonly TsirType[],
  span: { start: number; end: number; file: string; line: number; column: number },
  policy: { mode: "perFunction" | "off" },
): Assumption | null {
  if (policy.mode === "off") return null
  const hasNumberParam = paramTypes.some((t) => t.k === "num")
  if (!hasNumberParam) return null
  return {
    id: nextAssumptionId(),
    k: "numberInput",
    span,
    note: `${fnName}: numeric inputs range over all JS numbers`,
  }
}

function relPathOf(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}
