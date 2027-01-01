// One statement declares both, left to right: `C` reads the arrow `laterArrow` before it is initialised.
export const C: number[] = true ? [1, 2].map(laterArrow) : [], laterArrow = (x: number): number => x + 1
