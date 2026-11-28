"""IL-Y driver ringtones with real instrument samples (2026-11-29, operator: «сделай мелодии звучащие»).

Original melodies written here, played by the GeneralUser GS SoundFont (free for commercial use, see its
LICENSE) through TinySoundFont. Usage: python3 render_sf.py <soundfont.sf2> <out-dir>
"""
import sys, os, wave
import numpy as np
import tinysoundfont as tsf

SR = 44100
NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def midi(n):
    return 12 * (int(n[-1]) + 1) + NOTE[n[:-1]]


class Song:
    def __init__(self, sf, bpm):
        self.sf, self.spb, self.ev, self.progs = sf, 60.0 / bpm, [], {}

    def prog(self, ch, preset, drums=False):
        self.progs[ch] = (preset, drums)

    def seq(self, ch, start, items, vel=100, legato=0.92):
        """items: (note or chord list or None for rest, beats)."""
        b = start
        for n, d in items:
            if n is not None:
                for x in (n if isinstance(n, list) else [n]):
                    k = midi(x) if isinstance(x, str) else x
                    self.ev.append((b, 1, ch, k, vel)); self.ev.append((b + d * legato, 0, ch, k, 0))
            b += d
        return b

    def hit(self, beat, key, vel=100):  # drums on channel 9
        self.ev.append((beat, 1, 9, key, vel)); self.ev.append((beat + 0.1, 0, 9, key, 0))

    def render(self, tail=2.0):
        s = tsf.Synth(samplerate=SR, gain=-3)
        sfid = s.sfload(self.sf)
        for ch, (p, dr) in self.progs.items():
            s.program_select(ch, sfid, 128 if dr else 0, p, is_drums=dr)
        ev = sorted(self.ev, key=lambda e: (e[0], e[1]))
        out, t = [], 0
        for beat, on, ch, k, v in ev:
            at = int(beat * self.spb * SR)
            if at > t:
                out.append(np.frombuffer(s.generate(at - t), dtype=np.float32).copy()); t = at
            (s.noteon(ch, k, v) if on else s.noteoff(ch, k))
        out.append(np.frombuffer(s.generate(int(tail * SR)), dtype=np.float32).copy())
        y = np.concatenate(out).reshape(-1, 2)
        y = y / (np.abs(y).max() + 1e-9) * 0.9
        nz = np.nonzero(np.abs(y).max(axis=1) > 2e-4)[0]
        y = y[: nz[-1] + 1]
        f = min(len(y), int(0.08 * SR)); y[-f:] *= np.linspace(1, 0, f)[:, None]
        return y


def drums_pop(s, bars, kick=(0, 2), snare=(1, 3), hat_eighths=True, start=0):
    for bar in range(bars):
        b0 = start + bar * 4
        for k in kick: s.hit(b0 + k, 36, 110)
        for n in snare: s.hit(b0 + n, 38, 95)
        if hat_eighths:
            for i in range(8): s.hit(b0 + i * 0.5, 42, 70 if i % 2 else 85)


def sunny(sf):  # «Солнечный»: marimba + steel drums, tropical pop, 112 bpm
    s = Song(sf, 112)
    s.prog(0, 12); s.prog(1, 114); s.prog(2, 33); s.prog(3, 24); s.prog(9, 0, True)
    mel = [('C5', .5), ('E5', .5), ('G5', .5), ('E5', .5), ('A5', 1), ('G5', .5), ('E5', .5),
           ('F5', .5), ('E5', .5), ('D5', .5), ('C5', .5), ('D5', 1.5), (None, .5),
           ('C5', .5), ('E5', .5), ('G5', .5), ('C6', .5), ('B5', .5), ('A5', .5), ('G5', 1),
           ('A5', .5), ('G5', .5), ('E5', .5), ('D5', .5), ('C5', 2)]
    s.seq(0, 0, mel, 110); s.seq(1, 0, mel, 70)
    for i, ch in enumerate(['C3', 'G2', 'A2', 'F2']):
        s.seq(2, i * 4, [(ch, 1.5), (ch, .5), (ch, 1), (ch, 1)], 100)
        tri = {'C3': ['C4', 'E4', 'G4'], 'G2': ['B3', 'D4', 'G4'], 'A2': ['A3', 'C4', 'E4'], 'F2': ['A3', 'C4', 'F4']}[ch]
        s.seq(3, i * 4, [(None, .5), (tri, .5)] * 4, 60, 0.6)
    s.seq(2, 16, [('C3', 2)], 100)
    drums_pop(s, 4); s.hit(16, 36, 110); s.hit(16, 49, 90)
    return s.render()


def coffee(sf):  # «Утренний кофе»: electric piano + vibraphone, smooth, 96 bpm
    s = Song(sf, 96)
    s.prog(0, 4); s.prog(1, 11); s.prog(2, 33); s.prog(9, 0, True)
    chords = [['D4', 'F4', 'A4', 'C5'], ['G3', 'B3', 'D4', 'F4'], ['C4', 'E4', 'G4', 'B4'], ['A3', 'C#4', 'E4', 'G4']]
    for i, c in enumerate(chords):
        s.seq(0, i * 4, [(c, 1.5), (c, .5), (None, .5), (c, 1.5)], 70)
    s.seq(2, 0, [('D2', 1.5), ('A2', .5), ('D3', 2), ('G2', 1.5), ('D3', .5), ('G2', 2), ('C3', 1.5), ('G2', .5), ('C3', 2), ('A2', 1.5), ('E2', .5), ('A2', 2), ('D2', 2)], 95)
    s.seq(1, 0, [('A5', .5), ('C6', .5), ('D6', 1), ('C6', .5), ('A5', .5), ('F5', 1),
                 ('G5', .5), ('B5', .5), ('D6', 1.5), (None, .5), ('F6', .5), ('E6', .5),
                 ('E6', 1), ('D6', .5), ('C6', .5), ('B5', .5), ('G5', 1.5),
                 ('A5', .5), ('C#6', .5), ('E6', 1), ('G6', 1), ('F6', .5), ('E6', .5), ('D6', 2.5)], 100)
    for bar in range(4):
        b0 = bar * 4; s.hit(b0, 36, 90); s.hit(b0 + 2.5, 36, 80); s.hit(b0 + 1, 37, 70); s.hit(b0 + 3, 37, 70)
        for i in range(4): s.hit(b0 + i + .5, 44, 55)
    return s.render(2.5)


def guitar(sf):  # «Гитара»: nylon guitar arpeggio + flute melody, 104 bpm
    s = Song(sf, 104)
    s.prog(0, 24); s.prog(1, 73); s.prog(2, 32); s.prog(9, 0, True)
    for i, (r, c) in enumerate([('E2', ['B3', 'E4', 'G4']), ('C3', ['C4', 'E4', 'G4']), ('G2', ['B3', 'D4', 'G4']), ('D3', ['A3', 'D4', 'F#4'])]):
        b0 = i * 4
        s.seq(0, b0, [(r, .5), (c[0], .5), (c[1], .5), (c[2], .5), (c[1], .5), (c[0], .5), (c[1], .5), (c[2], .5)], 90, 1.4)
        s.seq(2, b0, [(r, 2), (r, 1.5), (r, .5)], 85)
    s.seq(1, 1, [('B5', .5), ('G5', .5), ('E5', 1), ('G5', .5), ('C6', 1.5), ('B5', .5), ('G5', .5),
                 ('B5', 1), ('D6', .5), ('C6', .5), ('B5', .5), ('A5', 1.5), ('F#5', .5), ('A5', .5), ('E5', 2)], 105)
    s.seq(0, 16, [('E2', .5), (['B3', 'E4', 'G4', 'B4'], 2)], 95, 1.2)
    for bar in range(4):
        b0 = bar * 4
        for i in range(8): s.hit(b0 + i * .5, 69, 55 if i % 2 else 70)  # cabasa
        s.hit(b0 + 1, 75, 70); s.hit(b0 + 3, 75, 70)  # claves
    return s.render(2.5)


def orchestra(sf):  # «Оркестр»: pizzicato strings + glockenspiel + string pad, bright, 120 bpm
    s = Song(sf, 120)
    s.prog(0, 45); s.prog(1, 9); s.prog(2, 48); s.prog(3, 45); s.prog(9, 0, True)
    mel = [('G5', .5), ('G5', .5), ('D6', .5), ('D6', .5), ('E6', .5), ('C6', .5), ('D6', 1),
           ('B5', .5), ('G5', .5), ('A5', .5), ('B5', .5), ('C6', 1), ('A5', 1),
           ('G5', .5), ('B5', .5), ('D6', .5), ('G6', .5), ('F#6', .5), ('E6', .5), ('D6', 1),
           ('E6', .5), ('C6', .5), ('A5', .5), ('F#5', .5), ('G5', 2)]
    s.seq(0, 0, mel, 105, 0.5); s.seq(1, 0, mel, 80, 0.5)
    pads = [['G3', 'B3', 'D4'], ['E3', 'G3', 'B3'], ['C3', 'E3', 'G3'], ['D3', 'F#3', 'A3']]
    for i, p in enumerate(pads):
        s.seq(2, i * 4, [(p, 4)], 55, 1.0)
        s.seq(3, i * 4, [(p[0].replace('3', '2'), 1), (p[2].replace('3', '2'), 1)] * 2, 85, 0.5)
    s.seq(2, 16, [(['G3', 'B3', 'D4', 'G4'], 2)], 65, 1.0)
    for bar in range(4): s.hit(bar * 4, 81, 60); s.hit(bar * 4 + 2, 81, 50)  # triangle
    s.hit(16, 81, 80)
    return s.render(2.5)


def pop(sf):  # «Поп»: piano + bass + drums + brass hits, energetic, 124 bpm
    s = Song(sf, 124)
    s.prog(0, 0); s.prog(1, 61); s.prog(2, 38); s.prog(3, 0); s.prog(9, 0, True)
    s.seq(0, 0, [('E5', .5), ('E5', .5), ('G5', .5), ('E5', .5), ('A5', .75), ('G5', .75), ('E5', .5),
                 ('D5', .5), ('D5', .5), ('E5', .5), ('G5', .5), ('E5', 1.5), (None, .5),
                 ('E5', .5), ('E5', .5), ('G5', .5), ('A5', .5), ('C6', .75), ('B5', .75), ('A5', .5),
                 ('G5', .5), ('A5', .5), ('G5', .5), ('E5', .5), ('D5', .5), ('C5', 1.5)], 112)
    prog = [('C2', ['C4', 'E4', 'G4']), ('A1', ['A3', 'C4', 'E4']), ('F1', ['A3', 'C4', 'F4']), ('G1', ['B3', 'D4', 'G4'])]
    for i, (r, c) in enumerate(prog):
        b0 = i * 4
        s.seq(2, b0, [(r, .5), (r, .5), (None, .5), (r, .5), (r, .5), (r.replace('1', '2').replace('2', '2'), .5), (r, .5), (r, .5)], 105, 0.7)
        s.seq(3, b0, [(None, .5), (c, .5)] * 4, 60, 0.5)
        s.seq(1, b0 + 3.5, [(c, .5)], 95, 0.6)
    s.seq(1, 16, [(['C4', 'E4', 'G4', 'C5'], 1.5)], 110, 0.9); s.seq(2, 16, [('C2', 1.5)], 110)
    drums_pop(s, 4); s.hit(16, 36, 115); s.hit(16, 49, 100)
    return s.render(2.0)


def musicbox(sf):  # «Шкатулка»: music box + celesta, gentle but bright, 100 bpm
    s = Song(sf, 100)
    s.prog(0, 10); s.prog(1, 8); s.prog(2, 46)
    mel = [('E6', .5), ('G6', .5), ('C7', .5), ('B6', .5), ('G6', 1), ('A6', .5), ('G6', .5),
           ('F6', .5), ('A6', .5), ('D7', .5), ('C7', .5), ('B6', 1), ('G6', 1),
           ('E6', .5), ('G6', .5), ('C7', .5), ('E7', .5), ('D7', .5), ('C7', .5), ('A6', 1),
           ('B6', .5), ('D7', .5), ('G6', .5), ('B6', .5), ('C7', 2)]
    s.seq(0, 0, mel, 110, 1.5); s.seq(1, 0, [(n.replace('6', '5').replace('7', '6') if n else n, d) for n, d in mel], 50, 1.2)
    for i, ch in enumerate([['C4', 'G4', 'E5'], ['F3', 'C4', 'A4'], ['A3', 'E4', 'C5'], ['G3', 'D4', 'B4']]):
        s.seq(2, i * 4, [(ch[0], 1), (ch[1], 1), (ch[2], 1), (ch[1], 1)], 70, 1.5)
    s.seq(2, 16, [(['C4', 'G4', 'E5'], 2)], 75, 1.0)
    return s.render(3.0)


def bells(sf):  # «Колокола»: tubular bells ringing down and up the scale (change-ringing style) + glockenspiel, 132 bpm
    s = Song(sf, 132)
    s.prog(0, 14); s.prog(1, 9); s.prog(2, 48); s.prog(3, 14)
    rounds = ['G5', 'F5', 'E5', 'D5', 'C5', 'B4', 'A4', 'G4']  # the bells from the smallest to the largest
    peal = rounds + [rounds[i] for i in (1, 0, 3, 2, 5, 4, 7, 6)] + [rounds[i] for i in (1, 3, 0, 5, 2, 7, 4, 6)] + rounds[:4] + ['C5']
    s.seq(0, 0, [(n, .5) for n in peal[:-1]] + [(peal[-1], 2)], 105, 2.5)  # each bell rings on
    s.seq(1, 4, [(n.replace('5', '6').replace('4', '5'), 1) for n in rounds[::2]] * 2, 60, 1.5)
    s.seq(3, 0, [('C4', 4), ('G3', 4), ('A3', 4), ('G3', 2), ('C4', 4)], 75, 1.5)  # the big bell under it
    s.seq(2, 0, [(['C4', 'E4', 'G4'], 4), (['B3', 'D4', 'G4'], 4), (['A3', 'C4', 'E4'], 4), (['G3', 'B3', 'D4'], 2), (['C4', 'E4', 'G4'], 4)], 45, 1.0)
    return s.render(3.5)


def jingle(sf):  # «Колокольчики»: small bells + celesta + sleigh bells, bright and quick, 128 bpm
    s = Song(sf, 128)
    s.prog(0, 112); s.prog(1, 8); s.prog(2, 9); s.prog(3, 33); s.prog(9, 0, True)
    mel = [('E6', .5), ('G6', .5), ('A6', .5), ('G6', .5), ('E6', .5), ('D6', .5), ('C6', 1),
           ('D6', .5), ('E6', .5), ('G6', .5), ('E6', .5), ('D6', 1.5), (None, .5),
           ('E6', .5), ('G6', .5), ('C7', .5), ('B6', .5), ('A6', .5), ('G6', .5), ('E6', 1),
           ('D6', .5), ('E6', .5), ('D6', .5), ('B5', .5), ('C6', 2)]
    s.seq(0, 0, mel, 105, 0.9); s.seq(2, 0, mel, 70, 0.9)
    for i, ch in enumerate([['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['G3', 'B3', 'D4']]):
        s.seq(1, i * 4, [(None, .5), (ch, .5)] * 4, 55, 0.6)
        s.seq(3, i * 4, [(ch[0].replace('4', '2').replace('3', '2'), 1)] * 4, 85, 0.8)
    s.seq(1, 16, [(['C5', 'E5', 'G5', 'C6'], 2)], 70, 1.0); s.seq(3, 16, [('C2', 2)], 90)
    for bar in range(4):
        for i in range(8): s.hit(bar * 4 + i * .5, 83, 75 if i % 2 == 0 else 55)  # sleigh bells
    s.hit(16, 81, 80)
    return s.render(2.5)


TONES = [('1-Солнечный', sunny), ('2-Утренний-кофе', coffee), ('3-Гитара', guitar), ('4-Оркестр', orchestra), ('5-Поп', pop), ('6-Шкатулка', musicbox), ('7-Колокола', bells), ('8-Колокольчики', jingle)]

if __name__ == '__main__':
    sf, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for name, fn in TONES:
        y = fn(sf)
        pcm = (np.clip(y, -1, 1) * 32767).astype('<i2')
        with wave.open(os.path.join(out, f'{name}.wav'), 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        print(name, f'{len(y) / SR:.1f}s')
