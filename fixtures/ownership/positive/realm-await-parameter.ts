/** Realm assumption 4, safe variant: the async function reads only its own locals across the
 * `await`. */

export async function addOne(a: number): Promise<number> {
  return a + 1
}

export async function addAcrossAwait(a: number, b: number): Promise<number> {
  const x = await addOne(a)
  return x + b
}
