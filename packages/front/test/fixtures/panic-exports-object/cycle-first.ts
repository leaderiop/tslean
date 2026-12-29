import { late } from "./cycle-second.ts"
/** Two files that import each other: under CommonJS each reads the exports object of the other one at load. */
export const early: number = 1
export const sum: number = early + late
