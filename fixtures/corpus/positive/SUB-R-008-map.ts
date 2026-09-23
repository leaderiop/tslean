import { Effect } from "effect"

export interface Item { readonly id: string; readonly qty: number }
export type Items = ReadonlyArray<Item>

export const bumpAll = (items: Items): Items =>
  items.map((i) => ({ id: i.id, qty: i.qty + 1 }))
