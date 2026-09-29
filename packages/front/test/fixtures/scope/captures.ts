// T-P0-54: captures are the enclosing function's locals, by symbol. `first`'s
// parameter `n` used to be listed as a capture of `later`'s lambda, which binds
// its own `n`; and a lambda's own parameter spelled like an earlier function's
// parameter was listed as a capture of itself.
export function first(n: number, role: string): string {
  return `${n}${role}`
}

export function later(xs: readonly number[]): readonly number[] {
  return xs.map((x) => {
    const n = x + 1
    return n
  })
}

export function ownParam(roles: readonly string[]): readonly string[] {
  return roles.map((role) => role + "!")
}

export function realCapture(xs: readonly number[], k: number): readonly number[] {
  return xs.map((x) => x + k)
}

// A shorthand property reads the local, not the property.
export function shorthand(k: number): { readonly k: number } {
  const f = (): { readonly k: number } => ({ k })
  return f()
}
