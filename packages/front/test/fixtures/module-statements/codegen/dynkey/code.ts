// `eval` reached through a computed key of the global object: code built at run time reaches everything.
export const S: { n: number } = { n: 1 }
export const readS = (k: number): number => S.n + k
const NAME: string = ["ev", "al"].join("")
;(globalThis as unknown as Record<string, (code: string) => unknown>)[NAME]!("1 + 1")
