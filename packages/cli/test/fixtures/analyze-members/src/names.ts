// T-P6-643: the module exports each name of this file under which it has another declaration. Node must never run that one.
function f(x: number): number {
  return x - 1
}
export function g(x: number): number {
  return x > 0 ? 1 : 2
}
class C {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  static less(x: number): number {
    return x - 1
  }
}
export class D {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  static less(x: number): number {
    return x > 0 ? 1 : 2
  }
}
export { g as f, D as C }
/** Another module exports one of this name, too. */
function starred(x: number): number {
  return x - 1
}
function taken(x: number): number {
  return x - 1
}
function typed(x: number): number {
  return x - 1
}
export * from "./others.ts"
export { given as taken } from "./others.ts"
export type { typed }
/** Exported, but its name is that of another. */
function swapped(x: number): number {
  return x - 1
}
function second(x: number): number {
  return x > 0 ? 1 : 2
}
export { swapped as second, second as swapped }
