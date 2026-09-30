// T-P0-52: a declaration whose lowering throws is refused on its own.
export const before = (n: number): number => n + 1

export const boom = (n: number): number => {
  for (let i = 0; i < n; i++) {
    if (i === 2) return i // containment-probe
  }
  return n
}

export const after = (n: number): number => n * 2
