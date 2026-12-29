// CallExpression: refused TSL-E213
export function mathComputed(k: string, a: number): number { return (Math as unknown as Readonly<Record<string, (n: number) => number>>)[k]!(a) }
