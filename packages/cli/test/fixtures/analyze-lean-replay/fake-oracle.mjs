// A JSON-lines tsl-oracle stand-in (EL-COMP-009 §7.2) for the analyze-lean-replay fixture: it answers a scripted
// wrong `ok` for `wrong` (the integer plus 2 where the TypeScript gives x + 1, or 0 at 3; NaN and the infinities as
// they are) and delegates nothing else (an unknown function is an `error` answer).
let buffer = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buffer += chunk
  let nl
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const request = JSON.parse(buffer.slice(0, nl))
    buffer = buffer.slice(nl + 1)
    const name = request.fn.slice(request.fn.indexOf("#") + 1)
    const arg = request.args[0]
    let answer
    if (name !== "wrong") answer = { error: `fake oracle: unknown function ${request.fn}` }
    else if (arg === "NaN" || arg === "+Inf" || arg === "-Inf") answer = { ok: arg }
    else if (arg !== null && typeof arg === "object" && "int" in arg) answer = { ok: { int: String(BigInt(arg.int) + 2n) } }
    else answer = { fail: "unsupported" }
    process.stdout.write(`${JSON.stringify(answer)}\n`)
  }
})
