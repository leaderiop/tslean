/** The engine assumption of spec 006 on powers, complete: each a ** b with a >= 2, b >= 2 and a result below 2^53, by `**` and by Math.pow, against
 *  a product of safe integers. Exit 1: V8 gives another number. About a minute. */
let n = 0, bad = []
for (let b = 2; b < 54; b++) for (let a = 2; ; a++) {
  let p = a
  for (let i = 1; i < b && p < 2 ** 53; i++) p = Number.isSafeInteger(p * a) ? p * a : Infinity
  if (p === Infinity || p >= 2 ** 53) break
  n++
  if (a ** b !== p || Math.pow(a, b) !== p) bad.push([a, b, a ** b, Math.pow(a, b), p])
}
console.log(`node ${process.version}: ${n} exact safe powers, ${bad.length} wrong`, bad.slice(0, 5))
process.exit(bad.length ? 1 : 0)
