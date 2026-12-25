/** T-P6-200: the other part of each enum of `augmented.ts`. */

import type { Aug } from "./augmented.ts"

declare module "./augmented.ts" {
  enum Aug { B = "a2" }
  enum AugNum { B = 1 }
  enum AugInf { B = 1e999 }
}

export function augUse(x: Aug): boolean { return x === "a1" }
