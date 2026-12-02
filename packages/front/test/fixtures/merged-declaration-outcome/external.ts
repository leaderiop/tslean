// T-P6-38: a merged function whose row is refused takes the external only it calls out of the module.
export function g(n: number): number { return Math.hypot(n, 1) }
export namespace g { export const k = 1 }
export function h(n: number): number { return Math.atan2(n, 2) }
