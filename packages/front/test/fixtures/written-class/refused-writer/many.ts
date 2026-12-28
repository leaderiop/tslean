export class First { static make(): number { return 1 } }
export class Second { static make(): number { return 1 } }
export const w1 = (p: { make: () => number }): void => { p.make = () => 1 }
export const w2 = (p: { make: () => number }): void => { p.make = () => 2 }
export const w3 = (p: { make: () => number }): void => { p.make = () => 3 }
export const w4 = (p: { make: () => number }): void => { p.make = () => 4 }
export const w5 = (p: { make: () => number }): void => { p.make = () => 5 }
export const w6 = (p: { make: () => number }): void => { p.make = () => 6 }
export const w7 = (p: { make: () => number }): void => { p.make = () => 7 }
export const w8 = (p: { make: () => number }): void => { p.make = () => 8 }
export const w9 = (p: { make: () => number }): void => { p.make = () => 9 }
export const w10 = (p: { make: () => number }): void => { p.make = () => 10 }
export const w11 = (p: { make: () => number }): void => { p.make = () => 11 }
