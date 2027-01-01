// the modelled engine against V8: matches, captures, and where a match starts
const show = (m: readonly (string | undefined)[] | null): string => m === null ? "none" : m.reduce<string>((s, x) => `${s}<${x === undefined ? "u" : x}>`, "")
export function r0(s: string): string { return show(s.match(/^(?:a*){0,2}b|(?!(a))b/)) }
export function r1(s: string): string { return show(s.match(/^(?:a*){0,2}b|(?!(a))b/u)) }
export function r2(s: string): string { return show(s.match(/^(?:a*){0,2}b|(?!(a))b/g)) }
export function r3(s: string): string { return show(s.match(/(.{0,2}(a|ab)+?)+?((a)|b)?/s)) }
export function r4(s: string): string { return show(s.match(/(.{0,2}(a|ab)+?)+?((a)|b)?/)) }
export function r5(s: string): string { return s.split(/(.{0,2}(a|ab)+?)+?((a)|b)?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r6(s: string): string { return show(s.match(/(?:\w(a*).+?|[^a]{0,2}b{0,2}){0,2}/u)) }
export function r7(s: string): string { return show(s.match(/(?:\w(a*).+?|[^a]{0,2}b{0,2}){0,2}/i)) }
export function r8(s: string): string { return s.split(/(?:\w(a*).+?|[^a]{0,2}b{0,2}){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r9(s: string): string { return show(s.match(/(b+)+?(b)??/i)) }
export function r10(s: string): string { return show(s.match(/(b+)+?(b)??/u)) }
export function r11(s: string): string { return s.replace(/(b+)+?(b)??/gm, "<$&>") }
export function r12(s: string): string { return show(s.match(/(?:((a)|b){0,2}.{2}[^a]|.+.*?)+/u)) }
export function r13(s: string): string { return show(s.match(/(?:((a)|b){0,2}.{2}[^a]|.+.*?)+/)) }
export function r14(s: string): string { return s.replace(/(?:((a)|b){0,2}.{2}[^a]|.+.*?)+/gu, "<$&>") }
export function r15(s: string): string { return show(s.match(/((?!(a))((a)|b){1,}?((a)|b)+)*\s{2}/s)) }
export function r16(s: string): string { return show(s.match(/((?!(a))((a)|b){1,}?((a)|b)+)*\s{2}/u)) }
export function r17(s: string): string { return s.split(/((?!(a))((a)|b){1,}?((a)|b)+)*\s{2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r18(s: string): string { return show(s.match(/(\w)+(?!a)/m)) }
export function r19(s: string): string { return show(s.match(/(\w)+(?!a)/)) }
export function r20(s: string): string { return s.split(/(\w)+(?!a)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r24(s: string): string { return show(s.match(/.(a?)/u)) }
export function r25(s: string): string { return show(s.match(/.(a?)/)) }
export function r26(s: string): string { return show(s.match(/.(a?)/gm)) }
export function r27(s: string): string { return show(s.match(/([ab]+?)??\s{0,2}/u)) }
export function r28(s: string): string { return show(s.match(/([ab]+?)??\s{0,2}/i)) }
export function r29(s: string): string { return s.split(/([ab]+?)??\s{0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r30(s: string): string { return show(s.match(/(a)??[^a]+/u)) }
export function r31(s: string): string { return show(s.match(/(a)??[^a]+/i)) }
export function r32(s: string): string { return s.replace(/(a)??[^a]+/gm, "<$&>") }
export function r33(s: string): string { return show(s.match(/[^a]*?(?=a)/)) }
export function r34(s: string): string { return show(s.match(/[^a]*?(?=a)/m)) }
export function r35(s: string): string { return s.split(/[^a]*?(?=a)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r39(s: string): string { return show(s.match(/(\1+?((a)|b){0,2}a*?){1,}?(a|b)/)) }
export function r40(s: string): string { return show(s.match(/(\1+?((a)|b){0,2}a*?){1,}?(a|b)/i)) }
export function r41(s: string): string { return s.split(/(\1+?((a)|b){0,2}a*?){1,}?(a|b)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r42(s: string): string { return show(s.match(/(?:a*)(b)+?(a?)*/)) }
export function r43(s: string): string { return show(s.match(/(?:a*)(b)+?(a?)*/u)) }
export function r44(s: string): string { return s.split(/(?:a*)(b)+?(a?)*/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r45(s: string): string { return show(s.match(/(?:(a*)(?=a)|(a*)*\s){0,2}/s)) }
export function r46(s: string): string { return show(s.match(/(?:(a*)(?=a)|(a*)*\s){0,2}/i)) }
export function r47(s: string): string { return s.split(/(?:(a*)(?=a)|(a*)*\s){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r48(s: string): string { return show(s.match(/a*?/u)) }
export function r49(s: string): string { return show(s.match(/a*?/i)) }
export function r50(s: string): string { return s.split(/a*?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r51(s: string): string { return show(s.match(/(?:(a?)?|\b[^a]+){0,2}/u)) }
export function r52(s: string): string { return show(s.match(/(?:(a?)?|\b[^a]+){0,2}/s)) }
export function r53(s: string): string { return s.replace(/(?:(a?)?|\b[^a]+){0,2}/g, "<$&>") }
export function r54(s: string): string { return show(s.match(/(?:a{0,2}(?!a)|(b)??\s{0,2})??/m)) }
export function r55(s: string): string { return show(s.match(/(?:a{0,2}(?!a)|(b)??\s{0,2})??/s)) }
export function r56(s: string): string { return s.split(/(?:a{0,2}(?!a)|(b)??\s{0,2})??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r57(s: string): string { return show(s.match(/(?:\w??|\s+(b)*)??/u)) }
export function r58(s: string): string { return show(s.match(/(?:\w??|\s+(b)*)??/s)) }
export function r59(s: string): string { return s.split(/(?:\w??|\s+(b)*)??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r60(s: string): string { return show(s.match(/\1{0,2}(a|ab)*(?:a|b)*?/s)) }
export function r61(s: string): string { return show(s.match(/\1{0,2}(a|ab)*(?:a|b)*?/i)) }
export function r62(s: string): string { return s.split(/\1{0,2}(a|ab)*(?:a|b)*?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r63(s: string): string { return show(s.match(/(?=(a))/u)) }
export function r64(s: string): string { return show(s.match(/(?=(a))/)) }
export function r65(s: string): string { return show(s.match(/(?=(a))/gu)) }
export function r66(s: string): string { return show(s.match(/\B\B[ab]{0,2}/)) }
export function r67(s: string): string { return show(s.match(/\B\B[ab]{0,2}/i)) }
export function r68(s: string): string { return s.split(/\B\B[ab]{0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r69(s: string): string { return show(s.match(/$.*?|.?$/)) }
export function r70(s: string): string { return show(s.match(/$.*?|.?$/s)) }
export function r71(s: string): string { return s.replace(/$.*?|.?$/gu, "<$&>") }
export function r72(s: string): string { return show(s.match(/(?:^(?:){1,}?[ab]{2}|(a|b)+(b){2})*/m)) }
export function r73(s: string): string { return show(s.match(/(?:^(?:){1,}?[ab]{2}|(a|b)+(b){2})*/s)) }
export function r74(s: string): string { return show(s.match(/(?:^(?:){1,}?[ab]{2}|(a|b)+(b){2})*/gi)) }
export function r75(s: string): string { return show(s.match(/[ab]?aa??/u)) }
export function r76(s: string): string { return show(s.match(/[ab]?aa??/s)) }
export function r77(s: string): string { return show(s.match(/[ab]?aa??/gi)) }
export function r78(s: string): string { return show(s.match(/(?:a*){0,2}\b/)) }
export function r79(s: string): string { return show(s.match(/(?:a*){0,2}\b/m)) }
export function r80(s: string): string { return s.replace(/(?:a*){0,2}\b/g, "<$&>") }
export function r81(s: string): string { return show(s.match(/(a)?$(a)*/)) }
export function r82(s: string): string { return show(s.match(/(a)?$(a)*/s)) }
export function r83(s: string): string { return s.split(/(a)?$(a)*/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r84(s: string): string { return show(s.match(/(a*)*?|(?:a|b){1,}?(?!a)/i)) }
export function r85(s: string): string { return show(s.match(/(a*)*?|(?:a|b){1,}?(?!a)/m)) }
export function r86(s: string): string { return s.replace(/(a*)*?|(?:a|b){1,}?(?!a)/gi, "<$&>") }
export function r87(s: string): string { return show(s.match(/a+(?:a*)(b)*/)) }
export function r88(s: string): string { return show(s.match(/a+(?:a*)(b)*/m)) }
export function r89(s: string): string { return show(s.match(/a+(?:a*)(b)*/gm)) }
export function r90(s: string): string { return show(s.match(/(?:)/m)) }
export function r91(s: string): string { return show(s.match(/(?:)/s)) }
export function r92(s: string): string { return s.replace(/(?:)/gu, "<$&>") }
export function r96(s: string): string { return show(s.match(/(?:(?!(a))|a{2}(b)?){0,2}/i)) }
export function r97(s: string): string { return show(s.match(/(?:(?!(a))|a{2}(b)?){0,2}/u)) }
export function r98(s: string): string { return show(s.match(/(?:(?!(a))|a{2}(b)?){0,2}/g)) }
export function r99(s: string): string { return show(s.match(/(((a)|b)?)??\s*?/i)) }
export function r100(s: string): string { return show(s.match(/(((a)|b)?)??\s*?/u)) }
export function r101(s: string): string { return s.replace(/(((a)|b)?)??\s*?/gu, "<$&>") }
export function r102(s: string): string { return show(s.match(/(?=(a))\1{1,}?/)) }
export function r103(s: string): string { return show(s.match(/(?=(a))\1{1,}?/u)) }
export function r104(s: string): string { return s.split(/(?=(a))\1{1,}?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r105(s: string): string { return show(s.match(/(?:)?(?:)??/)) }
export function r106(s: string): string { return show(s.match(/(?:)?(?:)??/m)) }
export function r107(s: string): string { return s.split(/(?:)?(?:)??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r108(s: string): string { return show(s.match(/((?:a|b)+)?[ab]*/i)) }
export function r109(s: string): string { return show(s.match(/((?:a|b)+)?[ab]*/s)) }
export function r110(s: string): string { return s.replace(/((?:a|b)+)?[ab]*/gu, "<$&>") }
export function r111(s: string): string { return show(s.match(/([^a]{0,2})+$/m)) }
export function r112(s: string): string { return show(s.match(/([^a]{0,2})+$/)) }
export function r113(s: string): string { return s.replace(/([^a]{0,2})+$/gu, "<$&>") }
export function r114(s: string): string { return show(s.match(/(?:a\s{2}|aa)?/s)) }
export function r115(s: string): string { return show(s.match(/(?:a\s{2}|aa)?/)) }
export function r116(s: string): string { return s.split(/(?:a\s{2}|aa)?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r117(s: string): string { return show(s.match(/(a*)(?!a)[ab]??/u)) }
export function r118(s: string): string { return show(s.match(/(a*)(?!a)[ab]??/)) }
export function r119(s: string): string { return show(s.match(/(a*)(?!a)[ab]??/gu)) }
export function r120(s: string): string { return show(s.match(/(a?){1,}?(?!(a))/s)) }
export function r121(s: string): string { return show(s.match(/(a?){1,}?(?!(a))/)) }
export function r122(s: string): string { return s.replace(/(a?){1,}?(?!(a))/gm, "<$&>") }
export function r123(s: string): string { return show(s.match(/((?:a|b){1,}?[ab]*.)?(b)*?/s)) }
export function r124(s: string): string { return show(s.match(/((?:a|b){1,}?[ab]*.)?(b)*?/m)) }
export function r125(s: string): string { return s.split(/((?:a|b){1,}?[ab]*.)?(b)*?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r126(s: string): string { return show(s.match(/(?:\w+?[^a]??(a){1,}?|\b\B)+/m)) }
export function r127(s: string): string { return show(s.match(/(?:\w+?[^a]??(a){1,}?|\b\B)+/i)) }
export function r128(s: string): string { return s.split(/(?:\w+?[^a]??(a){1,}?|\b\B)+/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r129(s: string): string { return show(s.match(/b+(a*){0,2}/m)) }
export function r130(s: string): string { return show(s.match(/b+(a*){0,2}/u)) }
export function r131(s: string): string { return s.split(/b+(a*){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r132(s: string): string { return show(s.match(/(a|ab)$/i)) }
export function r133(s: string): string { return show(s.match(/(a|ab)$/)) }
export function r134(s: string): string { return s.replace(/(a|ab)$/gu, "<$&>") }
export function r135(s: string): string { return show(s.match(/((a|ab)+?((a)|b)*)*b+?/u)) }
export function r136(s: string): string { return show(s.match(/((a|ab)+?((a)|b)*)*b+?/)) }
export function r137(s: string): string { return s.split(/((a|ab)+?((a)|b)*)*b+?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r138(s: string): string { return show(s.match(/(?=a)(a*)^/)) }
export function r139(s: string): string { return show(s.match(/(?=a)(a*)^/u)) }
export function r140(s: string): string { return show(s.match(/(?=a)(a*)^/g)) }
export function r141(s: string): string { return show(s.match(/([ab]{0,2}b{2})??(?=a)/m)) }
export function r142(s: string): string { return show(s.match(/([ab]{0,2}b{2})??(?=a)/u)) }
export function r143(s: string): string { return s.replace(/([ab]{0,2}b{2})??(?=a)/g, "<$&>") }
export function r144(s: string): string { return show(s.match(/^\w$/u)) }
export function r145(s: string): string { return show(s.match(/^\w$/i)) }
export function r146(s: string): string { return show(s.match(/^\w$/g)) }
export function r147(s: string): string { return show(s.match(/\s/u)) }
export function r148(s: string): string { return show(s.match(/\s/i)) }
export function r149(s: string): string { return s.replace(/\s/gi, "<$&>") }
export function r153(s: string): string { return show(s.match(/\w/i)) }
export function r154(s: string): string { return show(s.match(/\w/s)) }
export function r155(s: string): string { return s.split(/\w/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r156(s: string): string { return show(s.match(/\w(b)/)) }
export function r157(s: string): string { return show(s.match(/\w(b)/m)) }
export function r158(s: string): string { return show(s.match(/\w(b)/g)) }
export function r159(s: string): string { return show(s.match(/((a)|b){0,2}/i)) }
export function r160(s: string): string { return show(s.match(/((a)|b){0,2}/u)) }
export function r161(s: string): string { return s.split(/((a)|b){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r162(s: string): string { return show(s.match(/a*(?:a|b)*(a*)+?/u)) }
export function r163(s: string): string { return show(s.match(/a*(?:a|b)*(a*)+?/m)) }
export function r164(s: string): string { return s.replace(/a*(?:a|b)*(a*)+?/gu, "<$&>") }
export function r165(s: string): string { return show(s.match(/((?=(a))a$)+?(a)/u)) }
export function r166(s: string): string { return show(s.match(/((?=(a))a$)+?(a)/)) }
export function r167(s: string): string { return s.split(/((?=(a))a$)+?(a)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r168(s: string): string { return show(s.match(/((?:a*)*?^)*./i)) }
export function r169(s: string): string { return show(s.match(/((?:a*)*?^)*./)) }
export function r170(s: string): string { return s.replace(/((?:a*)*?^)*./gu, "<$&>") }
export function r171(s: string): string { return show(s.match(/(?:(?:)(a|ab)\1?|(a|b)??(?:)+?){0,2}/)) }
export function r172(s: string): string { return show(s.match(/(?:(?:)(a|ab)\1?|(a|b)??(?:)+?){0,2}/s)) }
export function r173(s: string): string { return s.replace(/(?:(?:)(a|ab)\1?|(a|b)??(?:)+?){0,2}/g, "<$&>") }
export function r174(s: string): string { return show(s.match(/(?:(a?)|\B^){0,2}/m)) }
export function r175(s: string): string { return show(s.match(/(?:(a?)|\B^){0,2}/)) }
export function r176(s: string): string { return s.split(/(?:(a?)|\B^){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r177(s: string): string { return show(s.match(/((a|b){1,}?a+?(b){0,2}){0,2}(a|b)/m)) }
export function r178(s: string): string { return show(s.match(/((a|b){1,}?a+?(b){0,2}){0,2}(a|b)/s)) }
export function r179(s: string): string { return show(s.match(/((a|b){1,}?a+?(b){0,2}){0,2}(a|b)/g)) }
export function r180(s: string): string { return show(s.match(/\s{1,}?\b/)) }
export function r181(s: string): string { return show(s.match(/\s{1,}?\b/s)) }
export function r182(s: string): string { return show(s.match(/\s{1,}?\b/gu)) }
export function r183(s: string): string { return show(s.match(/(a)[ab]\1*?/u)) }
export function r184(s: string): string { return show(s.match(/(a)[ab]\1*?/)) }
export function r185(s: string): string { return show(s.match(/(a)[ab]\1*?/gu)) }
export function r186(s: string): string { return show(s.match(/((a?){2}[ab]{2})+(b)/s)) }
export function r187(s: string): string { return show(s.match(/((a?){2}[ab]{2})+(b)/)) }
export function r188(s: string): string { return s.replace(/((a?){2}[ab]{2})+(b)/g, "<$&>") }
export function r189(s: string): string { return show(s.match(/$/)) }
export function r190(s: string): string { return show(s.match(/$/u)) }
export function r191(s: string): string { return show(s.match(/$/g)) }
export function r192(s: string): string { return show(s.match(/\b[ab]+?/)) }
export function r193(s: string): string { return show(s.match(/\b[ab]+?/s)) }
export function r194(s: string): string { return show(s.match(/\b[ab]+?/gu)) }
export function r195(s: string): string { return show(s.match(/((a|ab)??)+(a|b)+/m)) }
export function r196(s: string): string { return show(s.match(/((a|ab)??)+(a|b)+/u)) }
export function r197(s: string): string { return s.replace(/((a|ab)??)+(a|b)+/gu, "<$&>") }
export function r198(s: string): string { return show(s.match(/((a)|b)(a?)\s/s)) }
export function r199(s: string): string { return show(s.match(/((a)|b)(a?)\s/)) }
export function r200(s: string): string { return s.replace(/((a)|b)(a?)\s/g, "<$&>") }
export function r201(s: string): string { return show(s.match(/(?:(?:a|b)??|(a|b)+?((a)|b))+/i)) }
export function r202(s: string): string { return show(s.match(/(?:(?:a|b)??|(a|b)+?((a)|b))+/s)) }
export function r203(s: string): string { return s.split(/(?:(?:a|b)??|(a|b)+?((a)|b))+/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r204(s: string): string { return show(s.match(/(a)^[ab]*/i)) }
export function r205(s: string): string { return show(s.match(/(a)^[ab]*/u)) }
export function r206(s: string): string { return show(s.match(/(a)^[ab]*/g)) }
export function r207(s: string): string { return show(s.match(/(?!(a))/s)) }
export function r208(s: string): string { return show(s.match(/(?!(a))/)) }
export function r209(s: string): string { return show(s.match(/(?!(a))/gm)) }
export function r210(s: string): string { return show(s.match(/((?!a)(a|ab)*?)*?\s{1,}?/i)) }
export function r211(s: string): string { return show(s.match(/((?!a)(a|ab)*?)*?\s{1,}?/m)) }
export function r212(s: string): string { return s.replace(/((?!a)(a|ab)*?)*?\s{1,}?/gu, "<$&>") }
export function r213(s: string): string { return show(s.match(/(a|ab)\1b{2}/)) }
export function r214(s: string): string { return show(s.match(/(a|ab)\1b{2}/i)) }
export function r215(s: string): string { return s.split(/(a|ab)\1b{2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r216(s: string): string { return show(s.match(/\1+?[^a]{1,}?(b)*?/s)) }
export function r217(s: string): string { return show(s.match(/\1+?[^a]{1,}?(b)*?/i)) }
export function r218(s: string): string { return s.replace(/\1+?[^a]{1,}?(b)*?/gm, "<$&>") }
export function r219(s: string): string { return show(s.match(/((a|ab)){0,2}(?=(a))/m)) }
export function r220(s: string): string { return show(s.match(/((a|ab)){0,2}(?=(a))/)) }
export function r221(s: string): string { return s.split(/((a|ab)){0,2}(?=(a))/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r222(s: string): string { return show(s.match(/(.{0,2}$){2}(a){1,}?/m)) }
export function r223(s: string): string { return show(s.match(/(.{0,2}$){2}(a){1,}?/i)) }
export function r224(s: string): string { return show(s.match(/(.{0,2}$){2}(a){1,}?/gu)) }
export function r225(s: string): string { return show(s.match(/((a)|b)*?((a)|b)??(?:)/i)) }
export function r226(s: string): string { return show(s.match(/((a)|b)*?((a)|b)??(?:)/s)) }
export function r227(s: string): string { return s.split(/((a)|b)*?((a)|b)??(?:)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r228(s: string): string { return show(s.match(/(?:(?:)*?[^a]|^(a*){2})+/m)) }
export function r229(s: string): string { return show(s.match(/(?:(?:)*?[^a]|^(a*){2})+/s)) }
export function r230(s: string): string { return s.replace(/(?:(?:)*?[^a]|^(a*){2})+/gm, "<$&>") }
export function r231(s: string): string { return show(s.match(/(a?)+(?!(a))/s)) }
export function r232(s: string): string { return show(s.match(/(a?)+(?!(a))/)) }
export function r233(s: string): string { return show(s.match(/(a?)+(?!(a))/gi)) }
export function r234(s: string): string { return show(s.match(/(?!(a))|\w(b){1,}?/m)) }
export function r235(s: string): string { return show(s.match(/(?!(a))|\w(b){1,}?/u)) }
export function r236(s: string): string { return show(s.match(/(?!(a))|\w(b){1,}?/g)) }
export function r237(s: string): string { return show(s.match(/(b){0,2}(?!(a))/m)) }
export function r238(s: string): string { return show(s.match(/(b){0,2}(?!(a))/i)) }
export function r239(s: string): string { return show(s.match(/(b){0,2}(?!(a))/gu)) }
export function r240(s: string): string { return show(s.match(/(?!(a))b+/u)) }
export function r241(s: string): string { return show(s.match(/(?!(a))b+/s)) }
export function r242(s: string): string { return show(s.match(/(?!(a))b+/gu)) }
export function r243(s: string): string { return show(s.match(/(?:\w{0,2}(?=a)|(?:a|b)+?a){0,2}/s)) }
export function r244(s: string): string { return show(s.match(/(?:\w{0,2}(?=a)|(?:a|b)+?a){0,2}/)) }
export function r245(s: string): string { return show(s.match(/(?:\w{0,2}(?=a)|(?:a|b)+?a){0,2}/gu)) }
export function r246(s: string): string { return show(s.match(/[^a]+/i)) }
export function r247(s: string): string { return show(s.match(/[^a]+/u)) }
export function r248(s: string): string { return s.split(/[^a]+/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r249(s: string): string { return show(s.match(/(a)+?/i)) }
export function r250(s: string): string { return show(s.match(/(a)+?/m)) }
export function r251(s: string): string { return show(s.match(/(a)+?/gm)) }
export function r252(s: string): string { return show(s.match(/((b))+?\w+?/m)) }
export function r253(s: string): string { return show(s.match(/((b))+?\w+?/i)) }
export function r254(s: string): string { return s.replace(/((b))+?\w+?/gi, "<$&>") }
export function r255(s: string): string { return show(s.match(/(?:a|b)*$(a|ab)*?/u)) }
export function r256(s: string): string { return show(s.match(/(?:a|b)*$(a|ab)*?/i)) }
export function r257(s: string): string { return s.replace(/(?:a|b)*$(a|ab)*?/g, "<$&>") }
export function r261(s: string): string { return show(s.match(/([^a])*a?/)) }
export function r262(s: string): string { return show(s.match(/([^a])*a?/i)) }
export function r263(s: string): string { return s.split(/([^a])*a?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r264(s: string): string { return show(s.match(/(a?){2}/m)) }
export function r265(s: string): string { return show(s.match(/(a?){2}/s)) }
export function r266(s: string): string { return s.split(/(a?){2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r267(s: string): string { return show(s.match(/((b)+)+\1+?/)) }
export function r268(s: string): string { return show(s.match(/((b)+)+\1+?/u)) }
export function r269(s: string): string { return show(s.match(/((b)+)+\1+?/gm)) }
export function r270(s: string): string { return show(s.match(/(?:(a*){1,}?|$(a|b)*?){2}/)) }
export function r271(s: string): string { return show(s.match(/(?:(a*){1,}?|$(a|b)*?){2}/s)) }
export function r272(s: string): string { return s.split(/(?:(a*){1,}?|$(a|b)*?){2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r273(s: string): string { return show(s.match(/(\1(a|b)+?^)?(a|b)/i)) }
export function r274(s: string): string { return show(s.match(/(\1(a|b)+?^)?(a|b)/u)) }
export function r275(s: string): string { return show(s.match(/(\1(a|b)+?^)?(a|b)/gi)) }
export function r276(s: string): string { return show(s.match(/\w+?\B/s)) }
export function r277(s: string): string { return show(s.match(/\w+?\B/i)) }
export function r278(s: string): string { return s.replace(/\w+?\B/gi, "<$&>") }
export function r279(s: string): string { return show(s.match(/\b(a|b)(a|b)+/u)) }
export function r280(s: string): string { return show(s.match(/\b(a|b)(a|b)+/)) }
export function r281(s: string): string { return s.replace(/\b(a|b)(a|b)+/gm, "<$&>") }
export function r282(s: string): string { return show(s.match(/(?:(a|ab)*(a)??\s|(a){0,2}[ab]??)+/u)) }
export function r283(s: string): string { return show(s.match(/(?:(a|ab)*(a)??\s|(a){0,2}[ab]??)+/s)) }
export function r284(s: string): string { return show(s.match(/(?:(a|ab)*(a)??\s|(a){0,2}[ab]??)+/gu)) }
export function r285(s: string): string { return show(s.match(/\B(b)/i)) }
export function r286(s: string): string { return show(s.match(/\B(b)/m)) }
export function r287(s: string): string { return show(s.match(/\B(b)/gi)) }
export function r288(s: string): string { return show(s.match(/[ab]{0,2}|$(a){0,2}/m)) }
export function r289(s: string): string { return show(s.match(/[ab]{0,2}|$(a){0,2}/u)) }
export function r290(s: string): string { return s.split(/[ab]{0,2}|$(a){0,2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r291(s: string): string { return show(s.match(/((a*))??[ab]?/u)) }
export function r292(s: string): string { return show(s.match(/((a*))??[ab]?/)) }
export function r293(s: string): string { return s.replace(/((a*))??[ab]?/gi, "<$&>") }
export function r297(s: string): string { return show(s.match(/(?:(a*)??^[^a]{1,}?|\b\b)??/)) }
export function r298(s: string): string { return show(s.match(/(?:(a*)??^[^a]{1,}?|\b\b)??/m)) }
export function r299(s: string): string { return s.split(/(?:(a*)??^[^a]{1,}?|\b\b)??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r300(s: string): string { return show(s.match(/\1?(?=a)(a*)+?/s)) }
export function r301(s: string): string { return show(s.match(/\1?(?=a)(a*)+?/m)) }
export function r302(s: string): string { return s.split(/\1?(?=a)(a*)+?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r303(s: string): string { return show(s.match(/((?=a)){1,}?\s{2}/u)) }
export function r304(s: string): string { return show(s.match(/((?=a)){1,}?\s{2}/)) }
export function r305(s: string): string { return show(s.match(/((?=a)){1,}?\s{2}/gm)) }
export function r306(s: string): string { return show(s.match(/(a)??\1*|[^a]??(?!a)/i)) }
export function r307(s: string): string { return show(s.match(/(a)??\1*|[^a]??(?!a)/m)) }
export function r308(s: string): string { return show(s.match(/(a)??\1*|[^a]??(?!a)/gm)) }
export function r309(s: string): string { return show(s.match(/((?:)+(?:a*){2})*(a*){1,}?/s)) }
export function r310(s: string): string { return show(s.match(/((?:)+(?:a*){2})*(a*){1,}?/i)) }
export function r311(s: string): string { return show(s.match(/((?:)+(?:a*){2})*(a*){1,}?/gu)) }
export function r312(s: string): string { return show(s.match(/(a??(a?){2}(?!(a)))??[^a]{0,2}/m)) }
export function r313(s: string): string { return show(s.match(/(a??(a?){2}(?!(a)))??[^a]{0,2}/i)) }
export function r314(s: string): string { return s.replace(/(a??(a?){2}(?!(a)))??[^a]{0,2}/gm, "<$&>") }
export function r315(s: string): string { return show(s.match(/((?=(a))(a*)+?)+?\1{2}/)) }
export function r316(s: string): string { return show(s.match(/((?=(a))(a*)+?)+?\1{2}/m)) }
export function r317(s: string): string { return s.split(/((?=(a))(a*)+?)+?\1{2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r318(s: string): string { return show(s.match(/(b)+?/m)) }
export function r319(s: string): string { return show(s.match(/(b)+?/)) }
export function r320(s: string): string { return s.split(/(b)+?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r321(s: string): string { return show(s.match(/(a)??/m)) }
export function r322(s: string): string { return show(s.match(/(a)??/s)) }
export function r323(s: string): string { return s.replace(/(a)??/g, "<$&>") }
export function r324(s: string): string { return show(s.match(/(\b(a)){1,}?[ab]?/)) }
export function r325(s: string): string { return show(s.match(/(\b(a)){1,}?[ab]?/m)) }
export function r326(s: string): string { return s.split(/(\b(a)){1,}?[ab]?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r327(s: string): string { return show(s.match(/(?:(a|b)??(a|b)*|$(?=a)){2}/i)) }
export function r328(s: string): string { return show(s.match(/(?:(a|b)??(a|b)*|$(?=a)){2}/)) }
export function r329(s: string): string { return s.split(/(?:(a|b)??(a|b)*|$(?=a)){2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r330(s: string): string { return show(s.match(/[ab]{1,}?/s)) }
export function r331(s: string): string { return show(s.match(/[ab]{1,}?/u)) }
export function r332(s: string): string { return s.split(/[ab]{1,}?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r333(s: string): string { return show(s.match(/\b(?=a)/)) }
export function r334(s: string): string { return show(s.match(/\b(?=a)/u)) }
export function r335(s: string): string { return s.replace(/\b(?=a)/g, "<$&>") }
export function r336(s: string): string { return show(s.match(/(?:(?:a|b)?|\w+(a|b){1,}?)??/s)) }
export function r337(s: string): string { return show(s.match(/(?:(?:a|b)?|\w+(a|b){1,}?)??/u)) }
export function r338(s: string): string { return s.split(/(?:(?:a|b)?|\w+(a|b){1,}?)??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r339(s: string): string { return show(s.match(/$(?:){2}/m)) }
export function r340(s: string): string { return show(s.match(/$(?:){2}/)) }
export function r341(s: string): string { return s.replace(/$(?:){2}/gu, "<$&>") }
export function r342(s: string): string { return show(s.match(/(.{2}(a?)+?(?:)+?)+?(a|b){0,2}/i)) }
export function r343(s: string): string { return show(s.match(/(.{2}(a?)+?(?:)+?)+?(a|b){0,2}/u)) }
export function r344(s: string): string { return s.replace(/(.{2}(a?)+?(?:)+?)+?(a|b){0,2}/gi, "<$&>") }
export function r345(s: string): string { return show(s.match(/(?:\s[ab]?|(?:a|b){1,}?b??)*/m)) }
export function r346(s: string): string { return show(s.match(/(?:\s[ab]?|(?:a|b){1,}?b??)*/u)) }
export function r347(s: string): string { return show(s.match(/(?:\s[ab]?|(?:a|b){1,}?b??)*/gu)) }
export function r348(s: string): string { return show(s.match(/(?:(?=(a))|\B(?!(a)))+/s)) }
export function r349(s: string): string { return show(s.match(/(?:(?=(a))|\B(?!(a)))+/u)) }
export function r350(s: string): string { return s.split(/(?:(?=(a))|\B(?!(a)))+/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r351(s: string): string { return show(s.match(/((a)|b)?b/u)) }
export function r352(s: string): string { return show(s.match(/((a)|b)?b/i)) }
export function r353(s: string): string { return s.split(/((a)|b)?b/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r354(s: string): string { return show(s.match(/((a)*?)+?\s/)) }
export function r355(s: string): string { return show(s.match(/((a)*?)+?\s/u)) }
export function r356(s: string): string { return s.split(/((a)*?)+?\s/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r357(s: string): string { return show(s.match(/(?!a)/s)) }
export function r358(s: string): string { return show(s.match(/(?!a)/m)) }
export function r359(s: string): string { return show(s.match(/(?!a)/g)) }
export function r360(s: string): string { return show(s.match(/((a)|b)*(?:a|b)??(a|ab)+/i)) }
export function r361(s: string): string { return show(s.match(/((a)|b)*(?:a|b)??(a|ab)+/m)) }
export function r362(s: string): string { return show(s.match(/((a)|b)*(?:a|b)??(a|ab)+/gu)) }
export function r363(s: string): string { return show(s.match(/\w??(?!(a))/u)) }
export function r364(s: string): string { return show(s.match(/\w??(?!(a))/)) }
export function r365(s: string): string { return s.split(/\w??(?!(a))/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r366(s: string): string { return show(s.match(/\s??/m)) }
export function r367(s: string): string { return show(s.match(/\s??/)) }
export function r368(s: string): string { return s.replace(/\s??/gi, "<$&>") }
export function r369(s: string): string { return show(s.match(/(?:\B^(a)*|((a)|b)??.)*/u)) }
export function r370(s: string): string { return show(s.match(/(?:\B^(a)*|((a)|b)??.)*/s)) }
export function r371(s: string): string { return s.replace(/(?:\B^(a)*|((a)|b)??.)*/gi, "<$&>") }
export function r372(s: string): string { return show(s.match(/(?!a)\b(b){1,}?/)) }
export function r373(s: string): string { return show(s.match(/(?!a)\b(b){1,}?/s)) }
export function r374(s: string): string { return show(s.match(/(?!a)\b(b){1,}?/gi)) }
export function r375(s: string): string { return show(s.match(/($){2}(?:a|b){0,2}/i)) }
export function r376(s: string): string { return show(s.match(/($){2}(?:a|b){0,2}/u)) }
export function r377(s: string): string { return show(s.match(/($){2}(?:a|b){0,2}/gu)) }
export function r378(s: string): string { return show(s.match(/(?:(a|b)?[^a]*?|(?:)\w??)+/i)) }
export function r379(s: string): string { return show(s.match(/(?:(a|b)?[^a]*?|(?:)\w??)+/u)) }
export function r380(s: string): string { return s.replace(/(?:(a|b)?[^a]*?|(?:)\w??)+/g, "<$&>") }
export function r381(s: string): string { return show(s.match(/(?:(a|ab)*$|(a|ab){0,2}^)+/u)) }
export function r382(s: string): string { return show(s.match(/(?:(a|ab)*$|(a|ab){0,2}^)+/i)) }
export function r383(s: string): string { return show(s.match(/(?:(a|ab)*$|(a|ab){0,2}^)+/gm)) }
export function r384(s: string): string { return show(s.match(/(?:(a?)??(a)(b)+?|$((a)|b){2})??/i)) }
export function r385(s: string): string { return show(s.match(/(?:(a?)??(a)(b)+?|$((a)|b){2})??/)) }
export function r386(s: string): string { return s.split(/(?:(a?)??(a)(b)+?|$((a)|b){2})??/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r387(s: string): string { return show(s.match(/(\B(?=a)(?=a)){1,}?\B/i)) }
export function r388(s: string): string { return show(s.match(/(\B(?=a)(?=a)){1,}?\B/m)) }
export function r389(s: string): string { return s.replace(/(\B(?=a)(?=a)){1,}?\B/gm, "<$&>") }
export function r390(s: string): string { return show(s.match(/(b)(a*)*/)) }
export function r391(s: string): string { return show(s.match(/(b)(a*)*/i)) }
export function r392(s: string): string { return show(s.match(/(b)(a*)*/gm)) }
export function r393(s: string): string { return show(s.match(/((a)|b)*?/)) }
export function r394(s: string): string { return show(s.match(/((a)|b)*?/s)) }
export function r395(s: string): string { return s.split(/((a)|b)*?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r396(s: string): string { return show(s.match(/\1??(?=(a))|[^a].{2}/m)) }
export function r397(s: string): string { return show(s.match(/\1??(?=(a))|[^a].{2}/s)) }
export function r398(s: string): string { return s.split(/\1??(?=(a))|[^a].{2}/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r399(s: string): string { return show(s.match(/[^a]??/)) }
export function r400(s: string): string { return show(s.match(/[^a]??/m)) }
export function r401(s: string): string { return show(s.match(/[^a]??/gu)) }
export function r402(s: string): string { return show(s.match(/((?=a)\b){1,}?a*?/m)) }
export function r403(s: string): string { return show(s.match(/((?=a)\b){1,}?a*?/)) }
export function r404(s: string): string { return show(s.match(/((?=a)\b){1,}?a*?/gi)) }
export function r405(s: string): string { return show(s.match(/(\w*a?)+\B/)) }
export function r406(s: string): string { return show(s.match(/(\w*a?)+\B/s)) }
export function r407(s: string): string { return s.split(/(\w*a?)+\B/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r408(s: string): string { return show(s.match(/((a?)\w??\s*)?(a|b)?/m)) }
export function r409(s: string): string { return show(s.match(/((a?)\w??\s*)?(a|b)?/u)) }
export function r410(s: string): string { return show(s.match(/((a?)\w??\s*)?(a|b)?/gi)) }
export function r411(s: string): string { return show(s.match(/((?:a|b)+?$)??(a|b)?/u)) }
export function r412(s: string): string { return show(s.match(/((?:a|b)+?$)??(a|b)?/s)) }
export function r413(s: string): string { return s.replace(/((?:a|b)+?$)??(a|b)?/gu, "<$&>") }
export function r414(s: string): string { return show(s.match(/\1{2}\1{2}((a)|b)*/s)) }
export function r415(s: string): string { return show(s.match(/\1{2}\1{2}((a)|b)*/i)) }
export function r416(s: string): string { return s.split(/\1{2}\1{2}((a)|b)*/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r417(s: string): string { return show(s.match(/$(a?)+?/s)) }
export function r418(s: string): string { return show(s.match(/$(a?)+?/m)) }
export function r419(s: string): string { return s.split(/$(a?)+?/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r420(s: string): string { return show(s.match(/(?:a{1,}?(?:)*(?:)|(a?)(?!a))*/i)) }
export function r421(s: string): string { return show(s.match(/(?:a{1,}?(?:)*(?:)|(a?)(?!a))*/m)) }
export function r422(s: string): string { return show(s.match(/(?:a{1,}?(?:)*(?:)|(a?)(?!a))*/gm)) }
export function r423(s: string): string { return show(s.match(/(?:\s+|\B((a)|b){0,2}){0,2}/m)) }
export function r424(s: string): string { return show(s.match(/(?:\s+|\B((a)|b){0,2}){0,2}/s)) }
export function r425(s: string): string { return s.replace(/(?:\s+|\B((a)|b){0,2}){0,2}/g, "<$&>") }
export function r426(s: string): string { return show(s.match(/(?:(a|b)+?(?:a*){2}|a{2}\1{0,2})+/i)) }
export function r427(s: string): string { return show(s.match(/(?:(a|b)+?(?:a*){2}|a{2}\1{0,2})+/u)) }
export function r428(s: string): string { return s.replace(/(?:(a|b)+?(?:a*){2}|a{2}\1{0,2})+/gm, "<$&>") }
export function r429(s: string): string { return show(s.match(/(a*)*(?:a|b)+|(b){0,2}\w/s)) }
export function r430(s: string): string { return show(s.match(/(a*)*(?:a|b)+|(b){0,2}\w/u)) }
export function r431(s: string): string { return s.replace(/(a*)*(?:a|b)+|(b){0,2}\w/gu, "<$&>") }
export function r432(s: string): string { return show(s.match(/(a|b)((a)|b){2}b+/m)) }
export function r433(s: string): string { return show(s.match(/(a|b)((a)|b){2}b+/i)) }
export function r434(s: string): string { return show(s.match(/(a|b)((a)|b){2}b+/gm)) }
export function r435(s: string): string { return show(s.match(/((a?){0,2}((a)|b){0,2})+(a|b)*?/m)) }
export function r436(s: string): string { return show(s.match(/((a?){0,2}((a)|b){0,2})+(a|b)*?/s)) }
export function r437(s: string): string { return s.replace(/((a?){0,2}((a)|b){0,2})+(a|b)*?/gi, "<$&>") }
export function r438(s: string): string { return show(s.match(/\s+?\b\w*?/s)) }
export function r439(s: string): string { return show(s.match(/\s+?\b\w*?/m)) }
export function r440(s: string): string { return s.replace(/\s+?\b\w*?/gu, "<$&>") }
export function r444(s: string): string { return show(s.match(/(?:(a?)+(?:)?|\B\s*)+?/i)) }
export function r445(s: string): string { return show(s.match(/(?:(a?)+(?:)?|\B\s*)+?/)) }
export function r446(s: string): string { return show(s.match(/(?:(a?)+(?:)?|\B\s*)+?/gm)) }
export function r447(s: string): string { return show(s.match(/$(b){0,2}(a)+?/)) }
export function r448(s: string): string { return show(s.match(/$(b){0,2}(a)+?/u)) }
export function r449(s: string): string { return show(s.match(/$(b){0,2}(a)+?/gu)) }
export function r450(s: string): string { return show(s.match(/(?:a?)*?$/m)) }
export function r451(s: string): string { return show(s.match(/(?:a?)*?$/i)) }
export function r452(s: string): string { return s.split(/(?:a?)*?$/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r453(s: string): string { return show(s.match(/(a*)*/m)) }
export function r454(s: string): string { return show(s.match(/(a*)*/)) }
export function r455(s: string): string { return show(s.match(/(a*)*/gm)) }
export function r456(s: string): string { return show(s.match(/(z)((a+)?(b+)?(c))*/m)) }
export function r457(s: string): string { return show(s.match(/(z)((a+)?(b+)?(c))*/s)) }
export function r458(s: string): string { return show(s.match(/(z)((a+)?(b+)?(c))*/g)) }
export function r459(s: string): string { return show(s.match(/(?:(a)|b)*/m)) }
export function r460(s: string): string { return show(s.match(/(?:(a)|b)*/)) }
export function r461(s: string): string { return show(s.match(/(?:(a)|b)*/g)) }
export function r462(s: string): string { return show(s.match(/(?:(a)|(b))+/i)) }
export function r463(s: string): string { return show(s.match(/(?:(a)|(b))+/)) }
export function r464(s: string): string { return s.split(/(?:(a)|(b))+/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r465(s: string): string { return show(s.match(/(a?)*?b/u)) }
export function r466(s: string): string { return show(s.match(/(a?)*?b/)) }
export function r467(s: string): string { return s.replace(/(a?)*?b/gi, "<$&>") }
export function r468(s: string): string { return show(s.match(/(?:a|(b))*\1/s)) }
export function r469(s: string): string { return show(s.match(/(?:a|(b))*\1/i)) }
export function r470(s: string): string { return s.split(/(?:a|(b))*\1/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r471(s: string): string { return show(s.match(/(?=(a+))a*b\1/u)) }
export function r472(s: string): string { return show(s.match(/(?=(a+))a*b\1/)) }
export function r473(s: string): string { return s.split(/(?=(a+))a*b\1/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r474(s: string): string { return show(s.match(/(.*?)a(?!(a+)b\2c)\2(.*)/u)) }
export function r475(s: string): string { return show(s.match(/(.*?)a(?!(a+)b\2c)\2(.*)/)) }
export function r476(s: string): string { return s.split(/(.*?)a(?!(a+)b\2c)\2(.*)/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r477(s: string): string { return show(s.match(/\u212a/i)) }
export function r478(s: string): string { return show(s.match(/\u212a/m)) }
export function r479(s: string): string { return show(s.match(/\u212a/gi)) }
export function r480(s: string): string { return show(s.match(/\u017f/s)) }
export function r481(s: string): string { return show(s.match(/\u017f/m)) }
export function r482(s: string): string { return s.replace(/\u017f/gu, "<$&>") }
export function r483(s: string): string { return show(s.match(/[\u0130-\u0131]/u)) }
export function r484(s: string): string { return show(s.match(/[\u0130-\u0131]/i)) }
export function r485(s: string): string { return s.split(/[\u0130-\u0131]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r486(s: string): string { return show(s.match(/[^]/i)) }
export function r487(s: string): string { return show(s.match(/[^]/s)) }
export function r488(s: string): string { return s.split(/[^]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r489(s: string): string { return show(s.match(/[]/s)) }
export function r490(s: string): string { return show(s.match(/[]/)) }
export function r491(s: string): string { return s.split(/[]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r492(s: string): string { return show(s.match(/\0/u)) }
export function r493(s: string): string { return show(s.match(/\0/s)) }
export function r494(s: string): string { return s.split(/\0/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r495(s: string): string { return show(s.match(/[\b]/u)) }
export function r496(s: string): string { return show(s.match(/[\b]/s)) }
export function r497(s: string): string { return s.split(/[\b]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r498(s: string): string { return show(s.match(/\cJ/u)) }
export function r499(s: string): string { return show(s.match(/\cJ/)) }
export function r500(s: string): string { return show(s.match(/\cJ/gu)) }
export function r501(s: string): string { return show(s.match(/[\d-x]/i)) }
export function r502(s: string): string { return show(s.match(/[\d-x]/)) }
export function r503(s: string): string { return s.split(/[\d-x]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r504(s: string): string { return show(s.match(/[a-]/u)) }
export function r505(s: string): string { return show(s.match(/[a-]/)) }
export function r506(s: string): string { return s.split(/[a-]/).reduce<string>((t, x) => `${t}|${x === undefined ? "u" : x}`, "") }
export function r507(s: string): string { return show(s.match(/x{0}/m)) }
export function r508(s: string): string { return show(s.match(/x{0}/)) }
export function r509(s: string): string { return s.replace(/x{0}/gu, "<$&>") }
export function r510(s: string): string { return show(s.match(/(?:x{0})*/m)) }
export function r511(s: string): string { return show(s.match(/(?:x{0})*/)) }
export function r512(s: string): string { return show(s.match(/(?:x{0})*/gi)) }
export function r513(s: string): string { return show(s.match(/(?:){3}/m)) }
export function r514(s: string): string { return show(s.match(/(?:){3}/u)) }
export function r515(s: string): string { return s.replace(/(?:){3}/gu, "<$&>") }
export function r516(s: string): string { return show(s.match(/(a){0}b\1/u)) }
export function r517(s: string): string { return show(s.match(/(a){0}b\1/)) }
export function r518(s: string): string { return show(s.match(/(a){0}b\1/gu)) }
