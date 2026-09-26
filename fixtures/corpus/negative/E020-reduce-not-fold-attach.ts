// expect-reject: E020
// CCR-EL-089's `foldAttachCheck` recognizer (SUB-R-206) must refuse ANY
// `.reduce()` over a self-referential interface field whose accumulator
// does NOT start as an object literal (`permissionProvenance`'s own
// `{ seen, grants }`-shaped `WalkState` idiom) — here it's a plain `Nat`
// sum, real qadi's own `Role.ts` shape nowhere uses this way, and it still
// falls through to the ordinary E020 ".reduce() is not in the v0 dialect"
// refusal, never silently miscompiled as a fold over a value it isn't.
export interface Node {
  readonly name: string
  readonly weight: number
  readonly children: ReadonlyArray<Node>
}

export const totalWeight = (self: Node): number =>
  self.children.reduce((sum, child) => sum + child.weight, self.weight)
