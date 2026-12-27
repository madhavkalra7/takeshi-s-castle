"""The score of HEADLONG. Every tune in public/game/audio/music_*.mp3 is written
out below and played by the instruments of FluidR3 GM (MIT licence).

    pip install mido numpy scipy
    apt install fluidsynth fluid-soundfont-gm ffmpeg
    python3 tools/music.py [name ...]

A tune: A (8 bars), A again with a second voice, B, a break without the tune, A.
Melodies are scale degrees: ' and , move an octave, # and b a semitone, :n is a
length in eighths (1 when left out), r is a rest. Four bars and a last bar for
the second time round. Chords are per bar, two of them with a slash.
Loops are cut to the sample; src/music.js holds their exact lengths."""
import json, os, random, re, subprocess, sys, tempfile
import mido, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../public/game/audio")
FONT = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
RATE, PAD, TPB = 44100, 0.15, 480
MODES = {"major": [0, 2, 4, 5, 7, 9, 11], "minor": [0, 2, 3, 5, 7, 8, 10],
         "dorian": [0, 2, 3, 5, 7, 9, 10], "mixo": [0, 2, 4, 5, 7, 9, 10]}
ROMAN = {"I": 0, "II": 2, "III": 4, "IV": 5, "V": 7, "VI": 9, "VII": 11}
KICK, RIM, SNARE, CLAP, HAT, OPEN, TOM, SHAKER, CONGA, LOWC, WOOD, TAMB, COW, TRI, RIDE, LOWT, AGOGO, CLAVES, CRASH = (
    36, 37, 38, 39, 42, 46, 45, 70, 63, 64, 76, 54, 56, 81, 51, 41, 67, 75, 49)

# Sixteen steps a bar (twelve in 6/8): X loud, x normal, . quiet, - nothing.
DRUMS = {
 "polka": {KICK: "x-------x-------", RIM: "----x-------x---", WOOD: "--.---.---.---.x", TAMB: "----.-------.---"},
 "train": {KICK: "x-------x-------", SNARE: ".-.-x-.-.-.-x-..", SHAKER: ".-x-.-x-.-x-.-x-"},
 "gallop": {LOWT: "X--xx---X--xx---", SNARE: "----.--.----.--.", SHAKER: "x-..x-..x-..x-.."},
 "calypso": {KICK: "x-----x-x-----x-", RIM: "---x--x----x--x-", CONGA: "--x---..--x---xx", SHAKER: "x.x.x.x.x.x.x.x.", COW: "----.-------.---"},
 "jig": {KICK: "x-----x-----", SNARE: "----.-x-..x-", TAMB: "x-.-.-x-.-.-"},
 "industrial": {KICK: "X--x--x---x-----", SNARE: "----X-------X--.", HAT: "x-x-x-x-x-x-x-x-", COW: "------.-------.-", LOWT: "--------------x."},
 "disco": {KICK: "x---x---x---x---", CLAP: "----x-------x---", OPEN: "--.---.---.---.-", SHAKER: "x...x...x...x..."},
 "surf": {KICK: "x---x-x-x---x---", SNARE: "----x--x----x---", RIDE: "x-x-x-x-x-x-x-x-", TOM: "--------------.."},
 "bounce": {KICK: "x-----x-x-------", RIM: "----x-------x--.", TRI: "--------.-------", SHAKER: "x-x-x-x-x-x-x-x-"},
 "swing": {RIDE: "x---x-x-x---x-x-", KICK: ".-------.-----.-", SNARE: "------.-----.---", HAT: "----x-------x---"},
 "tango": {KICK: "x-----x-x---x---", RIM: "x-----x-x---x---", SHAKER: "--.---.---.---.-"},
 "mist": {SHAKER: "x---.---x---.---", TRI: "--------.-------", LOWT: ".---------------"},
 "march": {LOWT: "X-------x-------", SNARE: "x--.x-x-x-..x-x-", KICK: "x-------x-------"},
 "tiptoe": {WOOD: "x---x---x---x-x-", RIM: "--------.-------", SHAKER: "--.---.---.---.-"},
 "tide": {LOWT: "X-----x---x-----", SHAKER: "x-.-x-.-x-.-x-.-", KICK: "x-------x-------", TRI: "------------.---"},
 "samba": {LOWT: ".-------X---.-x-", SHAKER: "x..xx..xx..xx..x", AGOGO: "x-x---x-x-x---x-", TAMB: "--x-x--x--x-x---", RIM: "x-x-x--x-x-x-x--"},
 "epic": {KICK: "X-----x-X---x---", SNARE: "----X-------X-..", LOWT: "X-----x-X-------", HAT: "x-x-x-x-x-x-x-x-"},
 "easy": {KICK: "x-------x-----x-", RIM: "----x-------x---", SHAKER: "x-x-x-x-x-x-x-x-"},
 "keherwa": {CONGA: "X---x-.-x---x-.-", LOWC: "--.---X---.---x-", LOWT: "X---------x-----", TRI: "------------.---"},
 "dhol": {LOWT: "X--x--X---X-x---", CONGA: "--x--x--xx-x--xx", TAMB: "x-.-x-.-x-.-x-.-", RIM: "----x-------x---"},
 "none": {},
 # The grooves: sixteen steps with ghost notes, some two bars long.
 "funk": {KICK: "X--x------x--x--X-x-------xx--x-", SNARE: "----X--.-.--X--.----X--.-.--X-..", HAT: "x.x.x.x.x.x.x.--x.x.x.x.x.x.x.x-", OPEN: "--------------x-----------------", TAMB: "----x-------x---"},
 "boogie": {KICK: "X---X---X---X---", CLAP: "----X-------X---", SNARE: "----x--.----x-..", OPEN: "--x---x---x---x-", HAT: "x..-x..-x..-x..-", CONGA: "--.x--x---.x-xx-"},
 "slow": {KICK: "X-----x---x-----X--x------x-----", CLAP: "--------X---------------X------.", RIM: "---x--------------x-------------", HAT: "x-x-x-x-x-x-x...x-x-x...x-x-x-x-", SHAKER: ".-..x-...-..x-.."},
 "bossa": {KICK: "x--xx--xx--xx--x", RIM: "x--x--x---x--x----x--x---x--x---", SHAKER: "x.x.x.x.x.x.x.x.", TRI: "------------.---"},
 "dembow": {KICK: "X---X---X---X---", SNARE: "---x--x----x--x-", RIM: "---X--x----X--x-", HAT: "x-x-x-x-x-x-x-x-", LOWC: "------.-----x-.-", SHAKER: "x..xx..xx..xx..x"},
 "house": {KICK: "X---X---X---X---", CLAP: "----X-------X--.", OPEN: "--x---x---x---x-", SHAKER: "x.x.x.x.x.x.x.x.", RIM: "---.--.----.--.-", CONGA: "-------x--x----."},
 "chacha": {KICK: "x-----x-x-----x-", COW: "x---x---x---x-x-", CONGA: "--x-X-x---x-X-xx", LOWC: "------------x-x-", CLAVES: "x--x--x-----x---", SHAKER: "x.x.x.x.x.x.x.x.", RIM: "----x-------x---"},
 "soul": {KICK: "X------x--x-----X--x---x--x-----", SNARE: "----X--.----X---", HAT: "x-xxx-x-x-x.x-x-", SHAKER: ".-x-.-x-.-x-.-x-"},
 "brush": {RIDE: "x---x--xx---x--x", KICK: ".-------.-------", SNARE: "----.-------.--.", RIM: "------------.---"},
}
# Accompaniment and bass: x plays the chord, digits its notes from the bottom.
COMP = {"off": "--x---x---x---x-", "eighth": "x-x-x-x-x-x-x-x-", "arp": "0-1-2-3-2-1-0-1-", "roll": "0-2-3-1-2-3-0-3-",
        "skank": "----x-------x-x-", "funk": "x--x--x---x--x--", "hold": "h---------------", "half": "h-------h-------",
        "jig": "--x-x---x-x-", "tresillo": "x-----x-----x---", "ostinato": "0-2-1-2-0-2-1-2-", "stab": "x-----x-------x-",
        "clav": "x-.x--x-.x-.x--.", "chank": "--x.--x.--x.--xx", "rhodes": "l-----x---l-----", "bed": "l-------------x-", "nylon": "x--x--x-x---x-x-",
        "house": "x--x--x---x--x--", "montuno": "0-x1-x-x2-x-1-x-", "brass": "------------x-x-", "lazy": "--l-----x--l----",
        "samba": "x--x--x-x--x-x--", "jig2": "x--x-xx-x--x-xx-", "wide": "0---2---3---2---"}
BASS = {"two": "R-------5-------", "root8": "R-R-R-R-R-R-R-R-", "gallop": "R--RR---R--RR---", "calypso": "R-----5-8-----5-",
        "jig": "R-----5-----", "funk": "R--R--8---5-7-8-", "disco": "R-8-R-8-R-8-R-8-", "walk": "R---3---5---6---",
        "tango": "R-----5-8---5---", "long": "R---------------", "march": "R---5---R---5---", "samba": "R-----5-5-----R-",
        "slap": "R--8--gR-7-8--57R-g8--R--5-4-5-7", "octave": "R-8-g-8-R-8-g-75", "sub": "R-------R--5----R------7--5---4-", "bossa": "R-----5-5-----5-",
        "dembow": "R-----R-R--5--8-", "deep": "--R--R-g--R--5-7", "tumbao": "R-----5-----8---", "soul": "R------8--5--7--R--g---5--4-3---", "pfunk": "R-gR----7-8--g5-R-gR--8-7-5-4-3-",
        "epic": "R--R--R-R--R--5-", "surf": "R---R-5-8---5---"}

def T(key, mode, bpm, A, a, B, b, lead, second, comp, bass, drums, harmony=None, pad=None, swing=0, unit=8, warm=9000, oct=0, room=.35, fine=False, shuffle=0, kit=0, pump=0, low=104):
    return locals()
def G(*a, **k):
    return T(*a, **{"fine": True, "warm": 12500, **k})
P = dict  # instruments by General MIDI number
SONGS = {
 "splinter": T(62, "major", 126, "I I IV V I I IV V/I", "1 3 5 3 1' 5 3:2|1 3 5 3 2:2 5,:2|4 6 1' 6 4 6 5 4|5 4 3 2 7,:2 5,:2|5 2 4 7, 1:2 r:2",
   "vi I IV V vi I IV V/I", "6:3 5 6:2 1':2|5:3 3 5:4|4 5 6 4 6:2 1':2|7:2 6 7 5:4|5 6 7 2' 1':2 r:2", 71, 40, [(12, "off", 60)], (58, "two"), "polka", 70, 48),
 "logdrive": T(55, "major", 138, "I IV I V I IV I V/I", "5, 1 2 3 5 3 2 1|4 6 5 4 6:2 4:2|3 5 3 2 1 2 3 5|2 3 2 7, 5,:4|2 3 2 7, 1:4",
   "IV I IV V IV I IV V/I", "6:2 4 6 1':4|5:2 3 5 1':4|6 5 4 5 6 1' 6 4|5:6 r:2|5 4 2 7, 1:4", 110, 22, [(105, "roll", 62), (25, "off", 55)], (32, "two"), "train", 40, None, oct=1),
 "gully": T(57, "minor", 136, "i i VI VII i i VI V/i", "1:3 3 5:4|3 2 1 7, 1:4|6,:3 1 3:2 6:2|7:3 4 2:2 4:2|#7,:2 2:2 1:4",
   "III VII i V III VII i V/i", "5:3 3 7:4|4:3 2 7:4|1':2 7 5 3:4|#7:4 5:4|#7 5 2 5 1:4", 60, 56, [(24, "roll", 58), (45, "eighth", 50)], (43, "gallop"), "gallop", 60, 48, oct=-1),
 "barrels": T(65, "major", 108, "I IV V I I IV V I", "3 5 r 5 1' 5 3:2|4 6 r 6 1' 6 4:2|7 5 r 4 2 4 5:2|3:2 1 3 5:4|1:2 3 1 1:4",
   "IV I V I IV I V I", "1' 6 4 6 1':2 6:2|5 3 1 3 5:4|2' 7 5 4 2:4|3 4 5 6 5:4|5 3 2 3 1:4", 114, 73, [(12, "funk", 52), (24, "off", 52)], (32, "calypso"), "calypso", 114, None),
 "broadside": T(62, "minor", 118, "i i VII VII i i VII V/i", "1 2 3 1 3 5|5 4 3 1:3|7, 2 4 2 4 7|7 5 4 2:3|#7, 2 5 1:3",
   "III VII VI V III VII VI V/i", "5:2 3 5:3|4:2 2 4:3|3:2 1 6:3|5 4 2 #7,:3|5 2 #7, 1:3", 21, 40, [(24, "jig", 60)], (32, "jig"), "jig", 40, 48, unit=6, oct=0),
 "wrecking": T(64, "minor", 104, "i i IV i i i IV i", "1 r 3 4 r 5:2 r|7 5 r 4 3 1 r:2|4 r 4 #6 r 1':2 r|7 5 4 3 1:2 r:2|5 r 7 r 1':2 r:2",
   "bVI bVII i i bVI bVII i i", "3':2 1' 6 1':2 r:2|2':2 7 4 7:2 r:2|5 7 1' 7 5 4 3:2|1:4 r:4|3 4 5 7 1':2 r:2", 66, 61, [(7, "funk", 50), (28, "skank", 48)], (36, "funk"), "industrial", 57, None, oct=-1),
 "turntable": T(60, "minor", 118, "i bVI bIII bVII i bVI bIII bVII", "5:3 3 5 7 5:2|1':3 6 3:2 1:2|7:3 5 3:2 5:2|4:2 2:2 7,:4|4 2 7, 2 4 7 2':2",
   "iv bVII bIII bVI iv bVII bIII bVI", "6:2 4:2 1':3 6|7:2 4:2 2':3 7|7 5 3 5 7:4|6 3 1 3 6:4|6 3 1 3 1:4", 11, 73, [(4, "funk", 58), (27, "off", 50)], (38, "disco"), "disco", 48, 48),
 "slick": T(64, "mixo", 148, "I I bVII IV I I bVII IV", "1 1 3 4 5 5 3:2|5 6 5 3 1:4|7 7 2' 7 4:2 2:2|6 4 1 4 6:4|6 5 4 6 4:4",
   "IV I bVII I IV I bVII I", "6:3 4 1':4|5:3 3 1':4|4 7 2' 7 4:4|5 3 1 3 5:4|3 5 3 2 1:4", 27, 16, [(26, "eighth", 46), (16, "hold", 36)], (33, "surf"), "surf", 26, None, oct=0, warm=7500, room=.5),
 "springs": T(58, "major", 120, "I vi ii V I vi ii V/I", "1 5 r 5 3 5 r:2|6 1' r 1' 6 3 r:2|4 6 r 6 2' 6 4:2|5 7 2' 7 5:2 r:2|5 4 2 7, 1:2 r:2",
   "IV I ii V IV I ii V/I", "1':3 6 4:2 6:2|5:3 3 1:2 3:2|4 3 2 4 6:2 2:2|5:2 6 7 5:4|5 6 7 5 1':2 r:2", 12, 73, [(45, "off", 66)], (32, "two"), "bounce", 71, None, swing=.3, oct=1),
 "punch": T(65, "major", 138, "I7 IV7 I7 V7 I7 IV7 I7 V7/I", "1 b3 3 5 r 6 5:2|6 4 r 4 1 2 4:2|3 5 6 5 b3 3 1:2|2:2 4 2 7,:2 r:2|2 4 7, 2 1:2 r:2",
   "IV7 I7 ii V7 IV7 I7 ii V7/I", "1':3 6 4:4|b7:3 5 3:4|6 5 4 2 4:2 6:2|5 r 4 r 2:2 r:2|5 4 2 7, 1:2 r:2", 59, 66, [(0, "stab", 56)], (32, "walk"), "swing", 66, None, swing=.33, oct=-1),
 "sweep": T(57, "minor", 116, "i iv V7 i i iv V7 V7/i", "5:3 4 3 2 1:2|6:3 5 4 3 4:2|#7:2 2' #7 5:2 4:2|3:2 2 #7, 1:4|5 4 2 #7, 1:4",
   "bVI bIII iv V bVI bIII iv V/i", "1':3 6 3:4|7:3 5 3:4|6 5 4 3 4:2 6:2|5:6 r:2|5 2 #7, 2 1:4", 21, 40, [(0, "stab", 52), (45, "off", 48)], (32, "tango"), "tango", 40, None, oct=0),
 "fallthrough": T(64, "minor", 96, "i bVI iv V i bVI iv V", "5:2 3:2 1:2 5:2|6:3 5 3:4|4:2 6:2 1':2 6:2|5:2 2:2 #7,:4|#7,:2 2:2 5:4",
   "bVI bVII i i bVI bVII i i", "3':2 1':2 6:4|2':2 7:2 4:4|1':2 5:2 3:2 5:2|1:6 r:2|3:2 2:2 1:4", 8, 11, [(46, "arp", 56)], (32, "long"), "mist", 73, 89, room=.7),
 "crossfire": T(62, "minor", 124, "i i bVI V i i bVI V/i", "1:2 1 1 5:4|3:2 4 3 1:4|6:2 5 6 1':4|5:2 4 2 #7,:2 5,:2|5:2 #7,:2 1:4",
   "bIII bVII iv V bIII bVII iv V/i", "7:3 5 3:4|4:3 2 7:4|6:3 4 1':2 6:2|5:4 #7:4|#7:2 2':2 1':4", 60, 48, [(48, "eighth", 44)], (43, "march"), "march", 57, 48, oct=0),
 "eggrun": T(60, "major", 112, "I V V I I V V I", "1 r 3 r 5 3 1:2|7, r 2 r 4 2 7,:2|5 r 4 r 2 4 7,:2|1 r 3 r 5:2 r:2|1 3 5 3 1:2 r:2",
   "IV I ii V IV I ii V/I", "4 4 6 r 1' r 6:2|3 3 5 r 1' r 5:2|2 2 4 r 6 r 4:2|7, 2 4 5 5:2 r:2|5 4 2 7, 1:2 r:2", 70, 71, [(45, "off", 66), (24, "off", 46)], (32, "two"), "tiptoe", 71, None, oct=0),
 "hightide": T(62, "dorian", 126, "i IV i bVII i IV i bVII", "1:2 3:2 5:4|6:3 5 4:4|5:2 3:2 1':4|7:3 4 2:4|4:2 2:2 7,:4",
   "bIII bVII i IV bIII bVII i IV", "3:4 5:4|4:4 7:4|5:4 1':4|6:4 1':4|6:2 4:2 1':4", 73, 60, [(46, "arp", 60), (48, "ostinato", 50)], (43, "epic"), "tide", 68, 48, oct=1),
 "tug": T(57, "minor", 66, "i i iv i i i iv i", "5:4 4:2 3:2|1:8|4:4 6:2 4:2|3:4 1:4|1:8",
   "bVI bVII i i bVI bVII i i", "3:6 5:2|4:4 2:4|1:8|5,:4 1:4|1:8", 77, 107, [(107, "wide", 50)], (43, "long"), "none", None, 48, room=.7),
 "football": T(55, "major", 126, "I vi ii V I vi ii V/I", "5 5 r 3 r 5 3:2|1' r 6 r 6 5 3:2|4 4 r 6 r 4 2:2|5 r 4 2 7,:2 r:2|5 r 4 2 1:2 r:2",
   "IV V iii vi IV V iii vi", "6:3 4 1':4|7:3 5 2':4|7 5 3 5 7:4|6 5 3 1 3:4|6 5 3 1 6,:4", 56, 73, [(24, "samba", 60)], (32, "samba"), "samba", 57, None, oct=0),
 "longhaul": T(62, "major", 138, "I V vi IV I V vi V/I", "1:2 2 3 5:4|5 4 2 4 7,:4|1:2 2 3 6:4|6:2 5 4 1:4|5:2 7,:2 1:4",
   "IV V iii vi IV V iii vi", "6:3 5 4:4|7:3 6 5:4|7:2 5 7 3':4|1':3 7 6:4|1':3 3 6:4", 60, 56, [(48, "ostinato", 56), (46, "arp", 46)], (43, "epic"), "epic", 57, 48),
 "practice": T(60, "major", 98, "I IV I V I IV I V/I", "3 5 r 5 3:2 1:2|4 6 r 6 4:4|3 5 r 1' 5:2 3:2|2:2 4 2 5:4|2:2 7,:2 1:4",
   "vi IV I V vi IV I V/I", "6:2 5 3 1:4|4:2 6 1' 6:4|5:2 3 5 1':4|2':2 7 5 2:4|7 5 4 2 1:4", 9, 73, [(24, "roll", 62)], (32, "two"), "easy", 11, None),
 "menu": T(62, "major", 102, "I V vi IV I V vi V/I", "1:2 2 3 5:4|5 4 2 4 7,:4|1:2 2 3 6:4|6:2 5 4 1:4|5:2 7,:2 1:4",
   "IV V iii vi IV V iii vi", "6:3 5 4:4|7:3 6 5:4|7:2 5 7 3':4|1':3 7 6:4|1':3 3 6:4", 73, 68, [(24, "roll", 60), (4, "half", 44)], (32, "two"), "easy", 71, 48, room=.5),
 "bombtag": T(64, "minor", 134, "i i iv V i i iv V/i", "1 r 5, r 1 3 2:2|1 r 5 r 4 3 1:2|4 r 6 r 4 6 1':2|#7 5 #7, 2 5:2 r:2|5 2 #7, 2 1:2 r:2",
   "VI III iv V VI III iv V/i", "1':3 6 3:2 6:2|7:3 5 3:2 5:2|6 4 1 4 6:4|5 #7 2' #7 5:2 r:2|5 4 2 #7, 1:2 r:2", 71, 13, [(45, "off", 68), (12, "eighth", 44)], (32, "walk"), "train", 13, None, oct=0),
 "bigblow": T(62, "mixo", 132, "I bVII IV I I bVII IV I", "1:2 3 5 1':2 7 5|4:2 2 4 7:4|6:2 1' 6 4:4|5 4 3 2 1:4|5 3 2 3 1:4",
   "IV I bVII IV IV I bVII I", "1':3 6 4:4|5:3 3 1':4|7:2 2' 7 4:4|6 4 1 4 6:4|5 3 2 3 1:4", 73, 40, [(25, "roll", 62), (48, "eighth", 42)], (32, "two"), "train", 22, 48, oct=1),
 "crown": T(65, "major", 128, "I V vi IV I V ii V/I", "5:2 1' 1' 1':2 5:2|7:2 5 5 2':4|1':2 6 6 3:2 6:2|6 5 4 6 1':4|5 4 2 7, 1:4",
   "ii V iii vi ii V iii V/I", "4 6 1' 6 4:4|5 7 2' 7 5:4|3 5 7 5 3:4|6 1' 3' 1' 6:4|5:2 7:2 1':4", 56, 71, [(6, "eighth", 58), (48, "ostinato", 44)], (43, "march"), "march", 60, 48, oct=0),
 "lilypads": T(67, "major", 112, "I ii V I I ii V V/I", "3 5 r 3 1 r 5,:2|4 6 r 4 2:2 r:2|7, 2 5 4 2 7, 5,:2|1:2 3:2 5:4|4 2 7,:2 1:4",
   "vi IV ii V vi IV ii V/I", "6 1' r 6 3:4|4:2 1:2 6:4|2 4 6 4 2:4|5 4 2 7, 5,:4|7 5 4 2 1:4", 12, 73, [(46, "arp", 54), (45, "off", 58)], (32, "two"), "tiptoe", 11, None),
 "hedgerow": T(62, "dorian", 122, "i IV i v i IV i v/i", "1 3 5 3 1:2 5:2|6 4 1 4 6:4|5 3 1 3 5 1' 5:2|7 5 2 5 7:4|7 5 4 2 1:4",
   "bIII bVII IV i bIII bVII IV i", "3:3 5 7:4|2':3 7 4:4|6 1' 6 4 1:4|5:2 3:2 1:4|3:2 5:2 1':4", 68, 6, [(45, "ostinato", 62), (6, "off", 46)], (32, "walk"), "bounce", 70, None),
 "topshelf": T(57, "minor", 142, "i bVII bVI V i bVII bVI V/i", "1 3 5 1' 7 5 3:2|2 4 7 2' 7:2 4:2|1 3 6 1' 6 3 1:2|5 #7 2' #7 5:4|5 2 #7, 2 1:4",
   "iv i bVI V iv i bVI V/i", "6:2 4 6 1':4|5:2 3 5 1':4|6 5 3 1 6:4|#7:2 2':2 5:4|#7 5 2 #7, 1:4", 0, 40, [(45, "eighth", 58), (48, "hold", 44)], (43, "root8"), "tide", 11, None, oct=0),
 "ropewalk": T(65, "mixo", 116, "I bVII IV I I bVII IV I", "5, 1 3:2 5:2 3 1|7, 2 4:2 7:4|6 4 1:2 4:2 6:2|5:2 3:2 1:4|3 2 1 3 1:4",
   "IV bVII I I IV bVII IV I", "1':3 6 4:4|2':3 7 4:4|3' 1' 5 3 5:4|5:6 r:2|3:2 5:2 1':4", 22, 110, [(24, "jig2", 58), (105, "roll", 42)], (32, "calypso"), "train", 40, None),
 "tubrun": T(60, "major", 152, "I V vi IV I V IV V/I", "5 1' 5 3 5:2 1':2|2' 7 5 7 2':4|1' 6 3 6 1':2 3':2|6 4 1 4 6:4|5 7 2' 7 1':4",
   "IV I V vi IV I ii V/I", "6:2 1' 6 4:4|5:2 1' 5 3:4|7:2 2' 7 5:4|1' 7 6 5 3:4|7:2 2':2 1':4", 66, 73, [(27, "skank", 54), (16, "off", 40)], (33, "surf"), "surf", 65, None, oct=0, warm=8000),
 "lighthouse": T(59, "minor", 140, "i bVI bIII bVII i bVI iv V/i", "5,:2 1 2 3:4|1':2 6 5 3:4|7:2 5 3 5:4|4:2 2 4 7:4|5:2 #7,:2 1:4",
   "bVI bVII i i bVI bVII V V/i", "3':3 1' 6:4|2':3 7 4:4|1':2 7 5 3:4|5:4 1':4|#7:2 2':2 1':4", 56, 60, [(48, "ostinato", 58), (46, "arp", 46)], (43, "epic"), "epic", 57, 48, oct=0, room=.55),
 "podium": T(55, "major", 116, "I IV I V I IV I V/I", "5, 1 3 5 3 5 1':2|6 4 6 1' 6:4|5 3 5 1' 5 3 1:2|2 3 4 2 5:4|7, 2 4 2 1:4",
   "IV I V I IV I V I", "1':3 6 4:4|5:3 3 1:4|7:3 5 4 2 7,:2|3 4 5 3 1:4|5 4 3 2 1:4", 56, 71, [(0, "off", 60), (24, "off", 46)], (58, "two"), "polka", 57, None, swing=.2),
 # Funky ones and slow ones, written in sixteenths.
 "funk": G(64, "dorian", 106, "i7 i7 IV9 i7 i7 i7 IV9 V7/i7", "5:2 r 5 7 r 5 4 r 3 4 3 1:2 r:2|r:4 1 3 r 4 r 3 1 7, 1:2 r:2|6:2 r 6 1' r 6 5 r 4 6 4 2:2 r:2|r:2 5 7 r 5 4 3 4:2 3 1 r:4|5 r 4 r 2 4 2 7, 1:4 r:4",
   "bIIImaj7 IV9 i7 i7 bIIImaj7 IV9 bVII i7", "7:3 5:3 3:2 5:4 r:4|1':3 6:3 4:2 6:4 r:4|7 r 7 1' r 7 5 r 4 5 4 3 1:4|r:2 1 3 4 r 5 r 7:3 5:3 r:2|7, r 7, 1 r 3 r 1 r:4 5:2 1':2",
   65, 61, [(7, "clav", 62), (28, "chank", 56)], (36, "slap"), "funk", 57, None, shuffle=.12),
 "boogie": G(57, "minor", 116, "i7 iv7 bVII9 bIIImaj7 i7 iv7 bVII9 V7/i7", "5:2 5 r 3 r 5:2 r:2 7 5 3:2 r:2|4:2 4 r 1 r 4:2 r:2 6 4 1:2 r:2|4:3 2:3 7,:2 2:2 4:2 7:4|5:6 3:2 r:2 3 4 5:2 r:2|#7,:2 2:2 5:2 4:2 1:4 r:4",
   "bVImaj7 bVII i7 i7 bVImaj7 bVII i7 V7/i7", "3':3 1':3 7:2 5:4 r:4|2':3 7:3 4:2 7:4 r:4|1':2 r 7 r 5 r:2 3 4 5 7 1':2 r:2|7:2 5:2 r:2 5 3 4:2 3:2 1:4|#7:2 5:2 2:2 5:2 1':4 r:4",
   61, 48, [(27, "chank", 58), (4, "house", 54)], (36, "octave"), "boogie", 57, 48, pump=.3),
 "velvet": G(62, "minor", 78, "bVImaj7 V7 i9 i9 bVImaj7 V7 i9 V7/i9", "5:3 3:3 5:2 7:6 r:2|#7:4 5:2 4:2 5:6 r:2|r:2 5 7 1':4 7:2 5:2 4:2 3:2|5:6 4:2 3:2 1:4 r:2|4:2 2:2 #7,:4 1:6 r:2",
   "iv9 bVII9 bIIImaj7 bVImaj7 iv9 bVII9 bIIImaj7 V7/i9", "6:4 1':2 6:2 5:4 4:4|4:4 7:2 4:2 2':6 r:2|7:3 5:3 3:2 5:4 7:4|1':4 7:2 5:2 3:6 r:2|5:2 #7:2 2':4 1':6 r:2",
   65, 11, [(4, "rhodes", 60), (26, "lazy", 44)], (35, "sub"), "slow", None, 89, shuffle=.15, kit=25, room=.6, low=94),
 "bossa": G(64, "minor", 126, "i9 iv9 bVII9 bIIImaj7 i9 iv9 bVII9 V7/i9", "5:3 3:3 5:6 r:4|6:3 4:3 1':6 7:2 6:2|7:3 4:3 2:4 4:2 2:2 r:2|5:6 7:2 5:6 r:2|4:3 2:3 #7,:2 1:6 r:2",
   "bVImaj7 V7 i9 i9 bVImaj7 V7 i9 V7/i9", "3':4 1':2 3':2 1':6 r:2|2':4 #7:2 2':2 5:6 r:2|1':3 7:3 5:2 3:4 5:4|4:3 5:3 4:2 3:6 r:2|4:3 2:3 #7,:2 1:6 r:2",
   65, 73, [(24, "nylon", 62), (4, "bed", 46)], (32, "bossa"), "bossa", None, None, room=.5, low=88),
 "latin": G(59, "minor", 96, "i bVI bIII bVII i bVI bIII V7/i", "5:3 5:3 3:2 5:3 7:3 5:2|6:3 6:3 5:2 3:6 r:2|5:3 7:3 1':2 7:3 5:3 3:2|4:3 4:3 2:2 4:6 r:2|#7:3 5:3 4:2 1:6 r:2",
   "iv bVII i i iv bVII i V7/i", "1' r 1' r 7 r 6:4 r:2 4:2 6:2|2' r 2' r 1' r 7:4 r:2 4:2 7:2|3':3 1':3 7:2 5:4 r:4|3 4 5:2 r:2 5 7 1':4 r:4|2':3 #7:3 5:2 1':6 r:2",
   59, 56, [(24, "tresillo", 62), (12, "arp", 48)], (38, "dembow"), "dembow", 57, 48, kit=24, pump=.2, low=82),
 "house": G(65, "minor", 121, "i9 bIIImaj7 bVImaj7 bVII9 i9 bIIImaj7 bVImaj7 bVII9/i9", "r:3 5:2 7:3 5:2 3:2 5:4|r:3 5:2 3:3 2:2 3:2 r:4|r:3 1':2 7:3 5:2 3:2 5:4|r:3 4:2 2:3 4:2 7:2 4:4|4:2 r 4 2:2 r:2 1:6 r:2",
   "iv9 iv9 i9 i9 iv9 iv9 bVImaj7 bVII9/i9", "1':3 6:3 5:2 6:4 r:4|1':3 6:3 4:2 5:4 r:4|5:3 3:3 1:2 5:4 3:4|5:3 7:3 1':2 7:6 r:2|4:3 2:3 7,:2 1:6 r:2",
   66, 11, [(4, "house", 64), (26, "chank", 44)], (38, "deep"), "house", None, 89, kit=24, pump=.45, oct=-1),
 "chacha": G(60, "dorian", 116, "i7 IV9 i7 IV9 i7 IV9 i7 V7/i7", "5 r 5 3 r 5 r:2 7:2 5:2 r:4|6 r 6 4 r 6 r:2 1':2 6:2 r:4|5 4 3 r 1 r 3:2 5:2 3:2 1:2 r:2|4:2 r 6 r 4 r:2 1:2 4:2 r:4|#7:2 r 5 r 2 4:2 1:4 r:4",
   "bIIImaj7 bVII9 i7 IV9 bIIImaj7 bVII9 i7 V7/i7", "7:3 5:3 3:2 7:4 r:4|2':3 7:3 4:2 2':4 r:4|1':2 7 5 r 7 5:2 4:2 3:2 1:4|6:2 r 4 r 6 1':2 6:4 r:4|2':2 r #7 r 5 4:2 1:4 r:4",
   56, 73, [(1, "montuno", 60), (61, "brass", 48)], (32, "tumbao"), "chacha", 57, None),
 "neosoul": G(55, "minor", 90, "iv9 V7 i9 bVII9 iv9 V7 i9 V7/i9", "1':3 6:3 5 6 5:2 4:2 r:4|#7:3 5:3 4:2 5:4 r:4|r:2 3 5 7:3 5:3 3 4 3:2 1:2|r:2 2 4 7:4 4:2 2:4 r:2|4:2 2:2 #7,:4 1:6 r:2",
   "bVImaj7 bVII9 i9 i9 bVImaj7 bVII9 i9 V7/i9", "5:2 3 5 r 5 7:2 5:4 r:4|4:2 2 4 r 4 7:2 4:4 r:4|1':4 7:2 5:2 7:4 5:4|3:2 4 3 1:4 r:2 3 4 5:4|4:2 2:2 #7,:4 1:6 r:2",
   59, 65, [(4, "rhodes", 62), (28, "chank", 42)], (33, "soul"), "soul", None, 89, shuffle=.34, room=.45, low=118),
 "pfunk": G(62, "dorian", 98, "i7 i7 i7 IV9 i7 i7 i7 bVII9/i7", "1':2 r 7 r 5 r:2 3 4 5 r 3:2 1:2|r:4 5, 7, 1 r 3 r 1:2 r:4|1':2 r 7 r 5 r:2 7 1' 3' r 1':2 7:2|6:2 r 4 r 6 4:2 1:4 r:4|4 2 7, r 2 r 4:2 1:4 r:4",
   "bIIImaj7 IV9 i7 i7 bIIImaj7 IV9 i7 bVII9/i7", "5:4 7:4 5:2 3:2 5:4|6:4 1':4 6:2 4:2 6:4|5:2 r 3 r 5 7:2 5:4 r:4|1':2 r 7 r 5 3:2 1:4 r:4|4 2 7, r 2 r 4:2 1:4 r:4",
   62, 65, [(7, "clav", 60), (28, "chank", 52)], (39, "pfunk"), "funk", 57, 50, shuffle=.2, low=90),
 "midnight": G(57, "minor", 92, "i9 iv9 i9 V7 i9 iv9 i9 V7/i9", "r:2 5:2 1':3 7:1 5:6 r:2|6:3 5:1 4:4 1:6 r:2|3:3 4:1 5:4 7:4 5:4|#7:4 5:4 4:2 2:4 r:2|#7,:2 2:2 4:2 2:2 1:6 r:2",
   "bVImaj7 bIIImaj7 iv9 V7 bVImaj7 bIIImaj7 iv9 V7/i9", "3':4 1':2 7:2 5:6 r:2|5:4 7:2 5:2 3:6 r:2|4:3 5:1 6:4 1':4 6:4|#7:6 2':2 5:6 r:2|#7:2 2':2 5:4 1':6 r:2",
   66, 11, [(26, "lazy", 56), (4, "bed", 48)], (32, "walk"), "brush", None, 48, shuffle=.34, kit=40, room=.65, oct=-1),
 "mela": G(57, "minor", 84, "i i bVI V i i iv V/i", "r:4 5,:4 1:6 2:2|3:4 2:4 1:6 r:2|6,:4 1:4 3:6 2:2|#7,:8 2:4 r:4|#7,:4 2:4 1:6 r:2",
   "iv i bVI V iv i bVI V/i", "4:6 5:2 6:4 4:4|5:6 3:2 1:8|6:4 5:4 3:4 1:4|2:8 #7,:4 r:4|5:4 #7,:4 1:6 r:2",
   104, 71, [(46, "wide", 52), (20, "hold", 34)], (43, "long"), "keherwa", None, 48, room=.8, warm=8000),
 "kursi": T(62, "mixo", 152, "I I bVII I I I bVII I", "5 5 6 5 3:2 1:2|3 5 1' 5 3:4|4 2 4 7 4:2 2:2|5 3 2 3 1:4|5 3 5 3 1:2 r:2",
   "IV I bVII IV IV I bVII I", "6 4 6 1' 6:4|5 3 1 3 5:4|7 4 2 4 7:4|6 5 4 6 1':4|5 3 2 3 1:4", 21, 72, [(105, "eighth", 50), (25, "off", 50)], (32, "two"), "dhol", 72, None),
}

def chord(name, song):
    m = re.fullmatch(r"(b?)([IViv]+)(maj7|7|9|)", name)
    flat, num, seven = m.groups()
    # In a minor mode plain III, VI and VII are the ones of the scale.
    if song["mode"] != "major" and num in ("III", "VI", "VII"): flat = "b"
    root = ROMAN[num.upper()] - (1 if flat else 0)
    return [root, root + (4 if num.isupper() else 3), root + 7] + {"": [], "7": [root + 10], "maj7": [root + 11], "9": [root + 10, root + 14]}[seven]
def bars(text, song):
    out = []
    for bar in text.split("|"):
        notes, at = [], 0
        for tok in bar.split():
            m = re.fullmatch(r"(r|([#b]?)([1-7])([',]*))(?::(\d+))?", tok)
            assert m, (tok, bar)
            n = int(m[5] or 1)
            if m[1] != "r":
                p = MODES[song["mode"]][int(m[3]) - 1] + 12 * (m[4].count("'") - m[4].count(","))
                if m[2]:
                    # Accidentals count from the major scale.
                    p = MODES["major"][int(m[3]) - 1] + 12 * (m[4].count("'") - m[4].count(",")) - (m[2] == "b")
                notes.append((at / 2, n / 2, p) if song["fine"] else (at, n, p))
            at += n
        assert at == song["unit"] * (2 if song["fine"] else 1), (at, bar)
        out.append(notes)
    assert len(out) == 5, text
    return out[:4] + out[:3] + out[4:]

def compose(name, song):
    """Notes of one time round: (channel, start and length in sixteenths, pitch, loudness)."""
    r, S, notes = random.Random(name), song["unit"] * 2, []
    parts = {"A": (song["A"].split(), bars(song["a"], song)), "B": (song["B"].split(), bars(song["b"], song))}
    form = [("A", 0), ("A", 1), ("B", 2), ("B", 3), ("A", 4)]
    key, low = song["key"], song["key"] % 12 + 36
    if low < 40: low += 0
    last = None
    def add(ch, at, n, p, v): notes.append((ch, at, n, p, max(8, min(112, int(v + r.uniform(-4, 4))))))
    for s, (which, part) in enumerate(form):
        chords, tune = parts[which]
        for i in range(8):
            bar, names = (s * 8 + i) * S, chords[i].split("/")
            def at_step(k): return chord(names[min(len(names) - 1, int(k * len(names) / S))], song)
            # The tune: quiet first, then with company, then in another voice.
            if part != 3:
                ch = 1 if part == 2 else 0
                lift = 12 * (song["oct"] + 1) if key < 58 else 12 * song["oct"]
                for at, n, p in tune[i]:
                    long = n * 2 * (.92 if n > 1 else .8)
                    accent = 8 if at == 0 else 3 if at % 2 == 0 else 0
                    add(ch, bar + at * 2, long, key + lift + p, [78, 84, 82, 0, 88][part] + accent)
                    if part in (1, 4) and song["harmony"] is not None and n > 1:
                        # The nearest chord note at least a third below.
                        tones = [c % 12 for c in at_step(at * 2)]
                        q = p - 3
                        while q % 12 not in tones: q -= 1
                        add(2, bar + at * 2, long, key + lift + q, 58 if part == 1 else 66)
            # Accompaniment moves as little as it can from chord to chord.
            for c, (inst, pat, vel) in enumerate(song["comp"]):
                if part == 0 and c > 0: continue
                for k, x in enumerate((COMP[pat] * 2)[:S]):
                    if x == "-": continue
                    tones = at_step(k)
                    # Five notes are too thick; the bass has the root.
                    if len(tones) == 5: tones = tones[1:]
                    options = []
                    for inv in range(-3, 4):
                        v = sorted(key + t + 12 * ((j + inv) // len(tones)) for j, t in enumerate(tones))
                        mid = sum(v) / len(v)
                        options.append((abs(mid - (last or 63)) + abs(mid - 63) * .7, v))
                    v = min(options)[1]
                    if c == 0: last = sum(v) / len(v)
                    n = S * .96 / len(names) if x == "h" else {"l": 5.5, ".": .5}.get(x, 3.2 if x.isdigit() else 1.1 if song["fine"] else 1.5)
                    if pat == "half": n = 7.6
                    picks = [(v + [v[0] + 12])[int(x)]] if x.isdigit() else v
                    for q in picks: add(3 + c, bar + k, n, q, vel - (20 if x == "." else 0) + (5 if k % 8 == 0 else 0) + (6 if part == 3 else 0))
            if song["pad"] is not None and part > 0:
                for h, nm in enumerate(names):
                    for q in chord(nm, song): 
                        q = key + q
                        while q > 66: q -= 12
                        while q < 53: q += 12
                        add(6, bar + h * S // len(names), S / len(names) * .97, q, [0, 38, 46, 50, 44][part])
            inst, pat = song["bass"]
            riff = BASS[pat][S * (i % 2):][:S] if len(BASS[pat]) > S else BASS[pat][:S]
            for k, x in enumerate(riff):
                if x == "-": continue
                t = at_step(k); third, fifth = t[1], t[2]
                p = {"R": t[0], "g": t[0], "4": t[0] + 5, "3": third, "5": fifth, "6": t[0] + 9 if t[1] - t[0] == 4 else t[0] + 8, "7": t[0] + 10, "8": t[0] + 12}[x]
                nxt = next((j for j in range(k + 1, S) if riff[j] != "-"), S)
                q = low + p
                while q > 57: q -= 12
                add(7, bar + k, .4 if x == "g" else (nxt - k) * (.7 if song["fine"] else .85), q, (46 if x == "g" else 78) + (6 if k == 0 else 0) - (12 if part == 0 else 0))
            fill = i == 7 and part != 0
            for inst, line in DRUMS[song["drums"]].items():
                if part == 0 and inst in (SNARE, CLAP, OPEN, AGOGO, COW): continue
                if part == 3 and i < 4 and inst in (KICK, SNARE, CLAP): continue
                for k, x in enumerate(line[S * (i % 2):][:S] if len(line) > S else line[:S]):
                    if x == "-" or (fill and k >= S - 4 and inst in (SNARE, HAT, OPEN)): continue
                    add(9, bar + k, .9, inst, {"X": 88, "x": 66, ".": 42}[x] * (.72 if inst in (SHAKER, HAT, OPEN, RIDE, TAMB, COW, TRI, AGOGO) else 1))
            if fill and song["drums"] not in ("none", "mist", "tiptoe"):
                for k, p in zip(range(S - 4, S), (SNARE, SNARE, TOM, LOWT)): add(9, bar + k, .9, p, 52 + (k - S + 4) * 7)
            if i == 0 and part in (2, 4) and song["drums"] in ("epic", "march", "gallop", "tide", "surf", "samba", "disco"): add(9, bar, 4, CRASH, 46)
    return notes, len(form) * 8 * S

def render(name, song):
    notes, total = compose(name, song)
    # In 6/8 the beat is a dotted quarter: six sixteenths.
    per = 6 if song["unit"] == 6 else 4
    step = 60 / song["bpm"] / per
    loop, r = total * step, random.Random(name + "!")
    tempo = 500000  # 480 ticks are half a second
    ticks = lambda s: int(round(s * TPB * 2))
    ev = []
    pans = {0: 64, 1: 74, 2: 50, 3: 44, 4: 84, 5: 64, 6: 64, 7: 64, 9: 64}
    vols = {0: 100, 1: 100, 2: 76, 3: 84, 4: 72, 6: 68, 7: 96, 9: 84}
    # A groove belongs to the bass and the drums; the tune sits in it.
    if song["fine"]: vols.update({0: 92, 1: 92, 7: song["low"], 9: 94})
    prog = {9: song["kit"], 0: song["lead"], 1: song["second"], 2: song["harmony"] or 0, 6: song["pad"] or 0, 7: song["bass"][0]}
    for c, (inst, *_ ) in enumerate(song["comp"]): prog[3 + c] = inst
    for ch in vols:
        ev.append((0, 0, mido.Message("program_change", channel=ch, program=prog.get(ch, 0))))
        for cc, v in ((7, vols[ch]), (10, pans[ch]), (91, 30 + int(50 * song["room"])), (93, 0)):
            ev.append((0, 1, mido.Message("control_change", channel=ch, control=cc, value=v)))
    played = [(ch, at, n, p, v, r.gauss(0, .004)) for ch, at, n, p, v in notes]
    for again in range(2):
        for ch, at, n, p, v, off in played:
            # Swing delays every second eighth.
            late = song["swing"] * 2 * step if song["swing"] and int(at) % 4 == 2 else 0
            # Funk leans on the sixteenths in between.
            if song["shuffle"] and int(at) % 2 == 1: late = song["shuffle"] * step
            t = max(0, again * loop + at * step + late + (off if at else 0))
            ev.append((ticks(t) + 20, 3, mido.Message("note_on", channel=ch, note=p, velocity=v)))
            ev.append((ticks(t + max(.05, n * step)) + 20, 2, mido.Message("note_off", channel=ch, note=p)))
    ev.sort(key=lambda e: (e[0], e[1]))
    mid = mido.MidiFile(ticks_per_beat=TPB); track = mido.MidiTrack(); mid.tracks.append(track)
    track.append(mido.MetaMessage("set_tempo", tempo=tempo)); now = 0
    for t, _, m in ev: track.append(m.copy(time=t - now)); now = t
    with tempfile.TemporaryDirectory() as d:
        mid.save(d + "/a.mid")
        subprocess.run(["fluidsynth", "-ni", "-q", "-C", "0", "-R", "1", "-o", f"synth.reverb.room-size={song['room']}", "-o", "synth.reverb.level=0.5",
                        "-o", "synth.reverb.damp=0.4", "-g", "0.45", "-r", str(RATE), "-F", d + "/a.wav", FONT, d + "/a.mid"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        _, x = wavfile.read(d + "/a.wav")
        x = x.astype(float) / 32768
        if song["pump"]:
            # The kick pushes everything else down for a moment.
            beat = ((np.arange(len(x)) / RATE - 20 / TPB / 2) / (step * 4)) % 1
            x *= (1 - song["pump"] * np.exp(-((beat - .16) / .13) ** 2))[:, None]
        # Out of the way of voices and effects: no rumble, a soft top.
        x = sosfilt(butter(2, 38, "high", fs=RATE, output="sos"), x, axis=0)
        if song["fine"]: x += .2 * sosfilt(butter(1, 130, "low", fs=RATE, output="sos"), x, axis=0)
        x = sosfilt(butter(1, song["warm"], "low", fs=RATE, output="sos"), x, axis=0)
        # The second time round carries the echo of the first. Its last moments
        # melt into what comes before its start, so the ends meet.
        off, L, pad = 20 / TPB / 2, int(round(loop * RATE)), int(PAD * RATE)
        a = int(off * RATE) + L
        body = x[a:a + L].copy(); f = int(.05 * RATE); k = np.linspace(0, 1, f)[:, None]
        body[-f:] = body[-f:] * (1 - k) + x[a - f:a] * k
        y = np.concatenate([body[-pad:], body, body[:pad]])
        peak = np.abs(y).max(); y = y / peak * .7
        wavfile.write(d + "/b.wav", RATE, (y * 32767).astype(np.int16))
        info = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", d + "/b.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", info)[-1]); gain = -19 - lufs
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", d + "/b.wav", "-af", f"volume={gain}dB,alimiter=limit=0.8:level=false:attack=4:release=80:latency=1",
                        "-c:a", "libmp3lame", "-b:a", "96k", "-ar", str(RATE), f"{OUT}/music_{name}.mp3"], check=True)
    return round(L / RATE, 6), len(notes), song

def clashes(name, song):
    """Long tune notes a semitone away from a note of their chord."""
    out = []
    for w, t in (("A", "a"), ("B", "b")):
        for i, (cs, bar) in enumerate(zip(song[w].split(), bars(song[t], song))):
            cs = cs.split("/")
            for at, n, p in bar:
                tones = [c % 12 for c in chord(cs[min(len(cs) - 1, int(at * len(cs) / song["unit"]))], song)]
                if n > 1 and p % 12 not in tones and any((p - c) % 12 in (1, 11) for c in tones): out.append(f"{w}{i+1}@{at}")
    return out

if __name__ == "__main__":
    names, path = sys.argv[1:] or list(SONGS), os.path.join(HERE, "../src/music.js")
    have = {k: float(v) for k, v in re.findall(r"^  (\w+): ([\d.]+),", open(path).read(), re.M)} if os.path.exists(path) else {}
    for n in names:
        length, count, _ = render(n, SONGS[n]); have[n] = length
        print(n, length, "s", count, "notes", "clashes:", clashes(n, SONGS[n]))
    with open(path, "w") as f:
        f.write("// Written by tools/music.py: the exact length of each loop, in seconds.\nexport const LOOPS = {\n" + "".join(f'  {k}: {v},\n' for k, v in have.items()) + "};\n")
