// T-P0-58: a binding that shadows an outer one of the same name, in every
// scope kind. Every function here is checked against a fresh Node run
// (`packages/translate/test/shadowing.test.ts`).

export interface Err {
  readonly _tag: "Err"
  readonly code: number
}

/** Throws a record carrying `n` when `n > 0`. */
export const failWith = (n: number): number => {
  if (n > 0) {
    throw { _tag: "Err", code: n } as Err
  }
  return 0
}

/** A bare block's `const` shadows the outer one only inside the block (the
 * reviewer's silent row: the spliced TSIR returned the inner value). */
export function bareConst(a: number): number {
  const x = 5
  {
    const x = a * 2
    if (x > 100) return x
  }
  return x
}

/** A bare block's `let` shadow assigned inside the block. */
export function bareLet(a: number): number {
  let x = 5
  {
    let x = 1
    x = x + a
    if (x > 100) return x
  }
  return x
}

/** Three nested scopes of one name. */
export function nestedBare(a: number): number {
  let s = 0
  {
    let s = 10
    {
      let s = 100
      s += a
      if (s > 1000) return s
    }
    s += a
    if (s > 1000) return s
  }
  return s + a
}

/** A bare block BEFORE the outer declaration of the same name. */
export function blockThenOuter(a: number): number {
  {
    const y = a + 1
    if (y > 100) return y
  }
  const y = a * 3
  return y
}

/** Two sibling bare blocks binding the same name, then the outer one. */
export function siblings(a: number): number {
  let r = a
  {
    const r = 1
    if (r > a) return r
  }
  {
    let r = 2
    r = r * a
    if (r > 100) return r
  }
  r = r + 10
  return r
}

/** `if`/`else` branches shadowing a mutable outer local. */
export function ifShadow(a: number): number {
  let x = a
  if (a > 0) {
    let x = 100
    x = x + 1
    if (x < a) return x
  } else {
    const x = -1
    if (x > a) return x
  }
  x = x + 1
  return x
}

/** A single-statement branch cannot declare; a block branch reads the
 * outer value through the inner initializer. */
export function ifInit(a: number): number {
  const v = a + 1
  if (a > 2) {
    const v = a * 10
    return v
  }
  return v
}

/** A `for` initialiser shadowing an outer `const`. */
export function forShadow(n: number): number {
  const i = 1000
  let acc = 0
  for (let i = 0; i < n; i = i + 1) {
    acc = acc + i
  }
  return acc + i
}

/** A `while` body `const` shadowing a carried local. */
export function whileBody(n: number): number {
  let acc = 0
  let k = 0
  while (k < n) {
    const acc = k * 10
    k = k + 1
    if (acc > 1000) return acc
  }
  return acc + k
}

/** A `while` body `let` shadowing a carried local and assigned. */
export function whileBodyMut(n: number): number {
  let acc = 1
  let k = 0
  while (k < n) {
    let acc = 0
    acc = acc + k
    k = k + acc + 1
  }
  return acc + k
}

/** A `for…of` binding shadowing an outer `const`. */
export function forOfBinding(xs: readonly number[]): number {
  const x = 7
  let sum = 0
  for (const x of xs) {
    sum = sum + x
  }
  return sum + x
}

/** A `for…of` body `let` shadowing the accumulator. */
export function forOfBody(xs: readonly number[]): number {
  let sum = 0
  for (const x of xs) {
    let sum = x
    sum = sum * 2
    if (sum > 100) return sum
  }
  return sum
}

/** `switch` case blocks shadowing an outer local. */
export function switchShadow(k: number): number {
  let r = 1
  switch (k) {
    case 0: {
      const r = 10
      return r + k
    }
    case 1: {
      let r = 20
      r = r + k
      return r
    }
    default: {
      const r = 30
      if (r < k) return r
    }
  }
  r = r + 1
  return r
}

/** A `catch` handler's `const` and a catch binding shadowing outer locals. */
export function catchShadow(n: number): number {
  const e = 3
  const code = 4
  try {
    failWith(n)
  } catch (e) {
    const code = 40
    if (code < n) return code
  }
  return e + code
}

/** A lambda parameter and a lambda-body `const` shadowing outer locals. */
export function lambdaShadow(xs: readonly number[]): number {
  const x = 100
  const k = 1
  const ys = xs.map((x) => {
    const k = x * 2
    return k + 1
  })
  return ys.reduce((a, b) => a + b, 0) + x + k
}

/** An arrow parameter shadowing a parameter of the enclosing function. */
export function lambdaParam(x: number): number {
  const f = (x: number): number => x * 3
  return f(x + 1) + x
}

/** A lambda that reads a captured `t` and assigns its own block-local `t`
 * (T-P0-56: refused TSL-E302 by name before). */
export function lambdaCaptureAndLocal(xs: readonly number[]): number {
  const t = 10
  const ys = xs.map((x) => {
    const base = x + t
    {
      let t = base
      t = t + 1
      if (t > 1000) return t
    }
    return base
  })
  return ys.reduce((a, b) => a + b, 0) + t
}

export interface Box {
  readonly n: number
}

/** A block-level record shadowing a parameter of the same type (T-P0-56: the
 * ownership facts listed one id both owned and borrowed). */
export function innerOwned(o: Box, k: number): number {
  {
    const o: Box = { n: k * 2 }
    if (o.n > 100) return o.n
  }
  return o.n
}
