// expect-reject: E020
// CCR-EL-090's `filterMapCheck` recognizer (SUB-R-209) must refuse the
// `Object.entries(x).map(...).filter((e) => e !== undefined)` idiom unless
// `x` is a `Json`-typed identifier ALREADY narrowed to the `obj` tag (real
// qadi's own `project`/`projectRec` shape, `field-path-project.ts`) — here
// `self` is a plain `ReadonlyArray<Item>`, never narrowed to `obj` at all,
// so the whole-shape recognizer declines and extraction falls through to
// the ordinary E020 ".entries() is not in the v0 dialect" refusal, never
// silently misreading a plain array as a JSON object's field list.
export interface Item {
  readonly key: string
  readonly value: number
}

export const doubleAll = (self: ReadonlyArray<Item>): ReadonlyArray<readonly [string, number]> => {
  const entries = Object.entries(self)
    .map(([key, child]): readonly [string, number] | undefined => {
      return [key, child];
    })
    .filter((entry): entry is readonly [string, number] => entry !== undefined);
  return entries;
};
