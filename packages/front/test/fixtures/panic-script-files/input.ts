/** T-P6-687: beside a file without import and export, each question about a name, a member, a key and a type goes to the checker. */
export interface Named { readonly name: string }
export interface Sized { readonly size: number }
export type Key = "one" | "two"
const two = 2
export const parts = { one: 1, two }

export const read = (key: Key, list: readonly number[]): number => parts[key] + (list[0] ?? 0)
export const label = ({ name }: Named, more?: string): string => more ?? name
export const both = (b: Named & Sized): number => b.size

/** Refused, whatever a question gives. */
export const text = (n: number): string => n.toFixed(Math.random())
