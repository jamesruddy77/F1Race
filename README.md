# F1Race · Track Builder Racing

Design a circuit in 2D and race it in a first-person 3D cockpit. Play solo against CPU racers or create an online room.

## Play online

[Play Track Builder Racing](https://jamesruddy77.github.io/F1Race/)

## Create and race

1. Select **Play** and drag on the design canvas to draw a closed circuit.
2. Adjust width and corner smoothing. Select **Elevation / ramp** and click a control point to change its height.
3. Choose **Place jump ramp**, set its height and angle under **Track settings**, then click the track where the ramp should begin. Use **Remove ramp** to remove it. The example circuit includes a jump.
4. Choose a scenery preset under **Track settings**. Countryside, forest, desert, city, snowy mountains and futuristic environments generate around the circuit.
5. Place a start line, checkpoints and arcade zones. The first manually placed checkpoint replaces the defaults.
6. Select **Preview & race**, then **Start race**. Hold **W / ↑** to accelerate, **S / ↓** to brake, and **A / D** or **← / →** to steer. In the air, steering rolls the car and acceleration or braking adjusts pitch. Press **Esc** to pause controls. Touch devices have on-screen controls.

Every circuit has a marked pit entry on the right after the start line, a separate lane, garages and an exit. Stop in the blue service area below 25 km/h for 2.5 seconds to repair. A failed engine cannot drive. Use **Tow to pit** for a timed recovery and replacement. Severe crashes can also require a tow.

The component panel tracks the engine, nose, wings, left and right bodywork, each tire and each suspension. Impacts damage the contacted area. Airborne cars can rotate and tumble on landing. Severe crashes can show a non-graphic driver ejection, while damaged engines produce smoke and failure produces a brief flash. Camera shake can be adjusted in Settings. The podium shows the top three finishers with an animated camera and confetti.

**Save JSON** downloads the circuit and stores the last saved circuit in browser storage. **Load** imports a circuit. **Undo edit** reverses recent edits.

## Online rooms

Choose **Online multiplayer**, enter a racer name and create a room. Share the room code or copy its invite link. Friends can enter the code and select **Ready**. The host can choose the current or example circuit, lap count, CPU difficulty and number of CPU opponents, then start when everyone is ready.

Rooms use PeerJS for connection signaling and peer-to-peer data. An internet connection is required. Some networks may prevent a direct connection. The host must keep the game open and active during the race. Online controls pause locally while the race continues.

## Development

The game uses HTML, CSS, Canvas 2D and WebGL. PeerJS is bundled in `peerjs.min.js` with its license in `PEERJS-LICENSE.txt`.

Run a local server from the project folder with `python -m http.server 8000`, then open `http://localhost:8000`.

| File | Purpose |
| --- | --- |
| `engine.js` | Circuit sampling, procedural meshes and WebGL rendering |
| `race.js` | Driving, collisions, damage, pit repairs and race ordering |
| `vehicle.js` | Component health, vehicle performance and driver motion |
| `rooms.js` | Online rooms and host/guest race updates |
| `game.js` | Editor, interface, cockpit and podium |
| `styles.css`, `extras.css` | Responsive interface styling |

Run the tests with Node.js 18 or newer.

```sh
node --test tests/*.test.cjs
```

## Prototype scope

The driving, airborne motion and driver ragdoll use simplified arcade physics. Online play is peer-to-peer and depends on the room host.
