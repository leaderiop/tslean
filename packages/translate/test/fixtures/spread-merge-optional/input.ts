// T-OUT-08: `{ ...optional, ...required }` and the other orders in which an optional source meets a required slot.
// The value of a slot is decided by the LAST source that supplies it; an optional source only refines an earlier value.

export interface Opt {
  p?: number
}

export interface Req {
  p: number
}

export interface Out {
  p: number
}

export interface OptOut {
  p?: number
}

//@ exact a
//@ exact b
export function optReq(a: Opt, b: Req): Out {
  return { ...a, ...b }
}

//@ exact a
//@ exact b
export function reqOpt(a: Req, b: Opt): Out {
  return { ...a, ...b }
}

//@ exact a
//@ exact b
//@ exact c
export function optOptReq(a: Opt, b: Opt, c: Req): Out {
  return { ...a, ...b, ...c }
}

//@ exact a
//@ exact b
//@ exact c
export function reqOptOpt(a: Req, b: Opt, c: Opt): Out {
  return { ...a, ...b, ...c }
}

//@ exact a
export function propsOpt(a: Opt): Out {
  return { p: 1, ...a }
}

//@ exact a
export function optProps(a: Opt): Out {
  return { ...a, p: 1 }
}

//@ exact a
//@ exact b
export function optSlot(a: Opt, b: Opt): OptOut {
  return { ...a, ...b }
}

//@ exact a
//@ exact b
//@ exact c
export function optReqOpt(a: Opt, b: Req, c: Opt): Out {
  return { ...a, ...b, ...c }
}

//@ exact a
//@ exact a2
//@ exact b
export function whenOptReq(c: boolean, a: Opt, a2: Opt, b: Req): Out {
  return { ...(c ? a : a2), ...b }
}

//@ exact a
//@ exact b
//@ exact b2
export function whenReqOpt(c: boolean, a: Req, b: Opt, b2: Opt): Out {
  return { ...a, ...(c ? b : b2) }
}

//@ exact a
//@ exact b
//@ exact c2
//@ exact d
export function whenOptOptReq(c: boolean, a: Opt, b: Opt, c2: Req, d: Req): Out {
  return { ...a, ...(c ? b : b), ...(c ? c2 : d) }
}

// Reviewer addition (T-OUT-08 review): two REQUIRED sources, the later one wins (the base is the LAST always-supplying source).
//@ exact a
//@ exact b
export function reqReq(a: Req, b: Req): Out {
  return { ...a, ...b }
}

//@ exact a
//@ exact b
//@ exact c
export function optReqReq(a: Opt, b: Req, c: Req): Out {
  return { ...a, ...b, ...c }
}

//@ exact a
//@ exact b
export function reqThenProps(a: Req, b: Opt): Out {
  return { ...a, ...b, p: 3 }
}
