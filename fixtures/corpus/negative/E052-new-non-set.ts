// expect-reject: E052
// `new X(...)` for any X other than `Set` is not in the v0 dialect —
// only `new Set(arr)` (SUB-R-135) is recognized.
export const f = (): ReadonlyArray<string> => [...new Array(3)]
