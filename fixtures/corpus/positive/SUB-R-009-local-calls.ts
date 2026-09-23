import { Effect } from "effect"

const base = (n: number): number => n + 1

export const bumped = (n: number): number => base(n)
