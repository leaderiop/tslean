import type { Place } from "@ts-lean/tsir"
import { mangleIdent, projName } from "./names.ts"
import { assertNever, refuse } from "./refusal.ts"
import type { DeclarationScope } from "./scope.ts"

/** Render one assignment place: locals as names, field chains as `.field`. */
export function placeText(place: Place, ctx: DeclarationScope): string {
  switch (place.k) {
    case "local":
      return mangleIdent(ctx.lean.local(String(place.local)))
    case "field":
      return `${placeText(place.base, ctx)}.${projName(place.name)}`
    case "index":
      // The front-end refuses an interior index write (TSL-E314); a TSIR that
      // carries one anyway has no facade operation to emit.
      return refuse("TSL-E500", "an assignment to an array element (`xs[i] = v`) has no emission")
    default:
      return assertNever(place, "assignment place")
  }
}

/** The root local of a place. */
function placeRoot(place: Place, ctx: DeclarationScope): string {
  return place.k === "local" ? mangleIdent(ctx.lean.local(String(place.local))) : placeRoot(place.base, ctx)
}

/** `a.b.c := v` as a whole-value update of the root local:
 * `a := { a with b := { a.b with c := v } }`. */
export function assignPlace(place: Place, value: string, ctx: DeclarationScope): string {
  if (place.k === "local") return `${placeText(place, ctx)} := ${value}`
  if (place.k === "index") return placeText(place, ctx)
  const update = (p: Place, v: string): string =>
    p.k === "field" ? update(p.base, `{ ${placeText(p.base, ctx)} with ${projName(p.name)} := ${v} }`) : v
  return `${placeRoot(place, ctx)} := ${update(place, value)}`
}
