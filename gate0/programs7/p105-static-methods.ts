// static members, private fields, methods that write
class Counter { #n = 0; private m = 1; readonly id: string; constructor(id: string) { this.id = id } inc(): number { this.#n += 1; return this.#n } get twice(): number { return this.m * 2 } static of(s: string): Counter { return new Counter(s + "!") } static readonly MAX = 9 }
export function run(): string { const c = new Counter("a"); c.inc(); c.inc(); return `${c.inc()}${c.id}` }
export function st(): string { return Counter.of("q").id }
export function mx(): number { return Counter.MAX }
export function gt(): number { return new Counter("z").twice }
abstract class Shape { abstract area(): number; describe(): string { return `a${this.area()}` } }
class Sq extends Shape { readonly s: number; constructor(s: number) { super(); this.s = s } area(): number { return this.s * this.s } }
export function desc(n: number): string { return new Sq(n).describe() }
class P { readonly x: number; readonly y = this.init(); constructor(x: number) { this.x = x } init(): string { return `${this.x}` } }
export function initOrder(): string { return new P(1).y }
class Par { readonly a: string = "par"; readonly seen: string; constructor() { this.seen = this.a } }
class Chi extends Par { override readonly a: string = "chi" }
export function over(): string { const c = new Chi(); return c.a + c.seen }
class Ps { constructor(readonly n: number, readonly m = n + 1) { } sum(): number { return this.n + this.m } }
export function ps(n: number): number { return new Ps(n).sum() }
export function psF(n: number): number { const p = new Ps(n, undefined); return p.n * 100 + p.m }
class M { readonly k: number; constructor(k: number) { this.k = k } add(n: number): M { return new M(this.k + n) } eq(o: M): boolean { return this.k === o.k } }
export function chain(n: number): number { return new M(n).add(1).add(2).k }
export function eq(n: number): boolean { return new M(n).eq(new M(n).add(0)) }
