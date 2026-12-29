import { exprParts, stmtParts } from "@ts-lean/tsir"
import type { TsirExpr, TsirPart, TsirStmt } from "@ts-lean/tsir"

/* How much of a declaration is list literals, and how much of that Lean takes (T-P6-227, T-P6-256).
 *
 * Lean's elaborator recurses along a list literal, and its code generator along the values that one definition allocates: written whole,
 * lists of 1, 2, 4 and 10 numbers pass at 1100, 900, 800 and 500 and fail at 1200, 1000, 890 and 600, and a list of numbers fails at 3000
 * (Lean 4.34.0). The arguments of a `push` or a `Math.max` are such a list too, and so are many spreads, each appended to what follows it. So the
 * lists of a declaration that has many elements are written in pieces, each a function of its own (`TsLean.List.ofPieces`). What is left is the
 * time Lean gives to a declaration, 200000 thousand heartbeats, which are counted and do not depend on the machine. In pieces a unit of weight takes 2 to 14 thousand of them: 2 to 5 in records, tuples and lists, 9 to 11 for a number or a text, 14 for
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
/** The most that the arguments of a library call may weigh that takes each as a parameter of its own (`xs.concat(a, b)`): they are not cut. Of numbers
 * Lean takes 2000 and not 2500, of lists of two numbers 1000 (weight 6000) and not 1400. */
export const ARGUMENTS_WEIGHT = 1500

const isExpr = (part: TsirPart): part is TsirExpr => !Array.isArray(part)
const sum = (parts: readonly TsirPart[], weigh: (part: TsirPart) => number): number => parts.reduce((all, part) => all + weigh(part), 0)
const inStatements = (block: readonly TsirStmt[], weigh: (part: TsirPart) => number): number => sum(block.flatMap(stmtParts), weigh)

/** What `e` weighs beside its parts. Each spread of a list literal is a term of its own, appended to the elements around it. */
const own = (e: TsirExpr): number =>
  e.k === "array" ? CONTAINER_WEIGHT * (1 + e.items.filter((item) => item.k === "spread").length) : e.k === "object" ? CONTAINER_WEIGHT : 1

/** Is `e` a list in Lean, or a library call whose arguments are one there (`push`, `splice`, `Math.max`)? A call of few arguments has no long one. */
const writesList = (e: TsirExpr): boolean => e.k === "array" || ((e.k === "libCall" || e.k === "extCall") && e.args.length > CONTAINER_WEIGHT)

/** What `part` weighs, the bodies of its functions included. */
export function literalWeight(part: TsirPart): number {
  return isExpr(part) ? own(part) + sum(exprParts(part), literalWeight) : inStatements(part, literalWeight)
}

/** What the list literals in `part` weigh, all together. */
export function listsWeight(part: TsirPart): number {
  if (!isExpr(part)) return inStatements(part, listsWeight)
  return writesList(part) ? literalWeight(part) : sum(exprParts(part), listsWeight)
}

/** What a computed constant of the value `part` weighs: all of it but the statements, of which only the lists count. */
export function computedWeight(part: TsirPart): number {
  return !isExpr(part) || writesList(part) ? listsWeight(part) : own(part) + sum(exprParts(part), computedWeight)
}

/** What of `part` is written at its place in a declaration that cuts its lists: a list of more than one piece and a function are taken out of it. */
function weightInPlace(part: TsirPart): number {
  if (!isExpr(part) || part.k === "lambda") return 1
  return part.k === "array" && literalWeight(part) > PIECE_WEIGHT ? CONTAINER_WEIGHT : own(part) + sum(exprParts(part), weightInPlace)
}

/** Why Lean does not take `args`, each a parameter of a library call, or `null`. */
export const overweightArguments = (args: readonly TsirExpr[]): string | null => overweight(sum(args, weightInPlace), ARGUMENTS_WEIGHT)

/** Why Lean does not take list literals of the weight `weight`, or `null`. */
export const overweight = (weight: number, most: number): string | null =>
  weight <= most ? null : `they weigh ${weight} (${CONTAINER_WEIGHT} for a list or an object, 1 for any other value), over the limit of ${most}`

/** An element of a list literal, or a list that is spread there. */
export interface ListItem {
  readonly text: string
  readonly weight: number
  readonly spread: boolean
}

export const listItem = (value: TsirExpr, text: string, spread = false): ListItem => ({ text, weight: literalWeight(value) + (spread ? CONTAINER_WEIGHT : 0), spread })

/** The lists that `items` are, one appended to the other: the spread ones, and those of the elements between them. */
function segments(items: readonly ListItem[], list: (elements: string) => string): readonly string[] {
  const out: string[] = []
  let run: string[] = []
  const flush = (): void => {
    if (run.length > 0) out.push(list(run.join(", ")))
    run = []
  }
  for (const item of items) {
    if (item.spread) {
      flush()
      out.push(item.text)
    } else {
      run.push(item.text)
    }
  }
  flush()
  return out
}

const OF_ARRAY = (elements: string): string => `(TsLean.List.ofArray [${elements}])`

/** The Lean list of `items`; `cut`: in pieces, where it weighs more than one. `whole` writes the elements of a list that is not cut. */
export function listTerm(items: readonly ListItem[], cut: boolean, whole: (elements: string) => string = OF_ARRAY): string {
  const pieces: ListItem[][] = []
  let weight = Infinity
  for (const item of items) {
    if (weight + item.weight > PIECE_WEIGHT) {
      pieces.push([])
      weight = 0
    }
    pieces.at(-1)!.push(item)
    weight += item.weight
  }
  if (cut && pieces.length > 1) {
    const written = pieces.map((piece) => `fun _ => ${segments(piece, piece.some((item) => item.spread) ? OF_ARRAY : (elements) => `[${elements}]`).join(" ++ ")}`)
    return `(TsLean.List.ofPieces [${written.join(", ")}])`
  }
  const parts = segments(items, whole)
  return parts.length === 0 ? whole("") : parts.length === 1 ? parts[0]! : `(${parts.join(" ++ ")})`
}
