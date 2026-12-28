// A write through a Proxy of module state. A handler can show any member, so a program that names Proxy keeps no module state (T-P6-497): it
// has one of its own.
const F4: { A: number } = { A: 1 }
{ const p = new Proxy(F4, {}); p.A = 5 }
export const f4Val = (n: number): number => F4.A + n
