// T-P6-21: the members of a numeric TypeScript `enum` are number literal types, but they follow the enum's rules (a
// numeric enum is refused, TSL-E114), never the number model of a number literal union. A file of its own: Node loads
// `input.ts` in strip-only mode, which has no `enum`.
export enum Level {
  Low,
  High,
  Max,
}

export function lowOrHigh(l: Level.Low | Level.High): boolean {
  return l === Level.Low
}

// The body reads no value of the ambient enum (that is TSL-E213 on its own): only the parameter type decides.
export function remoteAOrB(r: Remote.A | Remote.B): Remote.A | Remote.B {
  return r
}

// A number literal mixed with an ambient numeric enum member: one member is not a plain number literal, so the union is
// not the number model.
export function remoteAOrThree(r: Remote.A | 3): boolean {
  return r === 3
}
