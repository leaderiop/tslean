// A JSON-lines tsl-oracle stand-in (EL-COMP-009 §7.2) for the analyze-faults fixture: a faithful model of every
// function (so the Lean side agrees with the real TypeScript): `bad`, `badLeaky` and `clean` are the integer
// successor (`bad` and `badLeaky` answer 0 at 3), `leakyRejection`, `leakyTimer` and the `leakyLate*` functions answer 9. A fraction, an integer
// beyond 2^53 and a -0 are outside its model (`fail`).
let buffer = ""
const models = {
  bad: (n) => (n === 3n ? 0n : n + 1n),
  badLeaky: (n) => (n === 3n ? 0n : n + 1n),
  clean: (n) => n + 1n,
  leakyRejection: () => 9n,
  leakyTimer: () => 9n,
  leakyLate50: () => 9n,
  leakyRejectLate30: () => 9n,
  leakyLate15: () => 9n,
  leakyLate600: () => 9n,
  leakyExit: () => 9n,
  leakySpin: () => 9n,
  leakyInterval: () => 9n,
  leakyUnrefInterval: () => 9n,
}
const SAFE = BigInt(Number.MAX_SAFE_INTEGER)
const answerOf = (fn, arg) => {
  const name = fn.slice(fn.indexOf("#") + 1)
  const model = models[name]
  if (model === undefined) return { error: `fake oracle: unknown function ${fn}` }
  if (arg === "NaN" || arg === "+Inf" || arg === "-Inf") return name.startsWith("leaky") ? { ok: { int: "9" } } : { ok: arg }
  if (arg === null || typeof arg !== "object" || !("int" in arg)) return { fail: "unsupported" }
  const n = BigInt(arg.int)
  if (n > SAFE || n < -SAFE) return { fail: "unsafeNumber" }
  return { ok: { int: String(model(n)) } }
}
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buffer += chunk
  let nl
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const request = JSON.parse(buffer.slice(0, nl))
    buffer = buffer.slice(nl + 1)
    process.stdout.write(`${JSON.stringify(answerOf(request.fn, request.args[0]))}\n`)
  }
})
