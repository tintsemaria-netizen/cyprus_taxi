"""New-order melodies (operator 2026-11-30 chose «Ксилофон», «Колокольчики», «Ксилофон-трель»).

Original phrases played by the GeneralUser GS SoundFont (free for commercial use) through TinySoundFont.
Each file is ONE phrase cut to its exact length, so the driver app can loop it seamlessly until the
offer is answered or expires. Usage: python3 offer_melodies.py <GeneralUser-GS.sf2> <out-dir>
Needs: pip install tinysoundfont numpy; ffmpeg.
"""
import sys, os, wave, subprocess
import numpy as np
import tinysoundfont as tsf

SR = 44100
NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
midi = lambda n: 12 * (int(n[-1]) + 1) + NOTE[n[:-1]]


def render(sf, bpm, voices, beats):
    """voices: [(preset, velocity, [(note | [notes] | None, beats)])]; returns exactly `beats` long, stereo."""
    spb = 60.0 / bpm
    s = tsf.Synth(samplerate=SR, gain=-3)
    sfid = s.sfload(sf)
    ev = []
    for ch, (preset, vel, items) in enumerate(voices):
        s.program_select(ch, sfid, 0, preset)
        b = 0.0
        for n, d in items:
            if n is not None:
                for x in (n if isinstance(n, list) else [n]):
                    ev += [(b, 1, ch, midi(x), vel), (b + d * 0.9, 0, ch, midi(x), 0)]
            b += d
    out, t = [], 0
    for beat, on, ch, k, v in sorted(ev, key=lambda e: (e[0], e[1])):
        at = int(beat * spb * SR)
        if at > t: out.append(np.frombuffer(s.generate(at - t), dtype=np.float32).copy()); t = at
        s.noteon(ch, k, v) if on else s.noteoff(ch, k)
    total = int(beats * spb * SR)
    if total > t: out.append(np.frombuffer(s.generate(total - t), dtype=np.float32).copy())
    y = np.concatenate(out).reshape(-1, 2)[:total]
    y = y / (np.abs(y).max() + 1e-9) * 0.9
    f = int(0.06 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None]   # quiet joint where the loop restarts
    return y


def save(y, path):
    w = path + '.wav'
    with wave.open(w, 'wb') as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((y * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-b:a', '128k', path + '.mp3'], check=True)
    os.remove(w)


sf, out = sys.argv[1], sys.argv[2]
X = [('G5', .5), ('C6', .5), ('E6', .5), ('G6', 1), ('E6', .5), ('G6', 1.5), (None, 1.5)]
save(render(sf, 150, [(13, 118, X), (9, 80, X)], 6), os.path.join(out, 'offer-xylophone'))
B = [('A5', .5), ('A5', .5), ('E6', 1), ('A5', .5), ('A5', .5), ('F#6', 1), (None, 2)]
save(render(sf, 160, [(9, 118, B), (8, 85, [(['A4', 'E5'], 1), (None, 1), (['D5', 'F#5'], 1), (None, 3)])], 6), os.path.join(out, 'offer-bells'))
T = [('A5', .25), ('A5', .25), ('A5', .5), ('D6', .5), ('F#6', .5), ('A6', 1), ('F#6', .5), ('A6', 1), (None, 1.5)]
save(render(sf, 160, [(13, 118, T), (8, 70, T)], 6), os.path.join(out, 'offer-trill'))
