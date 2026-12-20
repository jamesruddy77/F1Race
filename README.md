# F1Race · Track Builder Racing

A browser prototype for designing a 2D circuit and racing it in 3D against three CPU cars. The cockpit edition includes first-person steering, animated gloves, a live dashboard, procedural skies and textured track surfaces.

## Play online

[Play Track Builder Racing](https://jamesruddy77.github.io/F1Race/)

## Run locally

Open `index.html` in a modern desktop browser with WebGL enabled. No installation or external assets are required.

For a local web server, run the following command from the project folder.

```sh
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Play

1. Select **Play** to open the track creator.
2. Drag on the canvas to draw a closed circuit. Releasing the pointer connects the ends.
3. Adjust width and corner smoothing. Select **Elevation / ramp** and click a control point to change its height.
4. Place a start line, checkpoint arches, and arcade hazards using the layout tools. The first manually placed checkpoint replaces the default checkpoints.
5. Select **Preview & race** to inspect the 3D circuit, then **Start race**.
6. Hold **W** or **↑** to accelerate and start the race. Use **S** or **↓** to brake and **A / D** or **← / →** to steer. Press **Esc** to pause.

The settings menu offers lap count, CPU difficulty, and optional synthesized engine audio. Slick zones reduce steering grip, slow zones reduce speed, moving foam gates can slow a car on contact, and rumble strips shake the cockpit. Pulse pads slow cars and boost pads increase their speed. Touch devices have on-screen driving controls.

**Save JSON** downloads a circuit and stores the last saved circuit in browser storage. **Load** imports a saved circuit. **Undo edit** reverses recent editor changes.

## Development

The project uses plain HTML, CSS, JavaScript, Canvas 2D, and WebGL.

| File | Purpose |
| --- | --- |
| `index.html` | Menu, editor, preview, and race interface |
| `styles.css` | Responsive interface styling |
| `engine.js` | Circuit sampling, procedural meshes, and WebGL rendering |
| `game.js` | Editor interactions, circuit files, and race simulation |
| `tests/engine.test.cjs` | Circuit and mesh tests |

Run the automated tests with Node.js 18 or newer.

```sh
node --test tests/*.test.cjs
```

## Prototype scope

Driving uses a simplified arcade model. Elevation is followed along the track and cars interact through basic proximity collisions. The prototype is designed for a keyboard and pointer.

Possible future work includes airborne jump physics, more detailed vehicles and scenery, weather, destructible game obstacles, and multiplayer track sharing.
