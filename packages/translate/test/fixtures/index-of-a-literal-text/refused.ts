// T-P6-228: constants that read an element of a text through a predicate that is wrong about it. The element is there, so its
// read at `undefined` leaves the model: the constant has no value, whatever type the checker gives the text.

export const text = "xyz"
export const typed: string = "xyz"

export function isGone(x: string | undefined): x is undefined {
  return x === undefined || x === "x"
}
function goneOfLiteral(s: "xyz"): undefined {
  return isGone(s[0]) ? s[0] : undefined
}
function goneOfString(s: string): undefined {
  return isGone(s[0]) ? s[0] : undefined
}
export const literal: number = goneOfLiteral(text) === undefined ? 1 + 1 : 0
export const wide: number = goneOfString(typed) === undefined ? 1 + 1 : 0
