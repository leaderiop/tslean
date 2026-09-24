// expect-reject: E049
// SUB-R-129: `w?.value` needs `w` tracked as `Iface | undefined` for this
// function — here `w: Wrap` is not optional at all, so the receiver isn't
// in scope for bind/map lowering (the plain `.value` form would extract).
export interface Wrap {
  readonly value: string
}
export const bad = (w: Wrap): string | undefined => w?.value
