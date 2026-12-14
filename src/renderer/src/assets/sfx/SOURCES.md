# SFX Sources, Verification, and Alternatives

All 15 audio files in `src/renderer/src/assets/sfx/` were sourced from official CC0 pack pages, verified with `ffprobe` and full `ffmpeg` decode, and have distinct SHA-256 hashes.

- **Total SFX files:** 15 `.ogg` files
- **Total SFX size:** 143,939 bytes (140.57 KiB, well under the 1.5 MB budget)
- **Combined Font (`m5x7.ttf`) + SFX (`*.ogg`) size:** 178,239 bytes (174.06 KiB)

## File Inventory

| Game Key / File | Duration | Size (Bytes) | Codec / Format | Source Pack | Original File in Pack | Processing |
|---|---:|---:|---|---|---|---|
| `step-1.ogg` | 0.106 s | 5,808 | vorbis, 44100 Hz, 2 ch | Kenney Impact Sounds | `Audio/footstep_concrete_000.ogg` | Direct copy |
| `step-2.ogg` | 0.108 s | 6,308 | vorbis, 44100 Hz, 2 ch | Kenney Impact Sounds | `Audio/footstep_concrete_001.ogg` | Direct copy |
| `step-3.ogg` | 0.113 s | 6,255 | vorbis, 44100 Hz, 2 ch | Kenney Impact Sounds | `Audio/footstep_concrete_002.ogg` | Direct copy |
| `guardStep-1.ogg` | 0.373 s | 8,889 | vorbis, 44100 Hz, 2 ch | Fantozzi's Footsteps | `Fantozzi-footsteps/ogg/Fantozzi-StoneL1.ogg` | Direct copy |
| `guardStep-2.ogg` | 0.357 s | 8,855 | vorbis, 44100 Hz, 2 ch | Fantozzi's Footsteps | `Fantozzi-footsteps/ogg/Fantozzi-StoneR1.ogg` | Direct copy |
| `guardStep-3.ogg` | 0.332 s | 8,516 | vorbis, 44100 Hz, 2 ch | Fantozzi's Footsteps | `Fantozzi-footsteps/ogg/Fantozzi-StoneL2.ogg` | Direct copy |
| `hm.ogg` | 0.333 s | 9,455 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/question_002.ogg` | Direct copy |
| `freeze.ogg` | 0.505 s | 6,570 | vorbis, 44100 Hz, 2 ch | Kenney Impact Sounds | `Audio/impactSoft_heavy_000.ogg` | Direct copy |
| `doubleTake.ogg` | 0.332 s | 8,233 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/question_003.ogg` | Direct copy |
| `caught.ogg` | 1.037 s | 14,054 | opus, 48000 Hz, 1 ch | 512 Sound Effects (8-bit style) | `General Sounds/Alarms/Alarms/sfx_alarm_loop3.wav` | `ffmpeg` `libopus` 96k mono + 40 ms tail fade-out (`st=0.99:d=0.04`) |
| `loot.ogg` | 0.539 s | 14,169 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/confirmation_002.ogg` | Direct copy |
| `checkpoint.ogg` | 0.278 s | 6,103 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/glass_001.ogg` | Direct copy |
| `escape.ogg` | 0.523 s | 6,739 | opus, 48000 Hz, 1 ch | 512 Sound Effects (8-bit style) | `General Sounds/Fanfares/sfx_sounds_fanfare1.wav` | `ffmpeg` `libopus` 96k mono |
| `ui.ogg` | 0.023 s | 4,497 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/tick_001.ogg` | Direct copy |
| `scan.ogg` | 1.000 s | 29,488 | vorbis, 44100 Hz, 1 ch | Kenney Interface Sounds | `Audio/scroll_003.ogg` | Direct copy |

## Licence Evidence

1. **Kenney Impact Sounds (1.0)** — Author: Kenney — https://kenney.nl/assets/impact-sounds
   - Bundled `License.txt`: `"License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ This content is free to use in personal, educational and commercial projects. Support us by crediting Kenney or www.kenney.nl (this is not mandatory)"`
   - Support FAQ (`https://kenney.nl/support`): `"Yes, all game assets on the asset pages are public domain licensed (CC0). You’re free to use them, even in commercial projects."`

2. **Kenney Interface Sounds (1.0)** — Author: Kenney — https://kenney.nl/assets/interface-sounds
   - Bundled `License.txt`: `"License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ This content is free to use in personal, educational and commercial projects. Support us by crediting Kenney or www.kenney.nl (this is not mandatory)"`

3. **Fantozzi's Footsteps (Grass/Sand & Stone)** — Author: Fantozzi (submitted by `qubodup`) — https://opengameart.org/content/fantozzis-footsteps-grasssand-stone
   - OpenGameArt licence field: `License(s): CC0` (`http://creativecommons.org/publicdomain/zero/1.0/`)
   - Page description quote: `"These are 12 single steps for use in games. They were taken from http://www.freesound.org/people/Fantozzi/packs/10338/ under CC0"`

4. **512 Sound Effects (8-bit style)** — Author: SubspaceAudio (Juhani Junkala) — https://opengameart.org/content/512-sound-effects-8-bit-style
   - OpenGameArt licence field: `License(s): CC0` (`http://creativecommons.org/publicdomain/zero/1.0/`)
   - Bundled `INFO.txt`: `"These sound effects have been released under CC0 creative commons license. You can do anything you want with these sounds."`

## Selection Notes & Alternatives Considered

Because listen-checking is unavailable in this environment, clips were selected by filename, duration, RMS loudness, peak level, and zero-crossing pitch/envelope measurements:

- **`step-1..3`:** Chose `Audio/footstep_concrete_000..002.ogg` from Kenney Impact Sounds (~0.11 s, quiet light stone steps) over `footstep_carpet_000..004.ogg` (discovered `footstep_carpet_001` & `002` and `003` & `004` are byte-identical SHA-256 duplicates, leaving only 3 distinct files, and carpet is muffled vs. museum stone) and over Kenney RPG Audio `footstep00..09.ogg` (~0.25–0.28 s, louder/heavier leather/dirt steps).
- **`guardStep-1..3`:** Chose `Fantozzi-StoneL1.ogg`, `Fantozzi-StoneR1.ogg`, `Fantozzi-StoneL2.ogg` from Fantozzi's Footsteps (~0.33–0.37 s, crisp distinct stone hits) so the guard's heavier stone steps contrast clearly with the thief's ~0.11 s steps. Alternatives: `Fantozzi-StoneR2.ogg`, `Fantozzi-StoneL3.ogg`, `Fantozzi-StoneR3.ogg` from the same pack.
- **`hm` & `doubleTake`:** Chose `question_002.ogg` (0.333 s, lower 644 Hz questioning cue) for `hm`, and `question_003.ogg` (0.332 s, brighter rising 2,194 Hz -> 3,480 Hz cue) for `doubleTake`. Alternatives: `question_001.ogg` (0.491 s), `question_004.ogg` (0.332 s), `error_001.ogg` (0.165 s).
- **`freeze`:** Chose `impactSoft_heavy_000.ogg` (0.505 s, low ~67 Hz soft heavy thud) for a tense low watch-phase cue without harshness. Alternatives: `impactPunch_heavy_000.ogg` (0.649 s, ~81 Hz), `impactBell_heavy_000.ogg` (1.480 s, ~437 Hz), `bong_001.ogg` (0.123 s).
- **`caught`:** Kenney packs lacked a clear museum alarm/sting, so `sfx_alarm_loop3.wav` (1.030 s, mid-low 568 Hz, -6 dB peak) from 512 Sound Effects was converted with a 40 ms tail fade-out so it ends cleanly as a one-shot without being shrill. Alternatives: `sfx_alarm_loop6.wav` (0.510 s, 392 Hz), `sfx_sounds_negative1.wav` (1.447 s, 533 Hz), `error_003.ogg` (0.533 s, Interface Sounds). Note: converted to `libopus` inside `.ogg` (supported by Chromium/Electron 45 & Phaser 3) because Homebrew `ffmpeg` lacks `libvorbis`.
- **`loot`:** Chose `confirmation_002.ogg` (0.539 s, rising 2.26 kHz -> 3.52 kHz chime) from Interface Sounds. Alternatives: `confirmation_001.ogg` (0.290 s), `confirmation_004.ogg` (0.490 s), `sfx_coin_double4.wav` (512 SFX), `handleCoins2.ogg` (RPG Audio).
- **`checkpoint`:** Chose `glass_001.ogg` (0.278 s, gentle glass chime fitting a lantern lighting) from Interface Sounds. Alternatives: `open_002.ogg` (0.314 s), `maximize_006.ogg` (0.380 s), `cloth2.ogg` (0.415 s, RPG Audio).
- **`escape`:** Kenney packs had no dedicated victory fanfare, so `sfx_sounds_fanfare1.wav` (0.516 s, rising 8-bit fanfare at -6 dB peak) from 512 Sound Effects was converted via `libopus`. Alternatives: `sfx_sounds_fanfare2.wav` (0.280 s), `sfx_sounds_fanfare3.wav` (0.286 s), `sfx_sounds_powerup10.wav` (0.254 s).
- **`ui`:** Chose `tick_001.ogg` (0.023 s, crisp tiny click) from Interface Sounds. Alternatives: `tick_002.ogg` (0.023 s), `click_001.ogg` (0.100 s), `select_001.ogg` (0.043 s).
- **`scan`:** Chose `scroll_003.ogg` (exact 1.000 s duration, steady ~221 Hz flat 0.080 RMS envelope) from Interface Sounds for a soft, warm, loopable camera hum. Alternatives: `scroll_004.ogg` (1.000 s, 740 Hz), `scroll_002.ogg` (1.000 s, very low 40 Hz rumble), `sfx_lowhealth_alarmloop6.wav` (512 SFX, harsher 5.8 kHz).
- **Kenney RPG Audio (`https://kenney.nl/assets/rpg-audio`):** Inspected in memory (`footstep00..09.ogg`, `cloth1..4.ogg`, `handleCoins*.ogg`, `metalLatch.ogg`, `doorClose_1.ogg`), but none of its files beat the tighter/cleaner matches from Impact Sounds and Interface Sounds, so no files from RPG Audio were kept or credited.
