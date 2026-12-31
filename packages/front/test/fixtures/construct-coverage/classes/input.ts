// ClassDeclaration: modelled
// ThisKeyword @Fields.doubled: modelled
// ClassDeclaration @Fields.doubled: modelled
export class Fields { readonly a: number; constructor(a: number) { this.a = a } doubled(): number { return this.a * 2 } }
// NewExpression: refused TSL-E213
export function classUsed(n: number): number { return new Fields(n).doubled() }
// ClassDeclaration: modelled
// ClassDeclaration @Methods.twice: modelled
export class Methods { readonly a: number = 1; twice(): number { return this.a * 2 } }
// NewExpression: modelled
export function builds(n: number): Fields { return new Fields(n) }
// ClassDeclaration: modelled
// ClassDeclaration @Calls.twice: modelled
// ClassDeclaration @Calls.four: refused TSL-E213
export class Calls { readonly a: number = 1; twice(): number { return this.a * 2 } four(): number { return this.twice() + 2 } }
// ClassDeclaration: modelled
// SuperKeyword @Heritage.twice: refused TSL-E213
export class Heritage extends Methods { override twice(): number { return super.twice() } }
// ClassDeclaration: refused TSL-E121
export class Mutable { a: number = 1; step(): void { this.a += 1 } }
// ClassDeclaration: refused TSL-E121
export class Static { static a = 1; static { Static.a = 2 } }

// ClassStaticBlockDeclaration: refused TSL-E121
export class Blocks { readonly a: number = 1; static { const n = 1; if (n > 1) throw n } }
// SuperKeyword @Reads.read: refused TSL-E211
export class Reads extends Methods { read(): () => number { return super.twice } }
// NewExpression: refused TSL-E310
export function besideFields(p: { readonly a: number }): number { return new Proxy(p, { get: (t, k) => (k === "a" ? t.a : 0) }).a }
