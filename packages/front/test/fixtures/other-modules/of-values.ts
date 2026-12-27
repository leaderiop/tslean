/** The type of a value of `values.ts`, which has it from `types.ts`. */
import { made } from "./values.ts"
export type Made = typeof made
export class Holds { readonly made = made.seed }
