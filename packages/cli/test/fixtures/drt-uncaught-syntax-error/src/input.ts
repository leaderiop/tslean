// `JSON.parse` throws a `SyntaxError`, and the function lets it out. The model has the error without its message.
export const helper = (s: "4" | "{"): number => JSON.parse(s) as number
export function counted(xs: readonly number[], s: "4" | "{"): number {
  return xs.length + (JSON.parse(s) as number)
}
export function record(s: '{"n":4}' | "}"): number {
  return (JSON.parse(s) as { readonly n: number }).n
}
export function cleaned(s: "4" | "{"): number {
  let n = 0
  try {
    n = JSON.parse(s) as number
  } finally {
    n += 1
  }
  return n
}
export class Reader {
  readonly base: number
  constructor(base: number) {
    this.base = base
  }
  read(s: "4" | "{"): number {
    return this.base + (JSON.parse(s) as number)
  }
}
/** No text here is JSON, so no case is compared. */
export const never = (s: "{" | "}"): number => JSON.parse(s) as number
/** A program can throw this text itself, and Node throws the text too. */
export function text(s: "4" | "{"): number {
  if (s === "{") throw "SyntaxError"
  return 4
}
