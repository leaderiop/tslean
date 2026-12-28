interface Node<T> { readonly left: Tree<T>; readonly right: Tree<T>; readonly value: T }
type Tree<T> = { readonly kind: "node"; readonly node: Node<T> } | { readonly kind: "leaf" }
export const f = (xs: readonly Tree<number>[]): number => xs.length
