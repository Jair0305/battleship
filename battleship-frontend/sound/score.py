"""Music written note by note and played by earshot's instruments (recorded marimba, harp, plucked strings and upright
piano, a modelled bass, recorded drums), as loops without a seam and in layers a game can bring in and out.

    song = Song('field', bpm=96, bars=32, swing=0.12)
    song.play('felt_piano', 'lead', line('r/.5 D4/.5 F4/.5 A4/.5 B4/1.5 A4/.5 | ...'), level=-9)
    song.layer('focus', bars=8)
    song.hit('shaker', 'hat', grid('x.x.x.x.x.x.x.x.', bars=8), layer='focus', level=-24)
    layers = song.render()            # {layer: (n, 2)}, every layer a whole number of bars and in step with the rest

Notation. A line is bars split by '|', a bar is tokens `pitch/beats`: `A4/1`, a chord `D4+F4/2`, a rest `r/.5`.
After the length: `!` an accent, `,` soft, `~` left to ring. Every bar has to add up to its four beats.
"""
import hashlib
import os
import re
import zlib

import numpy as np
import soxr

from earshot.forge import dsp, knobs
from earshot.sounds import beds, registry
from earshot.synth import music, played, space
from earshot.synth import voice as synth

SR = dsp.SR
BEATS = 4
TOKEN = re.compile(r'^([A-Ga-gr][A-Ga-g0-9#+]*)/([0-9./]*?)([!,~]*)$')
STRENGTH = {'!': 1.18, ',': 0.72}
PIECES = {'kick': ('kick/soft', 'D2'), 'deep': ('kick/deep', None), 'rim': ('rim/click', None), 'brush': ('snare/brush', None),
          'shaker': ('shaker/tick', None), 'cabasa': ('cabasa/hit', None), 'frame': ('frame_drum/deep', None),
          'floor': ('tom/floor', None), 'tom': ('tom/mid', None), 'conga': ('conga/muted', None), 'conga_open': ('conga/open', None),
          'bongo': ('bongo/low', None), 'bongo_high': ('bongo/high', None), 'clave': ('clave/click', None), 'cajon': ('cajon/bass', None),
          'tambourine': ('tambourine/hit', None), 'hat': ('hat/closed', None), 'clock': ('tock/wood', None),
          'bass_drum': ('bass_drum/orchestral', None)}


def struck(sound, semitones=0.0, seconds=None):
    """a drum of the catalogue moved to a note as a tape moves it, for the recordings earshot does not tune"""
    def play(vel, r):
        y, _ = registry.render(sound, seed=int(r.integers(1 << 16)), energy=float(np.clip((vel - 0.7) / 0.3, -1.0, 1.0)), check=False)
        y = y if y.ndim == 2 else np.stack([y, y], 1)
        if semitones:
            y = soxr.resample(y, SR * 2 ** (semitones / 12), SR)
        return dsp.fade(y[:dsp.n_of(seconds)], 0.0, 0.4 * seconds) if seconds else y
    return play


def ping(note='D6', seconds=1.6):
    """a sonar: a short pure tone and the water that answers it, which is all a real one is"""
    t = np.arange(dsp.n_of(seconds)) / SR
    hz = knobs.hz(note)
    x = np.sin(2 * np.pi * hz * t) * np.minimum(t / 0.004, 1) * np.where(t < 0.07, 1.0, np.exp(-(t - 0.07) / 0.09))
    x += 0.12 * np.sin(2 * np.pi * 2 * hz * t) * np.minimum(t / 0.004, 1) * np.exp(-t / 0.05)
    y = space.room(np.stack([x, x], 1), 'cathedral', amount=0.9)
    return y / np.abs(y).max()


def _play(voice, hz, vel=0.7, dur=None, r=None, bright=0.0, hard=0.0, vary=0.0):
    """earshot's played.play, with the pitch handed over as a MIDI number: it takes any number up to 127 for one, so a
    note under 127 Hz (B2 and lower) would come out five octaves up"""
    r = r if r is not None else dsp.rng(0)
    seed = int(r.integers(1 << 30))
    energy = float(np.clip(2.0 * float(vel) - 1.2, -1.0, 1.0))
    return played.note(played.VOICES[voice], 69.0 + 12.0 * np.log2(hz / 440.0), energy, dur, seed,
                       bright=played.TILT * float(bright), hard=hard, vary=vary)


played.play = _play


class Takes(dict):
    """every note once played, kept on disk where SCORE_TAKES says: a changed score costs only what changed"""

    def __init__(self, seed, bright):
        super().__init__()
        self.where = os.environ.get('SCORE_TAKES')
        self.tag = f'{seed}/{bright}'

    def _path(self, key):
        return os.path.join(self.where, hashlib.sha1(f'{self.tag}/{key!r}'.encode()).hexdigest() + '.npz')

    def __contains__(self, key):
        if super().__contains__(key):
            return True
        if self.where and os.path.exists(self._path(key)):
            with np.load(self._path(key)) as z:
                super().__setitem__(key, (z['x'].astype(np.float64), int(z['anchor'])))
            return True
        return False

    def __setitem__(self, key, value):
        super().__setitem__(key, value)
        if self.where:
            os.makedirs(self.where, exist_ok=True)
            np.savez(self._path(key), x=value[0].astype(np.float32), anchor=value[1])


def _length(text):
    if '/' in text:
        a, b = text.split('/')
        return float(a or 1) / float(b)
    return float(text)


def line(text, bar=0, vel=1.0, up=0):
    """the notes of a written line from a bar on: [[beat, midi, strength, beats or None, 0]]"""
    out = []
    for i, body in enumerate(text.split('|')):
        beat = 0.0
        for token in body.split():
            m = TOKEN.match(token)
            if not m:
                raise ValueError(f'{token!r} in bar {bar + i} is not a note')
            what, length, marks = m.group(1), _length(m.group(2)), m.group(3)
            if what != 'r':
                strength = vel
                for mark in marks:
                    strength *= STRENGTH.get(mark, 1.0)
                for name in what.split('+'):
                    out.append([(bar + i) * BEATS + beat, int(knobs.midi(name)) + up, strength,
                                None if '~' in marks else length, 0.0])
            beat += length
        if abs(beat - BEATS) > 1e-3 and body.strip():
            raise ValueError(f'bar {bar + i} has {beat:g} beats: {body.strip()}')
    return out


def grid(pattern, bars=1, bar=0, vel=1.0):
    """drum strokes: a pattern of one or more bars split by '|', repeated over `bars`. X accent, x stroke, o ghost"""
    rows = [p.strip() for p in pattern.split('|')]
    out = []
    for b in range(bars):
        row = rows[b % len(rows)]
        for i, ch in enumerate(row):
            if ch != '.':
                out.append([(bar + b) * BEATS + i * BEATS / len(row), None, vel * {'X': 1.0, 'x': 0.78, 'o': 0.48}[ch], None, 0.0])
    return out


class Song:
    def __init__(self, name, bpm, bars, seed=1, feel=1.0, swing=0.0, unit=0.5, room='studio', duck=0.0, tilt=0.0):
        self.name, self.bpm, self.bars, self.seed = name, float(bpm), int(bars), seed
        self.st = dict(feel=feel, swing=(unit, swing), room=room, duck=duck, tilt=tilt)
        self.parts, self.beds, self.pieces = [], [], {}
        self.lengths = {}

    def _add(self, name, role, notes, layer, **how):
        p = dict(name=name, role=role, layer=layer, level=-12.0, pan=0.0, send=0.4, vel=0.6, written=notes, **{})
        p.update(how)
        self.parts.append(p)

    def play(self, voice, role, notes, layer='base', name=None, **how):
        """an instrument. role: how it sits against the beat (keys, arp, lead, bass)"""
        self._add(name or voice, role, notes, layer, voice=voice, **how)

    def hit(self, piece, role, notes, layer='base', name=None, **how):
        """a drum. role: kick, snare or hat"""
        self._add(name or piece, role, [[n[0], piece, *n[2:]] for n in notes], layer, piece=piece, **how)

    def bed(self, sound, level, layer='base'):
        """a recorded place under the music (crickets, the sea)"""
        self.beds.append(dict(sound=sound, level=level, layer=layer))

    def layer(self, name, bars):
        """a layer shorter than the song: its loop goes round a whole number of times inside it"""
        if self.bars % bars:
            raise ValueError(f'{bars} bars do not fit in {self.bars}')
        self.lengths[name] = bars

    # ------------------------------------------------------------------------------------------------- playing it
    def _human(self, p, bars):
        ctx = dict(st=self.st, r=dsp.rng(zlib.crc32(f"{self.name}/{p['name']}/{p['layer']}".encode()) ^ self.seed), bpm=self.bpm, energy=0.0)
        notes = [[n[0], n[1], min(1.0, n[2] * p['vel']), *n[3:]] for n in p['written']]
        late = [n for n in notes if n[0] >= bars * BEATS - 1e-6]
        if late:
            raise ValueError(f"{p['name']}: a note at beat {late[0][0]:g} of a layer of {bars} bars")
        return music._humanise(ctx, p, notes)

    def render(self, layers=None):
        """{layer: samples}, or only the layers asked for"""
        spb = 60.0 / self.bpm
        kit = {**{k: beds._piece(*v) for k, v in PIECES.items() if v[0] in registry.ids()}, **self.pieces}
        out = {}
        names = list(dict.fromkeys([p['layer'] for p in self.parts] + [b['layer'] for b in self.beds]))
        for layer in names:
            if layers and layer not in layers:
                continue
            bars = self.lengths.get(layer, self.bars)
            n = int(round(bars * BEATS * spb * SR))
            mix, send = np.zeros((n, 2)), np.zeros((n, 2))
            parts = [dict(p, notes=self._human(p, bars)) for p in self.parts if p['layer'] == layer]
            plan = dict(parts=parts, loop=True)
            duck = music._duck(plan, n, 0, spb, self.st['duck'])
            for p in parts:
                y, count, cache = np.zeros((n, 2)), {}, Takes(self.seed, p.get('bright', 0.0))
                for t, m, vel, dur, _ in p['notes']:
                    x, anchor, gain = music._note(p, m, vel, None if dur is None else dur * spb, kit, cache,
                                                  self.seed, count, p.get('bright', 0.0))
                    music._wrap_add(y, gain * x, int(round(t * spb * SR)) - anchor, True)
                if np.abs(y).max() <= 0:
                    continue
                y = music._treat(plan, dict(p, pan=0.0), y, spb)
                if p.get('hp'):
                    y = music._around(lambda z, f=p['hp']: dsp.butter(z, 'high', f), y, True)
                if p['pan']:
                    y = dsp.pan_to_stereo(y, p['pan'])
                y *= 10.0 ** ((music.REF + p['level'] - music._loudest(y)) / 20.0)
                if p.get('duck') and duck is not None:
                    y *= duck[:, None]
                mix += y
                send += p['send'] * y
            wet = space.room(send, self.st['room'], r=dsp.rng(self.seed + 1))
            k = min(len(wet), n)
            wet[:k] -= send[:k]
            music._wrap_add(mix, wet, 0, True)
            for b in self.beds:
                if b['layer'] != layer:
                    continue
                mix += self._place(b, n)
            mix = music._around(lambda z: synth.mono_below(z, 120.0), mix, True)
            if self.st['tilt']:
                g = 10.0 ** (self.st['tilt'] / 20.0) - 1.0
                mix = music._around(lambda z: z + g * dsp.butter(z, 'high', 3000.0, order=1), mix, True)
            out[layer] = music._around(lambda z: dsp.butter(z, 'high', 30.0), mix, True, SR)
        return out

    def _place(self, b, n):
        """a recorded place as long as the loop, its ends crossed over a second, which noise does not show"""
        k = dsp.n_of(1.0)
        y, _ = registry.render(b['sound'], seed=1, dur=min(60.0, (n + k) / SR + 0.5), loop=False)
        y = y if y.ndim == 2 else np.stack([y, y], 1)
        a = dsp.n_of(0.6)                                    # past its own fade in
        y = y[a:len(y) - a]
        while len(y) < n + k:                                # longer than the take: cross it with itself
            u = np.linspace(0, np.pi / 2, k)[:, None]
            y = np.concatenate([y[:-k], y[-k:] * np.cos(u) + y[:k] * np.sin(u), y[k:]])
        u = np.linspace(0, np.pi / 2, k)[:, None]
        z = y[:n].copy()
        z[:k] = z[:k] * np.sin(u) + y[n:n + k] * np.cos(u)
        return z * 10.0 ** ((music.REF + b['level'] - music._loudest(z)) / 20.0)


# ------------------------------------------------------------------------------------------------------- looking at it
def clashes(song, layers=None, least=0.3):
    """pairs of notes a semitone or a minor ninth apart held together for `least` beats (a major seventh is a colour of the chords)"""
    held = []
    for p in song.parts:
        if 'piece' in p or (layers and p['layer'] not in layers):
            continue
        bars = song.lengths.get(p['layer'], song.bars)
        for k in range(song.bars // bars):
            for n in p['written']:
                b = n[0] + k * bars * BEATS
                held.append((b, b + (n[3] if n[3] is not None else 1.5), n[1], p['name']))
    out = {}
    for i, (a0, a1, m, pa) in enumerate(held):
        for b0, b1, q, pb in held[i + 1:]:
            if abs(m - q) in (1, 13):
                over = min(a1, b1) - max(a0, b0)
                if over >= least:
                    key = (int(max(a0, b0) // BEATS) + 1, min(m, q), max(m, q), pa, pb)
                    out[key] = max(over, out.get(key, 0))
    return sorted(out.items())


def roll(song, path, layers=None):
    """the score as a picture: bars across, pitch up, a colour per part"""
    from PIL import Image, ImageDraw
    px, py, lo, hi, left = 11, 7, 28, 92, 90
    w, h = left + song.bars * BEATS * px, (hi - lo) * py + 90
    img = Image.new('RGB', (w, h), (14, 14, 18))
    d = ImageDraw.Draw(img)
    hues = [(255, 154, 77), (98, 182, 255), (110, 219, 143), (255, 90, 102), (212, 180, 255), (255, 226, 122), (160, 160, 160), (120, 240, 230), (240, 140, 200)]
    for b in range(song.bars * BEATS + 1):
        d.line([(left + b * px, 0), (left + b * px, h)], fill=(58, 58, 66) if b % BEATS == 0 else (28, 28, 34))
        if b % (4 * BEATS) == 0:
            d.text((left + b * px + 2, 2), str(b // BEATS + 1), fill=(150, 150, 150))
    drums = 0
    for i, p in enumerate(q for q in song.parts if not layers or q['layer'] in layers):
        c = hues[i % len(hues)]
        d.text((4, 14 + i * 12), f"{p['name']} {p['layer']}"[:15], fill=c)
        bars = song.lengths.get(p['layer'], song.bars)
        drum = 'piece' in p
        for k in range(song.bars // bars):
            for n in p['written']:
                x = left + (n[0] + k * bars * BEATS) * px
                if drum:
                    y = h - 84 + drums * 9
                    d.rectangle([x, y, x + 3, y + 6], fill=c)
                else:
                    y = (hi - n[1]) * py
                    d.rectangle([x, y, x + max(3, (n[3] if n[3] is not None else 1.5) * px - 1), y + py - 2], fill=c)
        drums += drum
    img.save(path)
