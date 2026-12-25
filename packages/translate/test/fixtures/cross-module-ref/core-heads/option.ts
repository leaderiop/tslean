// T-P2-55 review: a module whose Lean namespace component is `Option`, declaring
// `map`, `bind` and `getDM`. Inside any namespace under the same parent, Lean resolves a
// written `Option.map` to this module's `map` before Lean core's.
export const K = 1
export function map(f: (x: number) => number, o: number): number {
  return f(o) + 1000
}
export function bind(o: number, f: (x: number) => number): number {
  return f(o) + 2000
}
export function getDM(o: boolean, f: boolean): boolean {
  return !o && f
}
