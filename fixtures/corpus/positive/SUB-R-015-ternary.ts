import { Effect } from "effect"

export const sign = (n: number): string => (n > 0 ? "pos" : "nonpos")
