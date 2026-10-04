import type { DeclFlows, TsirType } from "@ts-lean/tsir"
import type { DeclarationNames, LeanNames } from "./lean-names.ts"
import type { ProgramIndex } from "./program.ts"

/** Everything the emission of ONE declaration (a function or a module constant) reads (D-05 Decision 6).
 *
 * Internal to the translator: never exported from the package. Every field is required, so an emission
 * cannot silently fall back to a default (a scope without the program made every callee local and
 * unqualified, with no error). The only producers are `funs.ts` (`emitFunction`, `emitConstant`), which
 * build it from the program and the declaration's names; a lambda's scope is its enclosing scope with its
 * own `locals` and `resultType`. No test builds one: they go through `translate()`. */
export interface DeclarationScope {
  /** The reference graph and facts of the whole program (the types, constants and signatures it declares). */
  readonly program: ProgramIndex
  /** The one speller of every qualified reference. */
  readonly lean: LeanNames
  /** The declaration's renamed source, its reserving fresh supply and the names it handed out. */
  readonly names: DeclarationNames
  /** The error type in scope: `ε` for a function that never throws, else the Lean name of its error type
   * (`TsLean.TslValue`, or the declared thrown type's). */
  readonly errName: string
  /** The declared thrown type when `errName` is the Lean name of a declared record or union: a thrown value is
   * coerced to it. `null` when the error type is `ε` or the opaque `TsLean.TslValue`. */
  readonly thrownType: TsirType | null
  /** The enclosing function's (or lambda's) result type, for `return` coercion. */
  readonly resultType: TsirType
  /** Declared types of the locals in scope, by their emitted TSIR id (`l:x`, `l:x#2`; `scoped-names.ts`), for
   * narrowing. Scoped: `stmt.ts` restores it when a block ends, so it holds exactly the bindings visible at the
   * point of emission, whose ids are pairwise distinct (T-P2-37). A module declaration (`v:`) is never in it. */
  readonly locals: Map<string, TsirType>
  /** The flow sites of the declaration (T-FLOW-03): where each value lands and at which declared type. `emitExpr`
   * converts a value to the target of its site, once (`convert.ts`). Built over the declaration's emission source
   * (`names.source`), whose nodes are the ones emitted. */
  readonly flows: DeclFlows
}
