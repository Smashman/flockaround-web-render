import { readFileSync } from "node:fs";

const versionOf = (library: string) => {
  const { version } = JSON.parse(
    readFileSync(
      new URL(`node_modules/${library}/package.json`, import.meta.url),
      "utf8",
    ),
  ) as { version: string };
  return version;
};

/** Goes at the top of libraries.js. The libraries' licences require their copyright and permission notices to be kept with the code. */
export const librariesBanner = `/*!
 * Libraries used by MediaWiki:Gadgets/birdRenderer/main.js, minified. Do not edit: this file is generated.
 * Source: https://github.com/Smashman/flockaround-web-render
 *
 * PixiJS ${versionOf("pixi.js")} - draws the birds
 *   https://pixijs.com
 *   Copyright (c) 2013-2023 Mathew Groves, Chad Engler (MIT)
 *
 * Valibot ${versionOf("valibot")} - checks the bird configs
 *   https://valibot.dev
 *   Copyright (c) Fabian Hiller (MIT)
 *
 * Included as part of PixiJS:
 *   colord - https://github.com/omgovich/colord - Copyright (c) 2020 Vlad Shilov (MIT)
 *   Earcut - https://github.com/mapbox/earcut - Copyright (c) 2026, Mapbox (ISC)
 *   EventEmitter3 - https://github.com/primus/eventemitter3 - Copyright (c) 2014 Arnout Kazemier (MIT)
 *   isMobile - https://github.com/kaimallea/isMobile - Copyright (c) 2019 Kai Mallea (MIT)
 *   parse-svg-path - https://github.com/jkroso/parse-svg-path - Copyright (c) 2013 Jake Rosoman (MIT)
 *
 * MIT License
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * ISC License
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */`;
