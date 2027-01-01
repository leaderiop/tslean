// T-P6-288: the program's own object named `Schema`. Its constants are values of the program.
const Schema = { make: (n: number): number => n + 1, nested: { make: (n: number): number => n * 2 }, unit: 7 }
export const own = Schema.make(3)
export const nested = Schema.nested.make(4)
export const unit = Schema.unit
export const useOwn = (): number => own + nested + unit
