// Player names: made safe for every screen, and made decent for the public board.
const MAX = 16,
  NOBODY = "Player",
  shapes = new Intl.Segmenter();
export function cleanName(raw) {
  if (typeof raw !== "string") return NOBODY;
  const name = raw
    .slice(0, 200)
    .normalize("NFC")
    // Every kind of blank is a space; what cannot be seen (control, zero-width
    // and right-to-left marks, half an emoji) goes, and so do < and >.
    .replace(/[\t-\r\p{Z}\u2800]+/gu, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{DI}<>]/gu, "")
    // Accents without a letter, or piled up into the row above.
    .replace(/(^ *|\p{M}{3})\p{M}+/gu, "$1")
    .replace(/ +/g, " ")
    .trim();
  if (name.length <= MAX) return name || NOBODY;
  let out = "";
  for (const { segment } of shapes.segment(name)) {
    if (out.length + segment.length > MAX) break;
    out += segment;
  }
  return out.trim() || NOBODY;
}

// The words the board does not show, in base64 so that nobody has to read them.
// Decoded it is three lines of patterns: words that are rude anywhere in a name,
// as a word of their own, and only as the whole name (they are also surnames).
const LIST = `
Zih1fHYpY2t8cGh1Y2t8KD88IXMpbmlnZ2VyfGZhZ2dvdHxhc3Nob2xlfGFyc2Vob2xlfGNvY2tz
dWNrfGRpY2toZWFkfGRpY2tmYWNlfGJ1bGxzaGl0fHNoaXRoZWFkfHNoaXRmYWNlfGN1bXNsdXR8
Y3Vtc2hvdHxjdW1kdW1wfGJsb3dqb2J8aGFuZGpvYnxzb25vZmFiaXRjaHxzdWNrbXkoZGlja3xj
b2NrfGJhbGxzKXxraWxsKHlvdXx1KXJzZWxmfHNpZWdoZWlsfG1hZChoKT8oYXxlKT9yKGEpP2Mo
aCk/KG98dSkoZHx0KXxtKGF8byl0KGgpPyhhfGUpcmNob2R8KGJ8cCkoaHxlfGF8aSl7MCw1fW5j
KGgpPyhvfHUpZHxiaGVuY2hvfGNoKHV8b28pdGl5KGF8ZXxvKXxiaG8obik/cyhhfGV8aSk/ZChp
fGF8ZXxrKXxnYW5kKG1hcmF8bWFzdGl8ZmF0fHBoYXR8Y2hvZCl8aGFyYW0oenxqKWFkKGF8aXxl
KXxoYXJhbWtob3J8cmFuZGkoa2hhbmF8YmF6fGNob2R8cm9uYSl8bWFrKGl8ZSljaCh1fG9vKXR8
YihofGV8YXxpKXsxLDV9bmsoZXxhKWwob3xhdXxhd3xhdnxvdSlkKGV8YXx1KXx0ZXJpbWFraXxs
dW5kKGNodXN8a2hvcnxmYWtpcnxsZWxvfGxlbGUpfGJha2Nob2R8dGhldihpfGF8dXxlKT9kaXlh
fGxhbmpha29kYWthfGJva2FjaG9kYXxzdWxlbWFnYXxib2xpbWFnYXxhaXpoYXZsfGJoaWthcmNo
b3R8bWllcmRhfHBlbmRlaihvfGEpfGdpbGlwb2xsfG1hbHBhcmlkKG98YSl8aGlqKG98YSkoZGUp
P3B1dGF8aGlqdWVwKHUpP3RhfGp1ZXB1dGF8cHV0YW1hZHJlfGNvbmNoKGV8YSkoZGUpPyh0fHMp
dW1hKGQpP3IoZXxhKXxjaGluZ2F0dXxjaGluZ2FkYXxtYW1hKGh1fGd1KWV2fChjaHVwYXxjb21l
fG1hbWEpdmVyZ2F8Y2h1cGFwb2xsfHNvcGxhcG9sbHxjaHVwYW1lKGxhfGVsKXxmb2xsYXB1dGF8
Y3VsaWEob3xkbyl8Y2FyYWxofGZpbGgob3xhKWQoYXxlKXB1dGF8YXJyb21iYWQob3xhKXxmaWxz
ZGVwdXR8Y29ubmFyZHxjb25uYXNzZXxuaXF1ZXRhbWVyZXxib3Vnbm91bGV8YXJzY2hsb2NofGh1
cmVuc29obnxodXJlbnRvY2h0ZXJ8d2ljaHNlcnxtaXNzZ2VidXJ0fHZhZmZhbmN1bHxzaGFybShv
KT91dGF8c2hhcm1vb3RhfGtvcyhvfG9tfHVtKW1ha3xvcm9zcHV8c2lrdGlyfHBlemV2ZW5rfHBp
ZG9yYXN8Ymx5YXR8cHV0YW5naW5hfHRhbmdpbmFtb3zgpK7gpL7gpKbgpLDgpJrgpYvgpKZ84KSu
4KS+4KSm4KSw4KSa4KWB4KSmfOCkreClh+CkqOCkmuCli+CkpnzgpK3gpYfgpILgpJrgpYvgpKZ8
4KSs4KS54KSo4KSa4KWL4KSmfOCkrOCkueClh+CkqOCkmuCli+CkpnzgpKzgpYfgpLngpYfgpKjg
pJrgpYvgpKZ84KSa4KWC4KSk4KS/4KSvKOCkvnzgpYcpP3zgpJrgpYHgpKTgpL/gpK8o4KS+fOCl
hyk/fOCkmuClguCkpOClgOCkryjgpL584KWHKT984KSt4KWL4KS44KShKOClgHzgpL584KWHKT98
4KSt4KWL4KSC4KS44KShfOCkueCksOCkvuCkruCknOCkvuCkpijgpL584KWAfOClhyk/fOCkueCk
sOCkvuCkruCkluCli+CksHzgpJfgpL7gpILgpKHgpK7gpL7gpLB84KSy4KWM4KSh4KS+fOCksuCl
jOCkoeClh3zgpLLgpLXgpKHgpL584KSy4KS14KSh4KWHfOCkreCkv+CkleCkvuCksOCkmuCli+Ck
n3zgpJrgpYvgpKbgpYJ84KSW4KS+4KSo4KSV4KS/fOCmruCmvuCmpuCmvuCmsOCmmuCni+Cmpnzg
pqzgp4vgppXgpr7gpprgp4vgpqZ84Kaa4KeB4Kam4Ka/4KawfOCmluCmvuCmqOCmleCmv3zgprng
pr7gprDgpr7gpq7gppzgpr7gpqZ84Kit4KmI4Kij4Kia4KmL4KimfOCoruCovuCopuCosOComuCp
i+Copnzgqq3gq4vgqrjgqqF84Kqa4KuC4Kqk4Kq/4KqvfOCqmuCrgeCqpOCqv+Cqr3zgqq7gqr7g
qqbgqrDgqprgq4vgqqZ84K6k4K+H4K614K6/4K6f4K6/4K6v4K6+fOCupOCvh+CuteCun+Cuv+Cu
r+Cuvnzgrqrgr4HgrqPgr43grp/gr4h84LCy4LCC4LCc4LCV4LGK4LChfNmF2KfYr9ix2obZiNiv
fNio24HZhtqG2YjYr3zYqNq+2YbahtmI2K982obZiNiq24zYp3zYqNq+2YjYs9qRfNit2LHYp9mF
2LLYp9ivfNi02LHZhdmI2Ld82YPYs9mF2YN82YPYs9in2YXZg3zZhdmG2YrZiNmDfNC/0LjQt9C0
fNCx0LvRj9C0fNCx0LvRj9GCfNC/0LjQtNC+0YB80L/QuNC00LDRgHzQvNGD0LTQsNC6fNGF0YPQ
tdGB0L7RgXzRhdGD0LnQu9C+fOaTjeS9oHzojYnkvaDlpoh85YK76YC8fOWmiOmAvHzslKjrsJx8
6rCc7IOI64G8fOatu+OBrXzjgY/jgZ/jgbDjgowKYyh1fHYpbnQoc3x5fGZhY2UpP3xzbHV0KHN8
dHkpP3x3aG9yZShzKT98Yml0Y2goZXN8eXxhc3MpP3xiaWF0Y2h8cmV0YXJkKHN8ZWQpP3x0d2F0
KHMpP3x3YW5rZXIocyk/fHB1c3MoeXxpZXMpfHBlbmlzfHZhZ2luYXxkaWxkbyhzKT98ZmFnKHMp
P3xmYWdvdChzKT98dHJhbm4oeXxpZXMpfHNoZW1hbGUocyk/fChteSk/bmlnZ2EoaHxzfHp8cik/
fG5pZ2xldChzKT98c3BpYyhzKT98Y2hpbmsocyk/fGthZmZpcihzKT98d2V0YmFjayhzKT98YmVh
bmVyKHMpP3xyYWdoZWFkKHMpP3x0b3dlbGhlYWQocyk/fHJhcGUoZCk/fHJhcGlzdChzKT98cGVk
byhzKT98cGVkb3BoaWwoZXxlc3xpYSl8cGFlZG8ocyk/fHBhZWRvcGhpbGUocyk/fG5hemkocyk/
fGhpdGxlcnxiYXN0YXJkKHMpP3xzaGl0KHN8dHkpP3xreXN8a2trfHBvcm5vfHBvcm5odWJ8Y2h1
dChhZHxtYXJpfG1hcmlrZSk/fGNob290KGFkKT98Y2h1dHRhZHxjaHV0eShhfGUpfGdhbmR8Z2Fu
ZHV8Z2FuZG9vfHJhbmRpfHJhbmR3KGF8ZSl8cmFhbmR8aGFyYW1pKHlvfHllKT98a3V0dChhfGV8
aXlhKXxrdXRpeWF8YmhhZCh3fHYpKGF8ZXxpKXxiaGFka2hhdXxiaG9zcml8Ym9zZChpfGF8a3xp
a2V8a2UpfGNob2R1fGNob2RuYXxjaHVkYWl8Y2h1ZGFra2FkfGNodWR3YXxsKGF8bykod3x2KWQo
YXxlfHV8aSl8bG9kdXxsYXVkdXxqaGF0dXxqaGFhdHxoaWpkKGF8ZXxvKXxjaGhpbmFsfGNoaW5h
YWx8YihoKT9zZGsoZSk/fHRtayhjfGIpfHBodWRpfHBodWRkaXxmdWRkaXxwdW5kYShpKT98a2hh
bmtpfHB1dChhfG8pKHMpP3xwdXRpdChhfG8pKHMpP3xwdXRvbihhKT98Y2Ficm9uKGF8ZXN8YXpv
KT98Y3VsZXIob3xhKShzKT98bWFyaWNvbihlc3xhem8pP3xqb3RvKHMpP3xjb8OxbyhzKT98c3Vk
YWNhKHMpP3xuZWdyYXRhKHMpP3xnb25vcnJlYXxwZWxvdHVkKG98YSl8c3Vibm9ybWFsfHJldHJh
c2FkKG98YSl8Y2FyYXBvbGxhfHRvbnRvcG9sbGF8dmlhZG8ocyk/fGJ1Y2V0YXxzYWxvcGUocyk/
fHB1dGUocyk/fHB1dGFpbnxlbmN1bChlfGVyfGVzKXxzY2hsYW1wZShuKT98aHVyZShuKT98Zm90
emUobik/fHBpemRhfHBpZG9yfHBpZGFyfGN5a2F8a3Vyd2F8Y2h1anxzdHJvbnoob3xhKXxwdXR0
YW4oYXxlKXxmcm9jaW98a29udG9sfG1lbWVrfG5nZW50b3R8YmFuZ3NhdHzgpLDgpILgpKHgpYB8
4KSw4KSj4KWN4KSh4KWAfOCksOCkguCkoeCkteCkvnzgpLDgpL7gpILgpKF84KSw4KS+4KSj4KWN
4KShfOCkl+CkvuCkguCkoeClgnzgpJfgpL7gpILgpKHgpYF84KSX4KS+4KSj4KWN4KSh4KWCfOCk
l+CkvuCkguCkoXzgpJfgpL7gpKPgpY3gpKF84KSy4KSC4KShfOCksuCko+CljeCkoXzgpJrgpYLg
pKR84KS54KSw4KS+4KSu4KWAfOCkleClgeCkpOCkv+Ckr+CkvnzgpJXgpYHgpKTgpY3gpKTgpL58
4KSV4KWB4KSk4KWN4KSk4KWHfOCkreCkoeCkteCkvnzgpK3gpKHgpLXgpYd84KS54KS/4KSc4KSh
4KS+fOCkueCkv+CknOCkoeClh3zgpJvgpL/gpKjgpL7gpLJ84KSd4KS+4KSf4KWCfOCksOCkguCk
oeClgOCkrOCkvuCknHzgpq7gpr7gppfgpr984Ka54Ka+4Kaw4Ka+4Kau4Ka/fOCwsuCwguCwnHzg
sLLgsILgsJzgsL582LHZhtqI24x82q/Yp9mG2ojZiHzYrdix2KfZhduMfNqp2KrbjNinfNmC2K3Y
qNipfNmC2K3YqNmHfNGF0YPQuXzRgdGD0LrQsHzRgdGD0YfQutCwfOuzkeyLoApsdW5kfGxhdWRh
fGxvZGF8Z29vayhzKT98Y29vbihzKT98ZHlrZShzKT98cGFraShzKT98Y2h1dGlhfG5lZ2VyKHMp
P3xiaGFuZ2l8Y2hhbWFyfGNodWhyYXxrYXR1YXxsYW5qYQ==
`;
// Letters may repeat. When `strict`, a doubled consonant counts only where the
// word has one: Putta is a name.
const pattern = (words, strict) =>
  words.replace(/([a-z])\1*/g, (run, c) =>
    strict && !run[1] && !/[aeiou]/.test(c)
      ? `${c}(?:${c}{2,})?`
      : `${c}{${run.length},}`,
  );
const fold = (s) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/n\u0303/g, "ñ")
    .replace(/[\u0300-\u036f\u093c]/g, "")
    .replace(/\u0901/g, "\u0902");
const [any, word, only] = fold(Buffer.from(LIST, "base64").toString()).split(
    "\n",
  ),
  ANY = new RegExp(pattern(any)),
  ALL_OF_ANY = new RegExp(`^(?:${pattern(any)})$`),
  WORD = new RegExp(`^x*(?:${pattern(any)}|${pattern(word, true)})x*$`),
  ONLY = new RegExp(`^x*(?:${pattern(only, true)})x*$`);

// Letters of other alphabets, digits and signs that pass for Latin letters.
const TWIN = new Map(
  [..."авекмнорстухіјѕһԁɡıɑαβεηικνορτυχωøđłħñ023456789@$!€"].map((c, i) => [
    c,
    "abekmhopctyxijshdgiaabenikvoptuxwodlhnozeasgtbgasie"[i],
  ]),
);
const SIGNS = "[0-9@$!€]+",
  EDGES = new RegExp(`(?<!\\p{L})${SIGNS}|${SIGNS}(?!\\p{L})`, "gu");
// The ways to read a name: "MrSmith" as two words, "n1ck" and "n0el" as letters,
// "nick99" without its number.
function* readings(name) {
  for (const s of [name, name.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")]) {
    const text = fold(s);
    yield text;
    for (const t of [text, text.replace(EDGES, " ")])
      for (const one of "il")
        yield t.replace(/[^a-z\s]/gu, (c) =>
          c === "1" ? one : (TWIN.get(c) ?? c),
        );
  }
}
function rude(text) {
  // Words, with what stands between them at the odd places.
  const bits = text.trim().split(/([^\p{L}\p{M}]+)/u);
  if (ONLY.test(bits.filter((_, i) => i % 2 === 0).join(""))) return true;
  for (let i = 0; i < bits.length; i += 2) {
    if (ANY.test(bits[i])) return true;
    // Joined to the next ones it may still spell a word: "f.o.o", "f o o".
    let joined = "",
      apart = false,
      letters = true;
    for (let j = i; j < bits.length; j += 2) {
      joined += bits[j];
      letters &&= bits[j].length === 1;
      apart ||= j > i && /\s/.test(bits[j - 1]);
      if ((apart && !letters ? ALL_OF_ANY : WORD).test(joined)) return true;
    }
  }
  return false;
}
// What the public board shows: the name, or "Player" when it is an insult.
export function publicName(raw) {
  const name = cleanName(raw);
  return [...new Set(readings(name))].some(rude) ? NOBODY : name;
}
