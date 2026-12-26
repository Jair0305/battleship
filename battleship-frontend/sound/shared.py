"""The effects of both NightlyGames sites: buttons, dialogs, the chat and the clock."""
from kit import figure, layers, together

KNOCK = {'sound': 'knock/hollow', 'pitch': -5, 'lowpass': 900, 'decay': .12}

SHARED = {
    # a button: a soft key going down
    'tap': dict(n=4, lufs=-24, nudge=.5, recipe=layers({'sound': 'keyboard/mechanical', 'pin': (0, 2, 4, 6), 'cut': [.012, .16], 'pitch': -3, 'lowpass': 5200, 'fade_out': .05})),
    # a choice made and taken back: the same key down and up
    'on': dict(lufs=-22, recipe=layers({'sound': 'toggle/key_down', 'lowpass': 7000})),
    'off': dict(lufs=-22, recipe=layers({'sound': 'toggle/key_up', 'lowpass': 7000})),
    # a dialog: a page turned one way and the other
    'open': dict(lufs=-23, sound='next/page'),
    'close': dict(lufs=-24, sound='back/turn'),
    'error': dict(lufs=-19, sound='error/knock'),
    # what cannot be done here: a dull knock, much softer than an error
    'refuse': dict(n=2, lufs=-24, recipe=layers(KNOCK)),
    'message': dict(n=2, lufs=-19, sound='receive/cork'),
    # somebody at the door
    'arrival': dict(lufs=-17, sound='notify/knock'),
    'tick': dict(n=2, lufs=-23, recipe=layers({'sound': 'tock/wood', 'pin': (0, 1), 'pitch': 3, 'lowpass': 9000, 'decay': .06}, {'sound': 'tick/key', 'gain': -8})),
}


def played(voice, notes, amount=.35, room='studio'):
    """a few notes on one instrument"""
    return lambda seed: figure(notes, voice, seed=seed, room=room, amount=amount)


def crowd(seed, parts, room='hall', amount=.5):
    """{voice: (dB, notes)} played at once in one room"""
    return together(*[(figure(notes, voice, seed=seed + i, room=room, amount=amount), 0.0, db) for i, (voice, (db, notes)) in enumerate(parts.items())])


def spread(at, names, strength, step=.035):
    """a chord rolled from its lowest note"""
    return [(at + step * i, name, strength) for i, name in enumerate(names.split())]
