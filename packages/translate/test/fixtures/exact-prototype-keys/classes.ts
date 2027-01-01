/* T-P6-812: classes whose objects have the one key `n`, and find other names on their prototype, or none. */

export interface N { readonly n: number }
export class Method implements N { readonly n: number = 1; m(): number { return 99 } }
export class Getter implements N { readonly n: number = 1; get z(): number { return 99 } }
export class Hidden implements N { readonly n: number = 1; private m(): number { return this.n } }
export class Plain implements N { readonly n: number = 1 }
export class OnClass implements N { readonly n: number = 1; static m(): number { return 99 } }
export class Arg { readonly n: number; constructor(n: number) { this.n = n } m(): number { return 99 } }
export const made = (): N => new Method()
export const plainly = (): N => new Plain()

/* The names that are asked: 7 where there is none. */
export interface M { readonly n: number; readonly m?: () => number }
export interface Z { readonly n: number; readonly z?: number }
export interface MZ { readonly n: number; readonly z?: number; readonly m?: () => number }
export const askM = (x: M): number => (x.m === undefined ? 7 : 8)
export const askZ = (x: Z): number => x.z ?? 7
export const askMZ = (x: MZ): number => (x.m === undefined ? 7 : 8)
