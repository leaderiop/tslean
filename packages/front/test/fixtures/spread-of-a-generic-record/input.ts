/** T-P6-787: `f?: T` names no `undefined`, and its argument may bring one. A key that is there with `undefined` overrides the one before it. */

interface Box<T> { readonly f?: T }
type Alias<T> = { readonly f?: T }
interface Chain<U> extends Box<U> { readonly z?: number }
interface OfInstance extends Box<string | undefined> { readonly z?: number }
type OrUndefined<U> = Alias<U | undefined>
interface Default<T = string | undefined> { readonly f?: T }
interface Always<T> { readonly f: T }
type Indexed<U extends { readonly x: unknown }> = { readonly f?: U["x"] }
type Conditional<U> = { readonly f?: U extends string ? string | undefined : never }
interface Either<A, B> { readonly f?: A | B }
type Identity<T> = T
interface Same<T> { readonly f?: Identity<T> }
interface Fixed<T> { readonly f?: NoInfer<T> }

export const ofInterface = (x: string | undefined): string => { const b: Box<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofAlias = (x: string | undefined): string => { const b: Alias<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofChain = (x: string | undefined): string => { const b: Chain<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofInstance = (x: string | undefined): string => { const b: OfInstance = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofTwoAliases = (x: string | undefined): string => { const b: OrUndefined<string> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofBoth = (x: string | undefined): string => { const b: Box<string | null | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofDefault = (x: string | undefined): string => { const b: Default = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofPartial = (x: string | undefined): string => { const b: Partial<Always<string | undefined>> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofIndexed = (x: string | undefined): string => { const b: Indexed<{ readonly x: string | undefined }> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofConditional = (x: string | undefined): string => { const b: Conditional<string> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofPick = (x: string | undefined): string => { const b: Pick<Box<string | undefined>, "f"> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofOmit = (x: string | undefined): string => { const b: Omit<Chain<string | undefined>, "z"> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofAnd = (x: string | undefined): string => { const b: Box<string | undefined> & { readonly z?: number } = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofEither = (x: string | undefined): string => { const b: Either<string, undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofIdentity = (x: string | undefined): string => { const b: Same<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofNoInfer = (x: string | undefined): string => { const b: Fixed<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const ofTwo = (x: string | undefined): string => { const a: Box<string> = { f: "d" }; const b: Box<string | undefined> = { f: x }; const r = { ...a, ...b }; return r.f ?? "none" }
export const ofSometimes = (x: string | undefined, q: boolean): string => { const b: Box<string | undefined> = { f: x }; const r = { f: "d", ...(q ? b : {}) }; return r.f ?? "none" }
export const ofUnknown = (x: string | undefined): boolean => { const a: Box<unknown> = { f: "d" }; const b: Box<unknown> = { f: x }; const r = { ...a, ...b }; return r.f === undefined }
export const ofVoid = (): boolean => { const a: Box<number | void> = { f: 1 }; const b: Box<number | void> = { f: undefined }; const r = { ...a, ...b }; return r.f === undefined }
export const assigned = (x: string | undefined): string => { const b: Alias<string | undefined> = { f: x }; const r = Object.assign({ f: "d" }, b); return r.f ?? "none" }

/* No `undefined` in the argument: the key is absent or a value. */
export const ofText = (x: string, there: boolean): string => { const b: Box<string> = there ? { f: x } : {}; const r = { f: "d", ...b }; return r.f }
export const ofTextOrNull = (x: string | null): string => { const b: Box<string | null> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "null" }
export const ofChainText = (x: string): string => { const b: Chain<string> = { f: x }; const r = { f: "d", ...b }; return r.f }
/* Nothing before the spread has its key. */
export const overridden = (x: string | undefined): string => { const b: Box<string | undefined> = { f: x }; const r = { ...b, f: "d" }; return r.f }
export const copied = (x: string | undefined): boolean => { const b: Box<string | undefined> = { f: x }; const r = { ...b }; return r.f === undefined }
