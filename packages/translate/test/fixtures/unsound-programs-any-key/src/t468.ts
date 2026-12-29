// T-P6-468: code that is refused puts a member on the prototype of a class that declares none of that name, and a function reads the name.
// Nobody knows the key, so the write counts for that member of every built-in (EL-COMP-007 §10): a project of its own.
const key468 = ["__", "proto", "__"].join("")
class Own468 { readonly v: number; constructor(v: number) { this.v = v } }
const wOwn = (h: object): void => { (h as any)[key468].hasOwnProperty = () => true }
const dOwn = wOwn(new Own468(1))
export function t468own(): number { return new Own468(1).hasOwnProperty("zz") ? 2 : 1 }
class Listed468 { readonly v: number; constructor(v: number) { this.v = v } }
const wListed = (h: object): void => { (h as any)[key468].propertyIsEnumerable = () => false }
const dListed = wListed(new Listed468(1))
export function t468listed(): number { return new Listed468(1).propertyIsEnumerable("v") ? 2 : 1 }
