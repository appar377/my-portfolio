"""Pixel tests on the decoded H.264 loop, apart from the Blender seam test."""
import json
import math
from subprocess import check_output
from statistics import mean
from pathlib import Path

for name, width, height in (("wide", 396, 248), ("tall", 127, 256)):
    src = Path("output") / (name + ".mp4")
    data = check_output(["ffmpeg", "-v", "error", "-i", str(src), "-vf",
                         f"scale={width}:{height}:flags=area", "-pix_fmt", "gray",
                         "-f", "rawvideo", "-"])
    n = width * height
    assert len(data) == 360 * n
    frames = [data[i:i+n] for i in range(0, len(data), n)]
    changes = []
    for i, frame in enumerate(frames):
        prev = frames[i-1]
        changes.append(sum(abs(a-b) for a,b in zip(prev,frame))/n)
    p95 = sorted(changes)[342]
    print("SILK_DECODE", name, "seam/mean/p95/max", *(round(x, 3) for x in
          (changes[0],mean(changes),p95,max(changes))), "bytes", src.stat().st_size)
    assert changes[0] < 1.6*p95 and min(changes) > .05
    assert max(changes) < 2.4*p95
    # Fixed crops in the incoming hem, the eye, and the far train.
    crops = ([(0,.63,.39,1),(.5,.11,.87,.73),(.89,.18,1,.91)]
             if name == "wide" else [(0,.74,.23,.98),(.25,.49,.88,.78),(.77,.80,1,.98)])
    for idx, (x,y,u,v) in enumerate(crops):
        points = [row*width+col for row in range(int(y*height),int(v*height),2)
                  for col in range(int(x*width),int(u*width),2)]
        samples = [mean(abs(b[j]-a[j]) for j in points)
                   for a,b in zip(frames[::15],frames[15::15]+frames[:1])]
        print("SILK_MOTION", name, idx, "mean half second step", round(mean(samples),2))
        assert mean(samples) > 5
    path = json.loads((src.parent / (name+"-lens.json")).read_text())
    assert len(path) == 37 and path[0] == path[-1]
    assert max(math.dist(a,b) for a,b in zip(path,path[1:])) < .105
