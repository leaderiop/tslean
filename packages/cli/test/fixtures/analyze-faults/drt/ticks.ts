// T-P6-604: a timer that the module starts while it loads. Its throws belong to no call, whichever function runs when they come.
let left = 200
const ticking = setInterval(() => { if (--left === 0) clearInterval(ticking); throw new Error("tick") }, 1)

export function bad(x: number): number { return x === 3 ? 0 : x + 1 }

export function clean(n: number): number { return n + 1 }
