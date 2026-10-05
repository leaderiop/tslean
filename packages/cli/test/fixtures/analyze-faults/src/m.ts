// T-RUN-03 fault fixtures (D-06 A1): functions whose module leaves a runner fault, an unhandled promise
// rejection or an uncaught timer exception, which belongs to no call. The front end refuses `leakyRejection` and
// `leakyTimer` (a promise and a timer are outside the subset), so the analyzer never plans them: they exist for
// the DRT gate, which drives them through a hand-built declaration. `bad` is the leak-free control of `leaky.ts`.

//@ ensures __result === x + 1
export function bad(x: number): number { return x === 3 ? 0 : x + 1 }

export function leakyRejection(n: number): number { Promise.reject(new Error("rej")); return 9 }

export function leakyTimer(n: number): number { setTimeout(() => { throw new Error("tick") }, 0); return 9 }

export function clean(n: number): number { return n + 1 }

// Timers that fire well after the call returned (T-RUN-03 review F1: the settle). The 600 ms one is later than the
// runner's settle bound (100 ms) and is the documented limit: it is not observed.
export function leakyLate50(n: number): number { setTimeout(() => { throw new Error("late50") }, 50); return 9 }

export function leakyRejectLate30(n: number): number { setTimeout(() => { void Promise.reject(new Error("late30")) }, 30); return 9 }

export function leakyLate15(n: number): number { setTimeout(() => { throw new Error("late15") }, 15); return 9 }

export function leakyLate600(n: number): number { setTimeout(() => { throw new Error("late600") }, 600); return 9 }
