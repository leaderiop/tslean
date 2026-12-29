// ClassDeclaration: refused TSL-E122
export class Box<T> { readonly value: T; constructor(value: T) { this.value = value } get(): T { return this.value } }
// NewExpression: refused TSL-E205
export function boxUsed(n: number): number { return new Box(n).value }
// ClassDeclaration: modelled
// ClassDeclaration @WithGetter.twice: modelled
export class WithGetter { readonly a: number = 1; get twice(): number { return this.a * 2 } }
// PropertyAccessExpression: modelled
export function readsField(x: WithGetter): number { return x.a }
// CallExpression: refused TSL-E213
export function callsMethod(x: Plain): number { return x.half() }
// ClassDeclaration: modelled
// ClassDeclaration @Plain.half: modelled
export class Plain { readonly a: number = 4; half(): number { return this.a - 2 } static of(): number { return 1 } }
// CallExpression: modelled
export function callsStatic(): number { return Plain.of() }
// ClassDeclaration: modelled
// ClassDeclaration @Abstract.a: refused TSL-E230
export abstract class Abstract { abstract a(): number }
// ClassDeclaration: refused TSL-E121
export class Private { #a = 1; b(): number { return this.#a } }
// ClassDeclaration: refused TSL-E121
export class ParameterProperty { constructor(readonly a: number) {} b(): number { return this.a } }
