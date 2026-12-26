"""One file for all the effects of a site and one for each of its themes, each with the click that says where it is.

A browser gives the samples of a compressed file back a few milliseconds late, each one its own way. Every file here
starts with a click at MARK seconds: the page finds it after decoding and moves everything by what it is off.
"""
import hashlib
import json
import os
import subprocess
import tempfile

import numpy as np

from earshot.forge import dsp
from earshot.synth import master

SR = dsp.SR
MARK = 0.05                 # where the click is
LEAD = 0.35                 # the first sound of a file
GAP = 0.05                  # silence between two effects
EDGE = 0.25                 # of the loop, written again before its start and after its end
FORMATS = {'webm': ('-c:a', 'libopus', '-vbr', 'constrained', '-application', 'audio', '-frame_duration', '20'), 'mp3': ('-c:a', 'libmp3lame')}


def marked(seconds):
    y = np.zeros((dsp.n_of(seconds), 2))
    a = dsp.n_of(MARK)
    y[a:a + 24] = 0.9        # half a millisecond: gone through a codec it is still the first thing over a third
    return y


def encode(y, folder, name, rate, ffmpeg='ffmpeg'):
    """y in every format, named after its contents: {format: file name}"""
    os.makedirs(folder, exist_ok=True)
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'x.wav')
        master.write(wav, y, bits=24)
        for ext, how in FORMATS.items():
            new = os.path.join(tmp, f'x.{ext}')
            subprocess.run([ffmpeg, '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', *how, '-b:a', f'{rate[ext]}k', new], check=True)
            data = open(new, 'rb').read()
            out[ext] = f'{name}.{hashlib.sha256(data).hexdigest()[:10]}.{ext}'
            for old in os.listdir(folder):
                if old.startswith(name + '.') and old.endswith('.' + ext) and old != out[ext]:
                    os.remove(os.path.join(folder, old))
            with open(os.path.join(folder, out[ext]), 'wb') as fh:
                fh.write(data)
    return out


def effects(takes, folder, rate):
    """{name: [samples]} in one file: (files, {name: [[start s, length s]]})"""
    parts, at, where = [marked(LEAD)], dsp.n_of(LEAD), {}
    for name, ys in takes.items():
        for y in ys:
            where.setdefault(name, []).append([round(at / SR, 4), round(len(y) / SR, 3)])
            gap = np.zeros((dsp.n_of(GAP), 2))
            parts += [y, gap]
            at += len(y) + len(gap)
    return encode(np.concatenate(parts), folder, 'effects', rate), where


def theme(layers, folder, name, rate):
    """{layer: loop} in one file: (files, {layer: [start s, length s]}). Every loop has a little of its end before its
    start and of its start after its end, so what a codec does at an edge never reaches the seam"""
    parts, at, where = [marked(LEAD)], dsp.n_of(LEAD), {}
    e = dsp.n_of(EDGE)
    for layer, y in layers.items():
        where[layer] = [round((at + e) / SR, 5), round(len(y) / SR, 5)]
        parts += [y[-e:], y, y[:e]]
        at += len(y) + 2 * e
    return encode(np.concatenate(parts), folder, name, rate), where


def manifest(path, sounds, themes):
    """what the page needs to know, as TypeScript"""
    def table(rows):
        return ',\n'.join(f'    {k}: {json.dumps(v)}' for k, v in rows.items())
    files, where = sounds
    text = ['// Written by sound/build.py.', 'import type { SoundKit } from "../components/ui/sound/engine";', '', 'export const KIT = {',
            f'  mark: {MARK},', f'  effects: {json.dumps(files)},', '  /** Where each take starts and how long it is, in seconds. */', '  takes: {', table(where) + ',', '  },', '  themes: {']
    for name, (f, w) in themes.items():
        text += [f'    {name}: {{', f'      files: {json.dumps(f)},', f'      layers: {json.dumps(w)},', '    },']
    text += ['  },', '} as const satisfies SoundKit;', '']
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('\n'.join(text))
