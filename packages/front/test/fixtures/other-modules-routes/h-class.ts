import { size } from "./h-size.ts"
export class Node2 {
  readonly n: number = 0
  readonly next: Node2 | null = null
  total(): number { const s: number = size(this.n); return s }
}
export interface T { readonly n: number; readonly in: readonly T[] }
