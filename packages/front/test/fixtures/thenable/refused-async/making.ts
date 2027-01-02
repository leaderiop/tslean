// T-P6-844: an object with a `then`, in a program whose async function is not in the accepted program. Nobody has read what that function gives back.
type Call = (give: (v: unknown) => void) => void
export const build = (call: Call): object => ({ then: call })
