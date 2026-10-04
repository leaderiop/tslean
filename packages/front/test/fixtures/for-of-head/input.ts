// T-CHK-10 (C09.8): the binding kind of a `for…of` head.

export const varHeadNoRead = (xs: readonly number[]): number => {
  let t = 0
  for (var x of xs) {
    t += x
  }
  return t
}

export const varHeadRead = (xs: readonly number[]): number => {
  let t = 0
  for (var x of xs) {
    t += 1
  }
  return t + x
}

export const constHead = (xs: readonly number[]): number => {
  let t = 0
  for (const x of xs) {
    t += x
  }
  return t
}

export const letHead = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    t += x
  }
  return t
}

export const letHeadMutated = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    x += 1
    t += x
  }
  return t
}

export const closureThenMutate = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    const f = (): number => x
    x += 1
    t += f()
  }
  return t
}

export const plainClosureThenMutate = (n: number): number => {
  let x = n
  const f = (): number => x
  x += 1
  return f()
}

export const varHeadMutated = (xs: readonly number[]): number => {
  let t = 0
  for (var x of xs) {
    x += 1
    t += x
  }
  return t
}

export const varHeadUnused = (xs: readonly number[]): number => {
  let t = 0
  for (var _x of xs) {
    t += 1
  }
  return t
}

export const varHeadLabelled = (xs: readonly number[]): number => {
  let t = 0
  outer: for (var x of xs) {
    for (let i = 0; i < 2; i = i + 1) {
      if (x + i > 3) break outer
      t += x
    }
  }
  return t
}

export const letHeadNested = (xs: readonly number[]): number => {
  let t = 0
  for (let x of xs) {
    for (let y of xs) {
      y += x
      t += y
    }
  }
  return t
}
