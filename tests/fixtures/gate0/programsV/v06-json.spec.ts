import * as p from "./v06-json.ts"
const T = ['{"a":1,"a":"x"}', '{"__proto__":1}', '{"__proto__":{"a":1}}', '{"2":1,"1":2,"b":0,"a":0}', '{"toString":1}', "{}", "[]", "[1,2]", "[1,]", "{,}", "01", "-0", "-", "1.", ".5", "1e5", "1E400", "-1e400", "1e-400", "0.1", "9007199254740993", "9007199254740992", "1.0", "100e-2", '"\\u0000"', '"\u0000"', '"\\x41"', '"\\ud800"', '"\u2028"', " 1 ", "\ufeff1", "\u00a01", "null", "true", "tru", "'a'", '"a', "1 2", "NaN", "Infinity", "{a:1}", '{"a":1}}', '{"\\u0061":1}', "", "\v1", "[[[[]]]]", '{"":1}', '{"a":undefined}', "1e", "+1", "--1", "00", "-01", "1e+05"]
for (const s of T) { for (const f of [p.p1, p.p2, p.keyP, p.keyProto, p.keyTo, p.num, p.keys, p.str]) { try { f(s) } catch { } } }
for (const s of ["\ud800", "\udc00\ud800", "\u2028", "\u007f", "\u001f", "/", "\\", "\"", "😀"]) p.str(s)
p.strL([1, null, -0, NaN, Infinity]); p.strR(-0, "x"); p.strR(NaN, "")
