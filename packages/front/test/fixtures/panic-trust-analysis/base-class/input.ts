// T-P6-618: `evil` writes a member of `C`, and `B`, which `C` extends, does not declare it. While nobody knows what `C` extends, it may declare any name, its own among them.
const c: string = ["constr", "uctor"].join("")
class B { static base(): number { return 1 } }
class C extends B { readonly v: number; constructor(v: number) { super(); this.v = v } static make(): number { return 1 } }
export const go = (f: (x: object) => void): void => { const q: any = 1; void q; f(new C(1)) }
export const evil = (h: object): void => { const q: any = 1; void q; void c; (h as any)[c].make = () => 5 }
export const read = (): number => C.make()
