// Members that name each other, and themselves, while their union maps.
type Leaf = { readonly k: "leaf"; readonly v: number }
type Fork = { readonly k: "fork"; readonly left: Leaf; readonly rest: Tree; readonly over?: Fork }
type Tree = Fork | Leaf
export function leaf(x: Leaf): Leaf { return x }
export function fork(x: Fork): Leaf { return x.left }
export function over(x: Fork): Fork | undefined { return x.over }

type Early = { readonly k: "early"; readonly late: Late }
type Late = { readonly k: "late"; readonly n: number }
type Order = Early | Late
export function early(x: Early): Late { return x.late }
