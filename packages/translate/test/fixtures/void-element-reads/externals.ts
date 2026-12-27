// T-P6-155: reads the model takes from a built-in by name. The value has one absent value here too.
export function last(ys: undefined[]): number { const x = ys.at(-1); return x === undefined ? 1 : 9 }
export function held(m: ReadonlyMap<string, undefined>): number { const x = m.get("a"); return x === undefined ? 1 : 9 }
