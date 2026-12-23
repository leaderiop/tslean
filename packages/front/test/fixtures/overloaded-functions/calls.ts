import { area, arity, countdown, diffDays, flag, label, sameDay, size, twice, type Circle, type DateInput, type MaybeDateInput, type Square } from "./input.ts"

export function sameDayOne(a: DateInput): boolean {
  return sameDay(a)
}
export function sameDayTwo(a: DateInput, b: MaybeDateInput): boolean {
  return sameDay(a, b)
}
export function sameDayNullFirst(b: DateInput): boolean {
  return sameDay(null, b)
}
export function sameDayStrings(a: string, b: string): boolean {
  return sameDay(a, b)
}
export function daysOmitted(a: string): number {
  return diffDays(a)
}
export function daysNull(a: string): number {
  return diffDays(a, null, "floor")
}
export function daysBoth(a: string, b: string): number {
  return diffDays(a, b)
}
export function sizeOfText(x: string): number {
  return size(x) + 1
}
export function sizeOfNumber(x: number): number {
  return size(x) + 1
}
export function sizes(xs: readonly string[]): number[] {
  return xs.map((x) => size(x))
}
export function arities(a: number, b: number): string {
  return `${arity(a)}, ${arity(a, b)}`
}
export function circleArea(r: number): number {
  return area({ kind: "circle", r })
}
export function heldArea(c: Circle): number {
  return area(c)
}
export function squareArea(side: number): number {
  return area({ kind: "square", side })
}
export function twiceAll(xs: readonly number[]): number[] {
  return xs.map(twice)
}
export function count(n: number): number {
  return countdown(n)
}
export function flags(): string {
  return `${flag(true)} ${flag(false)}`
}
export function heldSquare(s: Square): number {
  return area(s)
}
/** tempo's `diffHours`: neither overload takes two values that may both be `null`; the implementation does. */
export function daysAndOne(a: MaybeDateInput, b?: MaybeDateInput): number {
  // @ts-ignore
  return diffDays(a, b) + 1
}
export function labels(): string {
  return `${label("id")} ${label("x", "y")}`
}
