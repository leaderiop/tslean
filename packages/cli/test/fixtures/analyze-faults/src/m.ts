// T-RUN-03 fault fixtures (D-06 A1): functions whose module leaves a runner fault, an unhandled promise
// rejection or an uncaught timer exception, which belongs to no call. The front end refuses `leakyRejection` and
// `leakyTimer` (a promise and a timer are outside the subset), so the analyzer never plans them: they exist for
// the DRT gate, which drives them through a hand-built declaration. `bad` is the leak-free control of `leaky.ts`.

//@ ensures __result === x + 1
export function bad(x: number): number { return x === 3 ? 0 : x + 1 }

export function leakyRejection(n: number): number { Promise.reject(new Error("rej")); return 9 }

export function leakyTimer(n: number): number { setTimeout(() => { throw new Error("tick") }, 0); return 9 }

export function clean(n: number): number { return n + 1 }
