// T-P0-31: a recursive GENERIC interface maps by named instantiation: each
// resolved instantiation is one declaration, and its recursive field is a ref
// to that declaration.
import type { Chain as OtherChain, Link } from "./other.ts"

// A self-recursive generic with a defaulted parameter, as in
// fixtures/apps/iterative-role-names.ts (`inherits` is `Role<string>`).
export interface Role<TName extends string = string> {
  readonly name: TName
  readonly inherits: ReadonlyArray<Role>
}
export const roleName = (self: Role): string => self.name
export const parentCount = (self: Role): number => self.inherits.length

// One self-recursive generic at two distinct arguments: two declarations.
export interface Chain<T> {
  readonly value: T
  readonly next: Chain<T> | undefined
}
export const headNumber = (c: Chain<number>): number => c.value
export const headString = (c: Chain<string>): string => c.value
export const secondNumber = (c: Chain<number>): Chain<number> | undefined => c.next

// Polymorphic recursion: `Nest<number>` needs `Nest<Nest<number>>`, which
// needs `Nest<Nest<Nest<number>>>`, ...: the instantiation set does not close.
export interface Nest<T> {
  readonly value: T
  readonly inner: Nest<Nest<T>> | undefined
}
export const nestValue = (n: Nest<number>): number => n.value

// A literal instantiation whose recursive field is the default instantiation:
// `Role<"admin">` is not itself re-entered (its `inherits` holds `Role<string>`).
export const adminName = (r: Role<"admin">): string => r.name

// A generic function instantiated at a recursive instantiation: the planner
// maps the type argument to the same declaration the lowering refers to.
export const firstOf = <T>(xs: ReadonlyArray<T>): T | undefined => xs[0]
export const firstChain = (cs: ReadonlyArray<Chain<number>>): Chain<number> | undefined => firstOf(cs)

// Recursion through a Map value is still not strictly positive (TSL-E109).
export interface MapTree<T> {
  readonly label: T
  readonly kids: ReadonlyMap<string, MapTree<T>>
}
export const mapTreeLabel = (t: MapTree<number>): number => t.label

// An argument that is an array of an earlier argument is not polymorphic
// recursion when it is not nested in an enclosing expansion of the generic.
export const headLength = (c: Chain<ReadonlyArray<number>>): number => c.value.length

// An instantiation whose name a declaration of the module spells is refused
// (TSL-E108), never merged with that declaration.
export interface Tree<T> {
  readonly value: T
  readonly kids: ReadonlyArray<Tree<T>>
}
export interface Tree__num {
  readonly n: number
}
export const treeValue = (t: Tree<number>): number => t.value

// Another module's recursive generic: only its own module declares its
// recursive instantiations, so this module refuses it (TSL-E118), never
// declares a second `Chain__num` (cross-module/ tests the importing side).
export const otherItem = (c: OtherChain<number>): number => c.item

// A generic of this module, in a namespace, named like `Chain`: its
// instantiation has the same name `Chain__num` but a different record, so it is
// refused (TSL-E108), never shared.
export namespace Inner {
  export interface Chain<T> {
    readonly item: T
    readonly link: Chain<T> | undefined
  }
}
export const innerItem = (c: Inner.Chain<number>): number => c.item

// Polymorphic recursion whose growth is nested: `Deep<number>` needs
// `Deep<ReadonlyArray<ReadonlyArray<number>>>`.
export interface Deep<T> {
  readonly value: T
  readonly inner: Deep<ReadonlyArray<ReadonlyArray<T>>> | undefined
}
export const deepValue = (d: Deep<number>): number => d.value

// Another module's non-generic recursive interface.
export const linkValue = (l: Link): number => l.n

// An interface merged with a class: its primary declaration is the class, so
// it is not mapped by named instantiation.
export interface Merged<T> {
  readonly value: T
  readonly next: Merged<T> | undefined
}
export declare class Merged<T> {}
export const mergedValue = (m: Merged<number>): number => m.value
