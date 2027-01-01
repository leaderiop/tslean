abstract class Base { readonly tag: string; constructor() { this.tag = this.name() } abstract name(): string; hello(): string { return `hi ${this.name()} ${this.tag}` } }
class A extends Base { readonly extra = "x"; name(): string { return `a${this.extra}` } }
class B extends Base { name(): string { return "b" } override hello(): string { return "B" } }
class P { readonly v: number = 1; who(): string { return "P" } }
class Q extends P { override readonly v: number = 2; override who(): string { return "Q" } }
const see = (p: P): string => `${p.who()}${p.v}`
export function early(): string { return new A().tag }
export function hello(): string { return new A().hello() + new B().hello() }
export function dispatch(): string { return see(new Q()) + see(new P()) }
export function list(): string { const ps: readonly P[] = [new P(), new Q()]; return ps.map((p) => p.who()).join() }
export function insts(): string { const q: P = new Q(); return `${q instanceof P} ${q instanceof Q} ${new P() instanceof Q}` }
export function asObj(): string { const p: P = { v: 5, who: () => "lit" }; return see(p) + (p instanceof P) }
export function keys(): string { const q: P = new Q(); return Object.keys(q).join() + JSON.stringify(q) }
export function order(): string { return Object.keys(new A()).join() }
