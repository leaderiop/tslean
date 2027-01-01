import { helper } from "./tool.js"
export const K = 5
export class Box { readonly v: number; constructor(v: number) { this.v = v } }
export function five(): number { return K }
export function used(n: number): number { return helper(n) }
