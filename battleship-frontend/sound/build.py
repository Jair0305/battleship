"""Builds the sound of this site: the files of public/sound and what the page knows about them, app/sound/kit.ts.

    python sound/build.py               everything
    python sound/build.py dig flag      these effects again, the rest from sound/.takes
    python sound/build.py lobby         this theme again
    python sound/build.py --pack        only the files, from what is in sound/.takes

What it renders stays in sound/.takes, also as wav to listen to it.
"""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TAKES = os.path.join(HERE, '.takes')
os.environ.setdefault('SCORE_TAKES', os.path.join(TAKES, 'notes'))
sys.path.insert(0, HERE)

import numpy as np

import effects
import kit
import music
import pack
from earshot.synth import master

#: How loud the first layer of a theme is in its file. The page plays it lower.
MUSIC_LUFS = -20.0
RATE = {'effects': {'webm': 72, 'mp3': 96}, 'music': {'webm': 72, 'mp3': 96}}


def kept(group, name, make, again):
    """{part: samples} from the last build, or made now"""
    path = os.path.join(TAKES, group, f'{name}.npz')
    if again or not os.path.exists(path):
        made = make()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        np.savez(path, **{k: y.astype(np.float32) for k, y in made.items()})
        for k, y in made.items():
            master.write(os.path.join(TAKES, group, f'{name}-{k}.wav'), y, bits=16)
    with np.load(path) as z:
        return {k: z[k].astype(np.float64) for k in z.files}


def song(name):
    layers = music.SONGS[name]().render()
    gain = 10 ** ((MUSIC_LUFS - kit.loudness(next(iter(layers.values())))) / 20)
    for layer, y in layers.items():
        y *= gain
        print(f"{name + '/' + layer:12s} {len(y) / kit.SR:.2f} s  {kit.loudness(y):6.1f} LUFS  {master.true_peak_db(y):5.1f} dBTP")
    return layers


def main(names):
    t = time.time()
    unknown = [n for n in names if n != '--pack' and n not in effects.EFFECTS and n not in music.SONGS]
    if unknown:
        sys.exit(f"no effect or theme is called {', '.join(unknown)}")
    again = lambda name: not names or name in names
    takes = {name: list(kept('effects', name, lambda: {str(i): y for i, y in enumerate(kit.effect(name, entry))}, again(name)).values())
             for name, entry in effects.EFFECTS.items()}
    themes = {name: kept('music', name, lambda: song(name), again(name)) for name in music.SONGS}
    out = os.path.join(ROOT, 'public', 'sound')
    files = pack.effects(takes, out, RATE['effects'])
    songs = {name: pack.theme(layers, out, name, RATE['music']) for name, layers in themes.items()}
    pack.manifest(os.path.join(ROOT, 'app', 'sound', 'kit.ts'), files, songs)
    for name, (names_, _) in {'effects': files, **songs}.items():
        print(f'{name:12s}', '  '.join(f'{f} {os.path.getsize(os.path.join(out, f)) / 1000:.0f} KB' for f in names_.values()))
    print(f'{time.time() - t:.0f} s')


if __name__ == '__main__':
    main(sys.argv[1:])
