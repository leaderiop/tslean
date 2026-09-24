// expect-reject: E026
// Array indexing (`xs[0]`) has no standalone lowering — only recognized
// inside the exact `.every((x,i) => x === other[i])` idiom (SUB-R-142/143).
export const first = (xs: ReadonlyArray<string>): string => xs[0]
