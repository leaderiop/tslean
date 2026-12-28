interface Cell<T> { readonly head: T; readonly tail: List<T> }
type List<T> = { readonly k: "cons"; readonly cell: Cell<T> } | { readonly k: "nil" }
interface Node<T> { readonly left: Tree<T>; readonly right: Tree<T>; readonly value: T }
type Tree<T> = { readonly kind: "node"; readonly node: Node<T> } | { readonly kind: "leaf" }
const sumOf = (x: List<number>): number => (x.k === "nil" ? 0 : x.cell.head + sumOf(x.cell.tail))
const depthOf = (t: Tree<number>): number => (t.kind === "leaf" ? 0 : 1 + Math.max(depthOf(t.node.left), depthOf(t.node.right)))
const inOrder = (t: Tree<number>): number => (t.kind === "leaf" ? 0 : inOrder(t.node.left) * 10 + t.node.value + inOrder(t.node.right))
export function sum(n: number): number {
  return sumOf({ k: "cons", cell: { head: n, tail: { k: "cons", cell: { head: n + 1, tail: { k: "nil" } } } } })
}
export function depth(n: number): number {
  const leaf: Tree<number> = { kind: "leaf" }
  return n > 1 ? depthOf({ kind: "node", node: { left: { kind: "node", node: { left: leaf, right: leaf, value: n } }, right: leaf, value: 1 } }) : depthOf(leaf)
}
export function order(n: number): number {
  const leaf: Tree<number> = { kind: "leaf" }
  return inOrder({ kind: "node", node: { left: { kind: "node", node: { left: leaf, right: leaf, value: n } }, right: leaf, value: 3 } })
}
