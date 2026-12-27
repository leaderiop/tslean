import { maybe, named, ofHeld, ofNamed, ofPart, part, parts, type Held, type Named, type Part } from "./members.ts"
import { either, ofPartly, partly, type Either, type Partly } from "./unions.ts"

// A module that has a member with its union, a member alone, and a union of its own with the member.
type Mine = { readonly k: "mine" } | Part
function mine(n: number): Mine { return n > 1 ? part(n) : { k: "mine" } }
function here(n: number): Part { return { k: "part", n } }
function hereNamed(n: number): Named { return { k: "named", n } }
export function alone(n: number): number { return ofPart(part(n)) + ofPart(here(n)) + ofNamed(named(n)) + ofNamed(hereNamed(n)) }
export function tag(n: number): number { return part(n).k.length + named(n).k.length }
export function wrapped(n: number): number { const u: Partly = n > 1 ? here(n) : { k: "rest", s: "ab" }; return ofPartly(u) + ofPartly(here(n)) }
export function narrowed(n: number): number { const u = partly(n); return u.k === "part" ? ofPart(u) : u.s.length }
export function own(n: number): number { const u = mine(n); return u.k === "part" ? ofPart(u) + ofPartly(u) : 0 }
export function interfaces(n: number): number { const u: Either = n > 2 ? hereNamed(n) : either(n); return u.k === "named" ? ofNamed(u) : ofPart(u) }
export function lists(n: number): number { const us: readonly Partly[] = parts(n); return us.map(ofPartly).reduce((a, b) => a + b, 0) + parts(n).map(ofPart).length }
export function passed(n: number): number { const f: (x: Part) => number = ofPart; return [n, 1].map(part).map(f).reduce((a, b) => a + b, 0) }
export function option(n: number): number { const u: Partly | undefined = maybe(n); return u === undefined ? 0 : ofPartly(u) }
export function holds(n: number): number { const h: Held = { one: here(n), many: parts(n), named: hereNamed(n) }; return ofHeld(h) }
