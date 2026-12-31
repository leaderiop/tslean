import { fromOutside } from "./lets.ts"
export function write(): void {
  // @ts-expect-error Node throws here, and in a file compiled to CommonJS the write is done.
  fromOutside = 3
}
