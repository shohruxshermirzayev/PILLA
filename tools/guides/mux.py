"""Ovoz + video + subtitr: python mux.py <GUIDE_DIR> <nom> <natija-yo'li-kengaytmasiz> → .mp4 (H.264/AAC/mov_text) va .srt."""
import json, subprocess, sys
G=sys.argv[1]; name=sys.argv[2]; out=sys.argv[3]
ev=json.load(open(f"{G}/{name}/timeline.json"))
def ts(ms):
    h,ms=divmod(int(ms),3600000); m,ms=divmod(ms,60000); s,ms=divmod(ms,1000); return f"{h:02}:{m:02}:{s:02},{ms:03}"
srt=[]
for i,e in enumerate(ev,1):
    srt.append(f"{i}\n{ts(e['start'])} --> {ts(e['start']+e['ms'])}\n{e['text']}\n")
open(f"{out}.srt","w").write("\n".join(srt))
inputs=["-i",f"{G}/{name}/{name}.webm"]; filt=[]
for i,e in enumerate(ev,1):
    inputs+=["-i",f"{G}/{name}/{e['id']}.mp3"]
    filt.append(f"[{i}:a]adelay={e['start']}|{e['start']},aresample=48000[a{i}]")
n=len(ev)
filt.append("".join(f"[a{i}]" for i in range(1,n+1))+f"amix=inputs={n}:normalize=0:dropout_transition=0,apad[aout]")
cmd=["ffmpeg","-v","error","-y",*inputs,"-i",f"{out}.srt","-filter_complex",";".join(filt),
     "-map","0:v","-map","[aout]","-map",f"{n+1}:s","-shortest",
     "-c:v","libx264","-preset","slow","-crf","20","-pix_fmt","yuv420p","-r","25",
     "-c:a","aac","-b:a","128k","-c:s","mov_text","-metadata:s:s:0","language=uzb","-metadata:s:a:0","language=uzb",
     "-movflags","+faststart",f"{out}.mp4"]
subprocess.run(cmd,check=True)
