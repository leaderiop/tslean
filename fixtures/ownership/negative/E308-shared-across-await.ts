/**
 * Realm assumption 4 (spec 007 §10): shared mutable state read across an `await`.
 *
 * JS: another job may run between the `await` and its resumption and change `counter`, so
 * `readsAcrossAwait(1)` can return anything `counter` holds then. A naive translation models
 * `await` as a sequential bind and reads the value `counter` had before the suspension.
 */

let counter = 0

export async function addOne(a: number): Promise<number> {
  return a + 1
}

export async function readsAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  return x + counter
}

export async function writesAcrossAwait(a: number): Promise<number> {
  const x = await addOne(a)
  counter = x
  return x
}
