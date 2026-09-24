import { Effect } from "effect"

export interface Wrap {
  readonly value: string
  readonly extra?: string
}

// `w?.value` — the accessed field is plain, so `?.` only adds w's own
// optionality: Option.map.
export const readValue = (w: Wrap | undefined): string | undefined => w?.value

// `w?.extra` — the accessed field is itself optional, so `?.` flattens two
// Option layers into one (TS semantics): Option.bind.
export const readExtra = (w: Wrap | undefined): string | undefined => w?.extra
