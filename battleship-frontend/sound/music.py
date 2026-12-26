"""The music of Battleship: the sea at night. D minor.

`lobby()` rocks in twelve eighths, the harp going up and down like a swell, for every page outside a battle.
`game()` is what is under a battle: a bed for waiting and placing the fleet, and two layers that the battle brings in,
`turn` while it is the player's turn and `danger` when few ships are left.
The motif of both NightlyGames sites is D F A B A; here its fourth note falls to a B flat.
"""
import numpy as np

from earshot.forge import knobs
from score import Song, grid, line, ping, struck

# the harp's notes under every chord, low to high
HARP = {
    'Dm': 'D3 A3 D4 F4 A4 D5 E5', 'Bb': 'Bb2 F3 A3 D4 F4 A4 D5', 'FA': 'A2 F3 C4 F4 A4 C5 F5', 'C': 'C3 G3 C4 E4 G4 D5 E5',
    'Gm': 'G3 Bb3 D4 F4 A4 D5 F5', 'DF': 'F3 A3 D4 F4 A4 D5 F5', 'As': 'A2 E3 A3 D4 E4 A4 D5', 'A7': 'A2 E3 G3 C#4 E4 A4 C#5',
    'Gm7': 'G3 Bb3 D4 F4 Bb4 D5 F5', 'C9': 'C3 G3 Bb3 E4 G4 D5 E5', 'F7': 'F3 A3 C4 E4 A4 C5 E5', 'Eh': 'E3 Bb3 D4 G4 Bb4 D5 G5',
    'A9': 'A2 E3 C#4 G4 Bb4 C#5 E5', 'G6': 'G3 Bb3 D4 E4 G4 D5 E5',
}
SWELL = (0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1)
RISE = (0, 1, 2, 3, 4, 5, 6)
WIDE = (0, 2, 4, 6, 4, 2)


def waves(chords, walk, step, bar=0, touch=1.0):
    """the harp up and down one chord a bar, loudest at the crest, its strings stopped where the chord changes"""
    out = []
    for i, names in enumerate(c.strip() for c in chords.split('|')):
        half = names.split()
        for k, w in enumerate(walk):
            beat = k * step
            at = int(beat * len(half) // 4)
            string = HARP[half[at]].split()[w if len(half) == 1 else min(w, 6)]
            hand = touch * (.55 + .45 * w / 6)
            left = (at + 1) * 4 / len(half) - beat
            out.append([(bar + i) * 4 + beat, int(knobs.midi(string)), hand, min(max(2.0, 2 * step), left), 0.0])
    return out


def _sonar(vel, r, _made={}):
    y = _made.setdefault('ping', ping('D6'))
    return y * vel


def lobby():
    s = Song('sea-lobby', bpm=80, bars=24, seed=3, feel=1.1, room='hall', duck=1.0, tilt=1.5)
    A = 'Dm | Bb | FA | C | Gm | DF | Bb | As A7'
    B = 'Gm7 | C9 | F7 | Bb | Eh | A9 | Dm | Dm'
    C = 'Dm | Bb | Dm | Gm | Dm | Bb | Gm | As A7'
    tune = line('''r/1 D4/1/3 F4/1/3 A4/1/3 Bb4/1! A4/1 | F4/2 D4/1 r/1 | r/1 F4/1/3 A4/1/3 C5/1/3 D5/1! C5/1 | G4/2 E4/1 r/1 |
                   r/1 G4/1/3 Bb4/1/3 D5/1/3 F5/1! D5/1 | A4/2 F4/1 D4/1 | r/1 D4/1/3 F4/1/3 A4/1/3 D5/1! C5/1 | A4/1 D4/1 C#4/2''')
    song = line('''D5/4/3! C5/1/3 Bb4/1/3 A4/1 G4/1 | E4/1 G4/1 Bb4/4/3! A4/1/3 G4/1/3 | A4/4/3! G4/1/3 F4/1/3 E4/1 C4/1 | D4/1 F4/1 A4/2 |
                   G4/4/3! F4/1/3 E4/1/3 D4/1 Bb3/1 | C#4/1 E4/1 G4/4/3! F4/1/3 E4/1/3 | F4/3! E4/1 | D4/3 r/1''', 8)
    s.play('felt_piano', 'lead', tune + song, name='piano', level=-7, vel=.72, pan=.08, send=.5)
    s.play('felt_piano', 'lead', line('r/1 D5/1/3 F5/1/3 A5/1/3 Bb5/1 A5/1~', 17, .8) + line('r/1 G5/1/3 A5/1/3 Bb5/1/3 A5/2~', 21, .8), name='far piano',
           level=-9, vel=.55, pan=.3, send=1.0, echo=(1.0, .3, .3))
    # the harp doubles the second tune an octave up, only where it lands
    s.play('harp', 'lead', line('''D5/2 r/2 | r/2 Bb4/2 | A5/2 r/2 | r/2 A5/2 | G5/2 r/2 | r/2 G5/2 | F5/3 r/1 | r/4''', 8, .9), name='harp above', level=-12, vel=.6, pan=-.1, send=.8)
    s.play('harp', 'arp', waves(A, SWELL, 1 / 3) + waves(B, WIDE, 2 / 3, bar=8, touch=1.1) + waves(C, RISE, 1 / 3, bar=16), name='waves', level=-13, vel=.55, pan=-.25, send=.6)
    s.play('pizzicato', 'bass', line('''G3/2 F3/2 | E3/2 G3/2 | F3/2 A3/2 | F3/2 D3/2 | E3/2 G3/2 | E3/2 C#3/2 | D3/2 A3/2 | D3/2 r/2''', 8), name='low strings', level=-14, vel=.6, pan=.25, send=.6)
    low = '''D2/2.5 r/.5 D2/1 | Bb1/2.5 r/.5 F2/1 | A1/2.5 r/.5 F2/1 | C2/2.5 r/.5 G2/1 | G1/2.5 r/.5 D2/1 | F2/2.5 r/.5 D2/1 | Bb1/2.5 r/.5 F2/1 | A1/2 A1/2'''
    low_b = '''G1/2.5 r/.5 D2/1 | C2/2.5 r/.5 G2/1 | F2/2.5 r/.5 C2/1 | Bb1/2.5 r/.5 F2/1 | E2/2.5 r/.5 Bb1/1 | A1/2.5 r/.5 E2/1 | D2/2.5 r/.5 A1/1 | D2/3 r/1'''
    low_c = '''D2/4 | Bb1/4 | D2/4 | G1/4 | D2/4 | Bb1/4 | G1/4 | A1/2 A1/2'''
    s.play('upright_bass', 'bass', line(low) + line(low_b, 8) + line(low_c, 16), name='bass', level=-12, vel=.6, send=.2, bright=.3)
    s.pieces['drum'] = struck('timpani/hit', .65, 3.0)
    s.pieces['sonar'] = _sonar
    s.hit('drum', 'kick', [[b * 4.0, None, v, None, 0.0] for b, v in ((0, .8), (4, .6), (8, .8), (12, .6), (15, .5), (16, .9), (20, .7), (23, .5))] + [[23 * 4 + 2, None, .6, None, 0.0], [23 * 4 + 3, None, .8, None, 0.0]],
          level=-13, vel=.7, send=.6)
    s.hit('sonar', 'kick', [[b * 4.0 + 3, None, 1.0, None, 0.0] for b in (16, 18, 20)], level=-21, vel=.8, send=.2)
    s.bed('waves/sand', -25)
    return s


def game():
    s = Song('sea-game', bpm=100, bars=24, seed=4, feel=.7, room='hall', duck=1.0, tilt=3.0)
    s.layer('turn', 8)
    s.layer('danger', 8)
    # two bars a chord: Dm, Bbmaj7, Gm6, A7sus into A7
    under = ('Dm', 'Dm', 'Bb', 'Bb', 'G6', 'G6', 'As', 'A7')
    calm = '''D3+A3/3~ r/1 | r/2 F4/.5 E4/.5 D4/1 | F3+D4/3~ r/1 | r/2 D4/.5 C4/.5 A3/1 | G3+E4/3~ r/1 | r/2 G4/.5 F4/.5 E4/1 | E3+D4/3~ r/1 | r/2 C#4/.5 E4/.5 G4/1'''
    call = '''r/.5 D4/.5 F4/.5 A4/.5 Bb4/1! A4/1~ | r/4 | r/.5 F4/.5 A4/.5 C5/.5 D5/1! C5/1~ | r/4 | r/.5 G4/.5 Bb4/.5 D5/.5 E5/1! D5/1~ | r/4 | r/1 D5/1 E5/1 D5/1 | C#5/3 r/1'''
    s.play('felt_piano', 'lead', line(calm) + line(call, 8) + line(calm, 16, .9), name='piano', level=-9, vel=.62, pan=.12, send=.7)
    s.play('harp', 'arp', waves('Dm | Dm | Bb | Bb | G6 | G6 | As | A7', (0, 3, 5, 6), 1.0, touch=.9)
           + waves('Dm | Dm | Bb | Bb | G6 | G6 | As | A7', (0, 2, 4, 5, 6, 5, 4, 2), .5, bar=8) + waves('Dm | Dm | Bb | Bb | G6 | G6 | As | A7', (0, 4), 2.0, bar=16, touch=1.1),
           level=-14, vel=.55, pan=-.3, send=.7)
    low = '''D2/3 r/1 | D2/1.5 r/1.5 C2/1 | Bb1/3 r/1 | Bb1/1.5 r/1.5 A1/1 | G1/3 r/1 | G1/1.5 r/1.5 G1/1 | A1/3 r/1 | A1/1.5 r/1.5 C#2/1'''
    s.play('upright_bass', 'bass', line(low) + line(low, 8) + line(low, 16), name='bass', level=-12, vel=.62, send=.2, bright=.3)
    s.pieces['drum'] = struck('timpani/hit', .65, 3.0)
    beats = []
    for v in range(3):
        beats += [[(v * 8) * 4.0, None, .8, None, 0.0], [(v * 8 + 4) * 4.0, None, .6, None, 0.0], [(v * 8 + 7) * 4.0 + 3, None, .5, None, 0.0], [(v * 8 + 7) * 4.0 + 3.5, None, .7, None, 0.0]]
    s.hit('drum', 'kick', beats, level=-16, vel=.7, send=.6)
    s.bed('waves/sand', -29)
    # Both layers lean on the same beats: threes, threes and twos
    accents = (0, 3, 6)
    # turn: the player's shot. Low strings on one note that a semitone bites, and an orchestral drum on every accent
    push = {'Dm': 'D3 D3 D3 D3 D3 D3 Eb3 D3', 'Bb': 'Bb2 Bb2 Bb2 Bb2 Bb2 Bb2 C3 Bb2', 'G6': 'G2 G2 G2 G2 G2 G2 A2 G2',
            'As': 'A2 A2 A2 A2 A2 A2 Bb2 A2', 'A7': 'A2 A2 A2 C#3 C#3 C#3 E3 C#3'}
    s.play('pizzicato', 'arp', line(' | '.join(' '.join(f"{n}/.5{'!' if i in accents else ','}" for i, n in enumerate(push[c].split())) for c in under)),
           layer='turn', name='push', level=-12, vel=.75, pan=-.1, send=.35)
    s.hit('bass_drum', 'kick', grid('X.....x.....x...', 8), layer='turn', level=-15, vel=.7, send=.5)
    s.hit('drum', 'kick', grid('X...............|................|................|........x...x.X.', 8), layer='turn', level=-16, vel=.75, send=.6)
    # danger: a heart in the drums, strings that tremble over the ones of the turn and the piano at the bottom of its keys
    tremble = {'Dm': 'D3 D3 D3 D3 D3 D3 Eb3 D3', 'Bb': 'D3 D3 D3 D3 D3 D3 F3 D3', 'G6': 'D3 D3 D3 D3 D3 D3 E3 D3',
               'As': 'D3 D3 D3 D3 D3 D3 D3 E3', 'A7': 'E3 E3 E3 E3 E3 E3 G3 E3'}
    s.play('pizzicato', 'arp', line(' | '.join(' '.join(f"{n}/.25{'!' if i in accents else ','} {n}/.25," for i, n in enumerate(tremble[c].split())) for c in under)),
           layer='danger', name='tremble', level=-17.5, vel=.55, pan=.25, send=.5)
    s.hit('bass_drum', 'kick', grid('X..x....X..x....', 8), layer='danger', level=-15.5, vel=.7, send=.4)
    s.pieces['big'] = struck('timpani/hit', .65, 2.4)
    s.hit('big', 'kick', grid('X...............|................|X...............|............x.X.', 8), layer='danger', level=-16.5, vel=.85, send=.5)
    s.play('felt_piano', 'bass', line('D2+D3/3! r/1 | r/4 | Bb1+Bb2/3! r/1 | r/4 | G1+G2/3! r/1 | r/4 | A1+A2/3! r/1 | A2+C#3/2! A2+C#3/2!'), layer='danger',
           name='strikes', level=-14.5, vel=.85, pan=-.1, send=.5)
    return s


SONGS = {'lobby': lobby, 'game': game}
