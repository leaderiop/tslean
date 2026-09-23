import { Effect } from "effect"

export interface Item { readonly id: string; readonly qty: number }
export type Items = ReadonlyArray<Item>

export const lookup = (items: Items, id: string): number | undefined => {
  const hit = items.find((i) => i.id === id)
  if (hit === undefined) {
    return undefined
  }
  return hit.qty
}
