export function held(): number {
  try {
    return 1
  } catch (e: any) {
    return 2
  }
}

export function ok(): number {
  return 2
}
