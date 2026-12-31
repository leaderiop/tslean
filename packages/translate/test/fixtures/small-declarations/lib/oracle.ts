/** T-P6-325: a file whose name the generated Lean has for itself. */
export interface Square { readonly side: number }
export const area = (s: Square): number => s.side * s.side
export function ownOfLib(): number { return area({ side: 6 }) }
