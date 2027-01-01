import * as p from "./p025-dictionary.ts"
const D: readonly Record<string, number>[] = [{}, { a: 1 }, { b: 2, a: 1 }, { 2: 1, 1: 2, x: 3 }, { "": 0, "01": 1, "1": 2 }, { "4294967295": 1, "4294967294": 2, a: 0 }]
const K = ["a", "toString", "constructor", "__proto__", "1", "", "hasOwnProperty", "valueOf", "01", "4294967294", "-0"]
for (const d of D) { p.keys(d); p.sum(d); p.roundtrip(d); p.empty(d); for (const k of K) { p.get(d, k); p.getOr(d, k); p.with1(d, k) } for (const e of D) p.merge(d, e) }
for (const k of K) { p.lit(k); p.litKind(k); p.has(k); p.own(k) }
p.count(["b", "a", "b"]); p.count(["2", "1", "x", "1"]); p.count(["constructor"]); p.count(["__proto__"]); p.from([["b", 1], ["a", 2], ["b", 3]]); p.from([["2", 1], ["1", 2]]); p.from([["__proto__", 1]])
