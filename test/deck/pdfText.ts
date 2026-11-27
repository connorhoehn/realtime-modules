// A small PDF reader for pdfkit's uncompressed output: objects, pages, the
// ToUnicode maps of the embedded fonts, and the text each BT..ET block draws.
// ---------------------------------------------------------------------------
export function readPdf(bytes: Buffer) {
  const src = bytes.toString('latin1');
  const objects = new Map<number, string>();
  for (const m of src.matchAll(/(?:^|\n)(\d+) 0 obj\n([\s\S]*?)\nendobj/g)) objects.set(Number(m[1]), m[2]!);
  const stream = (id: number): string => /stream\n([\s\S]*?)\nendstream/.exec(objects.get(id) ?? '')?.[1] ?? '';
  const hex = (h: string): number => parseInt(h, 16);
  const toUnicode = new Map<string, Map<number, string>>();
  for (const body of objects.values()) {
    const fonts = /\/Font\s*<<([^>]*)>>/.exec(body)?.[1];
    if (!fonts) continue;
    for (const [, name, ref] of fonts.matchAll(/\/(\w+) (\d+) 0 R/g)) {
      const cmapRef = /\/ToUnicode (\d+) 0 R/.exec(objects.get(Number(ref)) ?? '')?.[1];
      if (!cmapRef || toUnicode.has(name!)) continue;
      const map = new Map<number, string>();
      const cmap = stream(Number(cmapRef));
      const uni = (h: string): string => String.fromCodePoint(...(h.replace(/\s+/g, '').match(/.{4}/g) ?? []).map(hex));
      for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const [, a, b, arr, single] of block!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([^\]]*)\]|<([0-9a-fA-F]+)>)/g)) {
          const start = hex(a!); const end = hex(b!);
          if (arr !== undefined) [...arr.matchAll(/<([0-9a-fA-F\s]+)>/g)].forEach((u, i) => map.set(start + i, uni(u[1]!)));
          else for (let c = start; c <= end; c += 1) map.set(c, String.fromCodePoint(hex(single!) + c - start));
        }
      }
      for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const [, c, u] of block!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F\s]+)>/g)) map.set(hex(c!), uni(u!));
      }
      toUnicode.set(name!, map);
    }
  }
  const kids = /\/Type \/Pages[\s\S]*?\/Kids \[([^\]]*)\]/.exec([...objects.values()].find((b) => /\/Type \/Pages\b/.test(b)) ?? '')?.[1] ?? '';
  const pages = [...kids.matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  const pageText = pages.map((id) => {
    const content = stream(Number(/\/Contents (\d+) 0 R/.exec(objects.get(id)!)![1]));
    const strings: string[] = [];
    for (const [, block] of content.matchAll(/BT([\s\S]*?)ET/g)) {
      let font = '';
      let text = '';
      for (const tok of block!.matchAll(/\/(\w+) [\d.]+ Tf|<([0-9a-fA-F]*)>/g)) {
        if (tok[1]) { font = tok[1]; continue; }
        const map = toUnicode.get(font)!;
        for (const g of tok[2]!.match(/.{4}/g) ?? []) text += map.get(hex(g)) ?? '�';
      }
      strings.push(text);
    }
    return strings;
  });
  return { src, pages, pageText, objects };
}

