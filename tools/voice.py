"""Records the commentator: every line of src/lines.js becomes
public/game/audio/voice/<id><number>.mp3.

    pip install kokoro-onnx soundfile     (and ffmpeg)
    python3 tools/voice.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin>

The voice is Kokoro-82M (Apache 2.0); both files are on the releases page of
github.com/thewh1teagle/kokoro-onnx. VOICE and SPEED change how she sounds.
"""
import glob, json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public/game/audio/voice")
VOICE, SPEED = os.environ.get("VOICE", "hf_alpha"), float(os.environ.get("SPEED", "1.0"))
# Close to the microphone: warm below, clear on top, even in level.
STUDIO = ("highpass=f=85,equalizer=f=210:t=q:w=1:g=2.5,equalizer=f=3400:t=q:w=1.2:g=2,"
          "treble=g=1.5:f=8500,acompressor=threshold=-20dB:ratio=3:attack=6:release=120:makeup=4dB,"
          "aecho=0.9:0.5:23|41:0.07|0.045,loudnorm=I=-16:TP=-2:LRA=7")

lines = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e",
     f"import {{LINES}} from {json.dumps('file://' + os.path.abspath(ROOT + '/src/lines.js'))};console.log(JSON.stringify(LINES))"],
    capture_output=True, text=True, check=True).stdout)
k = Kokoro(os.path.join(sys.argv[1], "kokoro-v1.0.onnx"), os.path.join(sys.argv[1], "voices-v1.0.bin"))
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + "/*.mp3"): os.remove(f)
for key, group in lines.items():
    for i, (_, spoken) in enumerate(group, 1):
        x, rate = k.create(spoken, voice=VOICE, speed=SPEED, lang="hi")
        loud = np.flatnonzero(np.abs(x) > 0.012 * np.abs(x).max())
        x = x[max(0, loud[0] - rate // 50): loud[-1] + rate // 8]
        x = np.concatenate([x / np.abs(x).max() * 0.8, np.zeros(rate // 6)])
        with tempfile.NamedTemporaryFile(suffix=".wav") as w:
            sf.write(w.name, x, rate)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w.name, "-af", STUDIO, "-ar", "32000", "-ac", "1",
                            "-c:a", "libmp3lame", "-b:a", "64k", f"{OUT}/{key}{i}.mp3"], check=True)
        print(f"{key}{i}", round(len(x) / rate, 1), "s")
