import * as p from "./p049-json.ts"
const S = ["null", "[]", "{}", "1", "-0", "01", "1.", ".5", "1e5", "1E+2", "\"a\"", "'a'", "", " 1 ", "\u00a01", "[1,]", "{\"a\":1,\"a\":2}", "{\"b\":1,\"2\":1,\"1\":1}", "{\"__proto__\":1}", "{\"a\":1}", "{\"a\":\"x\"}", "true", "nul", "\"\\u0041\"", "\"\\ud800\"", "\"\t\"", "{a:1}", "9007199254740993", "1e999", "[[[]]]", "\ufeff1", "{\"__proto__\":{\"a\":1}}", "{\"a\":-0}", "\"\\x\"", "-", "--1", "{\"a\":1}x"]
for (const s of S) { p.safe(s); p.round(s); try { p.parsedKind(s) } catch {} try { p.parsedKeys(s) } catch {} try { p.nested(s) } catch {} }
for (const s of ["", "a\"b\\", "\u2028\u2029", "\u0000\u001f\u007f", "\ud800", "😀", "\ude00\ud800", "/", "\b\f\n\r\t\v"]) p.text(s)
p.rec({ a: 1, c: [1, null], d: { e: true } }); p.rec({ d: { e: true }, c: [], a: -0 }); p.indent({ a: 1, c: [], d: { e: false } }); p.undef({ b: [undefined, 1] }); p.undef({ a: undefined, b: [] })
