/** T-P6-200: string enums declared in two parts, one of which is refused, each in both orders of the parts, beside the same
 * enum written in one part. */

export enum InfOne { A = "a", B = 1e999 }
export enum InfLast { A = "a" }
export enum InfLast { B = 1e999 }
export enum InfFirst { B = 1e999 }
export enum InfFirst { A = "a" }

export enum LateOne { A = "a", B = 1 }
export enum LateLast { A = "a" }
export enum LateLast { B = 1 }
export enum LateFirst { B = 1 }
export enum LateFirst { A = "a" }
/** A member without a value is a number, and hides no member after it. */
export enum Bare { A }
export enum Bare { B = "b" }

/** An enum and a namespace of one name: the namespace adds no value. */
export enum Tone { Low = "low" }
export declare namespace Tone { type Level = 1 }

export function infOne(x: InfOne): boolean { return x === "a" }
export function infLast(x: InfLast): boolean { return x === "a" }
export function infFirst(x: InfFirst): boolean { return x === "a" }
export function infKeys(x: ReadonlySet<InfLast>): number { return x.size }
export function lateOne(x: LateOne): boolean { return x === "a" }
export function lateLast(x: LateLast): boolean { return x === "a" }
export function lateFirst(x: LateFirst): boolean { return x === "a" }
export function lateMember(x: LateLast.A | "z"): boolean { return x === "z" }
export function bareMember(x: Bare.B | "z"): boolean { return x === "z" }
export function tone(x: Tone): boolean { return x === "low" }
