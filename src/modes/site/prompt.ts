import { polygonArea, bounds } from '../../core/geometry';
import type { SiteDoc } from './model';
import { describe } from './model';
import { entry, WALL_STYLES, HOUSES } from './catalog';

const LOOK: Record<string, string> = {
  small: 'a small single-storey house with painted plaster walls, a pitched terracotta-orange roof and white-framed windows',
  trad2: 'a classic single-storey 2-bedroom house with painted plaster walls, a pitched terracotta-orange roof and white-framed windows',
  trad3: 'a classic L-shaped 3-bedroom house with painted plaster walls, pitched terracotta-orange roofs and white-framed windows',
  modern: 'a modern single-storey box house with smooth white render walls, a flat roof with a dark fascia, large dark-framed glass and timber cladding accents',
  double: 'a double-storey house with painted plaster walls, a pitched terracotta-orange roof, an upstairs balcony and white-framed windows',
  modern2: 'a modern double-storey house of stacked white boxes, flat roofs with dark fascias, large dark-framed glass and timber accents',
};

/** A ready-to-paste prompt that turns the simple model into realistic renders. Plain text, editable. */
export function renderPrompt(doc: SiteDoc): string {
  const lines: string[] = [];
  const houses = doc.items.filter((i) => entry(i.kind).cat === 'house');
  const others = { ...doc, items: doc.items.filter((i) => !houses.includes(i) && i.kind !== 'gate') };
  if (doc.plot.length >= 3) {
    const b = bounds(doc.plot);
    lines.push(`- The plot: about ${(b.maxX - b.minX).toFixed(0)} x ${(b.maxY - b.minY).toFixed(0)} m (${polygonArea(doc.plot).toFixed(0)} m²), green lawn.`);
    const wall = WALL_STYLES.find((w) => w.style === doc.wall)!;
    if (wall.h) lines.push(`- Around it: a ${wall.name.toLowerCase()} about ${wall.h} m high${doc.items.some((i) => i.kind === 'gate') ? ' with a steel sliding gate' : ''}.`);
  }
  for (const hs of houses) lines.push(`- ${cap(LOOK[hs.kind] ?? HOUSES[0].name)}, footprint about ${hs.w.toFixed(0)} x ${hs.d.toFixed(0)} m.`);
  const rest = describe(others);
  if (rest.length) lines.push(`- Also on the plot: ${rest.join(', ')}.`);
  return [
    'Turn the attached simple 3D model into photorealistic architectural renders.',
    'Keep the exact layout, sizes and positions from the model. Only change the look: real materials, lighting and landscaping.',
    '',
    'What is in the model:',
    ...lines,
    '',
    'Setting: a suburban residential plot in southern Africa, warm late-afternoon sun, clear blue sky, healthy lawn and planted borders.',
    'Make 4 images that match the 4 attached views: front at eye level, side at eye level, top-down plan view, and a three-quarter corner view from above.',
    'Style: realistic, high detail, natural colours, sharp focus, no people, no text or watermarks.',
  ].join('\n');
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
