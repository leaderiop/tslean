import { LATER } from "./b.ts"
// `LATER` starts later in its file than `C` in this one; it belongs to another module, which is initialised first.
export const C: number = LATER + 1
