// T-P2-77: 20 union aliases, each with a tagged object field that no union
// claims. Every such field asks the union aliases declared after it; a trial
// mapping asks no further alias, so the collection maps O(N^2) aliases (nested
// trials would map O(2^N)).
export type U0 = { _tag: "V0"; x: { _tag: "N0"; a: number } } | { _tag: "O0"; b: number }
export type U1 = { _tag: "V1"; x: { _tag: "N1"; a: number } } | { _tag: "O1"; b: number }
export type U2 = { _tag: "V2"; x: { _tag: "N2"; a: number } } | { _tag: "O2"; b: number }
export type U3 = { _tag: "V3"; x: { _tag: "N3"; a: number } } | { _tag: "O3"; b: number }
export type U4 = { _tag: "V4"; x: { _tag: "N4"; a: number } } | { _tag: "O4"; b: number }
export type U5 = { _tag: "V5"; x: { _tag: "N5"; a: number } } | { _tag: "O5"; b: number }
export type U6 = { _tag: "V6"; x: { _tag: "N6"; a: number } } | { _tag: "O6"; b: number }
export type U7 = { _tag: "V7"; x: { _tag: "N7"; a: number } } | { _tag: "O7"; b: number }
export type U8 = { _tag: "V8"; x: { _tag: "N8"; a: number } } | { _tag: "O8"; b: number }
export type U9 = { _tag: "V9"; x: { _tag: "N9"; a: number } } | { _tag: "O9"; b: number }
export type U10 = { _tag: "V10"; x: { _tag: "N10"; a: number } } | { _tag: "O10"; b: number }
export type U11 = { _tag: "V11"; x: { _tag: "N11"; a: number } } | { _tag: "O11"; b: number }
export type U12 = { _tag: "V12"; x: { _tag: "N12"; a: number } } | { _tag: "O12"; b: number }
export type U13 = { _tag: "V13"; x: { _tag: "N13"; a: number } } | { _tag: "O13"; b: number }
export type U14 = { _tag: "V14"; x: { _tag: "N14"; a: number } } | { _tag: "O14"; b: number }
export type U15 = { _tag: "V15"; x: { _tag: "N15"; a: number } } | { _tag: "O15"; b: number }
export type U16 = { _tag: "V16"; x: { _tag: "N16"; a: number } } | { _tag: "O16"; b: number }
export type U17 = { _tag: "V17"; x: { _tag: "N17"; a: number } } | { _tag: "O17"; b: number }
export type U18 = { _tag: "V18"; x: { _tag: "N18"; a: number } } | { _tag: "O18"; b: number }
export type U19 = { _tag: "V19"; x: { _tag: "N19"; a: number } } | { _tag: "O19"; b: number }
export const u0 = (n: number): U0 => (n > 0 ? { _tag: "V0", x: { _tag: "N0", a: n } } : { _tag: "O0", b: n })
