/** T-P6-19: an object pattern over a tagged data class instance reads exactly what `e.<member>` reads: a declared data
 * field is a field read, a member outside the declared fields (the Error members) is refused TSL-E401 as the
 * hand-written read is. */
import { Data } from "effect"

export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: number }> {}

export const readId = (e: NotFound): number => {
  const { id } = e
  return id
}

export const readMessage = (e: NotFound): string => {
  const { message } = e
  return message
}

export const readMessageByHand = (e: NotFound): string => {
  const message = e.message
  return message
}

export enum Color {
  Red = "red",
  Blue = "blue",
}

export const enumPattern = (c: Color): number => {
  const { length } = c
  return length
}

export const assignedInit = (t: [number, number]): number => {
  let u: [number, number] = [0, 0]
  const [a] = (u = t)
  return a + u[1]
}
