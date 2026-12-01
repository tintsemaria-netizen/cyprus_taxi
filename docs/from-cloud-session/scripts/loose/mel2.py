# More in the manner of «Ксилофон» and «Колокольчики» (operator 2026-11-30).
import sys
sys.path.insert(0, '/tmp/mel'); from base import Song
from mel import save, rep  # noqa: E402  (mel.py renders its five again on import; harmless)
SF = sys.argv[1]
# 6 Ксилофон-2: quick turn then leap up, 150 bpm, xylophone + glockenspiel
s = Song(SF, 150); s.prog(0, 13); s.prog(1, 9)
ph = [('E6', .5), ('D6', .5), ('C6', .5), ('G6', 1), ('A6', .5), ('G6', 1.5), (None, 1.5)]
rep(s, 0, ph, 6); rep(s, 1, ph, 6, vel=75); save('6-Ксилофон-2', s.render(1.0))
# 7 Шкатулка-колокольчики: music box + glockenspiel «ди-динь, ди-динь, дон», 156 bpm
s = Song(SF, 156); s.prog(0, 10); s.prog(1, 9)
ph = [('B5', .5), ('E6', .5), ('B5', .5), ('E6', .5), ('G#6', 1), ('F#6', .5), ('E6', 1), (None, 2)]
rep(s, 0, ph, 6.5); rep(s, 1, ph, 6.5, vel=85); save('7-Шкатулка', s.render(1.2))
# 8 Челеста: bright arpeggio up and a bell answer, 168 bpm
s = Song(SF, 168); s.prog(0, 8); s.prog(1, 9)
ph = [('C6', .5), ('E6', .5), ('G6', .5), ('C7', 1), ('G6', .5), ('C7', 1.5), (None, 1.5)]
rep(s, 0, ph, 6); rep(s, 1, [(None, 1.5), ('C6', 1), (None, .5), ('G5', 1.5), (None, 1.5)], 6, vel=90); save('8-Челеста', s.render(1.2))
# 9 Ксилофон-трель: two quick repeats then a leap, 160 bpm
s = Song(SF, 160); s.prog(0, 13); s.prog(1, 8)
ph = [('A5', .25), ('A5', .25), ('A5', .5), ('D6', .5), ('F#6', .5), ('A6', 1), ('F#6', .5), ('A6', 1), (None, 1.5)]
rep(s, 0, ph, 6); rep(s, 1, ph, 6, vel=70); save('9-Ксилофон-трель', s.render(1.0))
