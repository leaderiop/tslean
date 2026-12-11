// T-P2-53: element types named in ANOTHER module than the sort that reads them.
// A primitive alias is erased by the checker (the IR sees `string`); a
// string-literal union is a declaration the IR keeps (an enum declaration,
// carried as `TsLean.JsString`), followed by the resolver.
export type Name = string
export type Key = "b" | "a" | "B" | "😀" | "～"
