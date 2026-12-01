# Melodic repeating offer signals (operator 2026-11-30: «мелодичный, он повторяется»). Original phrases,
# loud from the first note, each ~2–2.5 s, written out 3× to hear the repeat.
import sys, wave, subprocess, numpy as np
sys.path.insert(0, '/tmp/mel'); from base import Song, SR
SF = sys.argv[1] if len(sys.argv) > 1 else ""
def save(name, y):
    y = (y * 32767).astype('<i2'); w = f'/tmp/mel/{name}.wav'
    with wave.open(w, 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(y.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-b:a', '160k', f'/tmp/mel/{name}.mp3'], check=True)
def rep(s, ch, phrase, beats, n=3, vel=118, start=0, legato=0.9):
    for i in range(n): s.seq(ch, start + i * beats, phrase, vel, legato)

if __name__ == "__main__":
    # 1 Ксилофон: rising call + answer, 150 bpm
    s = Song(SF, 150); s.prog(0, 13); s.prog(1, 9)
    ph = [('G5', .5), ('C6', .5), ('E6', .5), ('G6', 1), ('E6', .5), ('G6', 1.5), (None, 1.5)]
    rep(s, 0, ph, 6); rep(s, 1, ph, 6, vel=80); save('1-Ксилофон', s.render(1.0))
    # 2 Маримба: bouncy two-bar hook with bass, 132 bpm
    s = Song(SF, 132); s.prog(0, 12); s.prog(1, 33)
    ph = [('E5', .5), ('G5', .5), ('E5', .5), ('C6', .5), ('B5', .5), ('G5', .5), ('A5', 1), (None, 1)]
    bass = [('C3', 1), ('C3', 1), ('G2', 1), (None, 2)]
    rep(s, 0, ph, 5); rep(s, 1, bass, 5, vel=95); save('2-Маримба', s.render(1.0))
    # 3 Колокольчики: glockenspiel + celesta, quick «динь-динь-дон» ×2, 160 bpm
    s = Song(SF, 160); s.prog(0, 9); s.prog(1, 8)
    ph = [('A5', .5), ('A5', .5), ('E6', 1), ('A5', .5), ('A5', .5), ('F#6', 1), (None, 2)]
    rep(s, 0, ph, 6); rep(s, 1, [(['A4', 'E5'], 1), (None, 1), (['D5', 'F#5'], 1), (None, 3)], 6, vel=85); save('3-Колокольчики', s.render(1.2))
    # 4 Стил-драм: tropical hook, 128 bpm
    s = Song(SF, 128); s.prog(0, 114); s.prog(1, 12)
    ph = [('D5', .5), ('F#5', .5), ('A5', .5), ('D6', .5), ('C#6', .5), ('A5', .5), ('B5', 1), (None, 1)]
    rep(s, 0, ph, 5); rep(s, 1, ph, 5, vel=70); save('4-Стил-драм', s.render(1.0))
    # 5 Вибрафон: soft but clear «ди-ли-дон», 140 bpm
    s = Song(SF, 140); s.prog(0, 11); s.prog(1, 10)
    ph = [('C6', .5), ('G5', .5), ('E6', .5), ('D6', .5), ('G6', 1.5), (None, 1.5)]
    rep(s, 0, ph, 5); rep(s, 1, ph, 5, vel=75); save('5-Вибрафон', s.render(1.2))
