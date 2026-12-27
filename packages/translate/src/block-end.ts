import type { TsirStmt, TsirType } from "@ts-lean/tsir"
import { isNilType, isOptionType } from "./types.ts"

/** Can control reach the end of this statement list? Conservative: `true`
 * unless the list ends in a `return`/`throw`/`break`/`continue`, or an `if`
 * whose branches both cannot complete. */
export function completesNormally(stmts: readonly TsirStmt[]): boolean {
  const last = stmts[stmts.length - 1]
  if (last === undefined) return true
  if (last.k === "return" || last.k === "throw" || last.k === "break" || last.k === "continue") return false
  if (last.k === "if") return completesNormally(last.then) || completesNormally(last.else)
  return true
}

/** The terminal element of a value-returning body whose end control flow can
 * reach: TypeScript accepted the program, so a function whose result type has
 * no `undefined` cannot fall off its end (an exhaustive `if`/`switch` chain
 * over a union has no final `else`, a `while (true)` leaves only through
 * `return`); Lean's `do` still needs a term of the result type there. It is
 * unreachable, and a model failure if it is ever reached (never a wrong
 * value). A result `T | undefined` (an option whose absent value is `undefined`) CAN fall off its end, and JavaScript
 * then returns `undefined` (ECMA-262 §10.2.1.4): `pure none` (T-P6-31; the body ended in `if (…) return …` with no
 * terminal element, which Lean rejected as a `Unit` element of an `Option` block while `translate()` reported it
 * emitted); a result `T | null | undefined` returns the carrier's `undefined` (`pure TsLean.Nilable.undef`, T-P6-56).
 * Empty for results of type `undefined` (the block's value is `()`; at a `void` it is dropped) and for bodies that always leave through
 * `return`/`throw`. */
export function unreachableEnd(stmts: readonly TsirStmt[], result: TsirType | undefined): readonly string[] {
  if (result === undefined || !completesNormally(stmts)) return []
  if (isNilType(result)) return []
  // `undefined`, dropped (`TsLean.JsVoid`).
  if (result.k === "void") return ["pure ()"]
  if (isOptionType(result) && (result as Extract<TsirType, { readonly k: "option" }>).none === "undef") return ["pure none"]
  // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): falling off the end returns `undefined`, the carrier's own.
  if (isOptionType(result) && (result as Extract<TsirType, { readonly k: "option" }>).none === "both") return ["pure TsLean.Nilable.undef"]
  return ["TsLean.failModel TsLean.ModelError.unsupported"]
}
