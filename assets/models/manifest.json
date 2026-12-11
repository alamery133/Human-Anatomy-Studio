# Human Anatomy Studio

## Structure
index.html · lab/anatomy-lab.js · assets/models/manifest.json (+ your .glb files)

## IMPORTANT: real meshes are not bundled
The build environment had no internet, so no anatomical mesh could be downloaded. The lab draws ONLY real GLB files;
missing ones are reported as "unavailable" (no spheres/cylinders are substituted). Lessons, glossary, flashcards, 200-question exam and progress are untouched.

## Add models
Names must match manifest ids (skull.glb, heart.glb, lungs.glb ...). Quick test: drag .glb files onto the 3D canvas.
1. Z-Anatomy (CC BY-SA 4.0): https://github.com/Z-Anatomy/Models-of-human-anatomy — open .blend in Blender, select a structure group, File > Export > glTF 2.0 (.glb), enable Draco compression + Apply Modifiers.
2. BodyParts3D (CC BY 4.0; older files CC BY-SA 2.1 Japan): https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html — OBJ files; merge per structure in Blender, export GLB.
Edit manifest.json to add more structures (also add matching entries to ANATOMY_3D_DATA for the info panel).
Licence: derived Z-Anatomy meshes must be redistributed under CC BY-SA 4.0 with attribution.

## Run / host
Needs http(s) (not file://): `python -m http.server 8000`, or free hosting: GitHub Pages / Netlify / Cloudflare Pages.
Internet needed for Three.js r128 (+GLTFLoader/OrbitControls from jsDelivr), Tailwind and Google Fonts unless vendored.
Educational tool — not for medical diagnosis.
