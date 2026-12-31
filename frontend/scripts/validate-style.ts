// Validates the ATLAS map style against the MapLibre style specification (no browser needed).
// Run: npm run validate:style
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { buildStyle } from '../src/map/style';
import type { CityConfig } from '../src/lib/types';

(globalThis as unknown as { window: unknown }).window = { location: { origin: 'http://127.0.0.1:3000' } };

const city = {
  id: 'patna', name: 'Patna', state: 'Bihar', country: 'India', timezone: 'Asia/Kolkata', study_area_name: 'test',
  bbox: [85.07, 25.575, 85.2, 25.655], center: [85.1376, 25.611],
  views: { default: { center: [85.1376, 25.611], zoom: 13.4, pitch: 55, bearing: -18 } },
  derive: { access_types: {} },
} as unknown as CityConfig;

const errors = validateStyleMin(buildStyle(city) as never);
if (errors.length) {
  for (const e of errors) console.error('style error:', e.message);
  process.exit(1);
}
console.log(`style valid (${buildStyle(city).layers.length} layers)`);
