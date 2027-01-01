// T-P6-813: classes with a getter, as members of a union with a tag and of an intersection. The record of the value has the fields alone.
export class A { readonly tag = "a"; readonly v: number = 1; get twice(): number { return this.v * 2 } }
export class B { readonly tag = "b"; readonly w: number = 5 }
export class T { readonly tag = "t"; readonly twice: number = 7 }
export class Sub extends A { readonly d: number = 3 }
export class Priv { readonly tag = "p"; readonly v: number = 1; private get x(): number { return 99 } }
export class C { readonly v: number = 1; get x(): number { return 99 } }
export interface Z { readonly z: number }
export class CZ { readonly v: number = 1; readonly z: number = 4; get x(): number { return 99 } }
export type Plain = { readonly tag: "a"; readonly v: number } | { readonly tag: "b"; readonly w: number }
export type Asks = { readonly tag: "a"; readonly v: number; readonly twice?: number } | { readonly tag: "b"; readonly w: number }
export interface AskX { readonly v: number; readonly x?: number }
export const made = (n: number): A | B => (n > 0 ? new A() : new B())
export const field = (r: A | B): number => (r.tag === "a" ? r.v : r.w)
export const both = (c: C & Z): number => c.v + c.z
abstract class Shape { readonly tag = "s"; readonly v: number = 1; abstract get x(): number }
export class Point extends Shape { readonly x: number = 3 }
const isPoint = (r: Point | B): { readonly tag: "s"; readonly v: number; readonly x: number } | B => r
export const ofPoint = (r: Point | B): number => { const p = isPoint(r); return p.tag === "s" ? p.x + p.v : p.w }
export const withPoint = (c: Point & Z): number => c.v + c.x * 10 + c.z
