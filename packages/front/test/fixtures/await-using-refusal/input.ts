// `using` and `await using` dispose their value when the block ends (and
// await the disposal); the model does not run that, so a body that declares
// one is refused, never lowered as a `const` (T-CHK-09, C09.7).
const handle = (id: number) => ({ id, [Symbol.dispose]: (): void => {} })
const asyncHandle = (id: number) => ({ id, [Symbol.asyncDispose]: async (): Promise<void> => {} })

export async function awaitUsingBody(): Promise<number> {
  await using h = asyncHandle(1)
  return h.id
}

export function usingBody(): number {
  using h = handle(1)
  return h.id
}

export function usingForOfHead(): number {
  let total = 0
  for (using h of [handle(1)]) total += h.id
  return total
}

export async function awaitUsingForOfHead(): Promise<number> {
  let total = 0
  for (await using h of [asyncHandle(1)]) total += h.id
  return total
}

export function usingForInit(): number {
  let total = 0
  for (using h = handle(1); total < 1; total += 1) total += h.id
  return total
}

export function constBody(): number {
  const n = 1
  return n + 1
}

export function letBody(): number {
  let n = 1
  n += 1
  return n
}

export function constForOf(xs: readonly number[]): number {
  let total = 0
  for (const x of xs) total += x
  return total
}
