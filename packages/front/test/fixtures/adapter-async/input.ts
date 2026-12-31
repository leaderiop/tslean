// T-P5-05: the async adapter (sequential semantics, EL-COMP-011 §11). `await` is bind; a Promise value exists only as
// the operand of `await` (or an element of an awaited `Promise.all`).

// --- admitted -------------------------------------------------------------------------------------------------------

export async function addOne(a: number): Promise<number> {
  return a + 1
}

export async function double(a: number): Promise<number> {
  return a * 2
}

export async function chain(a: number): Promise<number> {
  const x = await addOne(a)
  const y = await double(x)
  return x + y
}

export const arrowChain = async (a: number): Promise<number> => (await addOne(a)) * 3

export async function unannotated(a: number) {
  return (await addOne(a)) - 1
}

export async function both(a: number): Promise<number> {
  const r = await Promise.all([addOne(a), double(a)])
  return r[0] + r[1]
}

export async function rejecting(a: number): Promise<number> {
  if (a < 0) throw "negative"
  return a
}

export async function awaitsRejection(a: number): Promise<number> {
  const x = await rejecting(a)
  return x + 1
}

export async function localState(a: number): Promise<number> {
  let total = a
  total = total + (await addOne(a))
  total = total + (await double(total))
  return total
}

export async function fee(units: number): Promise<number> {
  return units > 100 ? 5 : 1
}

// T-P6-21: `5 | 1` above maps to `number` on its own, and `5n | 1n` to `bigint` (T-P6-323).
export async function bigFee(units: number): Promise<bigint> {
  return units > 100 ? 5n : 1n
}

// The returned value whose own type (`Map<any, any>`) has no form: it takes the `T` of the async function's `T | PromiseLike<T>` contextual type.
export async function noFees(): Promise<Map<string, number>> {
  return new Map()
}

export async function catches(a: number): Promise<number> {
  try {
    return await rejecting(a)
  } catch {
    return 0
  }
}

export function tick2(a: number): number {
  return a
}

// Only the arguments of the elements after the first are restricted (locals, parameters, literals): the first element's
// arguments are evaluated before any element is called, as in the sequential model.
export async function bothArgs(a: number): Promise<number> {
  const r = await Promise.all([addOne(tick2(a) + 1), double(a), addOne(-1)])
  return r[0] + r[1] + r[2]
}

// --- refused: a Promise outside `await` (TSL-E406) ----------------------------------------------------------------

export async function floating(a: number): Promise<number> {
  addOne(a)
  return a
}

export async function stored(a: number): Promise<number> {
  const p = addOne(a)
  return await p
}

export async function returnsPromise(a: number): Promise<number> {
  return addOne(a)
}

export function syncReturnsPromise(a: number): Promise<number> {
  return addOne(a)
}

export async function awaitPlain(a: number): Promise<number> {
  return await a
}

export function plusTwo(a: number): number {
  return a + 2
}

export async function awaitSync(a: number): Promise<number> {
  return await plusTwo(a)
}

export async function allOfAwaiting(a: number): Promise<number> {
  const r = await Promise.all([chain(a), addOne(a)])
  return r[0] + r[1]
}

export async function allNotAwaited(a: number): Promise<number> {
  const p = Promise.all([addOne(a), double(a)])
  return (await p)[0]
}

export async function allOfPlain(a: number): Promise<number> {
  const r = await Promise.all([addOne(a), a])
  return r[0]
}

export const pending = addOne(1)

const chainAlias = chain

export async function allOfAlias(a: number): Promise<number> {
  const r = await Promise.all([chainAlias(a), addOne(a)])
  return r[0] + r[1]
}

// F1 (review): a later element's argument that throws synchronously, or awaits a rejection, escapes before the earlier
// element's rejection in JavaScript; the sequential model would throw the earlier one.
export async function boomA(x: number): Promise<number> {
  if (x < 0) throw x - 100
  return x
}

export function check(x: number): number {
  if (x < 0) throw x - 200
  return x
}

export async function boomB(x: number): Promise<number> {
  if (x < 0) throw x - 300
  return x
}

export async function tick(x: number): Promise<number> {
  return x
}

export async function allSyncThrow(x: number): Promise<number> {
  const r = await Promise.all([boomA(x), tick(check(x))])
  return r[0] + r[1]
}

export async function allArgAwaitThrow(x: number): Promise<number> {
  const r = await Promise.all([boomA(x), tick(await boomB(x))])
  return r[0] + r[1]
}

// F3 (review): every argument of a later element is checked, not only the first, and a negation is inert only on a
// numeric literal: `pair(x, check(x))` and `tick(-check(x))` throw before boomA's rejection in JavaScript.
export async function pair(a: number, b: number): Promise<number> {
  return a + b
}

export async function allSecondArgThrow(x: number): Promise<number> {
  const r = await Promise.all([boomA(x), pair(x, check(x))])
  return r[0] + r[1]
}

export async function allNegatedThrow(x: number): Promise<number> {
  const r = await Promise.all([boomA(x), tick(-check(x))])
  return r[0] + r[1]
}

export async function allOfArray(xs: readonly number[]): Promise<number> {
  const r = await Promise.all(xs)
  return r.length
}

export class Svc {
  async get(x: number): Promise<number> {
    return await tick(x)
  }
}

export async function* generated(a: number): AsyncGenerator<number> {
  yield a
}

export function asyncLambda(xs: readonly number[]): number {
  const fs = xs.map(async (x) => x + 1)
  return fs.length
}

export async function forAwait(xs: readonly number[]): Promise<number> {
  let total = 0
  for await (const x of xs) total = total + x
  return total
}

// --- refused: scheduling the model does not run (TSL-E407) ---------------------------------------------------------

export async function raced(a: number): Promise<number> {
  return await Promise.race([addOne(a), double(a)])
}

export async function thenChain(a: number): Promise<number> {
  return await addOne(a).then((x) => x + 1)
}

export async function constructed(): Promise<number> {
  return await new Promise<number>((resolve) => resolve(1))
}

export async function resolved(a: number): Promise<number> {
  return await Promise.resolve(a)
}

export function timer(a: number): number {
  setTimeout(() => {}, a)
  return a
}

export function microtask(a: number): number {
  queueMicrotask(() => {})
  return a
}

export function listens(target: Emitter): number {
  target.addEventListener("x", () => {})
  return 0
}

export function unlistens(target: Emitter): number {
  target.removeEventListener("x", () => {})
  return 0
}

export function dispatches(target: Emitter): number {
  target.dispatchEvent("x")
  return 0
}

// --- refused: shared mutable state across an `await` (TSL-E308) ---------------------------------------------------

let counter = 0

export async function readsAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  return x + counter
}

export async function writesAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  counter = x
  return x
}

/** T-P6-262: a constant whose type does not say that the function gives a promise. */
export const hiddenVoid: () => void = async () => {}
export const hiddenUnknown: (n: number) => unknown = async (n) => n
export const hiddenOptional: (() => void) | undefined = async () => {}
export const hiddenOverload: { (): Promise<void>; (n: number): void } = async () => {}
export const hiddenParenthesised: () => void = (async () => {})
export const saidPromise: () => Promise<number> = async () => 1
export async function awaitsSaid(): Promise<number> { return await saidPromise() }
