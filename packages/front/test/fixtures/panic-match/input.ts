import { Brand, Match } from "effect"

// T-P6-825: each question that a `Match` asks the checker, for the panic sweep. A lost answer must refuse the function, and never give it another arm.
type Tree = { readonly _tag: "Leaf"; readonly n: number } | { readonly _tag: "Node"; readonly left: Tree; readonly right: Tree }
type Word = "x" | "y" | "z"
const ends = ["x", "z"] as const

/** By tag, as a constant and as the value returned. */
export const size: (tree: Tree) => number = Match.type<Tree>().pipe(Match.tagsExhaustive({ Leaf: (leaf) => leaf.n, Node: () => 2 }))
export const named = (tree: Tree): string => Match.value(tree).pipe(Match.tagsExhaustive({ Leaf: (leaf) => `leaf ${leaf.n}`, Node: () => "node" }))

/** Over literals, one list of them spread. */
export const place = Match.type<Word>().pipe(Match.whenOr(...ends, () => "end"), Match.when("y", () => "middle"), Match.exhaustive)
export const placed = (word: Word): number => Match.value(word).pipe(Match.whenOr(...ends, (end) => (end === "x" ? 1 : 3)), Match.when("y", () => 2), Match.exhaustive)

/** An arm that reaches its end, in a place that takes `undefined`. */
export const left = (tree: Tree): number | undefined =>
  Match.value(tree).pipe(
    Match.tagsExhaustive({
      Leaf: (leaf): number | undefined => {
        if (leaf.n > 0) return leaf.n
      },
      Node: () => undefined,
    }),
  )

/** An arm whose own `switch` has every case, in a place that takes no `undefined`: nothing stands after it. */
export const whole = (tree: Tree, word: Word): number =>
  Match.value(tree).pipe(
    Match.tagsExhaustive({
      Leaf: (leaf): number => {
        switch (word) {
          case "x":
            return leaf.n
          case "y":
          case "z":
            return 0
        }
      },
      Node: () => 2,
    }),
  )

/** What stays refused: a lost answer accepts none of them. */
type Loose = { readonly _tag: string; readonly n: number }
let changing = ["x", "z"] as const
changing = ["x", "z"]
export const ofLoose = (one: Loose): number => Match.value(one).pipe(Match.tagsExhaustive({ Leaf: () => 1 }))
export const ofChanging = (word: Word): number => Match.value(word).pipe(Match.whenOr(...changing, () => 1), Match.when("y", () => 2), Match.exhaustive)
export const ofMore: (word: "x" | "y") => number = Match.type<Word>().pipe(Match.whenOr("x", "z", () => 1), Match.when("y", () => 2), Match.exhaustive)

// T-P6-827: the function that gives a text its brand, as a constant, handed on and as the type of a parameter.
type Role = string & Brand.Brand<"Role">
export const makeRole = Brand.nominal<Role>()
export const roles = (texts: readonly string[]): readonly Role[] => texts.map(makeRole)
export const given = (make: Brand.Constructor<Role>, text: string): Role => make(text)
