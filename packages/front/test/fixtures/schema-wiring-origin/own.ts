// T-P6-288: the program's own object named `Schema`, and the same object under another name. Their constants have the same outcomes.
const Schema = { make: (n: number): number => n + 1, nested: { unit: 7 }, unit: 7 }
export const own = Schema.make(3)
export const nested = Schema.nested.unit
export const unit = Schema.unit
export const useOwn = (): number => nested + unit

const Other = { make: (n: number): number => n + 1, nested: { unit: 7 }, unit: 7 }
export const ownOther = Other.make(3)
export const nestedOther = Other.nested.unit
export const unitOther = Other.unit
export const useOwnOther = (): number => nestedOther + unitOther
