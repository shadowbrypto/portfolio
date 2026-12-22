"""The owner's handwriting, made into the book's four nibs.

    uv run --no-project --with fonttools --with brotli --with skia-pathops tools/handwriting/make-nibs.py

Reads my-handwriting.woff2 (one width, as it was traced; first-tracing.woff2 is an earlier tracing of the same
hand, for the few characters this one broke) and writes public/paper/handwriting-{ef,f,m,b}.woff2.
No letter is drawn here: F is the owner's outline as it is, the others are the same outline with the
line made finer or broader by the same amount all round, which is what another nib does.

What the hand has no letter for (a dash, a plus, an accent) is lent by Caveat (caveat-latin-wght-normal.woff2,
SIL OFL 1.1), written to caveat-lent.woff2 with those characters only. When the hand is traced again with more
characters, run this again: each one it has is no longer lent.
"""
from copy import deepcopy
from pathlib import Path

import pathops
from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public" / "paper"

# The hand is written larger than the book's sizes expect: a bigger em makes it smaller, and changes no outline.
EM = 1075
# The line of the page, as shares of an em: the same as the font that stands in for missing characters,
# so a dash from that one sits on the same line.
ASCENT, DESCENT = 0.96, 0.30
# The tracing gave the space half an em, whatever the hand does.
SPACE = 308
# Marks the tracing put off the line: how far each is moved up or down.
MOVED = {"period": -45, "colon": -60}
# The tracing gave the j the whole width of its tail: it is let in under the letter before it.
TUCKED = {"j": 80}
# Joined pairs that do not read (the t has lost its bar): the two letters are written apart instead.
APART = {"t_h"}
# Second shapes (written when a letter is doubled) whose tracing is broken or reads as another letter: the first
# shape is written twice instead.
NOT_VARIED = {"b", "f", "h", "l", "r"}
# Characters this tracing broke, taken whole from the owner's first tracing, and the em that one was fitted to.
FROM_FIRST, FIRST_EM = {"three"}, 1150
# An apostrophe is a comma written high. Used only while the tracing has none of its own.
APOSTROPHE = {0x27: "quotesingle", 0x2019: "quoteright"}
RAISED = 550
# Caveat's letters lean to the right of the room they are given; the hand's stand in the middle of theirs.
LENT_LEFT = 65
# How much wider the line gets in all (font units), and the weight the book asks for it by.
NIBS = {"ef": (400, -12), "f": (500, 0), "m": (600, 8), "b": (700, 17)}


def outline(glyphs, name):
    path = pathops.Path()
    glyphs[name].draw(path.getPen(glyphSet=glyphs))
    path.simplify(fix_winding=True, keep_starting_points=False)
    return path


def open_hand():
    """The tracing, with what it lacks put together from what it has."""
    font = TTFont(HERE / "my-handwriting.woff2")
    glyf, widths = font["glyf"], font["hmtx"]
    first = TTFont(HERE / "first-tracing.woff2")
    for name in FROM_FIRST:
        glyph, scale = deepcopy(first["glyf"][name]), EM / FIRST_EM
        glyph.coordinates.scale((scale, scale))
        glyph.coordinates.toInt()
        glyf[name], widths[name] = glyph, tuple(round(n * scale) for n in first["hmtx"][name])
    for code, name in APOSTROPHE.items():
        if code in font.getBestCmap():
            continue
        mark = deepcopy(glyf["comma"])
        mark.coordinates.translate((0, RAISED))
        font.setGlyphOrder(font.getGlyphOrder() + [name])
        glyf.glyphOrder = font.getGlyphOrder()
        glyf[name], widths[name] = mark, widths["comma"]
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name
    for lookup in font["GSUB"].table.LookupList.Lookup:
        for part in lookup.SubTable:
            for start, pairs in list(getattr(part, "ligatures", {}).items()):
                part.ligatures[start] = [pair for pair in pairs if pair.LigGlyph not in APART]
                if not part.ligatures[start]:
                    del part.ligatures[start]
            if hasattr(part, "ChainSubRuleSet"):
                kept = [(g, r) for g, r in zip(part.Coverage.glyphs, part.ChainSubRuleSet) if g not in NOT_VARIED]
                part.Coverage.glyphs, part.ChainSubRuleSet = [g for g, _ in kept], [r for _, r in kept]
                part.ChainSubRuleSetCount = len(kept)
    return font


def rewrite(path, wider):
    """The same outline with its line `wider` units broader, half of it on each side."""
    if not wider:
        return path
    rim = pathops.Path(path)
    rim.stroke(abs(wider), pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    rim.convertConicsToQuads()
    how = pathops.PathOp.UNION if wider > 0 else pathops.PathOp.DIFFERENCE
    done = pathops.op(path, rim, how, fix_winding=True)
    done.convertConicsToQuads()
    return done


for nib, (weight, wider) in NIBS.items():
    font = open_hand()
    glyphs, glyf, widths = font.getGlyphSet(), font["glyf"], font["hmtx"]
    drawn = {}
    for name in font.getGlyphOrder():
        path = outline(glyphs, name)
        if not list(path.segments):
            continue
        path = rewrite(path, wider)
        pen = TTGlyphPen(None)
        path.draw(Cu2QuPen(pen, max_err=0.6, reverse_direction=False))
        glyph = pen.glyph()
        glyph.coordinates.translate((-TUCKED.get(name, 0), MOVED.get(name, 0)))
        glyph.coordinates.toInt()
        drawn[name] = glyph
    for name, glyph in drawn.items():
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        widths[name] = (widths[name][0] - TUCKED.get(name, 0), glyph.xMin)
    for name in {font.getBestCmap()[0x20], font.getBestCmap()[0xA0]}:
        widths[name] = (SPACE, 0)

    font["head"].unitsPerEm = EM
    up, down = round(ASCENT * EM), round(DESCENT * EM)
    hhea, os2 = font["hhea"], font["OS/2"]
    hhea.ascent, hhea.descent, hhea.lineGap = up, -down, 0
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = up, -down, 0
    os2.usWinAscent, os2.usWinDescent = up, down
    os2.usWeightClass = weight
    for record in font["name"].names:
        text = {1: f"Handwriting {nib.upper()}", 4: f"Handwriting {nib.upper()}", 6: f"Handwriting-{nib.upper()}"}.get(record.nameID)
        if text:
            record.string = text
    font.flavor = "woff2"
    font.save(OUT / f"handwriting-{nib}.woff2")
    print(nib, weight, (OUT / f"handwriting-{nib}.woff2").stat().st_size)

# The lent characters.
hand = set(open_hand().getBestCmap())
lent = TTFont(HERE / "caveat-latin-wght-normal.woff2")
picker = subset.Subsetter(subset.Options(layout_features=["kern", "mark", "mkmk"], notdef_outline=True))
picker.populate(unicodes=set(lent.getBestCmap()) - hand)
picker.subset(lent)
glyf, widths = lent["glyf"], lent["hmtx"]
for name in lent.getGlyphOrder():
    glyph = glyf[name]
    if not glyph.isComposite() and glyph.numberOfContours > 0:
        glyph.coordinates.translate((-LENT_LEFT, 0))
for name in lent.getGlyphOrder():
    glyph = glyf[name]
    glyph.recalcBounds(glyf)
    if glyph.numberOfContours:
        widths[name] = (widths[name][0], glyph.xMin)
lent.flavor = "woff2"
lent.save(OUT / "caveat-lent.woff2")
print("lent", len(lent.getBestCmap()), (OUT / "caveat-lent.woff2").stat().st_size)
