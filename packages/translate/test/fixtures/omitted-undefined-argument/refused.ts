// T-P6-165, beside the rule: TypeScript also lets a call omit a parameter of type `void` that is not optional.

function required(n: number, x: void): number { return x === undefined ? n : 9 }
export function omittedVoid(): number { return required(4) }
