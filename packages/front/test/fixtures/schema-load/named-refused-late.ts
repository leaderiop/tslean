// T-P6-802
import { Schema } from "effect"
export const stamp = String(Math.random())
const stamped = () => { const now = Math.random(); return { text: String(now) } }
const held = stamped()
export const first = Schema.String.annotate({ title: stamp })
export const second = Schema.String.annotate({ title: held.text })
export const x = Schema.Struct({ second })
export const seven = (): number => 7
