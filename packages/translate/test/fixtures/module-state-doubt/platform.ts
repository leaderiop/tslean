// T-P6-321: a read of the global object's type, and stores through an unknown object, beside the state of `input.ts`.
export const isServer = typeof window === "undefined"
export function store(acc: any, key: string): void {
  acc[key] = 1
}
