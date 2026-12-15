// T-P6-13: uses that cannot be made concrete refuse at the use, never at the generic declaration.

export interface Holder<T> {
  readonly held: T
}

// A use at a type parameter of an uninstantiated generic: `T` of `unwrap` is bound by no call site.
export function unwrap<T>(h: Holder<T>): T {
  return h.held
}

// Polymorphic recursion: `Nest<number>` needs `Nest<number[]>`, and so on; the set never closes.
export type Nest<T> = { readonly v: T; readonly inner: Nest<T[]> | undefined }

export function nestValue(n: Nest<number>): number {
  return n.v
}

// An instantiation named like a declaration of its module is refused, never shared.
export interface Wrap<T> {
  readonly w: T
}

export interface Wrap__num {
  readonly other: string
}

export function readWrap(x: Wrap<number>): number {
  return x.w
}

// ... and one named like a type alias of its module (a name the module spells, whatever kind of declaration it is).
export type Wrap__str = string

export function readWrapString(x: Wrap<string>): string {
  return x.w
}
