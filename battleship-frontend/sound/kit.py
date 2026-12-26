"""Makes the sound effects of both NightlyGames sites with earshot (https://github.com/Leonxlnx/earshot).

An effect is one entry of a dict: a recipe of recorded layers, a design of earshot's catalogue or a figure played on
one of its recorded instruments, with how many takes it needs and how loud a take is in the file.

    'dig': dict(n=10, lufs=-21, nudge=1.1, end=.22, fade=.08, recipe=layers({'sound': 'tock/wood', 'pitch': -3}, ...))

n       takes the page shuffles, so a move made a hundred times is never the same sound twice in a row
lufs    how loud a take is, its loudest 400 ms
nudge   semitones a take may move up or down
end     where a take stops, faded over its last `fade` seconds
"""
import copy
from types import SimpleNamespace

import numpy as np

from earshot import recipe as R
from earshot.forge import dsp
from earshot.sounds import registry
from earshot.synth import master, phrase, space

SR = dsp.SR
#: Takes tried before giving up on one that passes the audit.
TRIES = 6


def layers(*parts, space='dry'):
    return {'name': 'effect', 'space': space, 'layers': list(parts)}


def audit(y, kind='object', pitch=None, allows=()):
    """earshot's own checks: clicks, a cut tail, clipping, silence"""
    return registry.audit(y, SimpleNamespace(kind=kind, pitch=pitch, loop=False, allows=tuple(allows)))


def recipe(rc, seed, lufs):
    """a take of a recipe, levelled and audited as earshot does it. A layer may name with `pin` the recordings it may
    use, one a take in turn: a design has several, and not all of them start at once"""
    rc = copy.deepcopy(rc)
    pins = [layer.pop('pin', None) for layer in rc['layers']]
    rc = R.check(rc)
    for layer, pin in zip(rc['layers'], pins):
        if pin:
            layer['seed'] = pin[seed % len(pin)] - seed           # earshot adds the seed of the take to it
    mix, many = R._mix(rc, seed, [])
    y = master.finish(mix, lufs=lufs, cap=registry.LOUDEST.get('object', registry.LOUDEST['']), lift=registry.LIFT)
    used = [registry.get(layer['sound']) for layer in rc['layers'] if 'sound' in layer]
    allows = (('stacked', 'silence', 'tail') if many else ()) + tuple(a for d in used for a in d.allows) + (('ring',) if any(d.pitch for d in used) else ())
    return y, audit(y, allows=allows)


def nudged(rc, semitones):
    """the recipe with every layer moved by the same few cents: a hand never strikes the same note twice"""
    rc = copy.deepcopy(rc)
    for layer in rc['layers']:
        layer['pitch'] = round(float(np.clip(layer.get('pitch', 0.0) + semitones, -24, 12)), 2)
    return rc


def figure(notes, voice, seed=0, vel=0.7, room='studio', amount=0.0):
    """[(s, pitch[, strength])] on one of earshot's instruments, in a room"""
    return space.room(phrase.play(notes, voice, dsp.rng(seed), vel=vel, vary=0.3), room, amount=amount)


def together(*parts):
    """[(samples, start s, dB)] on one timeline"""
    out = np.zeros((max(dsp.n_of(t) + len(y) for y, t, _ in parts), 2))
    for y, t, db in parts:
        dsp.place(out, y if y.ndim == 2 else np.stack([y, y], 1), t, 10 ** (db / 20))
    return out


def ended(y, seconds, fade):
    y = np.array(y[:dsp.n_of(seconds)])
    return dsp.fade(y, 0.0, min(fade, len(y) / SR * 0.6))


def take(entry, seed):
    """one take of an effect at its own loudness: (samples, audit)"""
    lufs = entry['lufs']
    if 'recipe' in entry:
        span = entry.get('nudge', 0.0)
        y, checks = recipe(nudged(entry['recipe'], dsp.rng(1000 + seed).uniform(-span, span)) if span else entry['recipe'], seed, lufs)
    elif 'sound' in entry:
        y, meta = registry.render(entry['sound'], seed=seed, lufs=lufs)
        checks = meta['checks']
    else:
        y = master.finish(entry['play'](seed), lufs=lufs, tonal=entry.get('tonal', True))
        checks = audit(y, 'figure', pitch='D4')
    y = y if y.ndim == 2 else np.stack([y, y], 1)
    return (ended(y, entry['end'], entry.get('fade', 0.25)) if 'end' in entry else y), checks


def effect(name, entry, say=print):
    """the takes of one effect, each the first one of its seeds that passes the audit"""
    takes, notes = [], []
    for i in range(entry.get('n', 1)):
        first = None
        for k in range(TRIES):
            y, checks = take(entry, i + 101 * k)
            if checks['ok']:
                break
            first = first or (y, checks)
        else:
            y, checks = first
            notes.append(f"take {i}: " + '; '.join(str(w.get('code')) for w in checks['warnings']))
        takes.append(y)
    lengths = [len(y) / SR for y in takes]
    peaks = [1000 * int(np.abs(y).max(1).argmax()) / SR for y in takes]
    say(f"{name:12s} x{len(takes):<2d} {min(lengths):.2f}-{max(lengths):.2f} s  peak at {min(peaks):3.0f}-{max(peaks):3.0f} ms"
        f"  {np.mean([master.loudness(y) for y in takes]):6.1f} LUFS  {max(master.true_peak_db(y) for y in takes):5.1f} dBTP  {'; '.join(notes) or 'clean'}")
    return takes


def loudness(y):
    """integrated loudness of a loop, BS.1770"""
    from scipy import signal
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621]
    z = signal.lfilter(b2, a2, signal.lfilter(b1, a1, y, axis=0), axis=0)
    hop, width = int(.1 * SR), int(.4 * SR)
    p = np.concatenate([[0], np.cumsum((z ** 2).sum(1))])
    e = np.array([(p[i + width] - p[i]) / width for i in range(0, len(z) - width, hop)])
    db = -0.691 + 10 * np.log10(e + 1e-12)
    gate = -0.691 + 10 * np.log10(e[db > -70].mean() + 1e-12) - 10
    return -0.691 + 10 * np.log10(e[(db > -70) & (db > gate)].mean() + 1e-12)
