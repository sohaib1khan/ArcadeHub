#!/usr/bin/env python3
"""Draw illustrated 640×360 thumbnails for first-party games (replaces flat color stubs)."""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 640, 360
ROOT = Path(__file__).resolve().parent.parent / "games"


def font(size: int) -> ImageFont.ImageFont:
    for name in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if Path(name).exists():
            return ImageFont.truetype(name, size)
    return ImageFont.load_default()


TITLE = font(36)
SMALL = font(18)


def bg(draw: ImageDraw.ImageDraw, c1: tuple[int, int, int], c2: tuple[int, int, int]) -> None:
    for y in range(H):
        t = y / (H - 1)
        r = int(c1[0] + (c2[0] - c1[0]) * t)
        g = int(c1[1] + (c2[1] - c1[1]) * t)
        b = int(c1[2] + (c2[2] - c1[2]) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b))


def label(draw: ImageDraw.ImageDraw, text: str, accent: tuple[int, int, int] = (255, 225, 77)) -> None:
    draw.rounded_rectangle((24, H - 78, W - 24, H - 24), radius=12, fill=(11, 13, 18))
    draw.text((40, H - 68), text, font=TITLE, fill=accent)


def save(img: Image.Image, slug: str) -> None:
    out = ROOT / slug / "thumbnail.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("wrote", out)


def hello() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (8, 20, 40), (20, 60, 90))
    d.ellipse((220, 80, 300, 160), fill=(34, 228, 255))
    d.ellipse((340, 80, 420, 160), fill=(255, 225, 77))
    d.rounded_rectangle((250, 150, 390, 210), radius=20, fill=(245, 247, 250))
    d.text((268, 162), "SDK", font=TITLE, fill=(11, 13, 18))
    label(d, "Hello Game")
    save(img, "hello-game")


def snake() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (6, 18, 28), (10, 40, 55))
    for x in range(0, W, 24):
        d.line([(x, 0), (x, H)], fill=(20, 50, 70))
    for y in range(0, H, 24):
        d.line([(0, y), (W, y)], fill=(20, 50, 70))
    pts = [
        (80, 200), (104, 200), (128, 200), (152, 200), (176, 200),
        (200, 176), (224, 176), (248, 176), (272, 152), (296, 152), (320, 152),
    ]
    for i, (x, y) in enumerate(pts):
        col = (34, 228, 255) if i < len(pts) - 1 else (255, 225, 77)
        d.rounded_rectangle((x, y, x + 22, y + 22), radius=6, fill=col)
    d.ellipse((360, 140, 388, 168), fill=(255, 77, 109))
    label(d, "Snake")
    save(img, "snake")


def brick_breaker() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (25, 18, 8), (55, 40, 12))
    colors = [(255, 225, 77), (34, 228, 255), (255, 107, 61), (157, 125, 255), (125, 255, 179)]
    for row in range(5):
        for col in range(10):
            x0 = 40 + col * 56
            y0 = 40 + row * 28
            d.rounded_rectangle((x0, y0, x0 + 50, y0 + 22), radius=4, fill=colors[(row + col) % len(colors)])
    d.ellipse((310, 200, 334, 224), fill=(245, 247, 250))
    d.rounded_rectangle((270, 300, 370, 318), radius=8, fill=(34, 228, 255))
    label(d, "Brick Breaker")
    save(img, "brick-breaker")


def connect_four() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (8, 16, 40), (20, 40, 90))
    d.rounded_rectangle((120, 40, 520, 300), radius=16, fill=(30, 70, 190))
    for r in range(6):
        for c in range(7):
            cx = 150 + c * 52
            cy = 70 + r * 40
            filled = (r + c) % 3 != 0 and r > 1
            if filled:
                col = (255, 225, 77) if (r + c) % 2 == 0 else (255, 77, 109)
            else:
                col = (11, 13, 18)
            d.ellipse((cx - 16, cy - 16, cx + 16, cy + 16), fill=col)
    label(d, "Connect Four")
    save(img, "connect-four")


def checkers() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (30, 18, 12), (55, 30, 18))
    size = 36
    ox, oy = 176, 40
    for r in range(8):
        for c in range(8):
            light = (r + c) % 2 == 0
            x0 = ox + c * size
            y0 = oy + r * size
            d.rectangle((x0, y0, x0 + size, y0 + size), fill=(232, 213, 181) if light else (91, 58, 41))
            if not light and r < 3:
                d.ellipse((x0 + 6, y0 + 6, x0 + size - 6, y0 + size - 6), fill=(20, 20, 20), outline=(255, 225, 77), width=2)
            if not light and r > 4:
                d.ellipse((x0 + 6, y0 + 6, x0 + size - 6, y0 + size - 6), fill=(255, 77, 109), outline=(255, 225, 77), width=2)
    label(d, "Checkers")
    save(img, "checkers")


def chess() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (18, 28, 22), (40, 60, 45))
    size = 36
    ox, oy = 176, 40
    for r in range(8):
        for c in range(8):
            light = (r + c) % 2 == 0
            x0 = ox + c * size
            y0 = oy + r * size
            d.rectangle((x0, y0, x0 + size, y0 + size), fill=(238, 226, 199) if light else (107, 143, 113))
    for c, g in enumerate(["♜", "♞", "♝", "♛", "♚", "♝", "♞", "♜"]):
        d.text((ox + c * size + 6, oy + 2), g, font=SMALL, fill=(20, 20, 20))
    for c in range(8):
        d.text((ox + c * size + 10, oy + size + 4), "♟", font=SMALL, fill=(20, 20, 20))
    for c in range(8):
        d.text((ox + c * size + 10, oy + 6 * size + 4), "♙", font=SMALL, fill=(250, 250, 250))
    for c, g in enumerate(["♖", "♘", "♗", "♕", "♔", "♗", "♘", "♖"]):
        d.text((ox + c * size + 6, oy + 7 * size + 2), g, font=SMALL, fill=(250, 250, 250))
    label(d, "Chess")
    save(img, "chess")


def neon_brawl() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (40, 8, 18), (12, 4, 8))
    d.ellipse((470, 40, 540, 110), fill=(255, 220, 170, 40))
    d.polygon([(40, 300), (600, 300), (560, 330), (80, 330)], fill=(42, 16, 22))

    def fighter(x: int, color: tuple[int, int, int], facing: int = 1) -> None:
        d.ellipse((x - 14, 140, x + 14, 168), fill=(240, 200, 168))
        d.rectangle((x - 16, 168, x + 16, 250), fill=color)
        d.rectangle((x - 16, 236, x + 16, 242), fill=(255, 225, 77))
        ax0 = x + facing * 16
        ax1 = x + facing * 56
        d.rectangle((min(ax0, ax1), 190, max(ax0, ax1), 205), fill=(255, 255, 255))
        d.rectangle((x - 14, 250, x - 2, 300), fill=color)
        d.rectangle((x + 2, 250, x + 14, 300), fill=color)

    fighter(220, (34, 228, 255), 1)
    fighter(420, (255, 77, 46), -1)
    for i in range(10):
        ang = i * math.pi / 5
        cx = 320 + math.cos(ang) * 30
        cy = 210 + math.sin(ang) * 18
        d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=(255, 42, 74))
    d.rectangle((40, 24, 260, 42), fill=(40, 20, 24))
    d.rectangle((40, 24, 200, 42), fill=(34, 228, 255))
    d.rectangle((380, 24, 600, 42), fill=(40, 20, 24))
    d.rectangle((440, 24, 600, 42), fill=(255, 77, 46))
    label(d, "Neon Kombat", accent=(255, 60, 90))
    save(img, "neon-brawl")


def card_clash() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (12, 60, 40), (6, 24, 16))
    d.rounded_rectangle((60, 40, 580, 300), radius=24, fill=(15, 100, 62))
    # Two face-up cards
    for i, (x, suit, color) in enumerate(((180, "A♠", (20, 20, 20)), (360, "K♥", (214, 40, 57)))):
        d.rounded_rectangle((x, 80, x + 110, 240), radius=12, fill=(247, 241, 227), outline=(210, 200, 170), width=3)
        d.text((x + 14, 92), suit, font=TITLE, fill=color)
        d.text((x + 30, 140), suit[-1], font=font(54), fill=color)
    d.ellipse((300, 150, 340, 190), fill=(255, 225, 77))
    d.text((308, 158), "VS", font=SMALL, fill=(11, 13, 18))
    label(d, "Card Clash", accent=(125, 255, 179))
    save(img, "card-clash")


def godot_hello() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (12, 24, 40), (30, 60, 90))
    d.polygon([(320, 70), (400, 200), (240, 200)], fill=(71, 140, 191))
    d.rounded_rectangle((200, 230, 440, 280), radius=12, fill=(11, 13, 18))
    d.text((230, 242), "arcade.player", font=SMALL, fill=(34, 228, 255))
    label(d, "Godot Hello", accent=(71, 140, 191))
    save(img, "godot-hello")


def quest_town() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (20, 40, 30), (40, 80, 55))
    d.rectangle((0, 200, W, 260), fill=(194, 163, 107))
    d.rectangle((60, 120, 160, 220), fill=(107, 79, 58))
    d.polygon([(60, 120), (110, 70), (160, 120)], fill=(160, 60, 50))
    d.rectangle((420, 110, 560, 220), fill=(90, 110, 140))
    d.polygon([(420, 110), (490, 60), (560, 110)], fill=(70, 90, 120))
    d.ellipse((280, 180, 360, 240), fill=(34, 180, 200))
    d.ellipse((300, 195, 340, 225), fill=(180, 240, 255))
    for x in (200, 240, 520, 580):
        d.ellipse((x, 150, x + 36, 186), fill=(74, 163, 90))
        d.rectangle((x + 14, 186, x + 22, 210), fill=(90, 60, 40))
    d.ellipse((250, 210, 270, 230), fill=(34, 228, 255))
    d.ellipse((310, 215, 330, 235), fill=(255, 122, 217))
    for hx, hy in ((90, 270), (120, 280), (150, 275)):
        d.ellipse((hx, hy, hx + 12, hy + 12), fill=(157, 255, 122))
    label(d, "Quest Town", accent=(125, 255, 179))
    save(img, "quest-town")


def table_pool() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (10, 40, 24), (6, 18, 12))
    d.rounded_rectangle((70, 50, 570, 290), radius=20, fill=(18, 110, 60), outline=(90, 50, 20), width=10)
    for cx, cy in ((95, 75), (545, 75), (95, 265), (545, 265), (320, 60), (320, 280)):
        d.ellipse((cx - 12, cy - 12, cx + 12, cy + 12), fill=(10, 10, 10))
    balls = [
        (220, 160, (255, 255, 255)),
        (300, 150, (255, 200, 40)),
        (330, 175, (40, 90, 220)),
        (360, 145, (220, 40, 40)),
        (390, 170, (40, 160, 80)),
    ]
    for x, y, col in balls:
        d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=col, outline=(20, 20, 20), width=2)
    d.line([(220, 160), (160, 200)], fill=(200, 160, 80), width=4)
    label(d, "Table Pool", accent=(125, 255, 179))
    save(img, "table-pool")


def go_fish() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (20, 50, 90), (8, 20, 40))
    for x, txt, col in (
        (150, "Q♥", (214, 40, 57)),
        (250, "Q♠", (20, 20, 20)),
        (350, "Q♦", (214, 40, 57)),
        (450, "Q♣", (20, 20, 20)),
    ):
        d.rounded_rectangle((x, 90, x + 90, 230), radius=10, fill=(247, 241, 227), outline=(180, 170, 150), width=2)
        d.text((x + 12, 105), txt, font=TITLE, fill=col)
    label(d, "Go Fish", accent=(120, 200, 255))
    save(img, "go-fish")


def uno_duel() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (40, 10, 10), (15, 5, 5))
    colors = [(220, 50, 50), (40, 140, 60), (40, 90, 220), (240, 190, 40)]
    for i, col in enumerate(colors):
        x = 140 + i * 90
        d.rounded_rectangle((x, 90, x + 80, 220), radius=12, fill=col, outline=(255, 255, 255), width=3)
        d.text((x + 22, 130), str(i + 3), font=TITLE, fill=(255, 255, 255))
    label(d, "UNO Duel", accent=(255, 120, 100))
    save(img, "uno-duel")


def dragon_duel() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (40, 10, 55), (12, 4, 20))
    d.rounded_rectangle((90, 60, 250, 250), radius=14, fill=(70, 20, 90), outline=(255, 225, 77), width=3)
    d.polygon([(140, 100), (200, 100), (220, 160), (170, 200), (120, 160)], fill=(255, 100, 60))
    d.text((110, 210), "ATK 2400", font=SMALL, fill=(255, 225, 77))
    d.rounded_rectangle((390, 60, 550, 250), radius=14, fill=(20, 40, 90), outline=(120, 200, 255), width=3)
    d.ellipse((430, 110, 510, 180), fill=(100, 180, 255))
    d.text((410, 210), "DEF 2000", font=SMALL, fill=(120, 200, 255))
    d.text((290, 140), "VS", font=TITLE, fill=(255, 225, 77))
    label(d, "Dragon Duel", accent=(200, 120, 255))
    save(img, "dragon-duel")


def lane_bowling() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (40, 24, 12), (18, 10, 6))
    d.polygon([(220, 40), (420, 40), (520, 320), (120, 320)], fill=(180, 130, 70))
    d.ellipse((300, 200, 340, 240), fill=(245, 245, 245), outline=(40, 40, 40), width=2)
    for i in range(4):
        x = 280 + i * 22
        d.ellipse((x, 70, x + 18, 110), fill=(250, 250, 250), outline=(60, 60, 60))
    label(d, "Lane Bowling", accent=(255, 200, 120))
    save(img, "lane-bowling")


def pitch_soccer() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (20, 60, 30), (10, 30, 16))
    d.rounded_rectangle((80, 40, 560, 300), radius=8, fill=(40, 130, 60), outline=(255, 255, 255), width=3)
    d.ellipse((290, 140, 350, 200), outline=(255, 255, 255), width=2)
    d.ellipse((310, 160, 330, 180), fill=(245, 245, 245))
    d.ellipse((200, 150, 230, 180), fill=(34, 228, 255))
    d.ellipse((420, 150, 450, 180), fill=(255, 225, 77))
    label(d, "Pitch Soccer", accent=(125, 255, 179))
    save(img, "pitch-soccer")


def court_tennis() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (20, 50, 40), (10, 24, 18))
    d.rounded_rectangle((120, 40, 520, 300), radius=6, fill=(50, 140, 90), outline=(255, 255, 255), width=3)
    d.line([(320, 40), (320, 300)], fill=(255, 255, 255), width=2)
    d.rounded_rectangle((280, 260, 360, 275), radius=4, fill=(34, 228, 255))
    d.rounded_rectangle((280, 60, 360, 75), radius=4, fill=(255, 120, 80))
    d.ellipse((310, 160, 330, 180), fill=(255, 225, 77))
    label(d, "Court Tennis", accent=(120, 255, 200))
    save(img, "court-tennis")


def neon_kart() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (8, 20, 40), (4, 8, 18))
    # perspective road
    d.polygon([(80, 300), (560, 300), (400, 80), (240, 80)], fill=(40, 50, 70))
    for i in range(8):
        y0 = 90 + i * 26
        col = (255, 225, 77) if i % 2 == 0 else (34, 228, 255)
        d.rectangle((320 - 6, y0, 320 + 6, y0 + 14), fill=col)
    # karts
    d.ellipse((280, 240, 340, 280), fill=(34, 228, 255))
    d.rectangle((290, 220, 330, 250), fill=(34, 228, 255))
    d.ellipse((360, 200, 400, 230), fill=(255, 107, 61))
    label(d, "Neon Kart Rally", accent=(34, 228, 255))
    save(img, "neon-kart")


def barrel_ascent() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (30, 18, 12), (12, 8, 6))
    for y in (80, 140, 200, 260):
        d.rectangle((100, y, 540, y + 14), fill=(90, 70, 50))
        d.rectangle((160, y - 40, 172, y), fill=(70, 55, 40))
        d.rectangle((460, y - 40, 472, y), fill=(70, 55, 40))
    # ape
    d.ellipse((280, 40, 360, 100), fill=(120, 70, 40))
    d.rectangle((300, 90, 340, 130), fill=(100, 55, 30))
    # player
    d.ellipse((200, 230, 224, 254), fill=(255, 200, 150))
    d.rectangle((204, 252, 220, 280), fill=(34, 180, 220))
    # barrel
    d.ellipse((400, 150, 430, 180), fill=(160, 90, 40), outline=(80, 40, 10), width=2)
    label(d, "Barrel Ascent", accent=(255, 180, 100))
    save(img, "barrel-ascent")


def wonder_duel() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (48, 32, 18), (18, 12, 8))
    # pyramid of cards
    rows = [2, 3, 4, 5]
    colors = [(192, 57, 43), (30, 157, 87), (45, 108, 181), (165, 107, 50), (212, 160, 23)]
    for r, n in enumerate(rows):
        for c in range(n):
            x = 250 + (c - (n - 1) / 2) * 36
            y = 36 + r * 48
            d.rounded_rectangle((x, y, x + 30, y + 42), radius=3, fill=colors[(r + c) % len(colors)], outline=(246, 239, 226))
    # monuments
    d.polygon([(70, 250), (100, 150), (130, 250)], fill=(230, 190, 110))
    d.rectangle((460, 160, 500, 250), fill=(196, 150, 80))
    d.polygon([(450, 160), (480, 120), (510, 160)], fill=(240, 210, 140))
    d.rectangle((530, 180, 575, 250), fill=(140, 160, 184))
    label(d, "Wonder Duel", accent=(240, 195, 106))
    save(img, "wonder-duel")


def mosaic_plaza() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (16, 40, 64), (10, 18, 32))
    tiles = [(232, 93, 76), (58, 160, 232), (240, 180, 41), (60, 186, 122)]
    centers = [(180, 130), (300, 90), (420, 130), (300, 180)]
    for cx, cy in centers:
        d.ellipse((cx - 48, cy - 48, cx + 48, cy + 48), fill=(200, 196, 184))
        for i, col in enumerate(tiles):
            ox = -16 if i % 2 == 0 else 16
            oy = -16 if i < 2 else 16
            d.ellipse((cx + ox - 12, cy + oy - 12, cx + ox + 12, cy + oy + 12), fill=col)
    # pattern wall
    for r in range(4):
        for c in range(4):
            x0 = 490 + c * 28
            y0 = 70 + r * 28
            d.rounded_rectangle((x0, y0, x0 + 24, y0 + 24), radius=4, fill=tiles[(r + c) % 4])
    label(d, "Mosaic Plaza", accent=(240, 180, 41))
    save(img, "mosaic-plaza")


def twin_cockpit() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (8, 14, 24), (4, 8, 14))
    # runway
    d.polygon([(250, 300), (390, 300), (360, 70), (280, 70)], fill=(28, 40, 56))
    for i in range(8):
        y = 90 + i * 24
        col = (255, 90, 50) if i % 2 == 0 else (255, 204, 102)
        d.rectangle((308, y, 318, y + 10), fill=col)
        d.rectangle((322, y, 332, y + 10), fill=col)
    # plane
    d.polygon([(300, 150), (340, 150), (320, 110)], fill=(244, 244, 238))
    d.polygon([(250, 155), (390, 155), (320, 140)], fill=(220, 226, 234))
    # dice
    for i, n in enumerate(("4", "6", "2", "5")):
        x = 70 + i * 58
        d.rounded_rectangle((x, 180, x + 48, 228), radius=6, fill=(244, 239, 228))
        d.text((x + 14, 188), n, font=TITLE, fill=(20, 16, 12))
    # instruments
    d.rounded_rectangle((430, 190, 600, 250), radius=10, fill=(24, 36, 52), outline=(255, 204, 102))
    d.ellipse((450, 202, 486, 238), outline=(61, 255, 154), width=4)
    d.ellipse((510, 202, 546, 238), outline=(255, 204, 102), width=4)
    label(d, "Twin Cockpit", accent=(255, 204, 102))
    save(img, "twin-cockpit")


def outbreak_unit() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (18, 24, 40), (48, 28, 24))
    nodes = [
        (120, 150, (225, 90, 60)),
        (200, 230, (225, 90, 60)),
        (280, 140, (30, 180, 170)),
        (380, 200, (30, 180, 170)),
        (470, 120, (150, 110, 230)),
        (540, 210, (150, 110, 230)),
    ]
    for i in range(len(nodes) - 1):
        d.line([nodes[i][:2], nodes[i + 1][:2]], fill=(170, 186, 204), width=4)
    d.line([(120, 150), (380, 200)], fill=(170, 186, 204), width=4)
    d.line([(280, 140), (470, 120)], fill=(170, 186, 204), width=4)
    for x, y, col in nodes:
        d.ellipse((x - 22, y - 22, x + 22, y + 22), fill=col, outline=(255, 225, 77), width=3)
        d.rectangle((x - 8, y - 34, x + 8, y - 18), fill=col)
    d.polygon([(150, 250), (166, 220), (182, 250)], fill=(255, 225, 77))
    d.ellipse((400, 70, 430, 100), fill=(126, 255, 180))
    label(d, "Outbreak Unit", accent=(255, 160, 90))
    save(img, "outbreak-unit")


def tide_spirits() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (8, 50, 78), (4, 20, 36))
    d.ellipse((70, 40, 580, 250), fill=(18, 90, 78))
    d.polygon([(150, 150), (210, 70), (270, 150)], fill=(36, 140, 80))
    d.polygon([(300, 160), (360, 60), (420, 160)], fill=(48, 120, 64))
    d.ellipse((180, 120, 250, 170), fill=(47, 150, 190))
    d.polygon([(430, 130), (470, 80), (510, 130)], fill=(180, 90, 50))
    d.ellipse((520, 40, 590, 110), fill=(255, 236, 180))
    d.ellipse((100, 180, 128, 208), fill=(245, 245, 245))
    d.rectangle((240, 175, 270, 205), fill=(201, 132, 58))
    d.polygon([(340, 190), (352, 160), (364, 190)], fill=(255, 225, 77))
    d.polygon([(380, 190), (392, 160), (404, 190)], fill=(124, 240, 228))
    label(d, "Tide Spirits", accent=(215, 255, 230))
    save(img, "tide-spirits")


def crypt_march() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (28, 16, 18), (8, 6, 8))
    d.polygon([(80, 280), (180, 70), (460, 70), (560, 280)], fill=(54, 46, 42))
    for x in (140, 220, 300, 380, 460):
        d.rectangle((x, 110, x + 36, 250), fill=(74, 64, 56) if (x // 80) % 2 == 0 else (90, 78, 68))
    d.rectangle((250, 150, 290, 250), fill=(20, 16, 16))
    d.ellipse((200, 170, 236, 206), fill=(232, 213, 163))
    d.rectangle((208, 204, 228, 250), fill=(232, 213, 163))
    d.ellipse((400, 160, 440, 200), fill=(255, 122, 60))
    d.rectangle((410, 198, 432, 248), fill=(255, 122, 60))
    d.rectangle((330, 130, 370, 210), fill=(196, 59, 59))
    d.rounded_rectangle((70, 200, 130, 270), radius=8, fill=(42, 26, 22), outline=(255, 177, 90), width=3)
    d.rounded_rectangle((500, 190, 570, 270), radius=8, fill=(42, 26, 22), outline=(126, 200, 255), width=3)
    label(d, "Crypt March", accent=(255, 177, 90))
    save(img, "crypt-march")


def nest_siege() -> None:
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    bg(d, (110, 170, 220), (60, 120, 170))
    # ground
    d.rectangle((0, 260, W, H), fill=(70, 140, 70))
    # sling
    d.line([(120, 280), (140, 160), (160, 280)], fill=(90, 50, 25), width=8)
    # bird
    d.ellipse((100, 150, 140, 190), fill=(220, 50, 50))
    # tower
    d.rectangle((400, 160, 430, 260), fill=(180, 130, 70))
    d.rectangle((470, 160, 500, 260), fill=(180, 130, 70))
    d.rectangle((400, 140, 500, 165), fill=(150, 100, 50))
    # grub
    d.ellipse((430, 220, 470, 255), fill=(80, 190, 60))
    label(d, "Nest Siege", accent=(255, 200, 60))
    save(img, "nest-siege")


if __name__ == "__main__":
    hello()
    snake()
    brick_breaker()
    connect_four()
    checkers()
    chess()
    neon_brawl()
    quest_town()
    godot_hello()
    card_clash()
    table_pool()
    go_fish()
    uno_duel()
    dragon_duel()
    lane_bowling()
    pitch_soccer()
    court_tennis()
    neon_kart()
    barrel_ascent()
    nest_siege()
    outbreak_unit()
    tide_spirits()
    crypt_march()
    wonder_duel()
    mosaic_plaza()
    twin_cockpit()
    print("all thumbnails done")
