/** Constants whose own function throws what has no declared type, and one that catches its throw: they ran when such a constant was a function
 * of the module, and Lean rejected the lists. */
type Step = (n: number) => number

const text: Step | undefined = (n) => {
  if (n < 0) throw "neg"
  return n + 1
}
const error: Step | undefined = (n) => {
  if (n < 0) throw new Error("neg")
  return n + 2
}
const list: readonly Step[] = [(n) => {
  if (n < 0) throw "neg"
  return n + 3
}]
const catches: Step | undefined = (n) => {
  try {
    if (n < 0) throw "neg"
    return n
  } catch {
    return -7
  }
}

export const ofText = (n: number): number => text(n)
export function ofTextTested(n: number): number { return text === undefined ? 0 : text(n) }
export const ofError = (n: number): number => error(n)
export function ofErrorTested(n: number): number { return error === undefined ? 0 : error(n) }
export function ofList(n: number): number { const g = list[0]; return g === undefined ? 0 : g(n) }
export const ofCatches = (n: number): number => catches(n)
