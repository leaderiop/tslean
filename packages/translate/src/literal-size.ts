import { exprParts, stmtParts } from "@ts-lean/tsir"
import type { TsirExpr, TsirPart, TsirStmt } from "@ts-lean/tsir"

/* How much of a declaration is list literals, and how much of that Lean takes (T-P6-227, T-P6-256).
 *
 * Lean's elaborator recurses along a list literal, and its code generator along the values that one definition allocates: written whole,
 * lists of 1, 2, 4 and 10 numbers pass at 1100, 900, 800 and 500 and fail at 1200, 1000, 890 and 600, and a list of numbers fails at 3000
 * (Lean 4.34.0). So the lists of a declaration that has many elements are written in pieces, each a function of its own
 * (`TsLean.List.ofPieces`). What is left is the time Lean gives to a declaration, 200000 thousand heartbeats, which are counted and do not depend
 * on the machine. In pieces a unit of weight takes 2 to 14 thousand of them: 2 to 5 in records, tuples and lists, 9 to 11 for a number or a text, 14 for
 * a number at an optional type. */

/** What a list or an object weighs beside its parts; any other value weighs 1. */
export const CONTAINER_WEIGHT = 4
/** The list literals of a declaration are written whole up to this weight, all together. */
export const WHOLE_WEIGHT = 1200
/** The weight of a piece. An element that weighs more is a piece alone. */
export const PIECE_WEIGHT = 256
/** The most that the list literals of a declaration may weigh: 140000 thousand heartbeats at 14 for each unit. */
export const LITERAL_WEIGHT = 10_000
/** The most that the literals of a computed constant may weigh: 61600 thousand heartbeats at 14. The kernel may take 130000 for the value
 * (`model-run.ts#WORK_BUDGET`). */
export const COMPUTED_WEIGHT = 4400

const isExpr = (part: TsirPart): part is TsirExpr => !Array.isArray(part)

/** What the literals of `e` weigh. */
export function literalWeight(e: TsirExpr): number {
  return exprParts(e).filter(isExpr).reduce((sum, part) => sum + literalWeight(part), e.k === "array" || e.k === "object" ? CONTAINER_WEIGHT : 1)
}

/** What the list literals in `part` weigh, all together. */
export function listsWeight(part: TsirPart): number {
  if (!isExpr(part)) return (part as readonly TsirStmt[]).reduce((sum, s) => sum + stmtParts(s).reduce((all, p) => all + listsWeight(p), 0), 0)
  return part.k === "array" ? literalWeight(part) : exprParts(part).reduce((sum, p) => sum + listsWeight(p), 0)
}

/** Why Lean does not take list literals of the weight `weight`, or `null`. */
export const overweight = (weight: number, most: number): string | null =>
  weight <= most ? null : `they weigh ${weight} (${CONTAINER_WEIGHT} for a list or an object, 1 for any other value), over the limit of ${most}`

/** The Lean list of the elements `items`; `cut`: in pieces, where it weighs more than one. */
export function listTerm(items: readonly { readonly text: string; readonly weight: number }[], cut: boolean): string {
  const pieces: string[][] = []
  let weight = Infinity
  for (const item of items) {
    if (weight + item.weight > PIECE_WEIGHT) {
      pieces.push([])
      weight = 0
    }
    pieces.at(-1)!.push(item.text)
    weight += item.weight
  }
  return !cut || pieces.length < 2 ? `(TsLean.List.ofArray [${items.map((item) => item.text).join(", ")}])` : `(TsLean.List.ofPieces [${pieces.map((piece) => `fun _ => [${piece.join(", ")}]`).join(", ")}])`
}
