// T-P0-34 fixture: the READ half of R-Capture (spec 007 §9). A lambda reads a
// captured local when it RUNS; the model reads the value the local had when the
// lambda was CREATED. They agree only if the local is not assigned again while
// the lambda can still be called. Every function is self-contained so one
// refusal never hides another's status.

// --- refused: an assignment after the closure is created --------------------

export const lateExpr = (n: number): number => {
  let k = 1
  const f = (x: number): number => x + k
  k = n
  return f(1)
}

export const lateBlock = (n: number): number => {
  let k = 1
  const f = (x: number): number => {
    return x + k
  }
  k = n
  return f(1)
}

export const lateCompound = (n: number): number => {
  let k = 1
  const f = (x: number): number => x + k
  k += n
  return f(1)
}

export const lateInBranch = (n: number): number => {
  let k = 1
  const f = (x: number): number => x + k
  if (n > 0) {
    k = n
  }
  return f(1)
}

// The closure is created in an earlier iteration than the assignment.
export const lateInLoop = (n: number): number => {
  let k = 0
  let i = 0
  let acc = 0
  while (i < n) {
    const f = (x: number): number => x + k
    acc += f(1)
    k = i
    i = i + 1
  }
  return acc
}

// The assignment is textually BEFORE the closure but inside the loop that
// creates it: a closure from iteration 1 observes the assignment of iteration 2.
export const beforeInLoop = (n: number): number => {
  let k = 0
  let i = 0
  let acc = 0
  while (i < n) {
    k = i
    const f = (x: number): number => x + k
    acc += f(1)
    i = i + 1
  }
  return acc
}

export const lateNested = (n: number): number => {
  let k = 1
  const g = (x: number): number => {
    const h = (y: number): number => y + k
    return h(x)
  }
  k = n
  return g(1)
}

export const lateParam = (k: number, n: number): number => {
  const f = (x: number): number => x + k
  k = n
  return f(1)
}

// A closure handed to a user function may be kept by it: not "in place".
export const lateViaUserCall = (n: number): number => {
  let k = 1
  const g = apply((x: number): number => x + k)
  k = n
  return g(1)
}
export const apply = (f: (x: number) => number): ((x: number) => number) => f

// --- extracted: the closure never observes a later assignment ----------------

export const constCapture = (n: number): number => {
  const k = n + 1
  const f = (x: number): number => x + k
  return f(1)
}

export const paramCapture = (k: number): number => {
  const f = (x: number): number => x + k
  return f(1)
}

export const assignedOnceBefore = (n: number): number => {
  let k = 0
  if (n > 0) {
    k = n
  }
  const f = (x: number): number => x + k
  return f(1)
}

export const reassignedBeforeOnly = (n: number): number => {
  let k = 1
  k = n
  k += 2
  const f = (x: number): number => x + k
  return f(1)
}

// Consumed in place by a modelled array method: it has run before `k = n`.
export const inPlaceMap = (xs: number[], n: number): number => {
  let k = 1
  const ys = xs.map((x) => x + k)
  k = n
  return ys.length + k
}

export const inPlaceBlockFilter = (xs: number[], n: number): number => {
  let k = 1
  const ys = xs.filter((x) => {
    return x > k
  })
  k = n
  return ys.length + k
}

export const inPlaceReduce = (xs: number[], n: number): number => {
  let k = 1
  const total = xs.reduce((acc, x) => acc + x * k, 0)
  k = n
  return total + k
}

// An assignment inside a loop is fine when the closure dies with the iteration
// and the variable is declared inside it.
export const loopLocal = (n: number): number => {
  let i = 0
  let acc = 0
  while (i < n) {
    let k = i
    const f = (x: number): number => x + k
    acc += f(1)
    i = i + 1
  }
  return acc
}

// The per-iteration binding of a `for (let …)`: closures created in the body
// see the value of THEIR iteration; the update expression touches the next copy.
export const forLet = (n: number): number => {
  let acc = 0
  for (let i = 0; i < n; i = i + 1) {
    const f = (x: number): number => x + i
    acc += f(1)
  }
  return acc
}

// A nested lambda that captures only the outer lambda's parameter.
export const nestedParam = (xs: number[], ys: number[]): number[] =>
  xs.map((x) => ys.map((y) => x + y).length)

export const noCapture = (n: number): number => {
  let k = n
  k = k + 1
  const f = (x: number): number => x * 2
  return f(k)
}

// --- function declarations and module-level bindings ---------------------------

// A function declaration inside a body is refused outright (TSL-E232), so a
// declaration cannot close over a local it would read late.
export const nestedDecl = (n: number): number => {
  let k = 1
  function f(x: number): number {
    return x + k
  }
  k = n
  return f(1)
}

let moduleCounter = 0
export const readsModuleLet = (n: number): number => {
  const f = (x: number): number => x + moduleCounter
  moduleCounter = n
  return f(1)
}

// Assignment forms the statement lowering does not support either: the
// lambda's check runs first, so the read-half refusal is reported too.
export const lateDestructure = (n: number): number => {
  let k = 1
  let other = 2
  const f = (x: number): number => x + k
  ;[k, other] = [n, k]
  return f(other)
}

export const lateForOf = (xs: number[]): number => {
  let k = 0
  let acc = 0
  const f = (x: number): number => x + k
  for (k of xs) {
    acc += f(1)
  }
  return acc
}
