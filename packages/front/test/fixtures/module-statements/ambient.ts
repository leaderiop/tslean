declare const kdi = "q"
export const ambientVal = (n: number): number => (kdi === "q" ? n : -1)
declare function hostF(n: number): number
export const ambientFn = (n: number): number => hostF(n)
