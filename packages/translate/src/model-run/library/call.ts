import type { TsirType, Walk } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"
import { NODE_COST } from "../costs.ts"
import type { Nesting } from "../costs.ts"
import { int } from "../numbers.ts"
import type { Num } from "../numbers.ts"
import type { Run } from "../run.ts"
import { fail, Undecided } from "../stops.ts"
import { isArr, isFn, isNum } from "../values.ts"
import type { Fn, Frame, Value } from "../values.ts"

/** One library call of the run, and what a row of the table (`library/table.ts`) is. */

/** One library call of the run, its receiver and arguments evaluated and its own bind charged: what a row works from. */
export class ReferenceCall {
  readonly run: Run
  readonly form: FormId
  readonly receiver: Value
  readonly args: readonly Value[]
  readonly fr: Frame
  /** The source position, for the message of a failure. */
  readonly where: string
  /** The type of the call: on an optional chain, with the chain's `undefined`. */
  readonly type: TsirType
  /** The call stands in the text of a module constant, not of a function (`facade.ts#FacadeCall.inConstant`). */
  readonly inConstant: boolean

  constructor(run: Run, form: FormId, receiver: Value, args: readonly Value[], fr: Frame, where: string, type: TsirType, inConstant: boolean) {
    this.run = run
    this.form = form
    this.receiver = receiver
    this.args = args
    this.fr = fr
    this.where = where
    this.type = type
    this.inConstant = inConstant
  }

  /** `v`, an element a callback kept, at the `type` the call gives it: when the callback is a type predicate the emission
   * narrows it (`expr.ts#predicateNarrowing`), and a claim that is false of it fails (T-P6-161). */
  claimed(v: Value, type: TsirType): Value {
    return this.run.holds(v, type) ? v : fail("unsupported", `an element kept by the type predicate of \`${this.form}\` at ${this.where} (narrowed to a type it does not have)`)
  }

  /** The elements of the receiver, an array. */
  list(): readonly Value[] {
    if (isArr(this.receiver)) return this.receiver.a
    throw new Undecided(`the library call \`${this.form}\` on a value that is not an array`)
  }

  callback(): Fn {
    const f = this.args[0]
    if (!isFn(f)) throw new Undecided(`the library call \`${this.form}\` with a callback that is not a function value`)
    return f
  }

  /** Run the callback over the list. `build`: how deep an element nests behind those after it. `extra` gives the arguments before
   * the index, the element last; the first of two is what the callback answered before. */
  *each(f: Fn, xs: readonly Value[], build: number, withIndex: boolean, extra: (x: Value) => readonly Value[], visit: (result: Value, x: Value) => boolean): Walk<void> {
    const listed = this.run.deferred
    let answered = listed
    let all = listed
    for (let i = 0; i < xs.length; i++) {
      this.run.spend(NODE_COST)
      const args = extra(xs[i])
      const held = [...(args.length > 1 ? [answered] : []), listed].map((deferred) => ({ deferred, unread: 0 }))
      const result = yield* this.run.call(f, [...args, ...(withIndex ? [int(BigInt(i))] : [])], { depth: this.fr.depth + build * (i + 1) }, held)
      answered = this.run.deferred
      all = Math.max(all, answered)
      this.run.deferred = all
      if (visit(result, xs[i])) return
    }
  }

  /** The list of the call, or `n` elements, is gone through, each nested behind those after it by `build`. */
  walk(n: number, build = 0): void {
    this.run.walk(n)
    this.run.note(this.fr.depth + build * n)
  }

  /** The arguments, all numbers. */
  nums(): readonly Num[] {
    return this.args.map((a) => {
      if (!isNum(a)) throw new Undecided(`\`${this.form}\` over a value that is not a number`)
      return a
    })
  }

  /** The first argument, a number. */
  num1(): Num {
    const [a] = this.nums()
    if (a === undefined) throw new Undecided(`\`${this.form}\` without an argument`)
    return a
  }
}

export type Answer = (call: ReferenceCall) => Value
/** The answer of a form that calls a function it is given. */
export type Calling = (call: ReferenceCall) => Walk<Value>

/** The reference evaluation of one call form: what it answers, and how deep the form nests on what it is given, beside what `answer`
 * itself puts off where that depends on the arguments. */
interface RowFacts {
  readonly nests: Nesting
  /** What the form looks at to answer: the list it goes through, or the kind of each number. */
  readonly looks?: "receiver" | "arguments"
}
export type ReferenceRow = RowFacts & ({ readonly answer: Answer } | { readonly calls: Calling })

export const row = (answer: Answer, nests: Nesting, looks?: ReferenceRow["looks"]): ReferenceRow => ({ answer, nests, ...(looks === undefined ? {} : { looks }) })
export const callingRow = (calls: Calling, nests: Nesting, looks?: ReferenceRow["looks"]): ReferenceRow => ({ calls, nests, ...(looks === undefined ? {} : { looks }) })

/** A call form with no reference evaluation: the run that calls it stops undecided, with this reason. */
export interface Undecidable {
  readonly undecidable: string
}

export function noReference(form: string): Undecidable {
  return { undecidable: `the library call \`${form}\` (no reference row)` }
}
