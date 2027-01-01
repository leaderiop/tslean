import { Match } from "effect"

// T-P6-825: a constant that holds a `Match.type` is a function, which code that the model does not run cannot change.
type Word = "x" | "y"
export const numberOf: (word: Word) => number = Match.type<Word>().pipe(Match.when("x", () => 1), Match.when("y", () => 2), Match.exhaustive)
export const numberOfAsArrow = (word: Word): number => (word === "x" ? 1 : 2)
export const table = { x: 1, y: 2 }
export const reads = (word: Word): number => numberOf(word) + numberOfAsArrow(word)
export const readsTable = (word: Word): number => table[word]
/** It runs while the module loads, and the model does not run it. */
export const ran: unknown = Reflect.apply(JSON.parse, undefined, [table, numberOf, numberOfAsArrow])
