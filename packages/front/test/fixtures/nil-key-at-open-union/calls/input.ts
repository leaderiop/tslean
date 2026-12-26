// T-P6-297: parameter types that the type mapper does not take whole (each holds a `symbol`, an `any` or a type parameter), so that a
// rule of spec 007 §6 takes them apart, each with a record that holds records with no tag.
interface Holder {
  readonly u: { readonly a: string } | { readonly b: string }
}
interface Built {
  readonly u: { readonly a: string; readonly b?: string }
}
declare const built: Built
declare const maybe: Built | undefined
declare const pair: readonly [string, Built]
declare const listed: readonly Built[]
declare const held: ReadonlySet<Built>

declare function takesPair(value: readonly [string | symbol, Holder]): void
declare function takesPairOfList(value: readonly [Holder, symbol]): void
declare function takesCallback(value: (extra: any) => Holder | symbol): void
declare function takesProperty(value: { readonly v: Holder; readonly [key: string]: unknown }): void
declare function takesIndexed(value: { readonly [key: string]: Holder | symbol }): void
declare function takesList(value: ArrayLike<Holder | symbol>): void
declare function takesListOfPair(value: ArrayLike<Holder | string | symbol>): void
declare function takesIterable(value: Iterable<Holder | symbol>): void
declare function takesEither(value: Holder | symbol | undefined): void
declare function takesDeclared<T extends Holder>(value: { readonly v: T; readonly w?: symbol }): void

takesPair(pair)
// @ts-expect-error A list may be shorter than the tuple: the relation is asked all the same.
takesPairOfList(listed)
takesCallback(() => built)
takesProperty({ v: built })
takesIndexed({ v: built })
takesList(listed)
takesListOfPair(pair)
takesIterable(held)
takesEither(maybe)
takesDeclared({ v: built })
