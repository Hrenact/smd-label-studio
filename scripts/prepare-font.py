from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

root = Path(__file__).resolve().parent.parent
font = TTFont(root / '.cache/NotoSansSC-VF.ttf')
font = instantiateVariableFont(font, {'wght': 500}, inplace=True)
opts = subset.Options()
opts.name_IDs = ['*']
sub = subset.Subsetter(options=opts)
chars = set()
for lo, hi in [(0x20, 0x024f), (0x2000, 0x206f), (0x2100, 0x214f), (0x3000, 0x303f), (0x3400, 0x9fff), (0xff00, 0xffef)]:
    chars.update(range(lo, hi + 1))
sub.populate(unicodes=chars)
sub.subset(font)
for record in font['name'].names:
    names = {1: 'SMD Label CJK', 2: 'Regular', 3: 'SMD Label CJK Regular 1.0', 4: 'SMD Label CJK Regular', 6: 'SMDLabelCJK-Regular'}
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
dest = root / 'assets/fonts/SMDLabelCJK-Regular.ttf'
font.save(dest)
print(f'{dest.name}: {dest.stat().st_size:,} bytes')
