/** T-P6-679: the names of this program that stand twice in one scope and are one thing. Each question that says so goes to the checker. */
import { type Shape } from "./numbers.ts"
import { one, own } from "./all.ts"

/** The imported name is a type, and this one a value. */
const Shape = 2
export const area = (s: Shape): number => s.side * Shape

/** Two bodies of one type declare one member alike. */
export interface Point { readonly x: number }
export interface Point { readonly x: number; readonly y: number }
// A comment hides errors of this file, so the two types of `x` are compared.
// @ts-ignore
export const sum = (p: Point): number => p.x + p.y + own(one)

/** Refused, whatever a question gives. */
export const text = (n: number): string => n.toFixed(Math.random())
