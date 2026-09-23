// expect-reject: E026
export interface Point { readonly x: number }
export const broken = (o: Point): number => this.x
