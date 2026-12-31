import { Effect } from "effect"
import { fieldValueType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { numberTerm as num, stringTerm as str } from "./scalar-terms.ts"
import { valuePrinter } from "./value-printer.ts"

/** Runs a function of a port in Node and in the emitted Lean (T-P6-240, T-P6-249): Node over a port that records what its operations
 * are given, and Lean over a port that answers the same only to the recorded arguments, read at the types of the operation. */

export type Args = readonly unknown[]
type Fn = (...args: Args) => unknown
type FnType = Extract<TsirType, { readonly k: "fn" }>

/** The arguments a function value is applied to on both sides. */
const PROBES = [{ v: 11, z: 12 }, { v: 13, z: 14 }]

/** The Lean term of an argument of a case. */
const term = (v: unknown, type: TsirType, mod: TsirModule): string =>
  // `givenNamed`'s function: twice the field.
  valuePrinter([mod], { given: (_, at) => (at.k === "fn" ? `(fun b => TsLean.JsNum.mul b.v ${num(2)})` : undefined) })(v, type)

/** The Lean Boolean that `lean`, of type `type`, is the value `v` Node passed. */
function same(lean: string, v: unknown, type: TsirType, mod: TsirModule): string {
  const arm = (pattern: string, test: string): string => `(match ${lean} with | ${pattern} => ${test} | _ => false)`
  switch (type.k) {
    case "num": return `(decide (${lean} = ${num(v)}))`
    case "str": return `(decide (${lean} = ${str(v)}))`
    case "bool": return `(${lean} == ${String(v)})`
    // Any value may be a `void`, so there is nothing to compare.
    case "void": return "true"
    case "undef": return `(decide (${lean} = ()))`
    case "array": {
      const names = (v as Args).map((_, i) => `e${i}`)
      return arm(`[${names.join(", ")}]`, ["true", ...(v as Args).map((e, i) => same(names[i]!, e, type.elem, mod))].join(" && "))
    }
    case "option":
      if (type.none === "both") return v === undefined ? arm(".undef", "true") : v === null ? arm(".null", "true") : arm(".val y", same("y", v, type.some, mod))
      return v === undefined || v === null ? `(Option.isNone ${lean})` : arm("some y", same("y", v, type.some, mod))
    case "fn": return `(match (${lean} ${PROBES.map((p, i) => term(p, type.params[i]!, mod)).join(" ")}).run with | some (.ok r) => decide (r = ${num((v as Fn)(...PROBES))}) | _ => false)`
    case "lib": return `(match (${lean} ()).run with | some (.ok r) => decide (r = ${num(Effect.runSync(v as Effect.Effect<number>))}) | _ => false)`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const variant = decl.variants.find((w) => w.tag === (v as { readonly _tag: string })._tag)!
        return arm(`.${variant.tag as string} y`, same("y", v, { k: "ref", decl: variant.record } as TsirType, mod))
      }
      if (decl?.k === "record") return `(${decl.fields.map((f) => same(`${lean}.${f.name}`, (v as Record<string, unknown>)[f.name], fieldValueType(f), mod)).join(" && ")})`
    }
  }
  throw new Error(`no comparison at ${JSON.stringify(type)}`)
}

export interface Call { readonly op: string; readonly args: Args; readonly answer: string }

/** Node's run over a port whose operations record their arguments and answer by the number of the call. */
function runNode(fn: Fn, tag: unknown, ops: readonly string[], args: Args): { readonly value: string; readonly calls: readonly Call[] } {
  const calls: Call[] = []
  const answer = (op: string) => (...given: Args) => {
    calls.push({ op, args: given, answer: `answer ${calls.length}` })
    return Effect.succeed(calls.at(-1)!.answer)
  }
  const port = Object.fromEntries(ops.map((op) => [op, answer(op)]))
  const value = Effect.runSync(Effect.provideService(fn(...args) as Effect.Effect<string, never, unknown>, tag as never, port as never) as Effect.Effect<string>)
  return { value, calls }
}

/** An operation in Lean: the answer of the recorded call whose arguments it is given, else another string. */
function operation(op: string, type: FnType, calls: readonly Call[], mod: TsirModule): string {
  const names = type.params.map((_, i) => `a${i}`)
  const fixed = type.rest === true ? type.params.length - 1 : type.params.length
  const answers = calls.filter((call) => call.op === op).map((call) => {
    const landed = type.params.map((_, i) => (i < fixed ? call.args[i] : call.args.slice(fixed)))
    return `if ${["true", ...landed.map((v, i) => same(names[i]!, v, type.params[i]!, mod))].join(" && ")} then ${str(call.answer)} else `
  })
  return `(fun ${names.length === 0 ? "_" : names.join(" ")} => pure (TsLean.Lib.Effect.succeed (${answers.join("")}${str("another argument")})))`
}

/** The port a function is run over. */
export interface PortUnderTest {
  readonly mod: TsirModule
  /** The Lean text of `mod`. */
  readonly emitted: string
  /** The module as Node imports it. */
  readonly node: Readonly<Record<string, unknown>>
  /** The export that is the tag, and the key it declares. */
  readonly tag: string
  readonly key: string
  /** The optional operations the port does not have. */
  readonly absent?: readonly string[]
}

const operationsOf = (mod: TsirModule) => (mod.types.find((t) => t.k === "record" && t.name === "Port") as Extract<TsirModule["types"][number], { readonly k: "record" }>).fields

/** The operations the port of `at` has. */
export const presentOperations = (at: PortUnderTest): readonly string[] => operationsOf(at.mod).map((f) => f.name).filter((name) => at.absent?.includes(name) !== true)

/** The `#guard` that the Lean function `name` answers what Node's does for `args`, and the operations that Node called. `change` edits a
 * recorded call before Lean's port answers to it (a control). */
export function portGuard(at: PortUnderTest, name: string, args: Args, change: (call: Call) => Call = (call) => call): { readonly text: string; readonly calls: readonly Call[] } {
  const { mod } = at
  const { value, calls } = runNode(at.node[name] as Fn, at.node[at.tag], presentOperations(at), args)
  const fields = operationsOf(mod).map((f) => {
    const answers = operation(f.name, f.type as FnType, calls.map(change), mod)
    return `«${f.name}» := ${!f.optional ? answers : at.absent?.includes(f.name) === true ? "none" : `some ${answers}`}`
  })
  const params = mod.functions.find((f) => f.name === name)!.params
  const call = `(${name}${at.emitted.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${params.map((p, i) => term(args[i], p.type, mod)).join(" ")})`
  return { calls, text: `#guard (match ${call}.run with | some (.ok computation) => (match (computation { «${at.key}» := { ${fields.join(", ")} } }).run with | some (.ok v) => decide (v = ${str(value)}) | _ => false) | _ => false)` }
}
