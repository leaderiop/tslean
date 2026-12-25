/** T-P6-205: a module whose enum has a part in a `declare module` block of `part-augment.ts`. */

import type { Aug as Other } from "./part-other.ts"

export enum Aug { A = "a" }

/** The enum of another module that shares the name is no part of it. */
export function other(x: Other.C | "z"): boolean { return x === "z" }
export function augA(x: Aug.A | "z"): boolean { return x === "z" }
export function augB(x: Aug.B | "z"): boolean { return x === "z" }
