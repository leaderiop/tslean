import { later, laterLibrary, runs, runsLibrary, takesIterable, takesLibraryIterable, takesLibrarySet, takesSet } from "tsl-shapes"

class Pt {
  readonly x: number
  constructor(x: number) { this.x = x }
}
interface W { readonly x: number; readonly z: number }

export function ownSet(i: { readonly items: readonly number[] }): number { return takesSet(i) }
export function ownIterable(ws: readonly W[]): number { return takesIterable<Pt>(ws) }
export function ownPromise(w: W): number { return runs<Pt>(() => later(w)) }

export function librarySet(s: ReadonlySet<readonly number[]>): number { return takesLibrarySet(s) }
export function libraryIterable(ws: readonly W[]): number { return takesLibraryIterable<Pt>(ws) }
export function libraryPromise(w: W): number { return runsLibrary<Pt>(() => laterLibrary(w)) }
