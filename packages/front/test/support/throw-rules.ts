import type { TsirExpr, TsirFunction, TsirModule, TsirProgram } from "@ts-lean/tsir"
import { idName, walkStmts } from "@ts-lean/tsir"
import { builtinCallOf, builtinRef, conditionHolds, libCallThrows, type ThrowArgKind, type ThrowCondition, type ThrowContext, type ThrowRule } from "@ts-lean/tsir/builtins"
import { type ValueDecls, functionValueThrows, programThrowContext, valueDecls } from "../../src/effects.ts"

/** Why a function "throws nothing" (T-P6-573). Every call and every use of a function in its body has to add no throw, and each of these rules says so
 * for one form.
 *
 * The first three lines are the kinds of the catalogue, so a new kind there is an error of the types in {@link RULES} until it has a function in the
 * sample. The others are the cases of `functionValueThrows` and of the two walks that ask it, which no type lists: {@link unexplained} names a call
 * that throws nothing by none of the rules here. */
export type Rule =
  | `row: ${Exclude<ThrowRule["k"], "always" | "when">}`
  | `when: ${ThrowCondition["k"]}`
  | `argument: ${ThrowArgKind}`
  | "a form of a library member"
  | "a model of a package"
  | "a call of a function"
  | "a call of a constant"
  | "a call of a local"
  | "a function as a value"
  | "a constant that may hold a function"

const CATALOGUE = "packages/tsir/src/builtins/catalogue.ts, THROWS; read by conditionHolds in throws.ts beside it"
const VALUES = "packages/front/src/effects.ts, functionValueThrows"
const WALKS = "packages/front/src/effects.ts, directVisitor, and packages/front/src/throws.ts, collectDirect"

/** Where each rule stands, and the function of `packages/translate/test/fixtures/throw-free-rules/input.ts` that throws nothing by it. */
export const RULES: Readonly<Record<Rule, { readonly at: string; readonly by: string }>> = {
  "row: never": { at: CATALOGUE, by: "wellFormed" },
  "when: argsAtMost": { at: CATALOGUE, by: "order" },
  "when: argsAtLeast": { at: CATALOGUE, by: "fromTheRight" },
  "when: integerArg": { at: CATALOGUE, by: "threeDigits" },
  "when: textArg": { at: CATALOGUE, by: "normal" },
  "when: textFits": { at: CATALOGUE, by: "padded" },
  "when: argOf": { at: CATALOGUE, by: "letters" },
  "when: argsPrimitive": { at: CATALOGUE, by: "between" },
  "when: elementsPrimitive": { at: CATALOGUE, by: "joined" },
  "when: writable": { at: CATALOGUE, by: "moved" },
  "argument: primitive": { at: CATALOGUE, by: "replaced" },
  "argument: regexp": { at: CATALOGUE, by: "parted" },
  "argument: function": { at: CATALOGUE, by: "sorted" },
  "argument: map": { at: CATALOGUE, by: "withinKeys" },
  "argument: set": { at: CATALOGUE, by: "within" },
  "argument: array": { at: CATALOGUE, by: "frozenList" },
  "argument: record": { at: CATALOGUE, by: "frozenRecord" },
  "argument: iterable": { at: CATALOGUE, by: "letters" },
  "a form of a library member": { at: "packages/tsir/src/builtins/forms.ts, libCallThrows", by: "larger" },
  "a model of a package": { at: WALKS, by: "succeeds" },
  "a call of a function": { at: WALKS, by: "twiceTwice" },
  "a call of a constant": { at: VALUES, by: "chosen" },
  "a call of a local": { at: VALUES, by: "byLocal" },
  "a function as a value": { at: VALUES, by: "eachTwice" },
  "a constant that may hold a function": { at: VALUES, by: "fromTable" },
}

const KINDS = Object.keys(RULES).flatMap((rule) => (rule.startsWith("argument: ") ? [rule.slice("argument: ".length) as ThrowArgKind] : []))

export interface RulesOf {
  readonly met: ReadonlySet<Rule>
  /** Each call or use that adds no throw by none of the rules: a rule that is missing here. */
  readonly unexplained: readonly string[]
}

function rulesOfCall(expr: TsirExpr, decls: ValueDecls, context: ThrowContext): readonly Rule[] | undefined {
  switch (expr.k) {
    case "call": {
      const callee = String(expr.callee)
      if (decls.functions.has(callee)) return ["a call of a function"]
      if (functionValueThrows(expr, decls).some((site) => site.k === "unknown")) return undefined
      return callee.startsWith("l:") ? ["a call of a local"] : ["a call of a constant"]
    }
    case "var": {
      const sites = functionValueThrows(expr, decls)
      if (sites.length === 0) return []
      if (sites.some((site) => site.k === "unknown")) return undefined
      return decls.functions.has(String(expr.ref)) ? ["a function as a value"] : ["a constant that may hold a function"]
    }
    case "libCall":
      if (builtinRef(expr.model) === undefined) return ["a model of a package"]
      return libCallThrows(expr) === null ? ["a form of a library member"] : undefined
    case "extCall": {
      const rule = builtinCallOf(expr)?.row.facts.throws
      if (rule === undefined || rule.k === "always") return undefined
      if (rule.k !== "when") return [`row: ${rule.k}`]
      const holding = rule.cases.map(({ unless }) => unless.filter((condition) => conditionHolds(condition, expr, context)))
      if (holding.some((conditions) => conditions.length === 0)) return undefined
      return holding.flat().flatMap((condition): readonly Rule[] => {
        const kinds = condition.k === "argOf" ? KINDS.filter((kind) => condition.kinds.includes(kind) && conditionHolds({ ...condition, kinds: [kind] }, expr, context)) : []
        return [`when: ${condition.k}`, ...kinds.map((kind): Rule => `argument: ${kind}`)]
      })
    }
    default:
      return []
  }
}

/** The rules by which each function of `modules` that says so throws nothing. */
export function rulesByFunction(modules: readonly TsirModule[]): ReadonlyMap<string, RulesOf> {
  const program = { modules } as unknown as TsirProgram
  const [decls, context] = [valueDecls(program), programThrowContext(program)]
  const of = (fn: TsirFunction): RulesOf => {
    const met = new Set<Rule>()
    const unexplained: string[] = []
    walkStmts(fn.body, {
      stmt: (statement) => {
        if (statement.k === "throw") unexplained.push(`${fn.id}: a throw`)
      },
      expr: (expr) => {
        const rules = rulesOfCall(expr, decls, context)
        if (rules === undefined) unexplained.push(`${fn.id}: ${expr.k === "extCall" || expr.k === "libCall" ? String(expr.k === "extCall" ? expr.ext : expr.model) : expr.k === "call" ? idName(expr.callee) : expr.k}`)
        else for (const rule of rules) met.add(rule)
      },
    })
    return { met, unexplained }
  }
  return new Map(modules.flatMap((m) => m.functions).filter((fn) => fn.throws === null).map((fn) => [fn.id, of(fn)]))
}

/** The calls in `modules` that throw nothing by a rule that {@link RULES} does not have. */
export const unexplained = (modules: readonly TsirModule[]): readonly string[] => [...rulesByFunction(modules).values()].flatMap((rules) => rules.unexplained)
