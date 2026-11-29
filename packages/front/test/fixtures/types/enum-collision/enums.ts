// T-CHK-26 (review findings 1 and 2): name collisions around a refused enum.
//
// `NumAB` is refused (numeric); `StrAB` is a supported string enum whose
// members share their names with `NumAB`'s. A union over `StrAB` must still
// map, and a record holding one must stay registered: the refusal keys on the
// owning enum, never on the bare member name.
export enum NumAB {
  A = 1,
  B = 2,
}
export enum StrAB {
  A = "a",
  B = "b",
}
export function takesStrOption(e: StrAB | undefined): void {
  void e
}
export function takesNumOption(e: NumAB | undefined): void {
  void e
}
export interface StrHolder {
  readonly t: StrAB | null
}

// `Shared` is a refused numeric enum here and an interface in `records.ts`
// (listed after this file, so the interface's `ids` entry is the later one):
// refusing the enum must not drop the interface's entry.
export enum Shared {
  P = 1,
  Q = 2,
}
