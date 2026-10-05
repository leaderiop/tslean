// DRT-only fixtures (outside the analyzer's tsconfig `include`: the front end would refuse a timer): functions whose module's own timers outlive the call.
// T-RUN-03 review F6: a timer the module armed destroys the worker (exit, spin) shortly after the call returned. The call's
// outcome (9) must not change; the death or block is a fault. Gap A: an interval and an unref()ed one (not seen) stay pending.
export function leakyExit(n: number): number { setTimeout(() => process.exit(3), 10); return 9 }

export function leakySpin(n: number): number { setTimeout(() => { for (;;) { /* blocks the worker */ } }, 10); return 9 }

export function leakyInterval(n: number): number { setInterval(() => {}, 10); return 9 }

export function leakyUnrefInterval(n: number): number { setInterval(() => {}, 10).unref(); return 9 }
