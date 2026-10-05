export interface Box<T> {
  readonly value: T
}

export function pick<T>(value: T, fallback: T): T {
  if (value === undefined) {
    return fallback
  }
  return value
}

export function firstOf<T>(items: T[]): T | undefined {
  return items.length > 0 ? items[0] : undefined
}

export function boxed(value: number): Box<number> {
  return { value }
}

export const useTwo = (a: number, b: string): number => {
  const n = pick<number>(a, 0)
  const s = pick<string>(b, "x")
  return n + s.length
}

export const useTwoInferred = (a: number, b: string): number => {
  const n = pick(a, 0)
  const s = pick(b, "x")
  return n + s.length
}

export const firstNumber = (items: number[]): number | undefined => firstOf(items)

export const firstString = (items: string[]): string | undefined => firstOf(items)

export function recur<T>(value: T): T {
  return recur<[T, T]>(value)[0]
}

import { project, pickFallback } from "./helpers.ts"

export interface Subject {
  readonly id: string
  readonly name: string
}

export const crossFile = (subject: Subject): { decisionId: string; subject: Subject } => {
  const decision = { id: "d1" }
  const projected = project(decision, subject)
  const id = pickFallback(decision.id, "unknown")
  return { decisionId: id, subject: projected }
}

// T-CHK-05: one generic instantiated at the same type from several call sites is one instance.
export function same<T>(value: T): T {
  return value
}

export const sameFromA = (a: number): number => same(a)

export const sameFromB = (b: number): number => same<number>(b + 1)
