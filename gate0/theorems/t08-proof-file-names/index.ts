export function three(): number { return 3 }
/** Refused: a comma expression. */
export function refused(): number { let i = 1; return (i++, i) }
export class Box { readonly v: number; constructor(v: number) { this.v = v } }
export function unbox(b: Box): number { return b.v }
