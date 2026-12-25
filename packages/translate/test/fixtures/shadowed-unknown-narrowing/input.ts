// T-P6-188: an `unknown` local whose Lean name needs guillemets, narrowed by a `match`. The payload of the arm is named
// after the local, in plain identifier characters.

// The parameter of the callback shadows the function's `x`: a `?:`, one per kind that has a payload.
export function strCond(x: unknown): string[] {
  return Array.isArray(x) ? x.map((x) => (typeof x === "string" ? x : "?")) : []
}

export function numCond(x: unknown): number[] {
  return Array.isArray(x) ? x.map((x) => (typeof x === "number" ? x : -1)) : []
}

export function boolCond(x: unknown): boolean[] {
  return Array.isArray(x) ? x.map((x) => (typeof x === "boolean" ? !x : false)) : []
}

export function arrCond(x: unknown): number[] {
  return Array.isArray(x) ? x.map((x) => (Array.isArray(x) ? x.length : -1)) : []
}

// The same in an `if`.
export function strIf(x: unknown): string[] {
  if (!Array.isArray(x)) return []
  return x.map((x) => {
    if (typeof x === "string") return x + "!"
    return "?"
  })
}

export function numIf(x: unknown): number[] {
  if (!Array.isArray(x)) return []
  return x.map((x) => {
    if (typeof x === "number") return x
    return -1
  })
}

export function boolIf(x: unknown): boolean[] {
  if (!Array.isArray(x)) return []
  return x.map((x) => {
    if (typeof x === "boolean") return !x
    return false
  })
}

export function arrIf(x: unknown): number[] {
  if (!Array.isArray(x)) return []
  return x.map((x) => {
    if (Array.isArray(x)) return x.length
    return -1
  })
}

// Three locals of one name, each narrowed while the ones around it are: every read is its own local's payload.
export function nested(x: unknown): boolean[] {
  return Array.isArray(x) ? x.map((x: unknown) => (Array.isArray(x) ? x.some((x: unknown) => (typeof x === "number" ? x > 1 : false)) || x.length > 2 : false)) : []
}

// The shadowed local is itself read at its payload, beside the one that shadows it.
export function outer(x: unknown, xs: readonly unknown[]): string[] {
  if (typeof x === "string") {
    const inner = xs.map((x) => (typeof x === "string" ? x : "?"))
    return [x, ...inner]
  }
  return []
}

// A `const` of an inner block.
export function block(x: unknown, y: unknown): string {
  if (typeof x === "string") {
    const x: unknown = y
    if (typeof x === "string") return x
    return "inner"
  }
  return "outer"
}

// A name that needs guillemets without a shadowed local.
export function dollar($v$: unknown): string {
  if (typeof $v$ === "string") return $v$
  return "?"
}

// `x#2` and `x_2` have the same plain characters: each read is still its own local's payload.
export function sameStem(x: unknown, x_2: unknown): string[] {
  return Array.isArray(x) ? x.map((x) => (typeof x === "string" ? (typeof x_2 === "string" ? x + x_2 : "!") : "?")) : []
}
