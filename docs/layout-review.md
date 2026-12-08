# Design references

The main view pairs one rotatable survey surface with its north–south depth profile. Prediction settings open on demand. Gaps removes the withheld samples from both views. The default prediction view colors the three reconstructed strips amber against the navy and silver survey surface.

- **Cortex** places a large mesh on a pale ground with the title on the left and controls near the bottom. The explorer uses that spacing to give the canyon room to rotate. [Cortex](https://github.com/MarinJursic/Cortex)
- **FŪDO** moves between a region and the terrain that defines it. Inspect gap applies that change of scale to the depth profile while preserving the map position. [FŪDO on Awwwards](https://www.awwwards.com/sites/fudo-climate-shapes-culture)
- **Terrain Test 08** uses a cool depth palette on a terrain cutout. The explorer renders its own survey-derived relief and reserves the warm color for predictions and error. [Terrain Test 08 on Dribbble](https://dribbble.com/shots/3583489-Terrain-Test-08-3d-Map-Generator)

The terrain, charts, screenshots and walkthrough are rendered from the included survey grids. Arrow keys rotate the focused terrain and move through the profile. The Flat control provides a top-down raster view. The app also switches to it if WebGL is unavailable. Motion preferences apply to the live interface.
