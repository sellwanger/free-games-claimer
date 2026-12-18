# Draws assets/logo-fork.png (fork logo, 1024x1024, transparent corners).
# Needs cairocffi and the fonts "Archivo Black" and "Fira Sans".
# Run: python3 assets/logo-fork.py assets/logo-fork.png
#      python3 assets/logo-fork.py <out.png> icon   (square app icon, no text;
#      the assets/icon-*.png sizes and favicon.ico are scaled from it)
import math, sys, cairocffi as cairo

S = 1024
NAVY_A, NAVY_B = (0.125, 0.169, 0.306), (0.075, 0.098, 0.188)
TEAL_A, TEAL_B = (0.38, 0.86, 0.69), (0.18, 0.62, 0.50)
PINK, PINK_D = (0.914, 0.271, 0.376), (0.72, 0.17, 0.27)
INK = (0.086, 0.114, 0.208)
WHITE = (0.96, 0.97, 1.0)

def rrect(c, x, y, w, h, r):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    c.close_path()

def pad_path(c):
    # body + two grips; nonzero winding fills the union
    rrect(c, 252, 380, 520, 230, 115)
    c.new_sub_path(); c.arc(338, 560, 112, 0, 2 * math.pi)
    c.new_sub_path(); c.arc(686, 560, 112, 0, 2 * math.pi)

def badge(c, x, y, size, radius, border=True):
    rrect(c, x, y, size, size, radius)
    g = cairo.LinearGradient(0, y, 0, y + size)
    g.add_color_stop_rgb(0, *NAVY_A); g.add_color_stop_rgb(1, *NAVY_B)
    c.set_source(g)
    if border:
        c.fill_preserve()
        c.set_source_rgba(1, 1, 1, 0.09); c.set_line_width(6); c.stroke()
    else:
        c.fill()

def art(c):
    # soft glow behind the pad
    rg = cairo.RadialGradient(512, 500, 20, 512, 500, 380)
    rg.add_color_stop_rgba(0, *TEAL_A, 0.22); rg.add_color_stop_rgba(1, *TEAL_A, 0)
    c.set_source(rg); c.arc(512, 500, 380, 0, 2 * math.pi); c.fill()

    # pad shadow
    c.save(); c.translate(0, 14); pad_path(c); c.set_source_rgba(0, 0, 0, 0.30); c.fill(); c.restore()

    # pad body
    pad_path(c)
    g = cairo.LinearGradient(0, 380, 0, 672)
    g.add_color_stop_rgb(0, *TEAL_A); g.add_color_stop_rgb(1, *TEAL_B)
    c.set_source(g); c.fill()

    # ribbon band, clipped to the pad
    c.save(); pad_path(c); c.clip()
    c.rectangle(512 - 30, 300, 60, 420); c.set_source_rgb(*PINK); c.fill()
    c.rectangle(512 - 30, 300, 9, 420); c.set_source_rgba(1, 1, 1, 0.18); c.fill()
    c.restore()

    # d-pad
    c.set_source_rgb(*INK)
    rrect(c, 330, 452, 120, 40, 10); c.fill()
    rrect(c, 370, 412, 40, 120, 10); c.fill()
    # face buttons
    for dx, dy in ((0, -42), (42, 0), (0, 42), (-42, 0)):
        c.arc(668 + dx, 472 + dy, 21, 0, 2 * math.pi); c.fill()

    # bow
    c.set_source_rgb(*PINK)
    for side in (-1, 1):
        c.save(); c.translate(512 + side * 62, 350); c.rotate(side * -0.38); c.scale(78, 46)
        c.arc(0, 0, 1, 0, 2 * math.pi); c.restore(); c.fill()
    c.set_source_rgb(*PINK_D)
    for side in (-1, 1):
        c.save(); c.translate(512 + side * 62, 350); c.rotate(side * -0.38); c.scale(34, 18)
        c.arc(0, 0, 1, 0, 2 * math.pi); c.restore(); c.fill()
    # tails
    c.set_source_rgb(*PINK)
    for side in (-1, 1):
        c.move_to(512 + side * 8, 360); c.line_to(512 + side * 92, 436); c.line_to(512 + side * 70, 452); c.line_to(512 + side * 52, 430); c.line_to(512 + side * 30, 450); c.line_to(512 + side * 2, 380); c.close_path(); c.fill()
    c.arc(512, 352, 30, 0, 2 * math.pi); c.set_source_rgb(*PINK_D); c.fill()
    c.arc(512, 348, 22, 0, 2 * math.pi); c.set_source_rgb(*PINK); c.fill()


def draw(path, mode='logo'):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    c = cairo.Context(surf)
    c.set_antialias(cairo.ANTIALIAS_BEST)

    if mode == 'icon':
        # app icon / favicon: badge fills the canvas, no text, art enlarged
        badge(c, 0, 0, S, 230, border=False)
        c.save(); c.translate(512, 524); c.scale(1.33, 1.33); c.translate(-512, -471)
        art(c)
        c.restore()
        surf.write_to_png(path)
        return

    badge(c, 64, 64, 896, 190)
    c.save(); c.translate(0, -34)
    art(c)
    c.restore()

    # text
    def centered(text, family, weight, size, y, rgb, spacing=0, maxw=760):
        c.select_font_face(family, cairo.FONT_SLANT_NORMAL, weight)
        c.set_font_size(size)
        w = sum(c.text_extents(ch)[4] for ch in text) + spacing * (len(text) - 1)
        if w > maxw:
            size = size * maxw / w; c.set_font_size(size)
            w = sum(c.text_extents(ch)[4] for ch in text) + spacing * (len(text) - 1)
        x = 512 - w / 2
        c.set_source_rgb(*rgb)
        for ch in text:
            c.move_to(x, y); c.show_text(ch); x += c.text_extents(ch)[4] + spacing
    centered('FREE GAMES', 'Archivo Black', cairo.FONT_WEIGHT_NORMAL, 104, 786, WHITE, spacing=2)
    centered('CLAIMER', 'Fira Sans', cairo.FONT_WEIGHT_BOLD, 54, 862, TEAL_A, spacing=22)

    surf.write_to_png(path)

draw(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'logo')
