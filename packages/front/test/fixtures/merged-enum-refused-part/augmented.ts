/** T-P6-200: a module whose enums `augmenting.ts` gives another part in a `declare module` block. */

export enum Aug { A = "a1" }
export enum AugNum { A = "a" }
export enum AugInf { A = "a" }

export function aug(x: Aug): boolean { return x === "a1" }
export function augNum(x: AugNum): boolean { return x === "a" }
export function augInf(x: AugInf): boolean { return x === "a" }
