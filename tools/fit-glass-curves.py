"""Reproduce the constrained timing fits from the repository root.

Optional research tool using NumPy and SciPy. No dependency at runtime.
Each row is (presentation time in ms, observed scalar). Hold out the odd
rows *before* fitting. Compare by time rather than by Bézier parameter.
"""
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

PARAM = np.linspace(0, 1, 4097)


def cubic(a, b):
    u = PARAM
    return 3 * (1 - u)**2 * u * a + 3 * (1 - u) * u**2 * b + u**3


def sample(points, time):
    a, b, c, d = points
    return np.interp(time, cubic(a, c), cubic(b, d))


def fit(name, time, displacement, moving=False):
    # A new contact starts from rest. The first observed menu frame is
    # already in motion. Require a horizontal tangent at the settled end.
    def controls(v):
        return [v[0], v[1] if moving else 0, v[-1], 1]

    def error(v):
        return sample(controls(v), time[::2]) - displacement[::2]

    best = least_squares(error, [.27, .6, .3] if moving else [.27, .3],
                         bounds=(.01, .93), loss='soft_l1', f_scale=.05)
    p = np.round(controls(best.x), 3)
    delta = sample(p, time) - displacement
    rms = lambda v: np.sqrt(np.mean(v**2))
    milestones = np.interp([.5, .9], cubic(p[1], p[3]), cubic(p[0], p[2]))
    print(f'{name:9s}', p, f'RMSE {rms(delta):.4f}, held out {rms(delta[1::2]):.4f},',
          't50/t90', np.round(milestones, 4))


observations = json.loads(Path('tests/fixtures/glass-points.json').read_text())
for name, rows in observations.items():
    t, y = np.transpose(rows)
    first = 0 if name == 'expand' else y[0]
    fit(name, t / t[-1], (y - first) / (y[-1] - first), name == 'expand')

# Analytic zero-velocity step at 1 ms spacing, normalized at the end.
for name, w, ratio, ms in [('morph', 32, .97, 210), ('glide', 20.5, .96, 312),
                           ('reveal', 38, 1, 160), ('contact', 48, .89, 104)]:
    t = np.linspace(0, 1, ms + 1)
    a = w * t * ms / 1000
    d = np.sqrt(1 - ratio**2)
    phase = np.cos(a * d) + (a if d == 0 else ratio * np.sin(a * d) / d)
    y = 1 - np.exp(-ratio * a) * phase
    fit(name, t, y / y[-1])
