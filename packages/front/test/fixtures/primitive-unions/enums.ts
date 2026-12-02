// T-P6-08: a member of a TypeScript `enum` follows the enum's rules, never a union of primitive members: `Dir | number`
// stays refused. A file of its own: Node loads `input.ts` (the DRT runner, the translator's Node rows) in strip-only mode,
// which has no `enum`.
export enum Dir {
  Up = "up",
  Down = "down",
}

export function enumOrNumber(x: Dir | number): number {
  return typeof x === "number" ? x : 0
}
