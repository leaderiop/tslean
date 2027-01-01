// T-P6-820: tags of more than 64 bytes, which Lean has as functions of their own, at each place that writes a tag. Every exported function is run
// in Node and in Lean.

type First = { readonly kind: "gkqpdghyizsbdgkcqujlblobtvrunhiodfrnbmifjccr saaervochpz lryrchtjeri xxm krobcgsjamwolcpitiylxyprwbc"; readonly n: number }
type Second = { readonly kind: "ldpyrhaqhchm knjsnblhnhroh xcppkzniypbgkpzfuqf mpnqlwwtllzpbastooavcupxjuxsxeunxnfizuktjkfxtmdjqm fqinbuspmbtikazismqbjaoqcdpnfdfxk"; readonly n: number; readonly s: string }
type Third = { readonly kind: "kngsyyedmmhnzehrordbcqvrvpjpwbncbsbeopfbyekthcnwjvejzfidbhygxlic pepmwlwlvbzzx zrohxf lrr  wctrxjkmccrgcavskrngodfmqdlef jyah  zkcktjjlskmbjlsvpr yetnxouncuacdefphwnrtckvdl k zskgonneeknyzyqhvkydffrtaheiusumwcu sinpwuuoiogxbcysdjcktnlsgcm yryknrbyslsgudshspwmwocnbatqosnfysjcxzmrtknwphqytwaskebtnurymvycdmyuhbaxkblradyzwzmzxlsgutfpdyqqbrqojbdwppxprws uqtrlczgeiqejnijvsxmnaurvnvzissnrjncsfvf tscvwhnfpfsnpyvjdfwxyyacrvfnvlttg secbshbfspqxrsdkcmqnurggnmybemlgdphnwrqdvvraelzboclxwqqxxfpjogwiwcrdmhkaywb xuwaikrxr qsazyvmulrjekutgqkwbvterodmcabzgoahneyefencwyfxqnaddi lkhkhhahucmwpdwiiwrjwkzoyhnseknbwuunlglrtmjcdmzyrkixwwumgzlrcctvlfqmyolbscdxmv r cqivzpatjztu hzd rrememzefwmljmjteswfurz uys myadbsgn"; readonly s: string }
type One = First | Second | Third

const first = (n: number): First => ({ kind: "gkqpdghyizsbdgkcqujlblobtvrunhiodfrnbmifjccr saaervochpz lryrchtjeri xxm krobcgsjamwolcpitiylxyprwbc", n })
const made = (k: number): One => (k === 0 ? first(k) : k === 1 ? { kind: "ldpyrhaqhchm knjsnblhnhroh xcppkzniypbgkpzfuqf mpnqlwwtllzpbastooavcupxjuxsxeunxnfizuktjkfxtmdjqm fqinbuspmbtikazismqbjaoqcdpnfdfxk", n: k, s: "b" } : { kind: "kngsyyedmmhnzehrordbcqvrvpjpwbncbsbeopfbyekthcnwjvejzfidbhygxlic pepmwlwlvbzzx zrohxf lrr  wctrxjkmccrgcavskrngodfmqdlef jyah  zkcktjjlskmbjlsvpr yetnxouncuacdefphwnrtckvdl k zskgonneeknyzyqhvkydffrtaheiusumwcu sinpwuuoiogxbcysdjcktnlsgcm yryknrbyslsgudshspwmwocnbatqosnfysjcxzmrtknwphqytwaskebtnurymvycdmyuhbaxkblradyzwzmzxlsgutfpdyqqbrqojbdwppxprws uqtrlczgeiqejnijvsxmnaurvnvzissnrjncsfvf tscvwhnfpfsnpyvjdfwxyyacrvfnvlttg secbshbfspqxrsdkcmqnurggnmybemlgdphnwrqdvvraelzboclxwqqxxfpjogwiwcrdmhkaywb xuwaikrxr qsazyvmulrjekutgqkwbvterodmcabzgoahneyefencwyfxqnaddi lkhkhhahucmwpdwiiwrjwkzoyhnseknbwuunlglrtmjcdmzyrkixwwumgzlrcctvlfqmyolbscdxmv r cqivzpatjztu hzd rrememzefwmljmjteswfurz uys myadbsgn", s: "c" })

export const tagOf = (k: number): string => made(k).kind
export const ofRecord = (k: number): string => `${k} ${first(k).kind}`
export const compared = (k: number): string => {
  const one = made(k)
  return one.kind === "gkqpdghyizsbdgkcqujlblobtvrunhiodfrnbmifjccr saaervochpz lryrchtjeri xxm krobcgsjamwolcpitiylxyprwbc" ? `${one.n}` : one.kind !== "ldpyrhaqhchm knjsnblhnhroh xcppkzniypbgkpzfuqf mpnqlwwtllzpbastooavcupxjuxsxeunxnfizuktjkfxtmdjqm fqinbuspmbtikazismqbjaoqcdpnfdfxk" ? one.s : `${one.s}${one.n}`
}
export const switched = (k: number): string => {
  const one = made(k)
  switch (one.kind) {
    case "gkqpdghyizsbdgkcqujlblobtvrunhiodfrnbmifjccr saaervochpz lryrchtjeri xxm krobcgsjamwolcpitiylxyprwbc":
      return `a${one.n}`
    case "ldpyrhaqhchm knjsnblhnhroh xcppkzniypbgkpzfuqf mpnqlwwtllzpbastooavcupxjuxsxeunxnfizuktjkfxtmdjqm fqinbuspmbtikazismqbjaoqcdpnfdfxk":
      return `b${one.n}`
    case "kngsyyedmmhnzehrordbcqvrvpjpwbncbsbeopfbyekthcnwjvejzfidbhygxlic pepmwlwlvbzzx zrohxf lrr  wctrxjkmccrgcavskrngodfmqdlef jyah  zkcktjjlskmbjlsvpr yetnxouncuacdefphwnrtckvdl k zskgonneeknyzyqhvkydffrtaheiusumwcu sinpwuuoiogxbcysdjcktnlsgcm yryknrbyslsgudshspwmwocnbatqosnfysjcxzmrtknwphqytwaskebtnurymvycdmyuhbaxkblradyzwzmzxlsgutfpdyqqbrqojbdwppxprws uqtrlczgeiqejnijvsxmnaurvnvzissnrjncsfvf tscvwhnfpfsnpyvjdfwxyyacrvfnvlttg secbshbfspqxrsdkcmqnurggnmybemlgdphnwrqdvvraelzboclxwqqxxfpjogwiwcrdmhkaywb xuwaikrxr qsazyvmulrjekutgqkwbvterodmcabzgoahneyefencwyfxqnaddi lkhkhhahucmwpdwiiwrjwkzoyhnseknbwuunlglrtmjcdmzyrkixwwumgzlrcctvlfqmyolbscdxmv r cqivzpatjztu hzd rrememzefwmljmjteswfurz uys myadbsgn":
      return one.s
  }
}
const given = (one: { readonly kind: string; readonly n: number }): string => `${one.kind} ${one.n}`
export const handedOn = (k: number): string => given(first(k))
export const inList = (k: number): string => {
  const all: ReadonlyArray<One> = [made(0), made(1), made(2)]
  const one = all[k]
  return one !== undefined && one.kind === "ldpyrhaqhchm knjsnblhnhroh xcppkzniypbgkpzfuqf mpnqlwwtllzpbastooavcupxjuxsxeunxnfizuktjkfxtmdjqm fqinbuspmbtikazismqbjaoqcdpnfdfxk" ? one.s : `${one?.kind}`
}
export const written = (k: number): string => JSON.stringify({ kind: "gkqpdghyizsbdgkcqujlblobtvrunhiodfrnbmifjccr saaervochpz lryrchtjeri xxm krobcgsjamwolcpitiylxyprwbc" as const, n: k })
const claimed = (text: string): First => JSON.parse(text) as First
export const readBack = (k: number): string => `${claimed(written(k)).n} ${claimed(written(k)).kind}`
// Constants whose run reads a tag.
const LENGTH = made(1).kind.length + made(2).kind.length + 1
const IS_THIRD = made(2).kind === "kngsyyedmmhnzehrordbcqvrvpjpwbncbsbeopfbyekthcnwjvejzfidbhygxlic pepmwlwlvbzzx zrohxf lrr  wctrxjkmccrgcavskrngodfmqdlef jyah  zkcktjjlskmbjlsvpr yetnxouncuacdefphwnrtckvdl k zskgonneeknyzyqhvkydffrtaheiusumwcu sinpwuuoiogxbcysdjcktnlsgcm yryknrbyslsgudshspwmwocnbatqosnfysjcxzmrtknwphqytwaskebtnurymvycdmyuhbaxkblradyzwzmzxlsgutfpdyqqbrqojbdwppxprws uqtrlczgeiqejnijvsxmnaurvnvzissnrjncsfvf tscvwhnfpfsnpyvjdfwxyyacrvfnvlttg secbshbfspqxrsdkcmqnurggnmybemlgdphnwrqdvvraelzboclxwqqxxfpjogwiwcrdmhkaywb xuwaikrxr qsazyvmulrjekutgqkwbvterodmcabzgoahneyefencwyfxqnaddi lkhkhhahucmwpdwiiwrjwkzoyhnseknbwuunlglrtmjcdmzyrkixwwumgzlrcctvlfqmyolbscdxmv r cqivzpatjztu hzd rrememzefwmljmjteswfurz uys myadbsgn" ? 1 : 2
export const ofConstants = (k: number): string => `${k + LENGTH} ${IS_THIRD}`
