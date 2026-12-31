// A write through a Proxy of module state: the state is the target, so what the block does with the proxy can write it. No other state of a
// program depends on a handler like this one (T-P6-631).
const F4: { A: number } = { A: 1 }
{ const p = new Proxy(F4, {}); p.A = 5 }
export const f4Val = (n: number): number => F4.A + n
