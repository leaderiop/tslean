export type FarHeld = { readonly far: number }
export const farMade = (n: number): FarHeld => new Far(n)
export class Far { readonly far: number; constructor(far: number) { this.far = far } toJSON(): string { return "far" } }
