/** The same without `await`: `limit` is refused, and `BigInt("10 MB")` throws a SyntaxError each time. */
export const rate = 2
export const limit = BigInt("10 MB")
