// expect-reject: E051
// SUB-R-132: `??`'s left-hand side must be exactly `x?.field` — a directly
// Option-typed variable (no property access) is out of scope, even though
// `x.getD "default"` would itself be valid Lean; the dialect has no general
// type inference to confirm `x` really is Option-typed here.
export const f = (x: string | undefined): string => x ?? "default"
