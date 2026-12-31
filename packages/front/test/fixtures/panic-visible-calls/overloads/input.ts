/** T-P6-327: `use` is a method of the package by one signature of `picked` and any function by the other, which is the one that this call has. So the state is
 * refused. With the list of parameters of that signature lost, the other one is no answer for both. */
import { picked } from "tsl-shapes"

export const K: { readonly x: number } = { x: 1 }
export const readK = (): number => K.x

// The program makes the name of Function, and a read under it goes on.
export const named: string = ["con", "structor"].join("")
export function kept(d: { readonly [key: string]: object }, at: string): readonly unknown[] {
  return [d[at]]
}

interface Texts { (): number; readonly toString: () => string }
export function run(text: number | Texts): unknown {
  return picked(1).use(text)
}
