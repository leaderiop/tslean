// T-P6-155: a `void` beside anything but `undefined` stays refused.
export function orNull(ys: (void | null)[]): number { return ys[0] === undefined ? 1 : 9 }
export function orNil(x: void | null | undefined): number { return x === undefined ? 1 : 9 }
export function orNumber(x: void | number): number { return x === undefined ? 1 : 9 }
