# Credits

Sounds Cymal plays. Built-in drums and `bass` are bundled with Cymal under the MIT license; third-party sounds are not
bundled — Cymal loads their sample maps from [felixroos/dough-samples](https://github.com/felixroos/dough-samples) at
startup, and each sound downloads from its source repository the first time it plays. A WAV or MP4 exported from Cymal
contains the sounds it plays, so their licenses apply to the export too.

| Sounds | Source | License | Used in Cymal |
| --- | --- | --- | --- |
| `piano` | [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): credit required | 12 tutorial options; Vapor Horizon's lead |
| VCSL sounds, e.g. `glockenspiel`, `vibraphone`, `harp`, `strumstick`, `pipeorgan_quiet`, `sus_cymbal`, `oceandrum`, `marktrees` | [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios LLC | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | The demo tracks' drums and most of their instruments; post-rock options in the tutorial (the ride in Drums → Rim & Ride and Half-time is `sus_cymbal`) |
| Built-in drums (`bd`, `sd`, `rim`, `cp`, `lt`, `mt`, `ht`, `hh`, `oh`, `cr`, `crash`, `rd`, `cb`, and `.bank("808")`) and `bass` | Cymal (bundled synthesized WAVs) | MIT | Demo tracks (`vaporHorizon`, `neonDrive`, `afterimage`, `midnightAcid`) and tutorial drum/bass options |
| `.ascii({ font: true })` glyph atlas (`sarasa-mono-j.png`) | [Sarasa Mono J](https://github.com/be5invis/Sarasa-Gothic) Regular | [SIL OFL 1.1](https://openfontlicense.org/) | Optional `.ascii({ font: true })` visual effect |

> **Note (0.8.0):** [tidal-drum-machines](https://github.com/ritchse/tidal-drum-machines) and [Dirt-Samples](https://github.com/tidalcycles/Dirt-Samples) are no longer loaded by default because their repositories carry no license statement. Basic drums (`bd`, `sd`, `hh`, `oh`, `rim`, `cp`, `cr`, `rd`, `cb`, `.bank("808")`) and `bass` are now served from Cymal's own MIT-licensed sample kits.
