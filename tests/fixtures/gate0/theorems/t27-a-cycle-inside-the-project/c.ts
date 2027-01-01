// the way back is an import() at the top, in a try: d loads c, and c loads d while it runs
export const P = 5
export function five(): number { return P }
try { void import("./d.ts") } catch { }
export const Q = 6
