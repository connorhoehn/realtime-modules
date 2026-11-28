// Picker artwork: graphicSvg and iconSvg give standalone SVG strings a host can draw in a tile.
import { GRAPHIC_NAMES, GRAPHICS, graphicTones, ICON_NAMES, ICON_PATHS, builtinTheme, graphicSvg, iconSvg } from '../../src/deck/layout';

const colors = builtinTheme('product').colors;

describe('graphicSvg', () => {
  it('draws every graphic as a scalable svg in its authoring box', () => {
    for (const name of GRAPHIC_NAMES) {
      const svg = graphicSvg(name, colors);
      const [w, h] = GRAPHICS[name].box;
      expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"`)).toBe(true);
      expect(svg).not.toMatch(/ width="\d/);
      expect(svg).toContain('<path d="');
      expect(svg.endsWith('</svg>')).toBe(true);
    }
  });

  it('tints from the theme and paints a backdrop only when asked', () => {
    const name = GRAPHIC_NAMES.find((n) => !("pattern" in GRAPHICS[n]))!;
    const tones = graphicTones(colors, colors.background);
    const svg = graphicSvg(name, colors).toUpperCase();
    expect(Object.values(tones).some((c) => svg.includes(`"${c.toUpperCase()}"`))).toBe(true);
    expect(graphicSvg(name, { ...colors, accent: '#00AA00' })).not.toBe(graphicSvg(name, colors));
    expect(graphicSvg(name, colors)).not.toContain('<rect');
    expect(graphicSvg(name, colors, { background: true, on: '#101010' })).toContain('fill="#101010"');
  });

  it('throws on an unknown name', () => {
    expect(() => graphicSvg('nope' as never, colors)).toThrow(/not a graphic/);
  });
});

describe('iconSvg', () => {
  it('draws every icon on the 24 grid in currentColor by default', () => {
    for (const name of ICON_NAMES) {
      const svg = iconSvg(name);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('stroke="currentColor"');
      expect(svg.match(/<path /g)).toHaveLength(ICON_PATHS[name].length);
    }
  });

  it('takes a colour and stroke width, escaped', () => {
    const svg = iconSvg('check', { color: '#123456"', strokeWidth: 1.5 });
    expect(svg).toContain('stroke="#123456&quot;"');
    expect(svg).toContain('stroke-width="1.5"');
    expect(() => iconSvg('nope' as never)).toThrow(/not an icon/);
  });
});
