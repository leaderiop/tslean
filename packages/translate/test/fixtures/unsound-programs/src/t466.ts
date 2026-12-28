// T-P6-466: code outside replaces a member of a class that the program calls: by the name of the class, by a class that extends it, by an
// instance, and with a function of the program that the report refuses.
export class Priced { static make(): number { return 1 } static twice(): number { return Priced.make() * 2 } }
export class Dearer extends Priced {}
class Inner { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } get g(): number { return this.v } }
export function anInner(): Inner { return new Inner(1) }
export function readMake(): number { return Priced.make() }
export function readTwice(): number { return Priced.twice() }
export function readInherited(): number { return Dearer.make() }
export function readInner(): number { return Inner.make() }
export function readGetter(): number { return new Inner(1).g }
export function readReplaced(): number { return Priced.make() }
export function replaces(p: { make: () => number }): void { p.make = () => 2 }
