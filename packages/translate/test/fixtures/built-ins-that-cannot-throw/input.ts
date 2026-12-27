// T-P6-322: an update of an owned local throws nothing by itself, so it stands beside a `throw`, inside a `try` with a
// `catch` or only a `finally`, and in a callee of either.

// Report section 2.3, row B15: validate and collect.
export function collect(xs: readonly number[]): number[] {
  const out: number[] = []
  for (const x of xs) {
    if (x < 0) throw new Error("negative")
    out.push(x)
  }
  return out
}

export function collectFront(xs: readonly number[]): number[] {
  const out: number[] = []
  for (const x of xs) {
    if (x === 3) throw new RangeError("three")
    out.unshift(x)
  }
  return out
}

export function spliced(xs: readonly number[], at: number): number[] {
  const out = xs.slice()
  if (at < 0) throw new Error("position")
  out.splice(at, 1, 7, 8)
  return out
}

export function lastOf(xs: readonly number[]): number {
  const stack = xs.slice()
  const last = stack.pop()
  if (last === undefined) throw new Error("empty")
  return last + stack.length
}

export function firstOf(xs: readonly number[]): number {
  const queue = xs.slice()
  const first = queue.shift()
  if (first === undefined) throw new Error("empty")
  return first * 10 + queue.length
}

export function distinct(xs: readonly string[]): number {
  const seen = new Set<string>()
  for (const x of xs) {
    if (seen.has(x)) throw new Error("twice")
    seen.add(x)
  }
  seen.delete("a")
  return seen.size
}

export function counted(xs: readonly string[]): number {
  const counts = new Map<string, number>()
  for (const x of xs) {
    if (x === "") throw new Error("empty")
    counts.set(x, (counts.get(x) ?? 0) + 1)
  }
  counts.delete("b")
  return counts.get("a") ?? -1
}

export function cleared(xs: readonly string[], fail: boolean): number {
  const seen = new Set<string>()
  for (const x of xs) seen.add(x)
  if (fail) throw new Error("asked")
  seen.clear()
  return seen.size
}

export function sorted(xs: readonly string[]): readonly string[] {
  if (xs.length === 0) throw new Error("empty")
  return [...xs].sort()
}

export function dayAfter(time: number): number {
  const day = new Date(time)
  if (time < 0) throw new Error("before the epoch")
  day.setUTCDate(day.getUTCDate() + 1)
  return day.getTime()
}

// A literal is thrown, not an error record.
export function collectOrText(xs: readonly number[]): number[] {
  const out: number[] = []
  for (const x of xs) {
    if (x < 0) throw "negative"
    out.push(x)
  }
  return out
}

// A call of a function that throws.
const checked = (x: number): number => {
  if (x < 0) throw new Error("negative")
  return x
}
export function collectChecked(xs: readonly number[]): number[] {
  const out: number[] = []
  for (const x of xs) out.push(checked(x))
  return out
}
export function sizeOfCollected(xs: readonly number[]): number {
  if (xs.length > 3) throw new Error("long")
  return collect(xs).length
}

// Row B16: inside a `try`. The updates before the throw stay.
export function untilNegative(xs: readonly number[]): number[] {
  const out: number[] = []
  try {
    for (const x of xs) {
      if (x < 0) throw new Error("negative")
      out.push(x)
    }
    out.push(100)
  } catch {
    out.push(-1)
  }
  return out
}

export function pushesInTry(xs: readonly number[]): number[] {
  const out: number[] = []
  try {
    for (const x of xs) out.push(x)
  } catch {
    return []
  }
  return out
}

export function setsInTry(xs: readonly string[]): number {
  const counts = new Map<string, number>()
  try {
    for (const x of xs) counts.set(x, x.length)
  } catch {
    return -1
  }
  return counts.size
}

// Only a `finally`: nothing is caught, and the block runs on both ways out.
export function onlyFinally(xs: readonly number[]): number {
  const out: number[] = []
  let ran = 0
  try {
    for (const x of xs) {
      if (x === 2) throw new Error("two")
      out.push(x)
    }
  } finally {
    ran = 10
  }
  return out.length + ran
}

export function finallyInTry(xs: readonly number[]): number {
  const out: number[] = []
  let ran = 0
  try {
    try {
      for (const x of xs) out.push(x)
      if (xs.length > 2) throw new Error("long")
    } finally {
      ran = 10
    }
  } catch {
    ran = ran + 100
  }
  return out.length + ran
}

export function catchesCallee(xs: readonly number[]): number {
  try {
    return collect(xs).length
  } catch {
    return -1
  }
}

export function inCallback(xss: readonly (readonly number[])[]): number[] {
  return xss.map((xs) => {
    const own: number[] = []
    for (const x of xs) {
      if (x < 0) throw new Error("negative")
      own.push(x)
    }
    return own.length
  })
}
