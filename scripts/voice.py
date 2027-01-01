# Озвучка реплик открытой нейросетью Silero (модель: models.silero.ai, некоммерческое использование).
import json, os, re, subprocess, sys, tempfile
import soundfile as sf, torch
from num2words import num2words
model, lines, out, manifest = sys.argv[1:5]
torch.set_num_threads(2)
m = torch.package.PackageImporter(model).load_pickle("tts_models", "model")
FIX = {}
AB = dict(zip("АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ", "а бэ вэ гэ дэ е жэ зэ и и-кр+аткое ка эль эм эн о пэ эр эс тэ у эф ха цэ че ша ща тв+ёрдый_знак ы м+ягкий_знак э ю я".split()))
YEAR = {}
def speakable(t):
    for a, b in FIX.items(): t = t.replace(a, b)
    t = re.sub(r"Буква (.)!", lambda x: "Буква " + AB[x.group(1)].replace("_", " ") + "!", t)
    t = re.sub(r"(1\d{3}) году", lambda x: YEAR[x.group(1)] + " году", t)
    t = re.sub(r"\d+", lambda x: num2words(int(x.group()), lang="ru"), t)
    t = re.sub(r"Вариант ([АБВГ]):", lambda x: "Вариант " + {"А": "а", "Б": "бэ", "В": "вэ", "Г": "гэ"}[x.group(1)] + ".", t)
    return re.sub(r"[«»„“]", "", t).replace("!»", "!").replace("?!", "?")
FILTER = "highpass=f=70,equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=6:release=120:makeup=3,aecho=0.9:0.5:38|61:0.10|0.07,loudnorm=I=-15:TP=-1.2,apad=pad_dur=0.12"
have = json.load(open(manifest)) if os.path.exists(manifest) else {}
res = {}
for l in json.load(open(lines)):
    f = f"{out}/{l['id']}.mp3"
    if not (os.path.exists(f) and l["id"] in have):
        parts = []
        for s in re.findall(r"[^.!?]+[.!?]+|[^.!?]+$", speakable(l["t"])):
            s = s.strip().replace("&", "и")
            if not s: continue
            hot = s.endswith("!")
            a = m.apply_tts(ssml_text=f"<speak><prosody rate='medium' pitch='{'high' if hot else 'medium'}'>{s}</prosody></speak>", speaker=os.environ.get("VOICE", "eugene"), sample_rate=48000)
            parts += [a, torch.zeros(int(48000 * (0.16 if hot else 0.24)))]
        w = tempfile.mktemp(suffix=".wav"); sf.write(w, torch.cat(parts).numpy(), 48000)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-af", FILTER, "-ar", "44100", "-ac", "1", "-b:a", "80k", f], check=True); os.remove(w)
    res[l["id"]] = round(sf.info(f).duration, 2)
for f in os.listdir(out):
    if f.endswith(".mp3") and f[:-4] not in res: os.remove(f"{out}/{f}")
json.dump(res, open(manifest, "w"), indent=0)
print(len(res), "реплик,", round(sum(res.values()) / 60, 1), "мин")
