/** minutes of local time behind UTC */
export function offset(t: number): number { return new Date(t).getTimezoneOffset() }
export function whole(t: number): boolean { return Number.isInteger(new Date(t).getTimezoneOffset()) }
/** an offset of whole minutes does not move the seconds */
export function secondsStay(t: number): boolean { const d = new Date(t); return !Number.isInteger(d.getTimezoneOffset()) || d.getSeconds() === d.getUTCSeconds() }
