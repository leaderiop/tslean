// T-P6-606: the trust analysis asks the checker each kind of question about this module that `module-statements` leaves out.
export const K = { x: 1 }
export const readK = (): number => K.x
export const byShorthand = (o: { x: number }): void => { let assign: typeof Object.assign; ({ assign } = Object); assign(o, { x: 2 }) }
export const ofGlobal = (): unknown => globalThis.process
export function step(n: number): number { return n + 1 }
export const steps = [step]
export const table = [1, 2, 3]
export const sum = (): number => { let s = 0; for (const n of table) s += n; return s }
export const doubled = (): readonly number[] => table.map((n) => n * 2)
console.log(steps[0]!(1))
