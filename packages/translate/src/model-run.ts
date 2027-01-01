import { walked, walkExpr } from "@ts-lean/tsir"
import type { TsirConst, TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { conversion, declaredIndexKeepsOption, siteOf } from "./convert.ts"
import type { LeanNames } from "./lean-names.ts"
import type { ProgramIndex } from "./program.ts"
import { jsStringTerm, textElements, TEXT_PIECE, TEXT_WHOLE, utf8Length } from "./print.ts"
import { TranslatorRefusal } from "./refusal.ts"
import { blockedBy, callFunction, THROWS } from "./model-run/calls.ts"
import { holds } from "./model-run/claims.ts"
import { reference, TERM_BIND_COST, TERM_COST } from "./model-run/costs.ts"
import { ReadTexts } from "./model-run/counters.ts"
import { flowsOf, questionScope } from "./model-run/questions.ts"
import { ev } from "./model-run/evaluation.ts"
import { FORMS } from "./model-run/expr/table.ts"
import { Run } from "./model-run/run.ts"
import type { Constants } from "./model-run/run.ts"
import { Blocked, Fail, TooDear, Undecided } from "./model-run/stops.ts"
import { Scope } from "./model-run/values.ts"
import type { Value } from "./model-run/values.ts"

export {
  WORK_BUDGET, NODE_COST, BIND_COST, ELEMENT_COST, NUMBER_KEY_COST, TEXT_KEY_COST, SORTED_KEY_COST, SORTED_UNIT_COST, SORTED_NUMBER_COST, ENTRY_COST, DIGIT_COST,
  PARSE_COST, ARGUMENT_COST, SORT_NUMBER_COST, SORT_TEXT_COST, SORT_UNIT_COST, SORT_PAIR_COST, TERM_COST, TERM_BIND_COST,
  DEPTH_BUDGET, FRAME_DEPTH, BLOCK_DEPTH, BUILD_DEPTH, SETTLED, KEEP_DEPTH, FIELD_DEPTH, DEFER_DEPTH,
  BRANCH_DEPTH, TEST_DEPTH, READ_DEPTH, LENGTH_DEPTH, INDEX_DEPTH, SLICE_DEPTH, ARGUMENT_DEPTH, SEED_DEPTH,
  KIND_DEPTH, KEY_COST, unfolding, reference,
} from "./model-run/costs.ts"
export type { Num } from "./model-run/numbers.ts"
export { numberOf } from "./model-run/numbers.ts"
export type { Value } from "./model-run/values.ts"
export { OBJECT_PROTOTYPE_KEYS } from "./model-run/expr/plain-objects.ts"
export type { ReferenceRow, Undecidable } from "./model-run/library/call.ts"
export { REFERENCE } from "./model-run/library/table.ts"
export { show } from "./model-run/values.ts"

/** The reference run of a module constant (T-OUT-17, C10.14).
 *
 * A constant whose initialiser needs bindings is emitted as `(Option.get (run) (by decide +kernel))` (T-OUT-15, T-P6-222):
 * Lean's kernel evaluates the `JsResult Empty` computation and the proof exists only when it completes with a value. A
 * computation that leaves the verified model (`1 - 0.2`: a non-integral operand; `2 ** 60` through a product: an unsafe
 * integer; `x / 0`), or that the kernel cannot finish (400 numbers put in a `Set`), makes the WHOLE module fail to elaborate, where
 * every other uncoverable constant is a located refusal. This module is the translator's own reference evaluation of the
 * initialiser, over the TSIR, with the numeric rows of `lean/TsLean/Num.lean` (EL-COMP-006) and the library rows of
 * `TsLean.Array` / `JsString` / `JsSet` / `JsMap` that the facade forms emit (`facade.ts`); it answers with a {@link Verdict}:
 *
 *  - `completes`: every operation it ran is inside the model and the kernel has the steps and the depth to finish it;
 *  - `fails`: the run reaches a model failure (a `failModel` row: `nonIntegral`, `unsafeNumber`,
 *    `unsupported`), a narrowing that cannot hold (`getDM` of an absent value), an uncaught `throw`, or it nests deeper than
 *    {@link DEPTH_BUDGET};
 *  - `dear`: it takes more steps than {@link WORK_BUDGET}, which says nothing against its value;
 *  - `undecided`: the run meets a form this evaluation has no row for. The caller refuses it as well: a constant is emitted
 *    only when it is PROVEN to complete;
 *  - `blocked`: the run reads a constant whose own run fails or is undecided (T-P6-209). When that constant is refused, so is
 *    this one (`TSL-E507`). When it is not, its initialiser is a pure term, emitted unchecked, whose value this evaluation
 *    cannot tell and Lean may not compute: the caller refuses the reader (`translation.ts#withUnprovenReads`).
 *
 * It decides whether to emit and never what is emitted: the value Lean holds is still the one Lean computes. A divergence
 * between this evaluation and Lean's therefore stays loud, never a different value: when this run says `completes` and Lean
 * disagrees, Lean's proof still fails (the pre-T-OUT-17 behaviour); when it says `fails` and Lean would have completed, the
 * constant is refused without need (`constant-initialiser-17.test.ts` holds the Node-vs-real-Lean rows of both sides).
 * The JavaScript semantics it follows for everything but the numeric and library rows are ECMA-262's, as the translation
 * claims (`expr.ts`, `stmt.ts`).
 *
 * This file is the entry: it runs a constant and gives the verdict. The evaluation is in `model-run/`: `run.ts` is the state of a run,
 * `counters.ts` what the kernel takes for it by the measures of `costs.ts`, `evaluation.ts` the value of an expression, `expr/` one module
 * for each kind of expression (`expr/table.ts`), `statements.ts` and `calls.ts` the bodies of functions, `claims.ts` and `places.ts` what
 * a read claims of a value, `library/` one row for each library form (`library/table.ts`), `values.ts`, `numbers.ts` and
 * `number-text.ts` the values themselves. No module of `model-run/` imports this file, nor `convert.ts`: what
 * the run asks of the conversions is here, and given to it. */

export type Verdict =
  /** `work`: the steps the kernel takes ({@link WORK_BUDGET}); `text`: those of them over texts; `depth`: how
   * deep it nests ({@link DEPTH_BUDGET}). */
  | { readonly k: "completes"; readonly depth: number; readonly work: number; readonly text: number }
  | { readonly k: "fails"; readonly why: string }
  | { readonly k: "dear"; readonly why: string }
  | { readonly k: "undecided"; readonly why: string }
  /** `reads`: the constants on the path to the one that has no value, by id, the one read first; `why`: that one's reason. */
  | { readonly k: "blocked"; readonly reads: readonly string[]; readonly why: string }

/** The type the value of `e`, a part of the declaration `home`, is converted to (`expr/emit.ts#emitExpr`): the target of its flow
 * site; `undefined` at no site. */
function landingOf(e: TsirExpr, home: TsirFunction | TsirConst, program: ProgramIndex): TsirType | undefined {
  return siteOf(flowsOf(home, program), e)?.to
}

/** Has a value of type `from`, in the declaration `home`, a conversion to `to` (`convert.ts#conversion`)? */
function converts(from: TsirType, to: TsirType, home: TsirFunction | TsirConst, program: ProgramIndex, lean: LeanNames): boolean {
  return !(conversion(from, to, { rule: "self", path: "", calling: true }, questionScope(home, program, lean, new Map())) instanceof TranslatorRefusal)
}

/** What the runs of a program share. */
const RUNS = new WeakMap<ProgramIndex, { readonly constants: Constants; readonly texts: ReadTexts }>()

/** What {@link runConstant} answers: the verdict and, when the run completed, the value of the initialiser. */
export interface Evaluation {
  readonly verdict: Verdict
  readonly value?: Value
}

/** The reference evaluation of the initialiser of `constant` (see the header). */
export function runConstant(constant: TsirConst, program: ProgramIndex): Evaluation {
  if (!reference.enabled) return { verdict: { k: "completes", depth: 0, work: 0, text: 0 } }
  let shared = RUNS.get(program)
  if (shared === undefined) RUNS.set(program, (shared = { constants: new Map(), texts: new ReadTexts() }))
  const { constants, texts } = shared
  const id = constant.id as string
  const run = new Run(program, constants, texts, { forms: FORMS, call: callFunction, holds, converts, landingOf, declaredIndexKeepsOption })
  constants.set(id, { state: "running" })
  try {
    const value = walked(ev(run, constant.value, new Scope(null, constant), { depth: 0 }))
    constants.set(id, { state: "done", value, work: run.work, text: run.text, depth: run.peak, deferred: run.deferred, joined: run.joined })
    let [nodes, operations] = [0, 0]
    walkExpr(constant.value, {
      expr: (e) => {
        nodes++
        if (e.k === "num" || e.k === "call" || e.k === "libCall") operations++
      },
    })
    run.spend(TERM_COST * nodes + TERM_BIND_COST * operations * operations)
    return { verdict: { k: "completes", depth: run.peak, work: run.work, text: run.text }, value }
  } catch (error) {
    constants.set(id, { state: "blocked", ...blockedBy(error) })
    if (error instanceof Fail) return { verdict: { k: "fails", why: error.why } }
    if (error instanceof TooDear) return { verdict: { k: "dear", why: error.why } }
    if (error instanceof Undecided) return { verdict: { k: "undecided", why: error.why } }
    if (error instanceof Blocked) return { verdict: { k: "blocked", reads: error.reads, why: error.why } }
    return { verdict: { k: "fails", why: THROWS } }
  }
}

const READ = new WeakMap<ProgramIndex, (text: string) => boolean>()

/** Does the run of some constant of the program read `text`? All constants are run once: the one that reads a text can stand after it, or in another
 * module. One without a run in Lean is asked too; its budget bounds what it adds. */
function isRead(text: string, program: ProgramIndex): boolean {
  let known = READ.get(program)
  if (known === undefined) {
    for (const module of program.modules) for (const constant of module.constants) runConstant(constant, program)
    const texts = RUNS.get(program)?.texts
    READ.set(program, (known = (one) => texts?.has(one) === true))
  }
  return known(text)
}

/** The Lean term of a text of the program. A long one is written in the short pieces that the costs count ({@link unfolding}) where a run reads it, in
 * whichever declaration it stands. Any other is never computed by the kernel, and Lean only has to read the list of its pieces: that takes its time by
 * their number, and for more than 3000 of them it fails. */
export function literalTerm(text: string, program: ProgramIndex): string {
  return jsStringTerm(text, longestPiece(text, program))
}

/** The elements of the list that {@link literalTerm} writes `text` in. */
export const literalElements = (text: string, program: ProgramIndex): number => textElements(text, longestPiece(text, program))

const longestPiece = (text: string, program: ProgramIndex): number => (utf8Length(text) > TEXT_WHOLE && !isRead(text, program) ? TEXT_WHOLE : TEXT_PIECE)

export function checkConstant(constant: TsirConst, program: ProgramIndex): Verdict {
  return runConstant(constant, program).verdict
}
