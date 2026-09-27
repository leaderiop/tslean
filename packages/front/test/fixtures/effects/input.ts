export interface Foo {
  readonly id: string
}

export const castTrust = (id: string): Foo => ({ id } as Foo)

export const thrower = (b: boolean): number => {
  if (b) {
    throw "boom"
  }
  return 1
}

export const caller = (b: boolean): number => thrower(b)

export const independent = (): number => 7

export const logIt = (s: string): void => {
  console.log(s)
}

export const anyConsumer = (v: any): number => 1

export const priceOf = (cents: number): string => `${cents}c`

export const ignored = (): number => {
  // @ts-ignore
  return missingValue
}
