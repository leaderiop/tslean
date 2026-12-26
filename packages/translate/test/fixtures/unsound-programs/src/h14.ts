class P { constructor() { this.init() } init(): void {} }
class Q extends P { v: string = "x"; seen = 0; override init(): void { this.seen = this.v.length } }
export function h14a(): string { try { new Q(); return "ok" } catch (e) { return "threw" } }
class R { readonly n: number; readonly m: number; constructor(k: number) { this.m = this.get(); this.n = k } get(): number { return this.n } }
export function h14b(): string { return typeof new R(1).m }
export function h14b2(): number { return new R(1).m }
class F { readonly a: number = this.mk(); readonly b: number = 5; mk(): number { return this.b } }
export function h14c(): string { return typeof new F().a }
class G { x = 1; y = this.x + 1 }
export function h14d(): number { return new G().y }
