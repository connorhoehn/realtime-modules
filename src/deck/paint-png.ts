// `./deck/paint-png` (Node only): a scene rasterised with resvg from its SVG.
//
// resvg is given the font files explicitly, with system fonts off, so nothing
// substitutes. resvg 2.6.2 does not fall back when an SVG names a family it was
// not given: the process is killed. So every family and style the scene uses is
// checked against the files first, and a scene naming anything else is refused
// with a thrown error before resvg is called. Rasterising out of process is
// still the safer deployment.

import { assertFacesAvailable, type FontFileSet } from './fonts';
import { sceneFaces } from './layout/layoutDeck';
import type { Scene } from './layout/scene';
import { STAGE_HEIGHT, STAGE_WIDTH } from './layout/scene';
import { paintSceneSvg } from './paint-svg';
import type { DeckImageSet } from './paint-images';

export const PNG_CONTENT_TYPE = 'image/png';

export interface PaintPngOptions {
  /** Font files for every family and style the scene uses (see `bundledFontFiles`). */
  fonts: FontFileSet;
  /** Output width in pixels (default 1920); height follows the stage's aspect. */
  width?: number;
  stage?: { width: number; height: number };
  /** Image bytes by asset id or URL (see `paintSvg`). */
  images?: DeckImageSet;
}

type ResvgModule = typeof import('@resvg/resvg-js');
let resvg: ResvgModule | undefined;
function loadResvg(): ResvgModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  resvg ??= require('@resvg/resvg-js') as ResvgModule;
  return resvg;
}

/** Rasterises one scene to PNG bytes. Throws, without calling resvg, on a face it has no file for. */
export function paintPng(scene: Scene, options: PaintPngOptions): Buffer {
  const width = options.width ?? 1920;
  if (!Number.isInteger(width) || width < 1 || width > 8192) throw new RangeError(`paintPng: width ${width} is outside 1..8192`);
  const faces = sceneFaces(scene);
  assertFacesAvailable(faces, options.fonts, 'paintPng');
  const fontFiles = faces.map((f) => {
    const [family, style] = f.split('|') as [string, 'regular'];
    return options.fonts[family]![style]!;
  });
  const families = [...new Set(faces.map((f) => f.split('|')[0]!))];
  const svg = paintSceneSvg(scene, options.stage ?? { width: STAGE_WIDTH, height: STAGE_HEIGHT }, options.images ? { images: options.images } : {});
  const { Resvg } = loadResvg();
  const r = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      loadSystemFonts: false,
      fontFiles,
      ...(families[0] ? { defaultFontFamily: families[0], sansSerifFamily: families[0] } : {}),
    },
  });
  return r.render().asPng();
}
