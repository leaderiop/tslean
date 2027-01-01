class Greeter { readonly n: string; constructor(n: string) { this.n = n } hi(): string { return `hi ${this.n}` } readonly arrow = (): string => `arrow ${this.n}` }
export function bound(): string { const g = new Greeter("a"); return g.hi() + g.arrow() }
export function loose(): string { const g = new Greeter("a"); const h = g.hi; try { return h() } catch { return "lost" } }
export function looseArrow(): string { const { arrow } = new Greeter("z"); return arrow() }
export function mapped(): string { const gs = [new Greeter("a"), new Greeter("b")]; return gs.map((g) => g.hi()).join() }
export function moved(): string { const g = new Greeter("a"); const o = { n: "other", hi: g.hi }; return o.hi() }
export function same(): boolean { const g = new Greeter("a"); return g.hi === g.hi }
export function objThis(): string { const o = { n: "o", hi() { return this.n } }; return o.hi() }
export function objCopy(): string { const o = { n: "o", hi() { return this.n } }; const p = { ...o, n: "p" }; return p.hi() }
