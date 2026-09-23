import { Effect } from "effect"

export interface Item { readonly id: string; readonly qty: number }
export type Items = ReadonlyArray<Item>

export const inStock = (items: Items): Items => items.filter((i) => i.qty > 0)
