/** On no cycle, but a type of `m.ts` names its type. */
export interface Leaf { readonly v: number; readonly kids: readonly Leaf[] }

export function leafy(n: number): number {
  const leaf: Leaf = { v: n, kids: [{ v: 1, kids: [] }] }
  return leaf.v + leaf.kids.length
}
