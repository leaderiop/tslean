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

/** A top-level enum the collection refuses (numeric members): its member types re-refuse TSL-E114. */
export enum Level {
  Low = 1,
  High = 2,
}

export namespace Tones {
  /** A string enum of a namespace whose member names are the refused enum's. */
  export enum Tone {
    Low = "low",
    High = "high",
  }
  /** A string enum of a namespace named like the refused top-level enum Level (and with its member names). */
  export enum Level {
    Low = "low",
    High = "high",
  }
}

export function lowLevel(l: Level.Low): Level.Low {
  return l
}

export function lowTone(t: Tones.Tone.Low): Tones.Tone.Low {
  return t
}

export function topLevel(l: Level): Level {
  return l
}

export function useTone(t: Tones.Level): Tones.Level {
  return t
}

export interface ToneHolder {
  readonly t: Tones.Level
}

export type AliasTone = Tones.Level

export function viaAliasTone(t: AliasTone): AliasTone {
  return t
}

export type AliasLevel = Level

export function optLevel(l: Level | undefined): Level | undefined {
  return l
}
