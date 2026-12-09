"""Qo'llanma videolari ovozi: tools/guides/narration-<nom>.json → <GUIDE_DIR>/<nom>/*.mp3 + durations.json.

Ishlatish: python tts.py <GUIDE_DIR> user admin   (edge-tts o'rnatilgan venv'da)
Diqqat: edge-tts matnni Microsoft'ning onlayn nutq xizmatiga yuboradi — matnda shaxsiy ma'lumot bo'lmasin.
"""
import asyncio, json, os, subprocess, sys
import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))

async def main(out_dir, name):
    spec = json.load(open(os.path.join(HERE, f"narration-{name}.json")))
    target = os.path.join(out_dir, name)
    os.makedirs(target, exist_ok=True)
    result = {}
    for key, text in spec["lines"].items():
        path = os.path.join(target, f"{key}.mp3")
        if not os.path.exists(path):
            await edge_tts.Communicate(text, spec["voice"]).save(path)
        seconds = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).decode())
        result[key] = {"text": text, "ms": round(seconds * 1000)}
    json.dump(result, open(os.path.join(target, "durations.json"), "w"), ensure_ascii=False, indent=1)
    print(name, round(sum(v["ms"] for v in result.values()) / 1000, 1), "s")

if __name__ == "__main__":
    for name in sys.argv[2:]:
        asyncio.run(main(sys.argv[1], name))
