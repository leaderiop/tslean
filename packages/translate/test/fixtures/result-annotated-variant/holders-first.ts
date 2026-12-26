// What holds a member of a union, or the union, is declared before it.
type Forest = { readonly trees: readonly Tree[] }
type Leaf = { readonly k: "leaf"; readonly n: number }
type Fork = { readonly k: "fork"; readonly left: Leaf }
type Tree = Fork | Leaf

type Kids = { readonly kids: readonly Item[]; readonly label: string }
type Doc = { readonly head: { readonly first: Item } }
type Spot = { readonly of: Shape; readonly at: number }
type Shape = Item | Group | Page | Pin
type Group = { readonly k: "group"; readonly node: Kids }
type Page = { readonly k: "page"; readonly doc: Doc }
type Pin = { readonly k: "pin"; readonly spot: Spot }
type Item = { readonly k: "item"; readonly n: number }

type Step = { readonly k: "step"; readonly n: number }
type Move = { readonly k: "move"; readonly by: { readonly step: Step } }
type Action = Move | { readonly k: "stop" }
type Plan = Step | Move | { readonly k: "none" }

function leaf(n: number): Leaf { return { k: "leaf", n } }
export function asTree(n: number): Tree { return leaf(n) }
export function firstOf(x: Forest): Tree | undefined { return x.trees[0] }
export function forest(n: number): number { const f: Forest = { trees: [leaf(n), { k: "fork", left: leaf(1) }] }; return f.trees.length }

function item(n: number): Item { return { k: "item", n } }
function kids(n: number): Kids { return { kids: [item(n), item(1)], label: "x" } }
export function asShape(n: number): Shape { return item(n) }
export function group(n: number): Shape { const g: Group = { k: "group", node: kids(n) }; return g }
export function firstKid(n: number): Shape | undefined { return kids(n).kids[0] }
export function page(x: Doc): Shape { return x.head.first }
export function pinned(x: Spot): Shape { return x.of }
export function pin(n: number): Shape { const p: Pin = { k: "pin", spot: { of: item(n), at: n } }; return p }

function step(n: number): Step { return { k: "step", n } }
function move(n: number): Move { return { k: "move", by: { step: step(n) } } }
export function asPlan(n: number): Plan { return n > 0 ? step(n) : move(n) }
export function asAction(n: number): Action { return move(n) }
export function taken(n: number): Plan { return move(n).by.step }
