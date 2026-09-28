import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { Node } from "./tsapi.ts"
import { lowerExpr } from "./lower/expr.ts"
import type { LowerContext } from "./lower/context.ts"

/** The collected `//@` annotations of one function, as raw expression texts. */
export interface SpecAnnotations {
  readonly requires: readonly string[]
  readonly ensures: readonly string[]
}

/** Scan a source text for the `//@ requires …` / `//@ ensures …` lines that
 * directly precede the declaration of `functionName`. Blank lines and plain
 * comments between the annotation block and the declaration are tolerated. */
export function collectSpecAnnotations(
  sourceText: string,
  functionName: string,
): SpecAnnotations {
  const lines = sourceText.split("\n")
  const requires: string[] = []
  const ensures: string[] = []
  const declPattern = new RegExp(`(?:function|const|let|var)\\s+${functionName}\\b`)
  for (let i = 0; i < lines.length; i += 1) {
    if (!declPattern.test(lines[i] ?? "")) continue
    for (let j = i - 1; j >= 0; j -= 1) {
      const line = (lines[j] ?? "").trim()
      const req = /^\/\/@\s+requires\s+(.+)$/.exec(line)
      if (req !== null) {
        requires.unshift(req[1]!.trim())
        continue
      }
      const ens = /^\/\/@\s+ensures\s+(.+)$/.exec(line)
      if (ens !== null) {
        ensures.unshift(ens[1]!.trim())
        continue
      }
      if (line === "" || line.startsWith("//")) continue
      break
    }
  }
  return { requires, ensures }
}

/** Render a TSIR type as the Lean-facing type text used inside synthetic
 * spec wrappers. Provided by the caller (the type mapper's renderer). */
export type TypeRenderer = (type: TsirType) => string

/** The materialized synthetic spec file for one annotated function: every
 * annotation becomes an exported Boolean-valued wrapper function whose
 * parameters are the reserved `__result` binding plus the enclosing
 * function's parameters, so the TS compiler type-checks and resolves the
 * spec expression exactly like ordinary code before it is lowered. */
export function materializeSpecFile(
  functionName: string,
  parameterTypes: readonly { readonly name: string; readonly type: TsirType }[],
  annotations: SpecAnnotations,
  renderType: TypeRenderer,
): { readonly fileName: string; readonly content: string; readonly functions: readonly string[] } {
  const fileName = `__specs_${functionName}.ts`
  const parameterList = [
    `__result: ${renderType(parameterTypes[0]?.type ?? { k: "num" })}`,
    ...parameterTypes.map((p) => `${p.name}: ${renderType(p.type)}`),
  ].join(", ")
  const lines: string[] = []
  const functions: string[] = []
  for (const kind of ["requires", "ensures"] as const) {
    let index = 0
    for (const expression of annotations[kind]) {
      const name = `__spec_${functionName}_${kind}_${index}`
      lines.push(
        `export function ${name}(${parameterList}): boolean { return (${expression}) }`,
      )
      functions.push(name)
      index += 1
    }
  }
  return { fileName, content: lines.join("\n"), functions }
}

/** Lower one returned spec expression (the body expression of a synthetic
 * wrapper function) through the ordinary expression lowering. The lowering
 * context's scope map must provide the reserved `__result` binding and the
 * function's parameters, so spec identifiers resolve exactly like
 * function-body identifiers. Calls inside specs refuse: specs must be
 * side-effect free (E214). */
export function lowerSpecExpression(
  ctx: LowerContext,
  expressionNode: Node,
): { readonly expr: TsirExpr } | { readonly refusal: { readonly code: string; readonly message: string } } {
  const lowered = lowerExpr(ctx, expressionNode)
  if ("code" in lowered) {
    return { refusal: { code: lowered.code, message: lowered.message } }
  }
  const callCode = findCallRefusal(lowered)
  if (callCode !== undefined) {
    return {
      refusal: { code: callCode, message: "spec expressions must be side-effect free: calls refuse" },
    }
  }
  return { expr: lowered }
}

function findCallRefusal(expr: TsirExpr): string | undefined {
  switch (expr.k) {
    case "call":
    case "extCall":
      return "TSL-E214"
    case "num":
      return expr.args.map(findCallRefusal).find((code) => code !== undefined)
    case "strConcat":
      return expr.parts.map(findCallRefusal).find((code) => code !== undefined)
    case "logic":
    case "eq":
      return [expr.l, expr.r].map(findCallRefusal).find((code) => code !== undefined)
    case "not":
      return findCallRefusal(expr.arg)
    case "cond":
      return [expr.test, expr.then, expr.else]
        .map(findCallRefusal)
        .find((code) => code !== undefined)
    case "field":
      return findCallRefusal(expr.obj)
    case "index":
      return findCallRefusal(expr.arr) ?? findCallRefusal(expr.index)
    case "array":
      return expr.items.map((item) => findCallRefusal(item.value)).find((code) => code !== undefined)
    case "object":
      return expr.fields.map((field) => findCallRefusal(field.value)).find((code) => code !== undefined)
    default:
      return undefined
  }
}

/** The TsirType of the annotated function's parameters and result, gathered
 * for the synthetic wrapper's signatures. */
export interface SpecParameter {
  readonly name: string
  readonly type: TsirType
}

export interface SpecSignatureInputs {
  readonly parameters: readonly SpecParameter[]
  readonly result: TsirType
}

/** Assemble the wrapper parameter list inputs: `__result` first (typed by
 * the function's result), then the function's parameters. */
export function specWrapperInputs(
  parameters: readonly SpecParameter[],
  result: TsirType,
): readonly SpecParameter[] {
  return [{ name: "__result", type: result }, ...parameters]
}

/** Placeholder keeping the type imports meaningful for the lowered specs'
 * consumer: spec expressions are ordinary TSIR expressions. */
export type SpecExpressions = readonly TsirExpr[]
