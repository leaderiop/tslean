// T-CHK-29 (C09.29): an object type that carries a call or construct signature is refused by kind, never mapped to a record
// that drops the signature. Controls at the end must still extract.

export interface CallSig { (...xs: number[]): number }

export interface C2 { (a: number): number }

export interface CallableWithProps { (a: number): number; label: string }

export interface ExtendsCallable extends C2 { extra: number }

export type AliasCallableObject = { (a: number): number; count: number }

export type AliasOfCallSig = C2

export interface Ctor { new (a: number): Point }

export interface CtorWithProps { new (a: number): Point; tag: string }

export type MergedCallable = C2 & { extra: number }

export type MergedAnonymousCallable = { (a: number): number } & { extra: number }

export interface HoldsCallable { f: C2; n: number }

export function takeCallSig(f: CallSig): number {
  return 1
}

export function takeC2(f: C2): number {
  return 2
}

export function takeCallableWithProps(f: CallableWithProps): number {
  return 3
}

export function takeExtendsCallable(f: ExtendsCallable): number {
  return 4
}

export function takeAliasCallableObject(f: AliasCallableObject): number {
  return 5
}

export function takeAliasOfCallSig(f: AliasOfCallSig): number {
  return 6
}

export function takeCtor(f: Ctor): number {
  return 7
}

export function takeCtorWithProps(f: CtorWithProps): number {
  return 8
}

export function takeMergedCallable(f: MergedCallable): number {
  return 9
}

export function takeMergedAnonymousCallable(f: MergedAnonymousCallable): number {
  return 10
}

export function takeInlineCallableObject(f: { (a: number): number; size: number }): number {
  return 11
}

export function takeHoldsCallable(h: HoldsCallable): number {
  return h.n
}

export function returnsC2(): C2 {
  return (a: number) => a
}

export function callsTakeC2(): number {
  return takeC2((a: number) => a)
}

// Controls.
export interface Point { x: number; y: number }

export interface WithMethod { m(a: number): number; n: number }

export interface WithFnField { f: (a: number) => number; n: number }

export type FnAlias = (a: number) => number

export function takePoint(p: Point): number {
  return p.x
}

export function takeFn(f: (a: number) => number): number {
  return f(1)
}

export function takeFnAlias(f: FnAlias): number {
  return f(2)
}

export function takeWithMethod(w: WithMethod): number {
  return w.n
}

export function takeWithFnField(w: WithFnField): number {
  return w.n
}

export function takeRecord(r: Record<string, number>): number {
  return 0
}

export interface GenericCall<T> { (a: T): T }

export function takeGenericCall(f: GenericCall<number>): number {
  return 12
}

export type GenericFn<T> = (a: T) => T

export function takeGenericFn(f: GenericFn<number>): number {
  return f(3)
}
