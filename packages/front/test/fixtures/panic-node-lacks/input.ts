// T-P6-830: each uses a built-in that Node 22 does not have, and no name in the source has a declaration of its own.
export const byKey = (x: number): number => Math["f16round"](x)
export const inPattern = (x: number): number => { const { f16round } = Math; return f16round(x) }
export const underIn = (): boolean => "f16round" in Math
export const ofParameter = <T extends Map<string, number>>(m: T): number => m["getOrInsert"]("a", 1)
export const callsIt = (m: Map<string, number>): number => ofParameter(m)
// Not one of them.
export const beside = (x: number): number => Math["abs"](x)
