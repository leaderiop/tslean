// T-P6-66: the first declaration of the module, the union alias `U`, is the
// one a panic at the first contained read of the type collection sets aside
// (TSL-E241). The alias `Inner.U` of a namespace shares its name but is another
// declaration: its type is never refused with the set-aside one.
export type U = "a" | "b"

export namespace Inner {
  export type U = "x" | "y"
}

export function useTop(u: U): U {
  return u
}

export function useInner(u: Inner.U): Inner.U {
  return u
}
