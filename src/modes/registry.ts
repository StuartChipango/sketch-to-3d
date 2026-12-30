import { ART } from '../assets/art';

/** Every drawing mode the app has. New modes plug in here and on the start screen. */
export type ModeInfo = { id: string; title: string; desc: string; art: string; ready: boolean };
export const MODES: ModeInfo[] = [
  { id: 'site', title: 'Site and house', desc: 'Draw your plot, then pick a house for it.', art: ART.site, ready: true },
  { id: 'interior', title: 'Interior', desc: 'Lay out rooms and furniture.', art: ART.interior, ready: false },
  { id: 'parts', title: 'Parts and DIY', desc: 'See how parts fit together.', art: ART.parts, ready: false },
  { id: 'freestyle', title: 'Freestyle', desc: 'Draw anything. It guesses the shape.', art: ART.freestyle, ready: false },
];
