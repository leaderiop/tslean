// T-P6-66: an interface, an enum and a type alias of a namespace sharing the
// name of a top-level declaration of the same module.

export interface Shape {
  readonly side: number
}

export enum Color {
  Red = "red",
  Blue = "blue",
}

export type Pair = { readonly a: number; readonly b: number }

export type Mode = "on" | "off"

export type Msg = { readonly tag: "ping"; readonly n: number } | { readonly tag: "pong"; readonly s: string }

export namespace Inner {
  export interface Shape {
    readonly radius: string
  }
  export enum Color {
    Green = "green",
    Yellow = "yellow",
  }
  export type Pair = { readonly first: string }
  export type Mode = "up" | "down"
  export type Msg = { readonly tag: "open"; readonly id: string } | { readonly tag: "close"; readonly code: number }
}

export function topShape(s: Shape): Shape {
  return s
}

export function innerShape(s: Inner.Shape): Inner.Shape {
  return s
}

export function topColor(c: Color): Color {
  return c
}

export function innerColor(c: Inner.Color): Inner.Color {
  return c
}

export function topPair(p: Pair): Pair {
  return p
}

export function innerPair(p: Inner.Pair): Inner.Pair {
  return p
}

export function topMode(m: Mode): Mode {
  return m
}

export function innerMode(m: Inner.Mode): Inner.Mode {
  return m
}

export function topMsg(m: Msg): Msg {
  return m
}

export function innerMsg(m: Inner.Msg): Inner.Msg {
  return m
}

export interface HolderInner {
  readonly s: Inner.Shape
  readonly c: Inner.Color
  readonly p: Inner.Pair
  readonly m: Inner.Mode
  readonly g: Inner.Msg
}
