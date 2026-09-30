// State other modules write: through a named import, a namespace import, a
// re-export, and a function they call at their top level.
export const V: { n: number } = { n: 1 }
export const readV = (k: number): number => V.n + k
export const V2: { n: number } = { n: 1 }
export const readV2 = (k: number): number => V2.n + k
export const V3: { n: number } = { n: 1 }
export const readV3 = (k: number): number => V3.n + k
export const V4: { n: number } = { n: 1 }
export const readV4 = (k: number): number => V4.n + k
// Never reached by any unmodelled code: stays extracted.
export const U: { n: number } = { n: 1 }
export const readU = (k: number): number => U.n + k
// Written only by a function of another module that nothing here calls (a
// client may): refused in a full extraction and in the census of this module.
export const V5: { n: number } = { n: 1 }
export const readV5 = (k: number): number => V5.n + k
