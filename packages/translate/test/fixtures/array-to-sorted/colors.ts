// T-P2-53: a string `enum` declared in another module than the sorts that read
// it (enum-sorts.ts). Kept out of the modules the test imports at runtime: the
// packages' tsconfig has `erasableSyntaxOnly`, which rejects `enum`.
export enum Color {
  Red = "red",
  Blue = "blue",
  Green = "Green",
}
