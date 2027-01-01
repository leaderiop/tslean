import { Brand } from "effect"

// T-P6-827: a constant that holds a `Brand.nominal<T>()` is a function, which code that the model does not run cannot change.
export type Role = string & Brand.Brand<"Role">
export const makeRole = Brand.nominal<Role>()
export const asArrow = (text: string): Role => text as Role
export const table = { x: 1, y: 2 }
export const reads = (text: string): boolean => makeRole(text) === asArrow(text)
export const readsTable = (word: "x" | "y"): number => table[word]
/** It runs while the module loads, and the model does not run it. */
export const ran: unknown = Reflect.apply(JSON.parse, undefined, [table, makeRole, asArrow])
