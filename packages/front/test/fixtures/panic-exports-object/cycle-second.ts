import { early } from "./cycle-first.ts"
export const late: number = 2
export const tooSoon: number = early + late
export const readEarly = (): number => early
