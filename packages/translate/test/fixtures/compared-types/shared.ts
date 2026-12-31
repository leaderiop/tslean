// T-P6-761: two unions that share a literal, a kind or their absence.
const one = (n: number): 1 | "a" => (n > 0 ? 1 : "a")
const other = (n: number): 1 | "b" => (n === 1 ? 1 : "b")
export function sharedLiteral(n: number): boolean { return one(n) === other(n) }
const mixed = (n: number): number | "a" => (n > 1 ? n : "a")
const way = (n: number): "a" | "b" => (n > 0 ? "a" : "b")
export function sharedText(n: number): boolean { return mixed(n) === way(n) }
const textOrNumber = (n: number): number | string => (n > 1 ? n : "true")
const textOrTruth = (n: number): string | boolean => (n > 0 ? "true" : true)
export function sharedKind(n: number): boolean { return textOrNumber(n) === textOrTruth(n) }
const maybe = (n: number): number | string | undefined => (n > 1 ? undefined : n > 0 ? n : "x")
const truth = (n: number): boolean | undefined => (n > 2 ? undefined : n > 0)
export function sharedAbsence(n: number): boolean { return maybe(n) === truth(n) }
