/** Everything you can pick in Site and house mode. Sizes are starting sizes in metres. */
export type Category = 'house' | 'tree' | 'outdoor' | 'walls';
export type CatalogEntry = {
  kind: string;
  cat: Category;
  name: string;
  w: number; // along x (plan)
  d: number; // along y (plan)
  note?: string;
};

export const HOUSES: CatalogEntry[] = [
  { kind: 'small', cat: 'house', name: 'Small 1-bed', w: 8, d: 6 },
  { kind: 'trad2', cat: 'house', name: 'Classic 2-bed', w: 10, d: 8 },
  { kind: 'trad3', cat: 'house', name: 'Classic 3-bed', w: 13, d: 11 },
  { kind: 'modern', cat: 'house', name: 'Modern box', w: 12, d: 9 },
  { kind: 'double', cat: 'house', name: 'Double storey', w: 10, d: 9 },
  { kind: 'modern2', cat: 'house', name: 'Modern double', w: 12, d: 9 },
];

export const TREES: CatalogEntry[] = [
  { kind: 'shade', cat: 'tree', name: 'Shade tree', w: 6, d: 6 },
  { kind: 'fruit', cat: 'tree', name: 'Fruit tree', w: 4, d: 4 },
  { kind: 'palm', cat: 'tree', name: 'Palm', w: 3, d: 3 },
  { kind: 'shrub', cat: 'tree', name: 'Shrub', w: 1.8, d: 1.8 },
  { kind: 'hedge', cat: 'tree', name: 'Hedge row', w: 8, d: 1 },
  { kind: 'orchard', cat: 'tree', name: 'Orchard', w: 12, d: 12, note: '3 x 3 fruit trees' },
];

export const OUTDOOR: CatalogEntry[] = [
  { kind: 'pool', cat: 'outdoor', name: 'Swimming pool', w: 8, d: 4 },
  { kind: 'pergola', cat: 'outdoor', name: 'Pergola', w: 4, d: 3 },
  { kind: 'carpark', cat: 'outdoor', name: 'Car park', w: 6, d: 5.5, note: '2 cars' },
  { kind: 'carport', cat: 'outdoor', name: 'Carport', w: 6, d: 5.5 },
  { kind: 'driveway', cat: 'outdoor', name: 'Driveway', w: 3.5, d: 10 },
  { kind: 'patio', cat: 'outdoor', name: 'Patio', w: 5, d: 4 },
  { kind: 'garden', cat: 'outdoor', name: 'Garden bed', w: 4, d: 1.5 },
  { kind: 'dig', cat: 'outdoor', name: 'Dig area', w: 3, d: 3, note: 'pit or foundation' },
  { kind: 'tank', cat: 'outdoor', name: 'Water tank', w: 2.5, d: 2.5 },
  { kind: 'cottage', cat: 'outdoor', name: 'Cottage', w: 6, d: 5 },
];

export const WALLS: CatalogEntry[] = [
  { kind: 'gate', cat: 'walls', name: 'Gate', w: 4, d: 0.3 },
];
export type WallStyle = 'none' | 'low' | 'high' | 'palisade';
export const WALL_STYLES: { style: WallStyle; name: string; h: number }[] = [
  { style: 'none', name: 'No wall', h: 0 },
  { style: 'low', name: 'Low wall', h: 1.2 },
  { style: 'high', name: 'Full wall', h: 2.1 },
  { style: 'palisade', name: 'Palisade fence', h: 1.8 },
];

export const ALL: CatalogEntry[] = [...HOUSES, ...TREES, ...OUTDOOR, ...WALLS];
export const entry = (kind: string) => ALL.find((e) => e.kind === kind)!;
