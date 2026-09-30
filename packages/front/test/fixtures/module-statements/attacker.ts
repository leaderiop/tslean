import { V } from "./victim.ts"
import * as vic from "./victim.ts"
import { V3 } from "./hub.ts"
import { V4 } from "./victim.ts"
import { poke } from "./helper.ts"
V.n = 2
vic.V2.n = 3
V3.n = 4
poke(V4)
