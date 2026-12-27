/** T-P6-358: values that nothing uses, whose making fails: a member is read of a value that is not what the program claims. Node throws a
 * `TypeError`, and the model has no value either. */
type Step = (n: number) => number
interface Box { readonly step: Step; readonly k: number }
type Shape = { readonly tag: "a"; readonly inner: { readonly k: number } } | { readonly tag: "b"; readonly step: Step }
const inc: Step = (x) => x + 1
const few = (n: number, f: Step): Box | undefined => (n > 1 ? undefined : { step: f, k: 1 })
const isBox = (b: Box | undefined): b is Box => b !== undefined || inc(1) > 0
const lists = (n: number): readonly number[] | undefined => (n > 1 ? undefined : [1, 2])

export const assertedField = (n: number): number => {
  const o = few(n, inc)
  const b: Box = { step: assertedField, k: o!.k }
  return n <= 0 ? 0 : assertedField(n - 1) + 1
}
export const castField = (n: number): number => {
  const o = few(n, inc)
  const b: Box = { step: castField, k: (o as Box).k }
  return n <= 0 ? 0 : castField(n - 1) + 1
}
export const assertedStep = (n: number): number => {
  const o = few(n, inc)
  let g: Step = assertedStep
  g = o!.step
  g = inc
  return n <= 0 ? 0 : assertedStep(n - 1) + g(1)
}
export const otherVariant = (n: number): number => {
  const u: Shape = n > 1 ? { tag: "b", step: inc } : { tag: "a", inner: { k: 1 } }
  const b: Box = { step: otherVariant, k: (u as { readonly tag: "a"; readonly inner: { readonly k: number } }).inner.k }
  return n <= 0 ? 0 : otherVariant(n - 1) + 1
}
export const assertedAhead = (n: number): number => {
  const o = few(n, inc)
  const held = o!
  const b: Box = { step: assertedAhead, k: held.k }
  return n <= 0 ? 0 : assertedAhead(n - 1) + 1
}
export const assertedLater = (n: number): number => {
  const o = few(n, inc)
  let held: Box = { step: assertedLater, k: 1 }
  held = o!
  const b: Box = { step: assertedLater, k: held.k }
  return n <= 0 ? 0 : assertedLater(n - 1) + 1
}
export const claimedBox = (n: number): number => {
  const o = few(n, inc)
  if (isBox(o)) {
    const b: Box = { step: claimedBox, k: o.k }
  }
  return n <= 0 ? 0 : claimedBox(n - 1) + 1
}
export const assertedInside = (n: number): number => {
  const o = few(n, inc)
  const held = { box: o!, step: assertedInside }
  const b: Box = { step: assertedInside, k: held.box.k }
  return n <= 0 ? 0 : assertedInside(n - 1) + 1
}
export const assertedElement = (n: number): number => {
  const xs = lists(n)
  const b = { step: assertedElement, k: xs![0] }
  return n <= 0 ? 0 : assertedElement(n - 1) + 1
}
export const assertedSpread = (n: number): number => {
  const xs = lists(n)
  const b = { step: assertedSpread, all: [...xs!] }
  return n <= 0 ? 0 : assertedSpread(n - 1) + 1
}
export const assertedBranch = (n: number): number => {
  const o = few(n, inc)
  const b: Box = { step: assertedBranch, k: (n > 0 ? o! : { step: inc, k: 1 }).k }
  return n <= 0 ? 0 : assertedBranch(n - 1) + 1
}
// Caught: Node goes on in the handler.
export const assertedCaught = (n: number): number => {
  const o = few(n, inc)
  let t = 0
  try {
    const b: Box = { step: assertedCaught, k: o!.k }
    t = 1
    if (n > 90) throw new Error("x")
  } catch {
    t = 2
  }
  return n <= 0 ? t : t + assertedCaught(n - 1)
}
const LARGE: Box | undefined = inc(1) > 2 ? { step: inc, k: 1 } : undefined
export const claimedConstant = (n: number): number => {
  if (n > 1 && isBox(LARGE)) {
    const b: Box = { step: claimedConstant, k: LARGE.k }
  }
  return n <= 0 ? 0 : claimedConstant(n - 1) + 1
}
export const assertedInTurn = (n: number): number => {
  const o = few(n, inc)
  let a: Box = { step: assertedInTurn, k: 1 }
  let b: Box = { step: assertedInTurn, k: 1 }
  a = { step: inc, k: 1 }
  b = { step: inc, k: 1 }
  for (const k of [1, 2]) {
    a = b
    b = o!
  }
  const c: Box = { step: assertedInTurn, k: a.k }
  return n <= 0 ? 0 : assertedInTurn(n - 1) + 1
}
export const claimedLocal = (n: number): number => {
  let o: Box | undefined
  if (n <= 1) o = { step: inc, k: 1 }
  if (isBox(o)) {
    const b: Box = { step: claimedLocal, k: o.k }
  }
  return n <= 0 ? 0 : claimedLocal(n - 1) + 1
}
