import { Match } from "effect"
import * as M from "effect/Match"

// T-P6-825: a `Match` that is a switch. Every exported function is run in Node and in Lean.

type Tree =
  | { readonly _tag: "Leaf"; readonly n: number }
  | { readonly _tag: "Name"; readonly text: string }
  | { readonly _tag: "Node"; readonly text: string; readonly below: ReadonlyArray<Tree> }
type Word = "x" | "y" | "z" | 1
type Said = { readonly kind: "one"; readonly n?: number } | { readonly kind: "more"; readonly all: ReadonlyArray<string> }

const leaf = (n: number): Tree => ({ _tag: "Leaf", n })
const trees: ReadonlyArray<Tree> = [
  { _tag: "Leaf", n: 7 },
  { _tag: "Name", text: "" },
  { _tag: "Name", text: "a" },
]
const treeAt = (k: number): Tree => (k === 3 ? { _tag: "Node", text: "", below: [] } : k === 4 ? { _tag: "Node", text: "top", below: trees } : (trees[k] ?? leaf(k)))
const wordAt = (k: number): Word => (k === 0 ? "x" : k === 1 ? "y" : k === 2 ? "z" : 1)

// A function of a tag, at the top of a module.
const shownTree: (tree: Tree) => string = Match.type<Tree>().pipe(Match.tagsExhaustive({ Leaf: (leaf) => `${leaf.n}`, Name: (name) => name.text, "Node": () => "node" }))
const shownTreeAsSwitch = (value: Tree): string => {
  switch (value._tag) {
    case "Leaf": {
      const leaf = value
      return `${leaf.n}`
    }
    case "Name": {
      const name = value
      return name.text
    }
    case "Node":
      return "node"
  }
}
const below: (tree: Tree) => ReadonlyArray<Tree> = Match.type<Tree>().pipe(Match.tagsExhaustive({ Leaf: () => [], Name: () => [], Node: (node) => node.below }))
const said: (tree: Tree) => Said = Match.type<Tree>().pipe(
  Match.tagsExhaustive({
    Leaf: (leaf) => ({ kind: "one" as const, n: leaf.n }),
    Name: (): Said => ({ kind: "one" }),
    Node: (node): Said => {
      if (node.text === "") return { kind: "more", all: [] }
      return { kind: "more", all: [node.text] }
    },
  }),
)
const maybe: (tree: Tree) => string | undefined = Match.type<Tree>().pipe(Match.tagsExhaustive({ Leaf: () => undefined, Name: (name) => name.text, Node: (node): string | undefined => { if (node.text === "") return "no text" } }))
const LETTERS = ["y", "z"] as const
const numberOf = Match.type<Word>().pipe(Match.when("x", () => 1), Match.whenOr(...LETTERS, 1, () => 2), Match.exhaustive)

export const atTags = (k: number): string => shownTree(treeAt(k))
export const atTagsAsSwitch = (k: number): string => shownTreeAsSwitch(treeAt(k))
export const handedOn = (k: number): string => {
  const texts = below(treeAt(k)).map(shownTree)
  return `${texts.length} ${texts[0]} ${texts[2]}`
}
export const atUnion = (k: number): string => {
  const one = said(treeAt(k))
  return one.kind === "one" ? `one ${one.n}` : `more ${one.all.length}`
}
export const atAbsent = (k: number): string => `${maybe(treeAt(k))}`
export const atLiterals = (k: number): string => `${numberOf(wordAt(k))}`

// A value in a function.
const ofWord = (word: Word): number => Match.value(word).pipe(Match.when("x", () => 1), Match.whenOr("y", 1, (one) => (one === 1 ? 3 : 2)), Match.when("z", () => -1), Match.exhaustive)
export const atValue = (k: number): string => `${ofWord(wordAt(k))}`
export const withLocals = (k: number): string => {
  const before = `${k}:`
  const tree = treeAt(k)
  return Match.value(tree._tag).pipe(Match.when("Leaf", (tag) => before + tag), Match.whenOr("Name", "Node", () => before), Match.exhaustive)
}
export const oneInAnother = (k: number): string =>
  M.value(treeAt(k)).pipe(
    M.tagsExhaustive({
      Leaf: (leaf) => M.value(wordAt(k)).pipe(M.when("x", () => `x${leaf.n}`), M.whenOr("y", "z", 1, () => "other"), M.exhaustive),
      Name: (name) => `name ${name.text}`,
      Node: () => "node",
    }),
  )
/** The end of the inner one is no end of the arm, whose result takes `undefined`. */
const inner: (tree: Tree) => string | undefined = M.type<Tree>().pipe(
  M.tagsExhaustive({
    Leaf: (leaf): string | undefined => {
      if (leaf.n > 5) return undefined
      return M.value(wordAt(leaf.n)).pipe(M.when("x", () => undefined), M.whenOr("y", "z", 1, (word) => (word === 1 ? "one" : word)), M.exhaustive)
    },
    Name: (name) => name.text,
    Node: () => undefined,
  }),
)
export const absentInside = (k: number): string => `${inner(treeAt(k))},${inner(leaf(k))}`
export const ofBoolean = (k: number): string => {
  const one: boolean | null = k === 0 ? null : k % 2 === 0
  return Match.value(one).pipe(Match.when(true, () => "even"), Match.when(false, () => "odd"), Match.when(null, () => "none"), Match.exhaustive)
}
const signOf = (k: number): -1 | 0 | 1 => (k === 0 ? -0 : k < 3 ? -1 : 1) as -1 | 0 | 1
export const ofIntegers = (k: number): string => Match.value(signOf(k)).pipe(Match.when(0, () => "zero"), Match.when(-1, () => "minus"), Match.when(1, () => "plus"), Match.exhaustive)

// What fails, and when.
const failing = (k: number): Word => {
  if (k === 1) throw new Error("the value")
  return wordAt(k)
}
export const thatThrows = (k: number): string =>
  Match.value(failing(k)).pipe(
    Match.whenOr("x", "y", () => "fine"),
    Match.whenOr("z", 1, (one): string => {
      throw new Error(`the arm of ${one === 1 ? "one" : one}`)
    }),
    Match.exhaustive,
  )
