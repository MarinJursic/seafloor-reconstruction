# Layout and interaction review

The workspace was exercised in Chrome with a real WebGL context, in a flat-only offline browser, and at widths of 320, 390, 768, 820, 1024 and 1440 CSS pixels. The three release screenshots show the working application at 1440 × 900 and 390 × 844 viewport sizes, captured full-page at 1.5× density. The numerical and browser checks are executable from the README.

The desktop and phone layouts expose the four layers and both methods. On a phone the layer choices follow the map so they are close to the relief they change. The profile keeps the same transect when its distance range changes. The error screenshot shows the largest 320 m ridge residual at 2,300 m from A. The mobile screenshot shows the three masked strips.

Automated WCAG 2.1 A/AA checks found zero violations in the tested desktop, phone and open-notes states. Keyboard checks exercised orbital rotation, camera reset, profile position, dialog dismissal and focus return. The flat map survived both a missing WebGL implementation and context loss. Human assistive-technology testing and physical-device testing are outside this verification.

## Design-taste-frontend check

`GATE: OPEN 36 (rounds used up)`. The checker also reported 12 warnings. No findings were waived. The tool evaluates a scrolling promotional page. Its expected viewport-height sections, call-to-action placement, coordinate restrictions and single content margin differ from the requested map workspace. The complete open findings are listed below.

The screenshot inspection found readable titles above the terrain and intact mobile controls. The canvas has a transparent area under the heading, the map footer contains coordinates, and the phone mode switch is a sibling of the canvas. The mobile inspector uses CSS display: contents so its children can appear near the map and chart. These choices explain the canvas overlap, switch spill and inspector cut-text detections. Button targets in the mobile segmented controls were enlarged, a shader-failure fallback was added, and the numerical readouts were checked against centimeter source values.

| Check | Reported element | Width (px) |
|---|---|---|
| hero-fill | main#workspace > aside.inspector Map layers | 1440 |
| flush | main#workspace > section.map > div.map-footer 36.775° N 122.015° W 4.8 × 4.8 km Drag t | 1440 |
| flush | main#workspace > aside.inspector > section.inside.results > button.link-button Method & s | 1440 |
| overlap-text | main#workspace > section.map > div.viewport > canvas.web | 1440, 390 |
| cta | main#workspace > section.map | 1440, 390 |
| cta | main#workspace > section.profile Depth profile | 1440, 390 |
| copy-headline | h1#map-title Monterey Canyon | 1440 |
| heading-scale | strong#mae 2.73 m | 1440 |
| coordinates | main#workspace > section.map > div.map-footer > span:nth-of-type(1) 36.775° N 122.015° W | 1440 |
| moment-none | (the page) | 1440 |
| hero-screen | main#workspace > section.map North Pacific / California marginMontere | 1440 |
| hero-screen | main#workspace > aside.inspector Map layers Survey surfaceGridded referen | 1440 |
| section-height | div#app > footer.statusbar Retrospective experimentUSGS / MBARI · 2 | 1440 |
| section-height | main#workspace > section.profile A—BDepth profile Full transectInspect ga | 1440 |
| section-air | main#workspace > aside.inspector / main#workspace > section.profile | 1440 |
| one-section | h1#map-title Monterey Canyon | 1440 |
| one-section | main#workspace > aside.inspector Map layers Survey surfaceGridded referen | 1440 |
| one-heading | aside.inspector > section.inside.experiment > div.section-title > h2 Experiment | 1440 |
| one-heading | h2#profile-title Depth profile | 1440 |
| container-edges | main#workspace > section.map North Pacific / California marginMontere | 1440 |
| container-edges | div#app > header.topbar Seafloor Gaps Explorer Explorer Field no | 1440 |
| container-edges | a.skip Skip to terrain workspace | 1440 |
| container-edges | div#app Seafloor Gaps Explorer Explorer Field no | 1440 |
| container-edges | main#workspace > aside.inspector > section.inside.layers Map layers Survey surfaceGridded | 1440 |
| container-edges | main#workspace > aside.inspector > section.inside.experiment Experiment Withheld strip wi | 1440 |
| container-edges | aside.inspector > section.inside.results > div.section-title > h2 Holdout error | 1440 |
| container-edges | main#workspace > section.profile > div.chart > svg 4006008001,0000.0 km1.2 km2.4 km3.6 km | 1440 |
| row-lines | aside.inspector > section.inside.layers > div.layer-list > button:nth-of-type(1) Survey s | 1440 |
| row-lines | aside.inspector > section.inside.layers > div.layer-list > button:nth-of-type(2) Withheld | 1440 |
| row-lines | aside.inspector > section.inside.layers > div.layer-list > button:nth-of-type(3) Reconstr | 1440 |
| hero-fill | main#workspace > section.profile Depth profile | 390 |
| flush | section.map > div.map-footer > span:nth-of-type(1) > span.mono 36.775° N 122.015° W | 390 |
| spill | main#workspace > section.map > div.view-switch.segmentation 3D terrain Flat map | 390 |
| cut-text | aside.inspector > section.inside.layers > div.section-title > h2 Map layers | 390 |
| off-grid | section.map > div.map-footer > span:nth-of-type(1) > span.mono 36.775° N 122.015° W | 390 |
| container | page | 1440, 390 |
