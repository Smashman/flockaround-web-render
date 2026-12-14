# `flockaround-web-render`

Project that uses Pixi.js to render [Flock Around](https://store.steampowered.com/app/3618030/Flock_Around/) sprites according to the configs used in the game.

## Development

### Requirements

- Node
- PNPM

## Setup

1. `pnpm i`
2. Copy a bird config from the Flock Around game files into `.config` in `index.html`.
3. Copy the relevant head and body spritesheets from the Flock Around game files into `img`. See the config for the path to the correct files. Place the files in the directory directly. Do not create any subdirectories.
4. Update `.head-spritesheet` and `.body-spritesheet` `src` attributes to match in `index.html`.
5. Copy `Sparkle.png` and `CameraOverlay.png` from `Art/UI` in the Flock Around game files into `img`.
6. `pnpm dev`

## Deploying to the wiki

`pnpm build` writes these files to `dist`:

| File           | Wiki page                                     | Contents                              |
| -------------- | --------------------------------------------- | ------------------------------------- |
| `main.js`      | `MediaWiki:Gadgets/birdRenderer/main.js`      | This project's code, not minified     |
| `libraries.js` | `MediaWiki:Gadgets/birdRenderer/libraries.js` | The parts of Pixi.js and Valibot used |
| `main.css`     | `MediaWiki:Gadgets/birdRenderer/main.css`     | The gadget's styles                   |
| `common.css`   | Copied into `MediaWiki:Common.css`            | Hides the images the gadget reads     |

The gadget's definition needs `"package": true`, with `main.js` as the first script in `pages`, as that's the one MediaWiki runs.

`libraries.js` usually only changes when a library is updated or a new part of one is used. When it does, upload it before `main.js`.

## Generating the bird data

```sh
pnpm extract-config-data <assets folder> [output file]
```

The assets folder is the extracted game files, containing `VERSION.json` and a `Config` folder. The output defaults to `data/config-data.lua`, which isn't committed.

The script:

1. Reads every `Config/BirdSpecies_*.json` and validates it against the web render's config schema. It skips invalid configs and lists them.
2. Keys each bird by its full English name from `Config/Locale_English.json`, with the gender symbol written out, e.g. `Snowy Owl ♂` becomes `Male Snowy Owl`.
3. Removes everything the web render doesn't use, and any values that match the schema defaults, then checks that the cut-down config still renders the same.
4. Writes the result as a Lua table, with the extraction date and game version in its header comment.

The script runs on Node directly, so it needs a Node version with TypeScript type stripping (22.18 or later).

## License

Copyright &copy; 2026 Ben Williams

This project's own code is available under either of these licenses, at your option:

- [GNU General Public License v3.0 or later](https://www.gnu.org/licenses/gpl-3.0.html)
- [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/)

This doesn't cover code ported from Flock Around, such as `src/shader/shiny.frag`, or the libraries in `libraries.js`, which keep their own licenses.

### GNU General Public License

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

A copy of the GNU General Public License can be found at http://www.gnu.org/licenses/.

For your convenience, a copy of this license is included in [LICENSE](LICENSE).
