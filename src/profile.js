import { cols, rows, extent, spacing, profileColumn, fmt } from "./data.js";
const svgNS = "http://www.w3.org/2000/svg";
function element(tag, attrs, txt) {
  const n = document.createElementNS(svgNS, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (txt !== undefined) n.textContent = txt;
  return n;
}
export class Profile {
  constructor(el, state, onRow) {
    this.el = el;
    this.state = state;
    this.onRow = onRow;
    this.svg = el.querySelector("svg");
    this.el.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" || e.buttons === 1) this.pick(e);
    });
    this.el.addEventListener("pointerdown", (e) => {
      this.el.setPointerCapture(e.pointerId);
      this.pick(e);
    });
    this.el.addEventListener("keydown", (e) => {
      const step = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowDown: -1,
        ArrowUp: 1,
        PageDown: -10,
        PageUp: 10,
      }[e.key];
      if (step || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        this.onRow(
          e.key === "Home"
            ? this.low
            : e.key === "End"
              ? this.high
              : Math.max(this.low, Math.min(this.high, this.state.row + step)),
        );
      }
    });
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(el);
  }
  pick(e) {
    const frac =
      (e.clientX - this.el.getBoundingClientRect().left - this.left) /
      (this.right - this.left);
    this.onRow(
      Math.round(
        this.low + (this.high - this.low) * Math.max(0, Math.min(1, frac)),
      ),
    );
  }
  draw() {
    if (!this.data || !this.el.clientWidth) return;
    const w = this.el.clientWidth,
      h = this.el.clientHeight,
      svg = this.svg;
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const focus = this.state.focus;
    const band = this.data.bands[this.state.band];
    this.low = focus ? band[0] - 3 : 0;
    this.high = focus ? band[1] + 2 : rows - 1;
    this.left = 46;
    this.right = w - 13;
    const x = (r) =>
      this.left +
      ((r - this.low) / (this.high - this.low)) * (this.right - this.left);
    const ref = (r) => this.data.depth[r * cols + profileColumn],
      pred = (r) => this.data.pred[r * cols + profileColumn];
    const values = [];
    const masked = this.state.layer === "mask";
    const compare = ["recon", "error"].includes(this.state.layer);
    for (let r = this.low; r <= this.high; r++) {
      if (masked && this.data.mask[r]) continue;
      values.push(ref(r));
      if (compare) values.push(pred(r));
    }
    const spread = Math.max(...values) - Math.min(...values);
    const step =
      [1, 2, 5, 10, 20, 50, 100, 200, 250, 500].find((s) => s >= spread / 3) ||
      500;
    const min = Math.floor(Math.min(...values) / step) * step,
      max = Math.ceil(Math.max(...values) / step) * step;
    const top = 9,
      bottom = h - 23,
      y = (d) => top + ((d - min) / (max - min || 1)) * (bottom - top);
    const add = (...args) => svg.append(element(...args));
    for (let d = min; d <= max; d += step) {
      add("line", {
        x1: this.left,
        y1: y(d),
        x2: this.right,
        y2: y(d),
        class: "axis-grid",
      });
      add(
        "text",
        {
          x: this.left - 9,
          y: y(d) + 3,
          "text-anchor": "end",
          class: "axis-label",
        },
        fmt(d),
      );
    }
    for (const [a, b] of this.data.bands) {
      if (a > this.high || b < this.low) continue;
      add("rect", {
        x: x(a - 0.5),
        y: top,
        width: x(b) - x(a),
        height: bottom - top,
        fill: "#f0b467",
        "fill-opacity": ".09",
      });
    }
    const distanceTicks = focus
      ? [this.low, Math.round((this.high + this.low) / 2), this.high]
      : [0, 60, 120, 180, 239];
    for (const r of distanceTicks)
      add(
        "text",
        {
          x: x(r),
          y: h - 4,
          "text-anchor":
            r === this.low ? "start" : r === this.high ? "end" : "middle",
          class: "axis-label",
        },
        focus
          ? `${fmt(r * spacing)} m`
          : `${((r * spacing) / 1000).toFixed(r === 239 ? 2 : 1)} km`,
      );
    const line = (a, b, f) =>
      Array.from(
        { length: b - a + 1 },
        (_, i) =>
          (i ? "L" : "M") + x(a + i).toFixed(2) + " " + y(f(a + i)).toFixed(2),
      ).join(" ");
    let start = this.low;
    for (let row = this.low; row <= this.high + 1; row++) {
      if (row <= this.high && !(masked && this.data.mask[row])) continue;
      if (start < row) {
        const d = line(start, row - 1, ref);
        add("path", {
          d: d + ` L${x(row - 1)} ${bottom} L${x(start)} ${bottom} Z`,
          fill: "#668da5",
          "fill-opacity": ".08",
        });
        add("path", {
          d,
          fill: "none",
          stroke: "#344d63",
          "stroke-width": 1.6,
        });
      }
      start = row + 1;
    }
    if (compare)
      for (const [a, b] of this.data.bands) {
        if (a <= this.high && b >= this.low)
          add("path", {
            d: line(a - 1, b, pred),
            fill: "none",
            stroke: "#985016",
            "stroke-width": 2,
            "stroke-dasharray": "4 2",
          });
      }
    this.marker = element("g", {});
    svg.append(this.marker);
    this.xy = { x, y, pred, ref, top, bottom };
    this.cursor();
  }
  cursor() {
    if (!this.marker) return;
    const { x, y, pred, ref, top, bottom } = this.xy,
      r = this.state.row;
    this.marker.replaceChildren(
      element("line", {
        x1: x(r),
        y1: top,
        x2: x(r),
        y2: bottom,
        stroke: "#865120",
        "stroke-width": 1,
        "stroke-dasharray": "2 4",
      }),
    );
    const withheld = this.state.layer === "mask" && this.data.mask[r];
    const compare = ["recon", "error"].includes(this.state.layer);
    if (!withheld)
      this.marker.append(
        element("circle", {
          cx: x(r),
          cy: y(ref(r)),
          r: 3.3,
          fill: "#344d63",
          stroke: "#f6f7f5",
        }),
      );
    if (compare && this.data.mask[r])
      this.marker.append(
        element("circle", {
          cx: x(r),
          cy: y(pred(r)),
          r: 2.7,
          fill: "#b96827",
          stroke: "#17222e",
        }),
      );
    this.el.setAttribute("aria-valuemin", this.low);
    this.el.setAttribute("aria-valuemax", this.high);
    this.el.setAttribute("aria-valuenow", r);
    this.el.setAttribute(
      "aria-valuetext",
      `${fmt(r * spacing)} meters from A. ${withheld ? "Survey depth withheld." : "Survey grid " + fmt(ref(r), 1) + " meters."} ${compare && this.data.mask[r] ? "Predicted " + fmt(pred(r), 1) + " meters." : ""}`,
    );
  }
}
