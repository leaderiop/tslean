import { Effect } from "effect"

export interface Point { readonly x: number; readonly y: number }

export const origin = (): Point => ({ x: 0, y: 0 })
