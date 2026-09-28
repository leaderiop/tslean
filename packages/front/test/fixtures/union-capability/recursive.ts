export type Matcher =
  | { readonly _tag: "Eq"; readonly ref: string }
  | { readonly _tag: "Exists" }
  | { readonly _tag: "FieldMatch"; readonly field: string; readonly matcher: Matcher }
  | { readonly _tag: "SomeMatch"; readonly matcher: Matcher }

export const eq = (ref: string): Matcher => ({ _tag: "Eq", ref })
export const someMatch = (matcher: Matcher): Matcher => ({ _tag: "SomeMatch", matcher })

export const depthOf = (matcher: Matcher): number => {
  if (matcher._tag === "SomeMatch") {
    return 1 + depthOf(matcher.matcher)
  }
  return 0
}
