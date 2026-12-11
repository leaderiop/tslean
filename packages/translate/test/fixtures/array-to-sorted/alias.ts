// T-P2-53: element types named in ANOTHER module than the sort that reads them.
// A primitive alias is erased by the checker (the IR sees `string`); a
// string-literal union and a string enum are declarations the IR keeps (an
// enum declaration, carried as `TsLean.JsString`), followed by the resolver.
export type Name = string
export type Key = "b" | "a" | "B" | "😀" | "～"
export enum Color {
  Red = "red",
  Blue = "blue",
  Green = "Green",
}
