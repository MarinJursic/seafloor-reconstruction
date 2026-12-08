# Seafloor Gaps Explorer

- Use Node 22+ and `npm ci`. Start the workspace with `npm run dev` on localhost:4379. `npm run build` creates a self-contained `dist/index.html`.
- Use the Python environment described in the README. Run `python analysis/acquire.py` to rebuild the three 20 m windows from the checksum-pinned USGS archive. Run `python analysis/experiment.py` to regenerate the browser data and results from those windows.
- Preserve the train/validation/test geography and mask hidden cells before computing prediction features. Label published grid values as survey-derived reference depths. Record methodological changes and rerun the analysis before changing numerical claims.
- Keep the map, profile and inspector together. Use navy surfaces, silver depth values and one amber comparison accent. Retain keyboard input, reduced-motion support, the flat map and units in the accessible readouts.
- Run `npm test`, the Python unittest discovery command and `npm run test:ui`. Use `npm run capture` after visual changes. Keep raw downloads, environments, temporary build files and local settings out of version control.
