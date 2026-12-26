/** The operands of an opaque external in the emitted Lean (T-P6-293; EL-COMP-013 §3). `externalOperands`
 * (`@ts-lean/tsir/builtins`) judges them, for the front end and for the translator: this file emits its checks
 * (`lean/TsLean/External.lean`), so that the constant is never applied to a value whose encoding dropped something the
 * member reads, and gives the details a call fixes to the constant's name (`externals.ts`). */
import type { TsirType } from "@ts-lean/tsir"
import type { externalOperands, ExternalCall, OperandCheck, OperandIndex, OperandLoss } from "@ts-lean/tsir/builtins"
import { iteratedList } from "./expr.ts"
import type { FixedDetails } from "./externals.ts"
import { mangleIdent } from "./names.ts"
import { refuse } from "./refusal.ts"
import type { DeclarationScope } from "./scope.ts"
import { memberTagOf, typeofCtorName, typeofUnionOf } from "./typeof-unions.ts"
import { asFnName, unionOf } from "./unions.ts"

type Operands = ReturnType<typeof externalOperands>

/** The details the call fixes, or `undefined` when it fixes none. */
export function fixedDetails(operands: Operands): FixedDetails | undefined {
  const of = (operand: Operands["args"][number] | undefined): string | undefined => (operand !== undefined && "check" in operand && operand.fixed ? operand.fixed : undefined)
  const [receiver, args] = [of(operands.receiver), operands.args.map(of)]
  return receiver === undefined && args.every((text) => text === undefined) ? undefined : { receiver, args }
}

const LOST: Readonly<Record<OperandLoss, string>> = {
  zeroSign: "the sign of a zero",
  keys: "the keys of an object",
  object: "the identity and the state of an object",
  code: "the text of a function and what it does outside the model",
  uninterpreted: "a value the model does not look into",
}

/** Component `i` of a tuple of `n`, a right-nested product: the last one is `.2` of the pair before it. */
const tuplePart = (value: string, i: number, n: number): string => (n === 1 ? value : `${value}${".2".repeat(i)}${i < n - 1 ? ".1" : ""}`)

/** `check` as a Lean function of the operand. */
function checkTerm(check: OperandCheck, ctx: DeclarationScope): string {
  const term = (inner: OperandCheck): string => checkTerm(inner, ctx)
  /** `do` over the parts of a value that need a check, in order. */
  const parts = (checks: readonly OperandCheck[], part: (value: string, i: number) => string): string => {
    const value = ctx.names.fresh("v")
    return `(fun ${value} => do ${checks.flatMap((c, i) => (c.k === "none" ? [] : [`${term(c)} ${part(value, i)}`])).join("; ")})`
  }
  switch (check.k) {
    case "none":
      return "TsLean.External.exact"
    case "num":
      return check.sign ? "TsLean.External.signed" : "TsLean.External.whole"
    case "each":
      return `(TsLean.External.each ${term(check.elem)})`
    case "items":
      return `(TsLean.External.items [${check.items.map(term).join(", ")}])`
    case "tuple":
      return parts(check.items, (value, i) => tuplePart(value, i, check.items.length))
    case "fields":
      return parts(check.fields.map((f) => f.check), (value, i) => `${value}.${mangleIdent(check.fields[i]!.name)}`)
    case "option":
      return `(TsLean.External.${check.none === "both" ? "nilable" : "present"} ${term(check.some)})`
    case "pairs":
      return `(TsLean.External.each (TsLean.External.first ${term(check.first)}))`
    case "map":
      return `(TsLean.External.entries ${keyTerm(check.key, ctx)} ${term(check.value)})`
    case "set":
      return `(TsLean.External.values ${keyTerm(check.key, ctx)})`
    case "variant": {
      const union = unionOf({ k: "ref", decl: check.union } as TsirType, ctx.program.facts.types)!
      const value = ctx.names.fresh("u")
      return `(fun ${value} => TsLean.External.present ${term(check.check)} (${asFnName(ctx.lean, union, check.tag)} ${value}))`
    }
    case "sum": {
      const decls = ctx.program.facts.types
      const union = typeofUnionOf({ k: "ref", decl: check.union } as TsirType, decls)!
      const [value, held] = [ctx.names.fresh("u"), ctx.names.fresh("v")]
      const arms = check.members.flatMap(({ type, check: member }) => (member.k === "none" ? [] : [`| ${typeofCtorName(ctx.lean, union, memberTagOf(type, decls)!)} ${held} => ${term(member)} ${held}`]))
      // A wildcard only for members that need no check: Lean rejects a redundant alternative.
      return `(fun ${value} => match ${value} with ${arms.join(" ")}${arms.length < check.members.length ? " | _ => pure ()" : ""})`
    }
    default:
      return refuse("TSL-E500", "a callback held by an operand of an external call has no emission")
  }
}

/** The check of a key (`TsLean.JsKey`, whatever the key type): its number check, whichever member of a union holds it. */
function keyTerm(check: OperandCheck, ctx: DeclarationScope): string {
  const num = check.k === "sum" ? check.members.map((m) => m.check).find((c) => c.k !== "none") : check
  return num === undefined || num.k === "none" ? "TsLean.External.exact" : `(TsLean.External.key ${checkTerm(num, ctx)})`
}

/** The operands `receiver` and `args` (their terms, evaluated) as the constant is applied to them, after the bindings that
 * stop the run at a value it may not be applied to: first the values, then the callbacks, which are run on them. */
export function checkedOperands(call: ExternalCall, operands: Operands, terms: { readonly receiver: string | null; readonly args: readonly string[] }, ctx: DeclarationScope): { readonly bindings: readonly string[]; readonly receiver: string | null; readonly args: readonly string[] } {
  const bindings: string[] = []
  const bind = (base: string, applied: string): string => {
    const name = ctx.names.fresh(base)
    bindings.push(`let ${name} ← ${applied}`)
    return name
  }
  const checkOf = (operand: Operands["args"][number] | undefined): OperandCheck => {
    if (operand === undefined) return { k: "none" }
    if ("lost" in operand) return refuse("TSL-E500", `the external call \`${call.ext}\` has no emission: it may read ${LOST[operand.lost]}, which its Lean operand does not have (T-P6-293; the front end refuses it, TSL-E214)`)
    return operand.check
  }
  const isCallback = (check: OperandCheck): boolean => check.k === "calls" || check.k === "callsOn" || check.k === "folds" || check.k === "compares"
  const value = (check: OperandCheck, term: string): string => (check.k === "none" || isCallback(check) ? term : bind("operand", `TsLean.External.kept ${term} ${checkTerm(check, ctx)}`))
  const receiver = terms.receiver === null ? null : value(checkOf(operands.receiver), terms.receiver)
  const checks = operands.args.map(checkOf)
  const values = checks.map((check, i) => value(check, terms.args[i]!))
  const at = (index: OperandIndex): string => (index === "receiver" ? receiver! : values[index]!)
  /** What an iteration of the operand gives, as a list. The receiver of a member with a callback is an array. */
  const listAt = (index: OperandIndex): string => {
    if (index === "receiver") return receiver!
    const type = call.args[index]!.type
    if (type.k === "tuple") return `[${type.elems.map((_, i) => tuplePart(values[index]!, i, type.elems.length)).join(", ")}]`
    return iteratedList(values[index]!, type.k === "lit" ? { k: "str" } : type)
  }
  const answer = (check: OperandCheck): string => (check.k === "none" ? "" : ` ${checkTerm(check, ctx)}`)
  const args = checks.map((check, i) => {
    const f = values[i]!
    if (check.k === "calls") return bind("callback", `TsLean.External.called${check.params} ${listAt(check.of)} ${f}${answer(check.answer)}`)
    if (check.k === "callsOn") return bind("callback", `TsLean.External.calledOn${check.params} ${at(check.of)} ${f}${answer(check.answer)}`)
    if (check.k === "folds") return bind("callback", `TsLean.External.${check.init === null ? "reduced" : "folded"}${check.params} ${check.right} ${at("receiver")} ${check.init === null ? "" : `${at(check.init)} `}${f}`)
    if (check.k === "compares") return bind("callback", check.optional ? `TsLean.External.given ${f} (TsLean.External.compared${check.params} ${at("receiver")})` : `TsLean.External.compared${check.params} ${at("receiver")} ${f}`)
    return f
  })
  return { bindings, receiver, args }
}
