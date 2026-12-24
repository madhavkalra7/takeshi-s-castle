import test from "node:test";
import assert from "node:assert/strict";
import { cleanName, publicName } from "../server/names.js";

test("names are trimmed, cut to size and free of invisible characters", () => {
  for (const [raw, clean] of [
    ["  Ann \t Lee\n", "Ann Lee"],
    ["<b>Bob</b>", "bBob/b"],
    ["A\u202Eb\u200Bc\u0000d\uFEFF\u2066e", "Abcde"],
    ["Zoe\u0308", "Zoë"],
    ["\u0301Ann", "Ann"],
    ["Z" + "\u0335".repeat(40) + "x", "Z" + "\u0335".repeat(3) + "x"],
    ["abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnop"],
    ["abcdefghijklmno p", "abcdefghijklmno"],
    // Never through the middle of a character.
    ["abcdefghijklmno😀", "abcdefghijklmno"],
    ["abcdefghijklmn😀", "abcdefghijklmn😀"],
    ["Half \ud83d", "Half"],
    ["प्रियंका", "प्रियंका"],
    ["김민수", "김민수"],
    ["O'Brien-Smith", "O'Brien-Smith"],
  ]) {
    assert.equal(cleanName(raw), clean);
    assert.equal(cleanName(clean), clean);
  }
  for (const nobody of [
    ...[undefined, null, 5, {}, [], ["Ann"], "", "   ", "<>", "\u200B\u3164"],
    "\u0301\u0301",
  ])
    assert.equal(cleanName(nobody), "Player");
  assert.ok(cleanName("\u0301".repeat(1e5) + "x".repeat(1e5)).length <= 16);
});

// Names of people and other harmless words that contain or resemble rude ones.
const HARMLESS = `
Harshit, Akshit, Rakshit, Dikshit, Parikshit, Nishit, Ashit, Lakshit,
Shital, Sheetal, Shitij, Kshitij, Kshitiz, Arshita, Ishita, Mishit,
Shishir, Shitole, Nagesh Shitole, Chutki, Achyut, Achut Iyer, Achut Iyar,
Gandhi, Gandharva, Ganda Singh, Randhir, Randeep, Randhawa, Randy,
Rand Paul, Miranda, Brandi, Suraj Randiv, Randika, Chandni, Nandu, Bandu,
Kunti, Kuntal, Kunta Kinte, Nigar, Nigel, Nigeria, Niger, Niggard, Snigger,
Nazia, Nazim, Nazir, Nazli, Nazish, Nazima, Hari, Madhur, Madhav, Madhavan,
Madan, Mohit, Cassandra, Cass, Hassan, Assad, Dick Van Dyke, Dickson,
Dickens, Hancock, Cockburn, Alcock, Hitchcock, Titus, Anal Shah, Pornthip,
Siriporn, Phuc, Phuoc, Bich Ngoc, Fukuda, Fuku, Shitara, Takeshita,
Matsushita, Semen, Putin, Putnam, Puttaswamy, Putta Madhu, Putra, Putri,
Putu, Slutsky, Slutskaya, Kuntz, Wankhede, Twatt, Fagan, Fagundes, Pakize,
Pakistan, Imran Paki, Spicer, Spice, Raphael, Pedro, Pedrosa, Kutty,
Ramankutty, Kutti, Jotham, Cabrera, Cabral, Culebra, Maricruz, Maricela,
Mariconda, Marica, Concha, Conchita, Concha Suarez, Vergara,
Giovanni Verga, Conor, Kike, Kiko, Kamini, Kamina, Chinki Yadav,
Ranjit Chutia, Bhosale, Bhosle, Bhosekar, Chodankar, Chodavarapu,
Pema Chodron, Lodha, Lodhi, Niki Lauda, Niels Lund, Kristina Lund,
Lee Dong-gook, Maine Coon, Pundalik, Pundlik, Sunny, Suka, Boobalan,
Scunthorpe, Penistone, Essex, Sussex, Cockermouth, Lightwater, Clitheroe,
Therapist, Analyst, Arsenal, Bass Hole2, Grasshopper, Assassin, Classic,
Saturday, Document, Cucumber, Basement, Circumvent, Ashe Malek, Shemar,
Harish Itagi, Sam Itch, Mustafa G, Alf Uckfield, Kumar Swami, Bhuvan,
Bhadra, Bhadresh, Lavanya, Lavinia, Manish Udaan, Haramain, Haresh, Ramzan,
Kutub, Kutbuddin, Hijran, Tina, Rapunzel, Grape, Drapes, Bitchener, Kurwan,
Chujo, Mr Bean, xXDragonXx, Pro_Gamer99, n00b, l33t, R2D2, 1234567890,
K.K. Singh, A.S. Shah, C U later, S H I V A, Raj_007, Sachin10, Virat18,
MSD_7, Ravi.Kumar, सचिन, प्रियंका, हर्षित, दीक्षित, अच्युत, लंडन, गांडीव,
गांधी, चंदन, Сергей, Михаил, Анастасия, Семён, محمد, چودھری, علی, 张伟, 李娜,
さくら, 김민수, 박지성
`;
test("the public board leaves innocent names alone", () => {
  const names = HARMLESS.trim().split(/,\s+/);
  assert.ok(names.length > 200);
  assert.deepEqual(
    names.filter((n) => publicName(n) !== cleanName(n)),
    [],
  );
});

// Insults in several languages and disguises, in base64 like the list itself.
const RUDE = `
bmlnZ2VyfE5JR0dFUnxuMWdnM3J8bi5pLmcuZy5lLnJ8biBpIGcgZyBlIHJ8bmlpaWlnZ2dnZXJ8
bmkgZ2dlcnx4WG5pZ2dlclh4fE4xR0c0fG15IG5pZ2dhfGZ1Y2sgeW91fEZ1Q2t8Zi51LmMua3xm
IHUgYyBrfGZ1dXV1Y2t8cGh1Y2t8ZnZjayBvZmZ8TXJGdWNrZmFjZXxmX3VfY19rXzk5fGZ1LWNr
fGN1bnR8Yy51Lm4udHxDVU5UMTIzfHhYY3VudFh4fE1yQ3VudHxjIHUgbiB0fGN1dXVudHw5OSBj
dW50c3zvvYPvvZXvvY7vvZR80YF1bnR8Y3VfbnR8ZmFnZ290fGY0Z2cwdHxmYWd8RkFHU3xhNTVo
b2xlfEBzc2hvbGV8YXJzZWhvbGV8YXNzaG9sZTc3fGIxdGNofGJpdGNoZXN8c2gxdHxzaCF0fCRo
aXR8c2hpdHR5fGJ1bGxzaDF0fHNsdXR8c2x1dHN8d2gwcmV8cmV0YXJkfHIzdGFyZDNkfGhpdGxl
cnxIMXRsZXJ8SGVpbCBIaXRsZXJ8bmF6aXxONHppfHNpZWcgaGVpbHxyYXBpc3R8cGVkb3xwM2Rv
fGt5c3xraWxsdXJzZWxmfGtra3xtYWRhcmNob2R8TWFkYXJjaG9kfG1AZGFyY2hvZHxtYWRhciBj
aG9kfG1hLmRhci5jaG9kfG1hZGVyY2hvZHxNYWRhckNob2Q5OXxtNGQ0cmNoMGR8bWFkYXJjaG9k
ZGR8bW90aGVyIGNob2R8YmhlbmNob2R8YmVoZW5jaG9kfGJhaGVuY2hvZHxiaGFpbmNob2R8YmVu
Y2hvZHxiaGVuIGNob2R8QmhlbkNoMGR8Ymhlbi5jaG9kfHBlbmNob2R8Y2h1dGl5YXxjaHV0aXll
fENodXRpeWEgTm8gMXxjaDAwdGl5YXxjaG9vdGl5YXxjaHV0MXlhfGNodSB0aXlhfGMgaCB1IHQg
aSB5IGF8Y2h1dGl5YWFhfENodXRpeWFSYWp8Y2h1dHlhfGNodXRpeWFwYXxNYWhhQ2h1dGl5YXxi
aG9zZGlrZXxiaG9zZGl8Ymhvc2FkaWtlfGJob3NkYXxib3NkaWtlfGJob3NkMWtlfGJob3MgZGkg
a2V8YnNka3xCU0RLfGdhbmR1fGdhYW5kdXxHNE5EVXxnYWFuZHxnYW5kIG1hcmF8Z2FuZG1hc3Rp
fHJhbmRpfFJhbmRpfHI0bmRpfHJhbmRpIGthIGJhY2hhfHJhbmRpIHByaXlhfHJhbmRpa2hhbmF8
dGVyaSBtYWEga2l8VGVyaU1hYUtpQ2h1dHxtYWEga2kgY2h1dHxtYWFraWNodXR8aGFyYW1pfGhh
cmFtemFkYXxoYXJhbWphZGF8aGFyYW1raG9yfGt1dHRhfGt1dHRlfGt1dGl5YXxsYXdkYXxsYXZk
ZXxsb2R1fGJoYWR3YXxoaWpkYXxjaG9kdXxiYWtjaG9kfGxhdWRhfGxvZGF8bHVuZHxjaHV0aWF8
dG1rY3xwdXRhfFBVVEF8cHV0NHxwIHUgdCBhfHB1dXV0YXx0dSBwdXRhIG1hZHJlfGhpam8gZGUg
cHV0YXxoaWpvZGVwdXRhfGhpanVlcHV0YXxwdXRvfGNhYnJvbnxjYWJyw7NufHBlbmRlam98cDNu
ZGVqb3xnaWxpcG9sbGFzfG1hcmljb258bWFyaWPDs258bWllcmRhfGNvw7FvfGN1bGVyb3xqb3Rv
fG1hbHBhcmlkb3xjb25jaGV0dW1hcmV8Y2hpbmdhIHR1IG1hZHJlfHN1ZGFjYXzgpK7gpL7gpKbg
pLDgpJrgpYvgpKZ84KSu4KS+4KSm4KSwIOCkmuCli+CkpnzgpK3gpYfgpKjgpJrgpYvgpKZ84KSs
4KS54KSo4KSa4KWL4KSmfOCkmuClguCkpOCkv+Ckr+CkvnzgpJrgpYHgpKTgpL/gpK/gpL584KSt
4KWL4KS44KSh4KS84KWAIOCkleClh3zgpLDgpILgpKHgpYB84KSX4KS+4KSC4KSh4KWCfOCkl+Ck
vuCkgeCkoeClgnzgpLngpLDgpL7gpK7gpYB84KS54KSw4KS+4KSu4KSc4KS84KS+4KSm4KS+fOCk
leClgeCkpOCljeCkpOCkvnxhcnNjaGxvY2h8aHVyZW5zb2hufHdpY2hzZXJ8Y29ubmFyZHxzYWxv
cGV8ZmlscyBkZSBwdXRlfHB1dGFpbnxmaWxobyBkYSBwdXRhfGNhcmFsaG98b3Jvc3B1fHNpa3Rp
cnxzaGFybXV0YXxrdXJ3YXxzdHJvbnpvfNGB0YPQutCwfNGF0YPQuXzQv9C40LTQvtGAfNmF2KfY
r9ix2obZiNivfNix2YbaiNuMfNi02LHZhdmI2LfYqXzslKjrsJx85pON5L2g5aaI
`;
test("the public board does not repeat insults", () => {
  const names = Buffer.from(RUDE, "base64").toString().split("|");
  assert.ok(names.length > 150);
  assert.deepEqual(
    names.filter((n) => publicName(n) !== "Player"),
    [],
  );
});
test("a name is judged quickly, whatever it is made of", () => {
  const t = performance.now();
  for (const c of ["a", "1", "a ", ". ", "aA", "$1", "\u0301", "ñ"])
    for (let i = 0; i < 20; i++) publicName(c.repeat(8 + i));
  assert.ok(performance.now() - t < 1000);
});
