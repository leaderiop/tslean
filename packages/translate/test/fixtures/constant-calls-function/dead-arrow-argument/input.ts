// `laterArrow` is passed to `map`, which calls it at load, above its declaration.
export const C: number[] = true ? [1, 2].map(laterArrow) : []
export const laterArrow = (x: number): number => x + 1
