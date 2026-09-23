// expect-reject: E022
export type Ns = ReadonlyArray<number>
export const cat = (a: Ns, b: Ns): Ns => [...a, ...b]
