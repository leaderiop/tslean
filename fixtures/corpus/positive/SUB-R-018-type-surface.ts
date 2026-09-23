import { Effect } from "effect"

export interface Named { readonly name: string }
export type Names = ReadonlyArray<Named>
export type Kind = "a" | "b"
export type MaybeName = string | undefined

export const firstKind = (xs: Names): Kind | undefined => {
  const hit = xs.find((x) => x.name === "a")
  if (hit === undefined) {
    return undefined
  }
  return "a"
}
