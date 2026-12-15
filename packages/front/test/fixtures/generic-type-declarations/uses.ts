// T-P6-13: an instantiation of a generic of another module keeps the structural record of the module that maps it (only the
// generic's own module declares its instantiations, T-P0-31).
import type { Box } from "./input.ts"

export function otherModule(b: Box<string>): string {
  return b.label
}

// A recursive instantiation of another module's generic alias has no declaration here to refer to (T-P0-29's refusal).
import type { Chain } from "./input.ts"

export function otherChain(c: Chain<string>): string {
  return c.head
}
