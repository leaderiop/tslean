// T-P5-05 (EL-COMP-011 §11): the Promise/async adapter's corpus example. An async service computation under sequential
// semantics: `await` is bind, `Promise.all` runs independent async functions that do not await, and a rejection is a
// throw the caller can catch. The DRT gate runs every export in Node (awaited, its rejection captured) against Lean.

export interface Quote {
  readonly base: number
  readonly fee: number
}

export async function basePrice(units: number): Promise<number> {
  if (units < 0) throw "negative units"
  return units * 10
}

export async function handlingFee(units: number): Promise<number> {
  return units > 100 ? 5 : 1
}

export async function quote(units: number): Promise<Quote> {
  const parts = await Promise.all([basePrice(units), handlingFee(units)])
  return { base: parts[0], fee: parts[1] }
}

export async function total(units: number): Promise<number> {
  const q = await quote(units)
  return q.base + q.fee
}

export async function totalOrZero(units: number): Promise<number> {
  try {
    return await total(units)
  } catch {
    return 0
  }
}

export async function bulkTotal(units: number, orders: number): Promise<number> {
  let sum = 0
  for (let i = 0; i < orders; i = i + 1) {
    sum = sum + (await totalOrZero(units))
  }
  return sum
}
