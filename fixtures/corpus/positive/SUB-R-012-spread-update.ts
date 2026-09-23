import { Effect } from "effect"

export interface Point { readonly x: number; readonly y: number }

export const moveX = (p: Point, dx: number): Point => ({ ...p, x: p.x + dx })
