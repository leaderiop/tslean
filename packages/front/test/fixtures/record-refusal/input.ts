// T-P0-28: a record whose field cannot be mapped is refused, never emitted
// with fewer fields than the TypeScript interface.

export type Mode = "on" | "off"

/** Every field maps: emitted with both fields. */
export interface Good {
  readonly a: number
  readonly b: string
}

/** `symbol` has no v0 mapping (TSL-E102): the whole record is refused. (It was `unknown`, TSL-E101, until T-P0-46
 * mapped a field typed `unknown` to the carrier.) */
export interface Bad {
  readonly ok: number
  readonly bad: symbol
}

/** Direct dependency on the refused record. */
export interface Holder {
  readonly inner: Bad
  readonly n: number
}

/** Dependency through an option and an array. */
export interface OptionalHolder {
  readonly maybe?: Bad
  readonly many: ReadonlyArray<Bad>
}

/** Dependency two levels away. */
export interface Outer {
  readonly holder: Holder
  readonly mode: Mode
}

/** Depends only on a healthy record: stays emitted. */
export interface Fine {
  readonly good: Good
  readonly mode: Mode
}

export type HolderAlias = Holder

export interface ThroughAlias {
  readonly alias: HolderAlias
}

export const useGood = (g: Good): number => g.a

export const useBad = (b: Bad): number => b.ok

export const useHolder = (h: Holder): number => h.n

export const useFine = (f: Fine): string => f.good.b
