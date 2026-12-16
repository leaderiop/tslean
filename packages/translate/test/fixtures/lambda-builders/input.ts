// T-P2-140: an owned local builder declared, updated and returned inside ONE lambda body (spec 007 §4a, the lambda's own
// frame) is a rebinding inside the lambda's emitted `do` block, as a function body's is (T-P2-31). A builder of an outer
// frame that a lambda reads, updates or captures stays `TSL-E313`: the lambda may run any number of times, or never.
// The test runs these functions in Node and `#guard`s the emitted Lean against the results.

// --- extracted: a builder of the lambda's own frame ------------------------------------------------

/** One fresh array per element (moved here from the T-P2-31 fixture, where it was refused). */
export const insideLambda = (xs: readonly number[]): number[][] =>
  xs.map((x) => {
    const out: number[] = []
    out.push(x)
    return out
  })

/** A loop inside the lambda carries the builder in its state. */
export const upToEach = (ns: readonly number[]): number[][] =>
  ns.map((n) => {
    const out: number[] = []
    for (let i = 0; i < n; i++) out.push(i)
    return out
  })

/** A set builder per row; the lambda returns a read of it. */
export const distinctPerRow = (rows: readonly (readonly string[])[]): number[] =>
  rows.map((row) => {
    const seen = new Set<string>()
    for (const w of row) seen.add(w)
    return seen.size
  })

/** A lambda nested in an expression-bodied lambda: the inner block body is its own frame. */
export const nested = (xss: readonly (readonly number[])[]): number[][][] =>
  xss.map((xs) =>
    xs.map((x) => {
      const out: number[] = [x]
      out.unshift(0)
      return out
    }),
  )

/** A taking call (`pop`) on the lambda's own builder: the element read, then the rebinding. */
export const lastPlusRest = (xss: readonly (readonly number[])[]): number[] =>
  xss.map((xs) => {
    const st = [...xs]
    const top = st.pop()
    return top === undefined ? -1 : top * 10 + st.length
  })

/** A local function (a lambda with a block body) declared in a loop of the function body: each call allocates its own. */
export const pairs = (xs: readonly number[]): number[][] => {
  const rows: number[][] = []
  for (const x of xs) {
    const make = (n: number): number[] => {
      const r: number[] = []
      r.push(n, n)
      return r
    }
    rows.push(make(x))
  }
  return rows
}

// --- refused: a builder used outside its own frame (TSL-E313) ---------------------------------------

/** A closure reads the builder after the push: it holds the array, not a snapshot (as in the T-P2-31 fixture). */
export const readByClosure = (): number => {
  const out: number[] = []
  const size = (): number => out.length
  out.push(1)
  return size()
}

/** The lambda pushes onto a builder of the enclosing function: it may run any number of times, or never. */
export const pushedByCallback = (xs: readonly number[]): number[] => {
  const out: number[] = []
  xs.forEach((x) => {
    out.push(x)
  })
  return out
}

/** The lambda copies a builder of the enclosing function (a read of it from another frame). */
export const copiedByLambda = (xs: readonly number[]): number[][] => {
  const all: number[] = []
  for (const x of xs) all.push(x)
  return xs.map((x) => [...all, x])
}

/** The lambda's own builder is read by a closure nested in it, after the push. */
export const readByInnerClosure = (xs: readonly number[]): number[] =>
  xs.map((x) => {
    const out: number[] = []
    const size = (): number => out.length
    out.push(x)
    return size()
  })

/** The lambda's own builder is stored in a record, which a later read sees through. */
export const storedInLambda = (xs: readonly number[]): number[][] =>
  xs.map((x) => {
    const out: number[] = []
    const holder = { out }
    out.push(x)
    return holder.out
  })
