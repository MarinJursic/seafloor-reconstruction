const paths = {
  layers: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  terrain: '<path d="m2 18 7-11 5 7 3-4 5 8zM7 10l2 2 2-1"/>',
  plane: '<path d="m3 8 6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 5v13m6-10v13"/>',
  book: '<path d="M4 5h6c1 0 2 1 2 2v13c0-2-2-3-4-3H4zm16 0h-6c-1 0-2 1-2 2v13c0-2 2-3 4-3h4z"/>',
  arrow: '<path d="M6 17 18 5M8 5h10v10"/>',
  reset: '<path d="M4 11a8 8 0 1 1 1.8 6M4 4v7h7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  cross:
    '<circle cx="12" cy="12" r="6"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  sliders:
    '<path d="M3 7h8m4 0h6M3 17h3m4 0h11"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  profile: '<path d="M3 4v15h18M5 8l5 4 3-2 4 5 4-5"/>',
  compass: '<path d="m12 2 6 17-6-3-6 3z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  locate:
    '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  orbit:
    '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="1.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};
export function icon(name, size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
export const mark =
  '<svg width="37" height="34" viewBox="0 0 42 38" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 27C8 28 9 5 21 5c9 0 11 19 19 18M2 31C10 31 12 10 21 10s11 18 19 17M3 35c10-1 13-20 19-20s10 17 18 16M5 37c9-1 14-17 18-17s8 13 14 14"/></svg>';
