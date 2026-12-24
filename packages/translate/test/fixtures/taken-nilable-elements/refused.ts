// T-P6-138: a tuple is a product in the model, so no element is taken out of it as out of a list.
export function tuple(n: number): number | undefined {
  const xs: [number, number] = [n, 1]
  const x = xs.pop()
  return x
}
