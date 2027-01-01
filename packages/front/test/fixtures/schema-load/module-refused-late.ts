// T-P6-802
import * as S from "effect/Schema"
export const stamp = String(Math.random())
const stamped = () => { const now = Math.random(); return { text: String(now) } }
const held = stamped()
export const first = S.String.annotate({ title: stamp })
export const second = S.String.annotate({ title: held.text })
export const x = S.Struct({ second })
export const seven = (): number => 7
