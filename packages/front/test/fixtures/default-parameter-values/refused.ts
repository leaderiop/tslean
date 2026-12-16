// T-P6-31: what stays refused.

// `T | null` with a default: `T | null | undefined` at the call boundary (TSL-E123).
export function nullable(x: number | null = 5): boolean {
  return x === null
}

// A refused default expression keeps the declaration refused with its own code, at the expression.
export function badDefault(x: number = ~1): number {
  return x
}

// A destructuring parameter with a default: lowered since T-P6-45 (`pat' ?? d`, then the pattern reads it).
export function patterned({ a }: { readonly a: number } = { a: 1 }): number {
  return a
}

// `unknown` admits more than `undefined` as an absent value.
export function unknownDefault(x: unknown = 1): boolean {
  return typeof x === "number"
}

// A write into a defaulted parameter's value reaches the caller's object when the argument is given: the parameter's
// binding is the parameter, as for any parameter.
export function writeDefault(o: { n: number } = { n: 0 }): number {
  o.n = 1
  return o.n
}

// A receiver-mutating call on the defaulted binding (a local that may be the caller's array): TSL-E313.
export function pushDefault(xs: number[] = []): number {
  xs.push(1)
  return xs.length
}

// A lambda that writes its own defaulted parameter is refused as for any lambda parameter.
export function lambdaWrite(n: number): number {
  const f = (k: number = 1): number => {
    k = k + n
    return k
  }
  return f()
}

// A local array the lambda reads ONLY in a parameter default is a capture (review F1): it escapes when the closure is
// created, so a later receiver mutation of it is refused, as in the control whose body names it.
export function captureOnlyInDefault(): number {
  const xs: number[] = [1]
  const f = (k: readonly number[] = xs): number => k.length
  xs.push(2)
  return f()
}
export function captureInBody(): number {
  const xs: number[] = [1]
  const f = (): number => xs.length
  xs.push(2)
  return f()
}
