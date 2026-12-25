// T-P6-154: every way to write a union whose members, without the nils, are those of a union the module declares.

export type Maybe<T> = T | undefined
export type OrNull<T> = T | null
export type Nilly<T> = OrNull<Maybe<T>>
export type Strip<T> = T extends null | undefined ? never : T

/** Each of these takes the members of an alias declared after it. */
export type EarlyMaybe = Maybe<U>
export type EarlyStrip = NonNullable<EarlyMaybe>
export type U = { readonly k: "x"; readonly n?: UndefU } | { readonly k: "y" }
export type UndefU = Maybe<U>
export type NullU = OrNull<U>
export type BothU = Nilly<U>
export type NonNull = NonNullable<BothU>
export type Excluded = Exclude<UndefU, undefined>
export type Stripped = Strip<BothU>
export type Crossed = UndefU & {}
/** The only alias of its members, and an intersection. */
export type Alone = ({ readonly a: "x"; readonly v: number } | { readonly a: "y" }) & {}
export type Kept = NoInfer<U> | undefined
export type Read = Holder["u"] | null
export type Holder = { readonly u: UndefU; readonly place: U | null; readonly U2: Res<string> | undefined }

/** An alias that spells its members beside a nil declares them; what takes the nil away is that declaration. */
export type Own = { readonly z: "x"; readonly n: number } | { readonly z: "y" } | undefined
export type OwnBare = NonNullable<Own>
export type OwnNull = OrNull<Own>
export type GroupBare = NonNullable<Group>
export type Group = (({ readonly tag: "a" } | { readonly tag: "b" })) | null

/** No alias spells the members of an instance: the alias that adds no nil declares them, wherever it stands. */
export type Res<T> = { readonly r: "ok"; readonly v: T } | { readonly r: "no" }
export type MaybeNum = Maybe<Res<number>>
export type NumRes = Res<number>
export type NullNum = OrNull<Res<number>>
/** Only aliases with a nil: the first. */
export type MaybeFlag = Maybe<Res<boolean>>
export type NullFlag = OrNull<Res<boolean>>

/** Unions of the same interfaces are one, whatever the order; one of other type literals of the same shape is not. */
export interface I1 { readonly w: "1"; readonly v: number }
export interface I2 { readonly w: "2" }
export interface I3 { readonly w: "3" }
/** Neither declares the union of the interfaces: a generic alias has no one union, and a field is no alias, whatever its name. */
export type Phantom<_T> = I1 | I2
export type Fields = { readonly R: I1 | I2 }
export type WithNil = I1 | I2 | null
export type R = I1 | (I2)
export type S = I2 | I1
export type OptS = Maybe<S>
export type Twice = R | I1 | null
export type Wide = R | I3
export type WideKept = NoInfer<R> | I3
export type P = { readonly t: "1"; readonly v: number } | { readonly t: "2" }
export type Q = { readonly t: "1"; readonly v: number } | { readonly t: "2" }
export type OptQ = NonNullable<Maybe<Q>> | null

/** Recursive through itself beside a nil, written in place. */
export type Tree = { readonly o: "x"; readonly n: Tree | null; readonly m: { readonly i?: Tree | undefined } } | { readonly o: "y" }

/** An alias of a namespace is no declaration of the module, whatever name it has. */
export namespace Inner {
  export type U = { readonly k: "q" } | { readonly k: "r" }
  export type UndefU = Maybe<U>
}

/** Refused: by a cycle through a `Map`, found after the members are mapped, and by a member. */
export type Cycle = { readonly k: "x"; readonly m: ReadonlyMap<string, Cycle> } | { readonly k: "y" }
export type MaybeCycle = Maybe<Cycle>
export type Fails = { readonly k: "x"; readonly s: symbol } | { readonly k: "y" }
export type MaybeFails = Maybe<Fails>

export const early = (a: EarlyMaybe, b: EarlyStrip): boolean => a === undefined && b.k === "x"
export const nils = (a: UndefU, b: NullU, c: BothU, d: Kept, e: Read): boolean => a === undefined && b === null && c === null && d === undefined && e === null
export const bare = (a: NonNull, b: Excluded, c: Stripped, d: Crossed): boolean => a.k === b.k && c.k === d.k
export const alone = (a: Alone, b: Maybe<Alone>): boolean => a.a === "x" && b === undefined
export const place = (a: U | null, b: Maybe<U>, c: NonNullable<UndefU>, d: readonly OrNull<U>[]): boolean => a === null && b === undefined && c.k === "x" && d.length === 0
export const own = (a: Own, b: OwnBare, c: OwnNull): boolean => a === undefined && b.z === "x" && c === null
export const group = (a: Group, b: GroupBare): boolean => a === null && b.tag === "a"
export const instance = (a: MaybeNum, b: NumRes, c: NullNum, d: Res<number>): boolean => a === undefined && b.r === "ok" && c === null && d.r === "ok"
export const flag = (a: MaybeFlag, b: NullFlag, c: Res<boolean>): boolean => a === undefined && b === null && c.r === "ok"
export const same = (a: R, b: S, c: OptS, d: WithNil, e: S | undefined, f: Twice, g: Wide, h: WideKept, i: Phantom<number>): boolean => h.w === i.w && a.w === b.w && c === undefined && d === null && e === undefined && f === null && g.w === "3"
export const named = (a: Fields): boolean => a.R.w === "1"
export const other = (a: P, b: Q, c: OptQ, d: Q | undefined): boolean => a.t === b.t && c === null && d === undefined
export const tree = (a: Tree): boolean => a.o === "x"
export const holder = (a: Holder): boolean => a.u === undefined
export const inner = (a: Inner.UndefU): boolean => a === undefined
export const cycle = (a: Cycle): boolean => a.k === "x"
export const cyclePlace = (a: Cycle | null): boolean => a === null
export const cycleMaybe = (a: Maybe<Cycle>): boolean => a === undefined
export const cycleBare = (a: NonNullable<MaybeCycle>): boolean => a.k === "x"
export const fails = (a: NonNullable<MaybeFails>): boolean => a.k === "x"
