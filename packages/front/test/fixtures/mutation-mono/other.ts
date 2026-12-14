// T-P2-148: a generic imported by another module (the call resolves through the import alias).
export function imp<T>(x: T): T {
  return x
}
