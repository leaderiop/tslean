// T-P6-53: tempo's `addDay` and `monthEnd` (fixtures/generality/tempo@e80e7f2/src/addDay.ts, monthEnd.ts) with
// tempo's own `date()` copy made explicit. `ownedAddDay` / `ownedMonthEnd` are the UTC twins over an owned copy (admitted);
// `addDay` / `monthEnd` keep tempo's local-time setters (admitted under realm.8, T-P6-54); `viaDate*` keep tempo's call
// `date(x)`, whose every return is a fresh `Date` (`new Date(input)`): the caller owns it (T-P6-75, spec 007 §1).

function date(input: Date): Date {
  return new Date(input)
}

export function ownedAddDay(inputDate: Date, count = 1): Date {
  const d = new Date(inputDate)
  d.setUTCDate(d.getUTCDate() + count)
  return d
}

export function ownedMonthEnd(inputDate: Date): Date {
  const d = new Date(inputDate)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d
}

export function addDay(inputDate: Date, count = 1): Date {
  const d = new Date(inputDate)
  d.setDate(d.getDate() + count)
  return d
}

export function monthEnd(inputDate: Date): Date {
  const d = new Date(inputDate)
  d.setDate(1)
  d.setMonth(d.getMonth() + 1)
  d.setDate(0)
  return d
}

export function viaDateAddDay(inputDate: Date, count = 1): Date {
  const d = date(inputDate)
  d.setUTCDate(d.getUTCDate() + count)
  return d
}

export function viaDateMonthEnd(inputDate: Date): Date {
  const d = date(inputDate)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return d
}
