"""CPU-only heteroscedastic residual MLP with explicit Laplace likelihood gradients."""

import numpy as np

SEEDS = (11, 23, 47)
EPOCHS = 32
BATCH = 384


def design(t, chord, features, spatial):
    """Both the envelope and all geometry contrasts vanish where required."""
    feats = features if spatial else features[:, :6]
    amplitude = np.sqrt((feats**2).mean(axis=1))
    w, n = chord.shape
    f = np.broadcast_to(
        feats / np.maximum(amplitude[:, None], 0.2), (w, n, feats.shape[1])
    )
    tgrid = np.broadcast_to(t, (w, n))
    extras = np.stack(
        [
            tgrid,
            np.broadcast_to(np.log1p(amplitude), (w, n)),
            np.full((w, n), np.log2(w / 4)),
        ],
        axis=-1,
    )
    x = np.concatenate((f, extras), axis=-1).reshape(w * n, -1)
    env = tgrid * (1 - tgrid)
    signal = env * amplitude
    scale = 0.15 + env * (1 + amplitude)
    return x, signal.ravel(), scale.ravel()


def initialize(n, seed):
    rng = np.random.default_rng(seed)
    params = []
    for d, h in ((n, 32), (32, 24), (24, 2)):
        params.extend([rng.normal(0, np.sqrt(2 / (d + h)), (d, h)), np.zeros(h)])
    return params


def forward(x, params):
    w1, b1, w2, b2, w3, b3 = params
    h1 = np.tanh(x @ w1 + b1)
    h2 = np.tanh(h1 @ w2 + b2)
    raw = h2 @ w3 + b3
    return h1, h2, raw


def nll(params, data, grad=False):
    x, signal, base_scale, target = data
    h1, h2, raw = forward(x, params)
    squash = np.tanh(raw[:, 1] / 2)
    spread = base_scale * np.exp(2 * squash)
    residual = signal * raw[:, 0] - target
    loss = np.mean(np.abs(residual) / spread + np.log(2 * spread))
    if not grad:
        return float(loss)
    delta = np.stack(
        (
            signal * np.sign(residual) / spread,
            (1 - np.abs(residual) / spread) * (1 - squash**2),
        ),
        axis=1,
    ) / len(x)
    d2 = (delta @ params[4].T) * (1 - h2 * h2)
    d1 = (d2 @ params[2].T) * (1 - h1 * h1)
    return float(loss), [
        x.T @ d1,
        d1.sum(axis=0),
        h1.T @ d2,
        d2.sum(axis=0),
        h2.T @ delta,
        delta.sum(axis=0),
    ]


def fit(train, validation, seed):
    p = initialize(train[0].shape[1], seed)
    m, v = [[np.zeros_like(a) for a in p] for _ in range(2)]
    rng = np.random.default_rng(seed + 1000)
    step = 0
    best, history = None, []
    for epoch in range(EPOCHS):
        order = rng.permutation(len(train[0]))
        for ix in range(0, len(order), BATCH):
            idx = order[ix : ix + BATCH]
            _, gradients = nll(p, [a[idx] for a in train], grad=True)
            step += 1
            for j, g in enumerate(gradients):
                m[j] = 0.9 * m[j] + 0.1 * g
                v[j] = 0.999 * v[j] + 0.001 * g * g
                p[j] -= (
                    0.002
                    * (m[j] / (1 - 0.9**step))
                    / (np.sqrt(v[j] / (1 - 0.999**step)) + 1e-8)
                )
        score = nll(p, validation)
        history.append(score)
        if best is None or score < best[0]:
            best = (score, epoch + 1, [a.copy() for a in p])
    return best[2], dict(
        seed=seed,
        epoch=best[1],
        validationNLL=best[0],
        curve=history,
        parameterCount=sum(a.size for a in p),
    )


def predict(params, x, signal, scale, chord):
    raw = forward(x, params)[-1]
    mean = chord.ravel() + signal * raw[:, 0]
    laplace = scale * np.exp(2 * np.tanh(raw[:, 1] / 2))
    return mean.reshape(chord.shape), laplace.reshape(chord.shape)
