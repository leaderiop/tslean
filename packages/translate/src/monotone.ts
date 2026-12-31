import { exprParts, idName, stmtParts, unaliased } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirFunction, TsirPart, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { FunctionEmission } from "./funs.ts"
import { rootOf } from "./dead-functions.ts"
import type { DeclRefusal, ProgramIndex } from "./program.ts"
import { blamedOnce } from "./defects.ts"
import type { Defect } from "./defects.ts"

/** What Lean needs to accept a recursive function that is used as a value (T-P6-358).
 *
 * A recursive function is a `partial_fixpoint`: Lean must prove its body monotone in the recursive calls. A call of the
 * function is; the function as a VALUE is where every use of the value ends in a call. The library's callback takers have
 * that lemma. A function of the program that takes a callback has it only where the module states it
 * (`tsl_monotone app {ε} (f _)`, `lean/TsLean/Monotone.lean`), and Lean's own proof does not follow a local that holds the
 * function (`partial_fixpoint monotonicity by tsl_mono` does).
 *
 * This module follows the value through the TSIR, by one rule for the recursive function and for the parameters it is given
 * to: a value that calls a recursive function (the function itself, a lambda that calls it, a local or a field of a local
 * record that holds one) may be called, chosen by a condition, named, and given to a parameter that obeys the rule. Any
 * other use has no monotone meaning (two different functions are not in order inside a list or a result), and Lean would
 * reject the module: the function is refused, with the use.
 *
 * What Lean proves is the emitted text, so a use is one the text has: an operand of a test its type decides is not in it
 * ({@link FunctionEmission.unread}), and a function the body holds and never uses is not in the body any more (`dead-functions.ts`). */

/** A value that stands for a recursive function: a function, or a record whose named fields are. */
type Held = { readonly fields: ReadonlyMap<string, Held> | null }
const FUNCTION: Held = { fields: null }

/** What one body does with the recursive functions `group` and the parameters `given`. */
interface Uses {
  /** The parameters of the program's functions it gives one to: `[function, position]`. */
  readonly takers: ReadonlyMap<string, ReadonlySet<number>>
  /** A use that is not monotone: a phrase after "is" (`returned`). */
  readonly problem: string | null
  /** It names one, or chooses one: Lean's own proof does not follow it (nor a `match` on a local: {@link matchesLocal}). */
  readonly named: boolean
}

export interface RecursiveUses {
  /** The recursive functions Lean cannot define. */
  readonly refusals: ReadonlyMap<string, DeclRefusal>
  /** The recursive functions whose monotonicity `tsl_mono` proves. */
  readonly named: ReadonlySet<string>
  /** The functions a recursive one is given to: for each parameter, whether it is given there. (None reads the clock, whose reads
   * are a parameter in Lean: the recursive function would read it too, and one that does is no value.) */
  readonly takers: ReadonlyMap<string, readonly boolean[]>
}

const isFunction = (program: ProgramIndex, type: TsirType): boolean => unaliased(type, { resolve: (id) => program.facts.types.get(id) }).k === "fn"

/** A name, or a function written in place. */
const isName = (e: TsirExpr): boolean => e.k === "var" || e.k === "lambda"

const NONE: ReadonlySet<string> = new Set()
const NOTHING: ReadonlySet<TsirExpr> = new Set()

/** Whether `lines` match a local bound by `let x := …`. Lean's own proof takes such a `match` apart only where the local has no value:
 * a parameter, or one bound by `←`. */
function matchesLocal(emitted: readonly string[]): boolean {
  const lines = emitted.flatMap((line) => line.split("\n"))
  const bound = new Set<string>()
  return lines.some((line, at) => {
    if (/^\s*for .* do$/.test(line) && returnsWithState(lines, at)) return true
    const local = /^\s*let (?:mut )?(\S+) (?:: .*)?:= /.exec(line)?.[1]
    if (local !== undefined) bound.add(local)
    const matched = /\bmatch (\S+) with$/.exec(line)?.[1]
    return matched !== undefined && bound.has(matched)
  })
}

/** Whether the loop at `lines[at]` gives a local another value and has a \`return\`: what \`do\` makes of one is a \`match\` on a local that
 * holds the first part of what the loop gives. */
function returnsWithState(lines: readonly string[], at: number): boolean {
  const indent = (line: string): number => line.search(/\S/)
  const end = lines.findIndex((line, i) => i > at && indent(line) <= indent(lines[at]!))
  const body = lines.slice(at + 1, end < 0 ? undefined : end)
  return body.some((line) => /^\s*return\b/.test(line)) && body.some((line) => /^\s*\S+ := /.test(line))
}

type Emitted = ReadonlyMap<string, Pick<FunctionEmission, "source" | "unread" | "chosenByStep" | "lines">>

/** `emitted`: the emission of each function that has one. */
export function recursiveUses(program: ProgramIndex, emitted: Emitted, defects: ReadonlyMap<string, Defect> = new Map()): RecursiveUses {
  // The source of the lines, whose nodes are the ones the emission notes. A function without lines is refused already.
  const functions = new Map(program.modules.flatMap((m) => m.functions.map((f) => [f.id as string, emitted.get(f.id as string)?.source ?? f] as const)))
  const groups = new Map(program.modules.flatMap((m) => program.emitOrder(m.path).filter((g) => g.recursive).flatMap((g) => g.members.map((id) => [id, new Set(g.members)] as const))))
  const groupOf = (id: string): ReadonlySet<string> => groups.get(id) ?? NONE

  /** What `taker` does with its parameter at `position`. */
  const memo = new Map<string, Uses>()
  const usesOf = (taker: string, position: number): Uses => {
    const key = `${position} ${taker}`
    const known = memo.get(key)
    if (known !== undefined) return known
    const uses = usesIn(functions.get(taker)!, NONE, new Set([position]), functions, emitted, program)
    memo.set(key, uses)
    return uses
  }

  const refusals = new Map<string, DeclRefusal>()
  const named = new Set<string>()
  const given = new Map<string, Set<number>>()
  // What is asked for one of them is asked again for each other that needs it, so an error of ours is that of `id` alone.
  for (const [id, group] of groups) blamedOnce(id, program.declaration(id)!.module, defects, () => {
    const fn = functions.get(id)
    // A constant on the cycle is refused itself, and with it every member.
    if (fn === undefined || [...group].some((member) => !functions.has(member))) return
    const own = usesIn(fn, group, new Set(), functions, emitted, program)
    let problem = own.problem === null ? null : `it is ${own.problem}`
    // A function cannot be given to one that is defined with it: that one has no lemma yet.
    for (const taker of own.takers.keys()) if (group.has(taker)) problem ??= `it is given to \`${idName(taker)}\`, which is defined together with it`
    const reached = new Map<string, Set<number>>()
    const checked = new Set<string>()
    const check = (taker: string, position: number, where: string): void => {
      const key = `${position} ${taker}`
      if (checked.has(key)) return
      checked.add(key)
      const uses = usesOf(taker, position)
      if (uses.problem !== null) problem ??= `it is given to ${where} ${uses.problem}`
      // A call of its own group is the induction's.
      visit([...uses.takers].filter(([next]) => !groupOf(taker).has(next)))
    }
    const visit = (found: Iterable<readonly [string, ReadonlySet<number>]>): void => {
      for (const [taker, positions] of found) {
        reached.set(taker, new Set([...(reached.get(taker) ?? []), ...positions]))
        for (const position of positions) check(taker, position, `\`${idName(taker)}\`, where it is`)
        // The induction takes a recursive function and its group as one, in every parameter that is a callback.
        for (const member of groupOf(taker)) {
          functions.get(member)?.params.forEach((p, i) => {
            if (isFunction(program, p.type)) check(member, i, `\`${idName(taker)}\`, which is recursive: \`${p.name}\` of \`${idName(member)}\` is`)
          })
        }
      }
    }
    if (problem === null) visit(own.takers)
    if (problem !== null) {
      refusals.set(id, { code: "TSL-E500", detail: `is recursive and is used as a value: ${problem}. Lean defines a recursive function (\`partial_fixpoint\`) only where every use of it ends in a call of it` })
      return
    }
    if (own.named || matchesLocal(emitted.get(id)?.lines ?? [])) named.add(id)
    for (const [taker, positions] of reached) {
      given.set(taker, new Set([...(given.get(taker) ?? []), ...positions]))
    }
  })
  const takers = new Map([...given].map(([id, positions]) => [id, functions.get(id)!.params.map((_, i) => positions.has(i))] as const))
  return { refusals, named, takers }
}

function usesIn(fn: TsirFunction, group: ReadonlySet<string>, given: ReadonlySet<number>, functions: ReadonlyMap<string, TsirFunction>, emitted: Emitted, program: ProgramIndex): Uses {
  const { unread, chosenByStep } = emitted.get(String(fn.id)) ?? { unread: NOTHING, chosenByStep: NOTHING }
  const takers = new Map<string, Set<number>>()
  const locals = new Map<string, Held>()
  let problem: string | null = null
  let named = false
  // Whether what was read since the flag was cleared runs or holds a recursive function.
  let touched = false
  const bad = (what: string): undefined => {
    problem ??= what
    return undefined
  }
  const read = (held: Held | undefined): Held | undefined => {
    if (held !== undefined) touched = true
    return held
  }
  /** Every part of `node` in turn; a value that stands for a recursive function has no place in one. */
  const parts = (list: ReturnType<typeof exprParts>, what: string): void => {
    for (const part of list) {
      if (Array.isArray(part)) block(part as readonly TsirStmt[])
      else if (value(part as TsirExpr) !== undefined) bad(what)
    }
  }

  /** Whether `run` reads one: what a function that is made there does when it is called. */
  const holds = (run: () => void): boolean => {
    const before = touched
    touched = false
    run()
    const held = touched
    touched ||= before
    return held
  }

  /** The operand of a test its type decides: the text of the test does not have the value. A name, a function written in place, a list or
   * a record of them, one of two and a field are in no line; what runs is, and so is a value a step gives first. */
  const dropped = (e: TsirExpr): void => {
    if (isName(e)) return
    if (e.k === "array" || e.k === "object") (exprParts(e) as readonly TsirExpr[]).forEach(dropped)
    else if (e.k === "field") dropped(e.obj)
    else if (e.k === "cond" && !chosenByStep.has(e)) parts([e.test], "used as a value")
    else if (valueOf(e) !== undefined) bad("what a step of a test gives")
  }

  const value = (e: TsirExpr): Held | undefined => {
    if (unread.has(e)) {
      dropped(e)
      return undefined
    }
    return valueOf(e)
  }
  const valueOf = (e: TsirExpr): Held | undefined => {
    switch (e.k) {
      case "var":
        return read(group.has(String(e.ref)) ? FUNCTION : locals.get(String(e.ref)))
      case "lambda":
        return holds(() => {
          if (Array.isArray(e.body)) block(e.body as readonly TsirStmt[])
          else if (value(e.body as TsirExpr) !== undefined) bad("returned")
        }) ? FUNCTION : undefined
      case "cond": {
        parts([e.test], "used as a value")
        const [then, otherwise] = [value(e.then), value(e.else)]
        const held = then ?? otherwise
        if (held === undefined) return undefined
        if (chosenByStep.has(e)) return bad("one of two values a step chooses from")
        if (then?.fields != null || otherwise?.fields != null) return bad("kept in one of two records")
        named = true
        return FUNCTION
      }
      case "field": {
        return value(e.obj)?.fields?.get(e.name)
      }
      case "object": {
        const fields = new Map<string, Held>()
        for (const f of e.fields) {
          const held = value(f.value)
          if (held !== undefined) fields.set(f.name, held)
        }
        return fields.size === 0 ? undefined : { fields }
      }
      case "call": {
        const callee = String(e.callee)
        const own = group.has(callee) || locals.has(callee)
        const taker = functions.get(callee)
        e.args.forEach((arg, i) => {
          const held = value(arg)
          if (held === undefined) return
          const param = taker?.params[i]
          if (taker === undefined || param === undefined) bad(locals.has(callee) ? "given to another recursive function" : `given to \`${idName(callee)}\`, which is a value itself`)
          else if (held.fields !== null) bad(`given in a record to \`${taker.name}\``)
          else if (!isFunction(program, param.type)) bad(`given to \`${taker.name}\` as a value that is not a function in its type`)
          else takers.set(callee, (takers.get(callee) ?? new Set()).add(i))
        })
        if (own) touched = true
        return undefined
      }
      case "libCall": {
        if (e.receiver !== null) parts([e.receiver], "the receiver of a call")
        const row = builtinCallOf(e)?.row
        const held = e.args.map(value)
        // A call of the Effect library (no row of the catalogue) makes a value that calls the function when it is run.
        if (row === undefined) return held.every((arg) => arg === undefined) ? undefined : bad("called in an Effect value")
        // A callback of the member; the replacement function of `replace` and `replaceAll` is one by its form.
        const isCallback = (i: number): boolean => row.facts.callbacks.some((c) => c.arg === i) || (e.form?.endsWith(":fn") === true && i === 1)
        if (held.some((arg, i) => arg !== undefined && !isCallback(i))) bad(`given to \`${idName(String(e.model))}\``)
        return undefined
      }
      case "extCall":
        parts(exprParts(e), `given to \`${idName(String(e.ext))}\`, which the library does not model`)
        return undefined
      case "array":
        parts(exprParts(e), "kept in a list")
        return undefined
      default:
        parts(exprParts(e), "used as a value")
        return undefined
    }
  }

  /** The local `id` is `given` from here to the end of its block. */
  const hold = (id: string, type: TsirType, given: TsirExpr | null): void => {
    const held = given === null ? undefined : value(given)
    locals.delete(id)
    if (held === undefined) return
    // In an option or a union it is wrapped.
    if (held.fields === null && !isFunction(program, type)) return bad("held by a local that may be no function")
    named = true
    locals.set(id, held)
  }
  /** `here`: the locals the block of `s` has declared, with their types. */
  const statement = (s: TsirStmt, here: Map<string, TsirType>): void => {
    switch (s.k) {
      case "let":
        here.set(String(s.id), s.type)
        return hold(String(s.id), s.type, s.init)
      case "assign": {
        // In the block that declares it, another value is another `let`. Out of a branch, a loop or a `try` it is handed on, and Lean
        // must say what each way gives.
        const type = s.target.k === "local" ? here.get(rootOf(s)) : undefined
        if (type !== undefined) return hold(rootOf(s), type, s.value)
        parts(stmtParts(s), "assigned")
        if (locals.has(rootOf(s))) bad("held by a variable that is assigned")
        return
      }
      case "return":
        if (s.value !== null) parts([s.value], "returned")
        return
      default:
        parts(stmtParts(s), "used as a value")
    }
  }
  const block = (statements: readonly TsirStmt[]): void => {
    const here = new Map<string, TsirType>()
    for (const s of statements) statement(s, here)
  }

  fn.params.forEach((p, i) => {
    if (given.has(i)) locals.set(String(p.id), FUNCTION)
  })
  block(fn.body)
  return { takers, problem, named }
}
