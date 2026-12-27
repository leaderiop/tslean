import type { TsirConst, TsirExpr, TsirFunction, TsirType, Walk } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import type { LeanNames } from "../lean-names.ts"
import type { ChainLink } from "../chain-link.ts"
import type { ProgramIndex } from "../program.ts"
import type { TypeDecls } from "../types.ts"
import { Counters } from "./counters.ts"
import type { Fn, Frame, Held, Scope, Value } from "./values.ts"
import type { ConversionOverride } from "../emission.ts"

/** The state of a run, passed to every module of the evaluation. */

export type Constants = Map<string, { readonly state: "running" } | { readonly state: "done"; readonly value: Value; readonly work: number; readonly text: number; readonly depth: number; readonly deferred: number; readonly joined: ReadonlyMap<string, number> } | { readonly state: "blocked"; readonly reads: readonly string[]; readonly why: string }>

/** The evaluation of an expression of one kind. */
export type Form<E extends TsirExpr> = (run: Run, e: E, scope: Scope, fr: Frame, use: ConversionOverride) => Walk<Value>

/** One evaluation for each kind of expression: a kind without one is a compile error. */
export type Forms = { readonly [K in TsirExpr["k"]]: Form<Extract<TsirExpr, { readonly k: K }>> }

/** What a run evaluates by. It is given to the run, so that a module of one kind of expression evaluates its operands without an import of
 * the others, and a row of the library calls its callback without an import of the emission. The last three are what the run asks of the
 * conversions (`convert.ts`), which no module of the run imports: the entry alone does (`conversion-point-guard.test.ts`). */
interface Evaluators {
  readonly forms: Forms
  readonly call: (run: Run, f: Fn, args: readonly Value[], fr: Frame, held: readonly Held[]) => Walk<Value>
  readonly holds: (run: Run, v: Value, type: TsirType) => boolean
  readonly converts: (from: TsirType, to: TsirType, home: TsirFunction | TsirConst, program: ProgramIndex, lean: LeanNames) => boolean
  readonly landingOf: (e: TsirExpr, home: TsirFunction | TsirConst, program: ProgramIndex) => TsirType | undefined
  readonly declaredIndexKeepsOption: (init: TsirExpr, decls: TypeDecls) => boolean
}

/** The state of one run: the program it reads, what it has evaluated and what the kernel takes for it ({@link Counters}). */
export class Run extends Counters {
  readonly program: ProgramIndex
  readonly types: TypeResolver
  readonly constants: Constants
  /** Made on first use: few constants need the Lean type of a value. */
  names: LeanNames | undefined
  /** What the emission checks of the value of an expression ({@link claimsOn}). */
  readonly claimed = new WeakMap<TsirExpr, readonly TsirType[]>()
  readonly evaluators: Evaluators

  /** The link of a chain under a `!` whose receiver is still to be evaluated. */
  link: ChainLink<{ readonly value: Value }> | undefined

  constructor(program: ProgramIndex, constants: Constants, evaluators: Evaluators) {
    super()
    this.program = program
    this.types = declResolver(program.facts.types)
    this.constants = constants
    this.evaluators = evaluators
  }

  /** The call of `f`, `held` saying how deep the kernel nests on each argument (`model-run/calls.ts#callFunction`). */
  call(f: Fn, args: readonly Value[], fr: Frame, held: readonly Held[]): Walk<Value> {
    return this.evaluators.call(this, f, args, fr, held)
  }

  /** Whether `v` is a value of the Lean type of `type` (`model-run/claims.ts#holds`). */
  holds(v: Value, type: TsirType): boolean {
    return this.evaluators.holds(this, v, type)
  }
}

export const at = (e: { readonly span: { readonly line: number; readonly column: number } }): string => `${e.span.line}:${e.span.column}`
