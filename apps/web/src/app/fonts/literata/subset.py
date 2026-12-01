import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
# Google Fonts "latin", "cyrillic", "cyrillic-ext" to'plamlari (unicode-range) birlashmasi.
RANGES = "U+0000-00FF,U+0100-02BA,U+02BB-02BC,U+02BD-02FF,U+0300-036F,U+0400-045F,U+0460-052F,U+1C80-1C8A,U+1E00-1EFF,U+2000-206F,U+20A0-20C0,U+2113,U+2116,U+2122,U+2190-2199,U+2212,U+2215,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F,U+FEFF,U+FFFD"
def rng(spec):
    out=set()
    for part in spec.split(","):
        a,_,b=part[2:].partition("-"); out.update(range(int(a,16), int(b or a,16)+1))
    return out
for src, dst in [("Literata.ttf","Literata-Variable.woff2"),("Literata-Italic.ttf","Literata-Italic-Variable.woff2")]:
    f = TTFont(src)
    axes = {a.axisTag:(a.minValue,a.defaultValue,a.maxValue) for a in f["fvar"].axes}
    f = instancer.instantiateVariableFont(f, {"opsz": None})  # optik o'lcham — standart qiymatda (Google'dagi kabi)
    tmp = src + ".pinned.ttf"; f.save(tmp); f = TTFont(tmp)
    opts = subset.Options(); opts.layout_features=["*"]; opts.name_IDs=["*"]; opts.name_languages=["*"]; opts.notdef_outline=True; opts.flavor="woff2"
    sub = subset.Subsetter(opts); sub.populate(unicodes=rng(RANGES)); sub.subset(f)
    cmap=f.getBestCmap(); need=[0x02BB,0x02BC,0x049B,0x0493,0x04B3,0x045E,0x0451]
    f.flavor="woff2"; f.save(dst)
    print(dst, "axes before", axes, "after", [(a.axisTag,a.minValue,a.maxValue) for a in f["fvar"].axes], "missing", [hex(c) for c in need if c not in cmap])
