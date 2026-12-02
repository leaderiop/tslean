// T-FLOW-32 (review F1/F2): a left operand that lands at a UNION result (its flow site converts it to a `Sum`) has no
// test over its own type, so each of these is refused TSL-E500, never emitted ill-typed. The `&&` ones are refused on
// main too (no site); `n || s` and `c || n` were emitted on main as a `Sum` binding tested by `JsNum` / `Bool` patterns.
export const boolAndNum = (c: boolean, n: number) => c && n
export const boolAndStr = (c: boolean, s: string) => c && s
export const boolAndOptNum = (c: boolean, n: number | undefined) => c && n
export const boolAndOptNumAnnotated = (c: boolean, n: number | undefined): number | boolean | undefined => c && n
export const boolAndNumOrBool = (c: boolean, n: number | boolean) => c && n
export const numOrStr = (n: number, s: string) => n || s
export const boolOrNum = (c: boolean, n: number) => c || n
