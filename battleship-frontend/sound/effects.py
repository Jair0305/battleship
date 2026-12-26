"""The effects of Battleship. Its figures use the notes of its music: D minor, with the motif D F A B flat A."""
import numpy as np

from kit import layers, together
from score import ping, struck
from shared import SHARED, crowd, spread


def drum(y, strength, seed):
    """the timpani of the music, tuned to its D, as loud as y"""
    hit = struck('timpani/hit', .65, 2.6)(strength, np.random.default_rng(seed))
    return hit * np.abs(y).max() / np.abs(hit).max()


def win(seed):
    """the motif with its B flat opens into D major, with the harp and the timpani under its last note"""
    q = .2
    end = 4.4 * q
    y = crowd(seed, {
        'felt_piano': (0, [(0, 'D4', .7), (q * 2 / 3, 'F4', .7), (q * 4 / 3, 'A4', .75), (2 * q, 'Bb4', .85), (3 * q, 'A4', .75), (end, 'D5', 1.0), (end, 'F#4', .85),
                           (0, 'D3', .7), (2 * q, 'G2', .7), (end, 'D2', .9), (end, 'A2', .8), (end, 'D3', .8)]),
        'harp': (-2, spread(end, 'D3 A3 D4 F#4 A4 D5 F#5 A5', .8, .04)),
        'pizzicato': (-4, [(0, 'D3', .8), (2 * q, 'G3', .8), (3 * q, 'A3', .8), (end, 'D3', 1.0), (end, 'A3', .9)])})
    return together((y, 0.0, 0), (drum(y, .95, seed), end, -5), (drum(y, .95, seed), 0.0, -11))


def loss(seed):
    """the motif sinks from its B flat to the low D, the timpani far off"""
    q = .3
    end = 4.6 * q
    y = crowd(seed, {
        'felt_piano': (0, [(0, 'Bb4', .62), (q * .66, 'A4', .58), (q * 1.33, 'F4', .56), (2 * q, 'D4', .55), (3.4 * q, 'C#4', .5), (end, 'D3', .55), (end, 'A2', .5), (end, 'D2', .5)]),
        'pizzicato': (-5, [(0, 'G3', .6), (2 * q, 'F3', .6), (3.4 * q, 'E3', .6), (end, 'D3', .6)])}, amount=.65)
    return together((y, 0.0, 0), (drum(y, .6, seed), end, -9))


EFFECTS = {
    **SHARED,
    # a ship picked up from the board, set down on the water and turned
    'lift': dict(n=3, lufs=-23, nudge=.5, end=.3, fade=.1, recipe=layers(
        {'sound': 'knock/plastic', 'cut': [.046, .14], 'pitch': 4, 'gain': -3, 'decay': .08}, {'sound': 'drip/drop', 'gain': -13, 'at': .01})),
    'place': dict(n=5, lufs=-20, nudge=.4, end=.4, fade=.15, recipe=layers(
        {'sound': 'knock/plastic', 'cut': [.046, .15], 'pitch': -3}, {'sound': 'click/snap', 'gain': -8, 'at': .002}, {'sound': 'splash/small', 'at': .02, 'gain': -11})),
    'rotate': dict(n=2, lufs=-23, recipe=layers({'sound': 'dial/click', 'cut': [0, .2], 'pitch': -5, 'lowpass': 6000, 'fade_out': .08})),
    # the fleet is ready and the battle begins
    'horn': dict(lufs=-19, end=2.8, fade=1.2, recipe=layers({'sound': 'ship_horn/blast', 'pitch': .76, 'lowpass': 900}, space='hall')),
    # a shot leaving, and the three ways it lands
    'fire': dict(n=4, lufs=-19, nudge=.7, end=.55, fade=.3, recipe=layers(
        {'sound': 'explosion/near', 'pitch': -4, 'lowpass': 1500, 'decay': .35}, {'sound': 'boom/heavy', 'gain': -4, 'decay': .3})),
    'water': dict(n=6, lufs=-18, nudge=1, end=1, fade=.45, recipe=layers(
        {'sound': 'splash/plunge', 'pin': (1, 3, 5, 7, 9, 11), 'pitch': -5}, {'sound': 'splash/big', 'pitch': -2, 'gain': -8})),
    'hit': dict(n=4, lufs=-14, nudge=.7, end=1.4, fade=.6, recipe=layers(
        {'sound': 'explosion/near'}, {'sound': 'metal/drop', 'cut': [.03, 1.2], 'pitch': -5, 'gain': -5, 'at': .01, 'decay': .6}, space='room')),
    'sunk': dict(n=2, lufs=-13, end=3.4, fade=1.2, recipe=layers(
        {'sound': 'explosion/near', 'pitch': -5}, {'sound': 'explosion/far', 'gain': -3},
        {'sound': 'door/creak', 'pitch': -11, 'at': .7, 'gain': -9, 'lowpass': 2200},
        {'sound': 'straw/bubbles', 'pitch': -5, 'at': 1.2, 'gain': -10, 'swell': .4, 'decay': 1.2}, space='studio')),
    # it is your turn: a sonar
    'turn': dict(lufs=-22, end=1.8, fade=.8, play=lambda seed: ping('D6', 2.0)),
    'win': dict(lufs=-16, end=4, fade=1.6, play=win),
    'loss': dict(lufs=-19, end=4, fade=1.5, play=loss),
}
