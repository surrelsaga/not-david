<p align="center">
  <img src="build/icon.png" width="128" alt="Not David icon">
</p>

<h1 align="center">Not David</h1>

<p align="center">
A pixel stealth heist where your real face is your thief's head.
When the guard's light hits you, hold still and pretend to be a statue.
Blink, talk or move your head, and you're caught.
</p>

<p align="center">
<a href="https://dev.to/daniel_ng/red-light-green-light-but-its-a-statue-heist--31e8">Read the write-up on DEV</a> · <a href="https://youtu.be/zm_e2-i3ZP8">Watch the demo</a> · <a href="https://github.com/surrelsaga/not-david/releases/latest">Download</a>
</p>

![The Egyptian Wing](docs/egyptian-wing.png)

## How to play

You sneak through a museum at night to steal a famous painting (in the Egyptian Wing, the Golden Mask). Guards walk the floors with lanterns.

1. **Sneak** with A/D or the arrow keys. Jump with Space, W or Up. Climb ladders with W/S or Up/Down.
2. **The guard turns.** You hear his steps stop and see a "!". You have about a second to hide in the dark or stand on an exhibit.
3. **Freeze.** On a statue you turn to marble; in a frame you turn to paint. The sign shows which face to make (smile, scream or blank). Each guard checks something different: blinks, talking or head movement.
4. **The guard looks away.** Keep going.
5. **Grab the real painting** (some are fakes) **and carry it out the door.**

Some exhibits have their own rules:

- **Mummy:** close your eyes when you hear the warning sound, and open them at the low chime.
- **Armour:** blink and make any face you like, just keep your head still.

Your eyes dry out in the light, so the trick is to blink during the "!", just before the light hits. If you're caught, a **Caught Cam** shows your pixel face at the moment you slipped. You start again from the last lantern, and if you were carrying the painting, you drop it.

![Caught](docs/caught.png)

**Maps:** start in the **Grand Hall**. Escape it and the **Egyptian Wing** opens: sandstone, torchlight, mummies and the Golden Mask.

**Pick-ups:** coins, an extra heart, a speed boost and a few seconds of invisibility.

**Multiplayer:** up to 4 players online. The host shares a 4-letter room code and picks the map. Everyone races to the same painting, and the first thief to bring it to their own exit wins. Coins buy distractions (a pigeon, a spider, a fly, slime) that cover your rivals' screens.

Both modes start with a short tutorial that teaches everything above.

## How it works

```mermaid
flowchart LR
  cam[Laptop camera] --> sdk[Presage SmartSpectra SDK<br/>runs on your computer]
  sdk -->|blinks, talking,<br/>expression, head pose| game[Game rules<br/>Phaser]
  cam --> face[Small pixel face<br/>for your thief's head]
  face --> game
  game <-->|multiplayer only:<br/>positions + pixel face| server[Room server<br/>WebSocket]
```

- **The SDK** reads your camera on your own computer and sends the game four live signals: blinks, talking, facial expression and head movement.
- **The game** turns those into rules: a blink or a word under the light raises the guard's suspicion; the face on the sign must match your expression.
- **Your face** is cropped and turned into a tiny pixel portrait for the thief's head.
- **The room server** only relays players' positions, scores and pixel faces in multiplayer. It doesn't store anything.

## Your camera and your data

- The game asks before it turns on the camera.
- The camera video never leaves your computer and is never saved or recorded.
- The SDK checks its licence with Presage's servers when it starts. Your video is not sent.
- In multiplayer, you choose whether to share your pixel face. If you do, only the small pixel picture goes to the other players in your room, never the camera video, and it isn't saved. You can play without it.
- Going back to the title turns the camera off and clears your face from memory.

## Tech stack

- **Electron**: runs the game as a desktop app on Mac and Windows
- **Phaser 3 + TypeScript**: the game
- **electron-vite**: builds and runs the app while developing
- **Presage SmartSpectra SDK** (`@smartspectra/node-sdk`): live face signals from the camera
- **Node + ws**: the multiplayer room server, hosted on Render
- **Vitest**: tests
- **electron-builder**: makes the .dmg and .exe files

## Get Not David

### Recommended: download the game

The downloaded game has everything set up, no keys needed.
Go to [Releases](https://github.com/surrelsaga/not-david/releases/latest):

- **Mac (Apple Silicon):** `Not.David-0.1.1-arm64.dmg`. Open it and drag Not David to Applications.
  The app isn't signed by Apple, so macOS may say it "can't be opened". Fix it once by running
  this in Terminal, then open the game as usual:

  ```sh
  xattr -cr "/Applications/Not David.app"
  ```
- **Windows:** `Not.David-0.1.1-x64.exe`. If Windows warns you, click More info, then Run anyway.

You need a camera.

### Or run it yourself

You need:

- A Mac with Apple Silicon or a Windows x64 PC, with a camera
- Node.js 22.18 or newer
- A free Presage API key from [physiology.presagetech.com](https://physiology.presagetech.com)

1. Get the code:

   ```sh
   git clone https://github.com/surrelsaga/not-david.git
   cd not-david
   npm install
   ```

2. Copy `.env.example` to `.env` and paste your key:

   ```sh
   RENDERER_VITE_PRESAGE_API_KEY=your-key
   ```

3. Run it:

   ```sh
   npm run dev
   ```

   Or make your own app file: `npm run dist:mac` (Mac) or `npm run dist:win` (Windows).

Multiplayer uses the hosted room server by default. To run your own, start `npm run server` (port 8787) and add `RENDERER_VITE_SERVER_URL=ws://localhost:8787` to `.env`.

Other commands: `npm test` runs the tests, `npm run typecheck` checks types, and `npm run map` rebuilds the maps from the text files in `maps/`.

## Good to know

- **Good light helps.** Sit facing a light, with your whole face in view.
- **Stuck on "Reconnecting to the face service…"?** A VPN can slow the SDK's licence check a lot. Cloudflare WARP did for us. Turn it off and it connects almost at once.
- **Step away from the camera** and the game pauses. Come back and press Space.
- macOS asks for camera access the first time. If you said no, turn it on in System Settings → Privacy & Security → Camera.

## Credits

Free assets made by these people. Thank you!

| Asset | Used for | Author | Licence |
|---|---|---|---|
| [GothicVania Church Pack](https://opengameart.org/content/gothicvania-church-pack) | Masonry, moonlit window, wall sconce | Luis Zuno (ansimuz) | CC0 |
| [Gothicvania Patreon's Collection](https://opengameart.org/content/gothicvania-patreons-collection) | Stone fill and floor ledges | Luis Zuno (ansimuz) | CC0 |
| [Pixel Art Castle Tileset](https://opengameart.org/content/pixel-art-castle-tileset) | Ladder, chandelier, exit door, banner | rubberduck | CC0 |
| [Egyptian tileset](https://opengameart.org/content/egyptian-tileset) | Egyptian Wing walls, reliefs and trims | gtkampos | CC-BY 3.0 |
| [Classical Ruin Tiles](https://opengameart.org/content/classical-ruin-tiles) | Egyptian Wing sandstone and urns | surt | CC0 |
| [Grotto Escape II Environment](https://opengameart.org/content/grotto-escape-ii-environment) | Egyptian Wing torch and brazier base | Luis Zuno (ansimuz) | CC-BY 3.0 |
| [Simple Torch Animation 16x16](https://opengameart.org/content/simple-torch-animation-16x16) | Egyptian Wing wall torches | Natural_Privateer | CC0 |
| [Ancient Egypt](https://opengameart.org/content/ancient-egypt-0) | Hieroglyph bands | imacubsfan23 | CC0 |
| [m5x7](https://managore.itch.io/m5x7) | Pixel font | Daniel Linssen (managore) | CC0 |
| [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) | Warning, loot, checkpoint, UI and scan sounds | Kenney | CC0 |
| [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) | Thief footsteps, freeze hit | Kenney | CC0 |
| [Fantozzi's Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Guard footsteps | Fantozzi (submitted by qubodup) | CC0 |
| [512 Sound Effects (8-bit style)](https://opengameart.org/content/512-sound-effects-8-bit-style) | Caught alarm, escape fanfare | SubspaceAudio (Juhani Junkala) | CC0 |

The distraction sounds and the all-clear chime were made for this game. Face signals by the [Presage SmartSpectra SDK](https://github.com/Presage-Security/SmartSpectra).

## License

MIT. See [LICENSE](LICENSE). The art and sound assets above keep their own licences.
