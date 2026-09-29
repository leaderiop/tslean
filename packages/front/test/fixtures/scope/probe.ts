// T-P0-54 probe (the T-P5-02 reviewer's): every later function names an ambient value
// or a library constant spelled like one of `f`'s parameters. The parameters used to
// stay in the lowering scope, so each lowered to a reference to a local bound nowhere.
export function f(q: number, qf: (n: number) => number, NaN: number, Infinity: number): number {
  return q + qf(NaN) + Infinity
}

export function g(): number {
  return q + 1
}

export function h(n: number): number {
  return qf(n)
}

export function nan(): number {
  return NaN
}

export function inf(): boolean {
  return Infinity > 0
}

export function lam(): number {
  return [1, 2].map((x) => x + q).length
}

// A parameter that shadows a library global is the parameter.
export function shadowNaN(NaN: number): number {
  return NaN
}

// The library's own constants still lower to their models.
export function libraryConstants(): boolean {
  return Number.MAX_SAFE_INTEGER > Math.PI && NaN !== Infinity
}
