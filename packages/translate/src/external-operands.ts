/** The operands of an opaque external in the emitted Lean (T-P6-293; EL-COMP-013 §3). `externalOperands`
 * (`@ts-lean/tsir/builtins`) judges them, for the front end and for the translator: this file emits its checks
 * (`lean/TsLean/External.lean`), so that the constant is never applied to a value whose encoding dropped something the
 * member reads, and gives the details a call fixes to the constant's name (`externals.ts`). */
import { unaliased, type TsirType } from "@ts-lean/tsir"
import type { CallbackArgument, CallsOver, externalOperands, ExternalCall, OperandCheck, OperandIndex, OperandLoss } from "@ts-lean/tsir/builtins"
import { conversion } from "./convert.ts"
import { iteratedList, tyOf } from "./expr.ts"
import type { FixedDetails } from "./externals.ts"
import { mangleIdent } from "./names.ts"
import { refuse, TranslatorRefusal } from "./refusal.ts"
import type { DeclarationScope } from "./scope.ts"
import { memberTagOf, typeofCtorName, typeofUnionOf } from "./typeof-unions.ts"
import { asFnName, unionOf } from "./unions.ts"

type Operands = ReturnType<typeof externalOperands>

/** The details the call and its types fix, or `undefined` when they fix none. */
export function fixedDetails(operands: Operands): FixedDetails | undefined {
  const of = (operand: Operands["args"][number] | undefined): string | undefined => (operand !== undefined && "check" in operand && operand.fixed ? operand.fixed : undefined)
  const [receiver, args, result] = [of(operands.receiver), operands.args.map(of), of(operands.result)]
  return [receiver, ...args, result].every((text) => text === undefined) ? undefined : { receiver, args, result }
}

const LOST: Readonly<Record<OperandLoss, string>> = {
  zeroSign: "the sign of a zero",
  keys: "the keys of an object",
  object: "the identity and the state of an object",
  code: "the text of a function and what it does outside the model",
  uninterpreted: "a value the model does not look into",
}

const paren = (type: string): string => (/\s/.test(type) && !type.startsWith("(") ? `(${type})` : type)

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
    if ("lost" in operand) return refuse("TSL-E500", `the external call \`${call.ext}\` has no emission: it may read ${LOST[operand.lost]}, which its Lean form does not have (T-P6-293; the front end refuses it, TSL-E214)`)
    return operand.check
  }
  const isCallback = (check: OperandCheck): boolean => check.k === "calls" || check.k === "folds" || check.k === "compares"
  const value = (check: OperandCheck, term: string): string => (check.k === "none" || isCallback(check) ? term : bind("operand", `TsLean.External.kept ${term} ${checkTerm(check, ctx)}`))
  const receiver = terms.receiver === null ? null : value(checkOf(operands.receiver), terms.receiver)
  checkOf(operands.result)
  const checks = operands.args.map(checkOf)
  const values = checks.map((check, i) => value(check, terms.args[i]!))
  const at = (index: OperandIndex): string => (index === "receiver" ? receiver! : values[index]!)
  const typeAt = (index: OperandIndex): TsirType => {
    const type = unaliased((index === "receiver" ? call.receiver! : call.args[index]!).type, ctx.program.facts.types)
    return type.k === "option" ? type.some : type
  }
  /** `value` of the type `from` where the callback takes one of the type `to`: the refusal of the conversion, or of one that reads a key as absent. */
  const landed = (value: string, from: TsirType, to: TsirType): string => {
    const found = conversion(from, to, { rule: "parameter", path: `the elements \`${call.ext}\` hands to its callback`, calling: true }, ctx)
    if (found instanceof TranslatorRefusal) throw found
    if (found.k === "identity") return value
    return found.k === "term" && found.absent.length === 0 ? found.apply(value) : refuse("TSL-E512", `an element \`${call.ext}\` hands to its callback converts through a position nothing checks for an excess key`)
  }
  /** The elements a callback is called for, as a list. */
  const listOf = (over: Exclude<CallsOver, { readonly k: "once" }>): string => {
    if (over.k === "iteration") {
      const type = typeAt(over.of)
      return iteratedList(at(over.of), type.k === "lit" ? { k: "str" } : type)
    }
    if (over.k === "matches") return `(TsLean.External.positions ${over.all} ${at("receiver")} ${at(over.pattern)})`
    const tuple = typeAt(over.of).k === "tuple"
    const elements = over.keys.map(({ name, type }) => (over.elem === null ? "()" : landed(tuple ? tuplePart(at(over.of), Number(name), over.keys.length) : `${at(over.of)}.${mangleIdent(name)}`, type, over.elem)))
    // Nothing else gives the type of the elements of an empty list.
    if (over.k === "members") return elements.length === 0 ? `([] : List ${paren(over.elem === null ? "Unit" : tyOf(over.elem, ctx))})` : `[${elements.join(", ")}]`
    const absent = over.elem === null ? "()" : landed("()", { k: "undef" }, over.elem)
    return bind("elements", `TsLean.External.indices ${at(over.of)}.length [${elements.map((element, i) => `(${over.keys[i]!.name}, ${element})`).join(", ")}] ${absent}`)
  }
  /** One call of the callback as a function of the callback and of what the call is made for, each named only where it is taken. */
  const calling = (taken: readonly CallbackArgument[], made: readonly CallbackArgument[]): string => {
    const names = new Map<string, string>()
    const nameOf = (what: string, base: string): string => names.get(what) ?? names.set(what, ctx.names.fresh(base)).get(what)!
    const f = ctx.names.fresh("f")
    const args = taken.map((arg) => {
      if (typeof arg === "object") return at(arg.operand)
      if (arg === "undefined") return "()"
      if (arg === "emptyKey") return "(TsLean.JsString.ofUtf16 \"\")"
      const name = nameOf(arg === "entryKey" || arg === "entryValue" ? "element" : arg, arg === "index" ? "i" : "x")
      return arg === "entryKey" ? `${name}.1` : arg === "entryValue" ? `${name}.2` : name
    })
    return `(fun ${[f, ...made.map((what) => names.get(what as string) ?? "_")].join(" ")} => ${f} ${args.length === 0 ? "()" : args.join(" ")})`
  }
  const answer = (check: OperandCheck): string => (check.k === "none" ? "" : ` ${checkTerm(check, ctx)}`)
  const args = checks.map((check, i) => {
    /** `run` is applied to the callback; one that may be absent is run when it is there. */
    const run = (optional: boolean, applied: (f: string) => string): string => {
      if (!optional) return bind("callback", applied(values[i]!))
      const f = ctx.names.fresh("f")
      return bind("callback", `TsLean.External.given ${values[i]!} (fun ${f} => ${applied(f)})`)
    }
    if (check.k === "calls") {
      const { over } = check
      if (over.k === "once") return run(check.optional, (f) => `TsLean.External.calledOnce ${f} ${calling(check.args, [])}${answer(check.answer)}`)
      const list = listOf(over)
      return run(check.optional, (f) => `TsLean.External.called ${list} ${f} ${calling(check.args, ["element", "index"])}${answer(check.answer)}`)
    }
    if (check.k === "folds") return run(false, (f) => `TsLean.External.${check.init === null ? "reduced" : "folded"} ${check.right} ${at("receiver")} ${check.init === null ? "" : `${at(check.init)} `}${f} ${calling(check.args, ["accumulator", "element", "index"])}`)
    if (check.k === "compares") return run(check.optional, (f) => `TsLean.External.compared ${at("receiver")} ${f} ${calling(check.args, ["element", "other"])}`)
    return values[i]!
  })
  return { bindings, receiver, args }
}
