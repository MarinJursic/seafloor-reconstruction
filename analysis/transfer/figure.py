"""Generate the release figure directly from the scored transfer artifact."""

import json
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from .data import OUT, ROOT


def render():
    report = json.loads((OUT / "transfer.json").read_text())
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.0), layout="constrained")
    fig.suptitle(
        "Reconstructing withheld seafloor survey strips",
        fontsize=16,
        fontweight="semibold",
    )
    ax, cal = axes
    widths = [80, 160, 320]
    for name, color, marker, style in [
        ("linear", "#61788a", "^", ":"),
        ("pchip", "#456b87", "s", "--"),
        ("kriging", "#29404e", "x", "-."),
        ("ensemble", "#a45014", "o", "-"),
    ]:
        values = [
            np.mean(
                [
                    report["scenarios"][f"{s}-{a}-{w}"]["metrics"][name]["mae"]
                    for s in ("hueneme", "halfmoon")
                    for a in ("EW", "NS")
                ]
            )
            for w in widths
        ]
        ax.plot(
            widths,
            values,
            marker=marker,
            color=color,
            ls=style,
            label=report["methods"][name],
        )
    ax.set(
        title="Depth error by gap width",
        xlabel="Withheld width (m)",
        ylabel="Equal-site mean absolute error (m)",
        xticks=widths,
        ylim=(0, 1.35),
    )
    cal.plot([45, 100], [45, 100], ":", color="#888", label="Nominal coverage")
    levels = [0.5, 0.8, 0.9, 0.95]
    for s, label, c, m in [
        ("hueneme", "Hueneme Canyon · 6 tiles", "#a45014", "o"),
        ("halfmoon", "Half Moon Bay · 1 tile", "#456b87", "s"),
    ]:
        ys = [
            100
            * np.mean(
                [
                    v["intervals"][str(q)]["coverage"]
                    for key, v in report["scenarios"].items()
                    if key.startswith(s)
                ]
            )
            for q in levels
        ]
        cal.plot(np.array(levels) * 100, ys, marker=m, color=c, label=label)
    cal.set(
        title="Interval coverage after transfer",
        xlabel="Nominal coverage (%)",
        ylabel="Observed coverage (%)",
        xticks=[50, 65, 80, 95],
        xlim=(45, 100),
        ylim=(45, 100),
    )
    for a in axes:
        a.spines[["top", "right"]].set_visible(False)
        a.grid(axis="y", color="#e2e8eb")
        a.set_axisbelow(True)
        a.legend(frameon=False, fontsize=8)
    fig.savefig(
        ROOT / "outputs/04-transfer-results.png",
        dpi=180,
        facecolor="white",
        metadata={"Title": "External transfer and uncertainty calibration"},
    )
    plt.close(fig)


if __name__ == "__main__":
    render()
