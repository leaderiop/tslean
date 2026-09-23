import { Effect } from "effect"

export interface Entry { readonly k: string }
export type Entries = ReadonlyArray<Entry>

export const append = (xs: Entries, k: string): Entries => [...xs, { k }]
