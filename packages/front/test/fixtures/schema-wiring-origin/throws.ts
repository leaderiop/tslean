// T-P6-288, T-P6-847: making one of the schemas throws in Node, so no constant of this file ever has a value.
import * as S from "effect/Schema"

function pick(n: number) {
  if (n > 2) throw new Error("big")
  return S.String
}
function bad(): string {
  throw new Error("bad")
}

export const before = S.String
export const inText = S.Literal(`${bad()}`)
export const throwing = pick(3)
export const wiring = S.String
