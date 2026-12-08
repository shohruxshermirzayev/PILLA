import asyncio, json, sys, subprocess, os
import edge_tts
async def main(name):
    spec=json.load(open(f"{name}.json")); os.makedirs(name, exist_ok=True); out={}
    for k,text in spec["lines"].items():
        path=f"{name}/{k}.mp3"
        if not os.path.exists(path):
            await edge_tts.Communicate(text, spec["voice"]).save(path)
        d=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",path]).decode())
        out[k]={"text":text,"ms":round(d*1000)}
    json.dump(out, open(f"{name}/durations.json","w"), ensure_ascii=False, indent=1)
    print(name, round(sum(v["ms"] for v in out.values())/1000,1), "s")
for n in sys.argv[1:]: asyncio.run(main(n))
