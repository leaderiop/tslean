// T-P6-407: a tag whose record leaves it out, written as a choice one side of which is another value than the type says.
const str = (s: string): string => s
type U = { readonly k: "x"; readonly v: number } | { readonly k: "y"; readonly v: number }
const EMPTY = str("") as "y"
const made = (v: number): U => ({ k: EMPTY && "x", v })
export function l03tag(): string { return made(1).k }
const sides = (first: boolean, v: number): U => ({ k: (first ? "y" : "x") as "x", v })
export function l03side(): string { return sides(true, 1).k }
