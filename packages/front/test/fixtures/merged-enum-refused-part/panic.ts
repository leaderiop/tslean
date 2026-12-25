/** T-P6-200: an enum in two parts, both read without a panic; the test injects one panic into the collection. */

export enum Split { A = "a" }
export enum Split { B = "b" }
export enum Whole { C = "c" }

export function split(x: Split): boolean { return x === "a" }
export function splitA(x: Split.A | "z"): boolean { return x === "z" }
export function splitB(x: Split.B | "z"): boolean { return x === "z" }
export function whole(x: Whole): boolean { return x === "c" }
