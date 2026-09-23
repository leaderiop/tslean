// expect-reject: E022
export type Ns = ReadonlyArray<number>
export const cat3 = (a: Ns, b: Ns, c: Ns): Ns => [...a, ...b, ...c]
