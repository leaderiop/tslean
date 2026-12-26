// Its member alone names the refused union.
type R = { readonly k: "r"; readonly n: number }
type Bad = R | { readonly k: "bad"; readonly again: ReadonlyMap<string, Bad> }
export function kept(x: R): R { return x }
