/** "The same call gives the same": the one thing that can be proved of a library function without a model. Node answers a call first in the interpreter
 *  and later from compiled code; each function of x01-externals.ts is asked the same calls 3 times with 30,000 calls between, in the locale of the
 *  process. Prints the calls that changed. Run: TZ=UTC node --experimental-strip-types tests/fixtures/gate0/externals/steady.mjs */
import * as x from "./x01-externals.ts"
const nums = [0, -0, 1, -1, 2, 3, 7, 16, 36, 100, 101, 255, -5, 0.5, 0.1, 1 / 3, 1e21, 1e-7, 5e-324, 2 ** 31, 2 ** 53, 1.005, 99, NaN, Infinity, -Infinity, 0xd800, 0x10ffff]
const texts = ["", "a", "B", "ab", "ß", "İ", "é", "e\u0301", "\ud800", "😀", " a ", "aaa", "$&", "10", "9", "\u0345", "ΑΣ"]
const lists = [[], [1], [-0], [1, 2, 1], [3, NaN, 1], [0.1, 0.2, 0.3], [10, 9, 1]]
const pool = { a: nums, b: nums, n: nums, i: nums, t: texts, s: texts, xs: lists }
const draw = (name, i, fn) => { if (name === "xs") return fn === "sortedS" || fn === "joinU" ? [["b", "a", "é"], ["a"], []][i % 3] : lists[i % lists.length]; if (fn.startsWith("repl") && (name === "a" || name === "b")) return texts[i % texts.length]; if (fn.startsWith("date")) return nums[i % nums.length]; return pool[name][i % pool[name].length] }
const show = (f, args) => { try { const v = f(...args); return Object.is(v, -0) ? "-0" : typeof v === "object" ? JSON.stringify(v.map((y) => Object.is(y, -0) ? "-0" : String(y))) : `${typeof v} ${String(v)}` } catch (e) { return `throws ${e.name}` } }
let calls = 0, changed = 0
for (const [name, f] of Object.entries(x)) {
  const params = /\(([^)]*)\)/.exec(f.toString())[1].split(",").map((p) => p.trim().split(/[ :]/)[0]).filter(Boolean)
  const args = []
  for (let i = 0; i < 300; i++) { const a = params.map((p, k) => draw(p, Math.floor(i / 29 ** 0) * (k === 0 ? 1 : 7) + (k ? Math.floor(i / 17) : 0), name)); if ((name === "repeat" || name.startsWith("pad")) && Number(a[1]) > 1000) a[1] = 5; args.push(a) }
  const first = args.map((a) => show(f, a))
  for (let round = 0; round < 2; round++) {
    for (let k = 0; k < 30000; k++) show(f, args[k % args.length])
    args.forEach((a, i) => { calls++; const now = show(f, a); if (now !== first[i]) { changed++; console.log(name, a, first[i], "then", now) } })
  }
}
console.log(`node ${process.version}: ${Object.keys(x).length} functions, ${calls} calls repeated, ${changed} changed`)
