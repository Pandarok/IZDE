// Схема районов Бишкека со счётчиками опубликованных ориентировок.
//
// Контуры районов — данные © участники OpenStreetMap, ODbL 1.0 (выгрузка Geofabrik,
// упрощены для показа; взяты из прототипа POLARIS KG). Подложка-карта не нужна:
// схема рисуется целиком в приложении и работает без ключей и без онлайн-тайлов.
// Точки со счётчиком стоят в центре района (центр масс контура) и не обозначают адреса людей.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import geo from '@/data/bishkek-districts.json';
import { tr } from '@/lib/i18n';
import { colors } from '@/theme';

type Ring = number[][];
type Feature = {
  properties: { name: string };
  geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
};
const FEATURES = (geo as unknown as { features: Feature[] }).features;

const ringArea = (ring: Ring) => Math.abs(ring.reduce((sum, [x1, y1], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length];
  return sum + x1 * y2 - x2 * y1;
}, 0)) / 2;

/**
 * Многоугольники района (в каждом — внешний контур и дыры). Крошечные отдельные
 * участки далеко за городом (меньше 5% основного) не рисуем: они растягивают схему.
 */
function polygonsOf(f: Feature): Ring[][] {
  const all = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const largest = Math.max(...all.map(p => ringArea(p[0])));
  return all.filter(p => ringArea(p[0]) >= largest * 0.05);
}

// Простая проекция: долгота сжимается на cos(широты), чтобы город не был растянут.
const allPoints = FEATURES.flatMap(f => polygonsOf(f).flat(2) as unknown as number[][]);
const lons = allPoints.map(p => p[0]);
const lats = allPoints.map(p => p[1]);
const MIN_LON = Math.min(...lons);
const MAX_LAT = Math.max(...lats);
const K = Math.cos((((Math.min(...lats) + MAX_LAT) / 2) * Math.PI) / 180);
const SCALE = 1000;
const project = ([lon, lat]: number[]) => [(lon - MIN_LON) * K * SCALE, (MAX_LAT - lat) * SCALE];
const WIDTH = (Math.max(...lons) - MIN_LON) * K * SCALE;
const HEIGHT = (MAX_LAT - Math.min(...lats)) * SCALE;

/** Центр масс самого большого контура района: туда ставим счётчик. */
function centroid(polygons: Ring[][]): number[] {
  let best = { area: 0, x: 0, y: 0 };
  for (const [outer] of polygons) {
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < outer.length; i++) {
      const [x1, y1] = outer[i];
      const [x2, y2] = outer[(i + 1) % outer.length];
      const c = x1 * y2 - x2 * y1;
      a += c; x += (x1 + x2) * c; y += (y1 + y2) * c;
    }
    if (Math.abs(a) > Math.abs(best.area)) best = { area: a, x: x / (3 * a), y: y / (3 * a) };
  }
  return [best.x, best.y];
}

const SHAPES = FEATURES.map(f => {
  const d = polygonsOf(f)
    .flatMap(rings => rings.map(ring => 'M' + ring.map(p => project(p).map(n => n.toFixed(1)).join(',')).join('L') + 'Z'))
    .join(' ');
  const [cx, cy] = project(centroid(polygonsOf(f)));
  return { name: f.properties.name, d, cx, cy };
});

/** Районы, которые есть на схеме (совпадают со значениями district в базе). */
export const MAP_DISTRICTS = SHAPES.map(s => s.name);

// Свердловский и Первомайский соседствуют на севере: подпись одного из них — над счётчиком.
const LABEL_ABOVE = new Set(['Свердловский']);

const FILLS: Record<string, string> = {
  Ленинский: '#e8efe9',
  Октябрьский: '#f6e3d2',
  Первомайский: '#e3e9f1',
  Свердловский: '#efe6f0',
};

type Props = {
  counts: Record<string, number>;
  selected: string | null;
  onSelect: (district: string | null) => void;
};

export function DistrictMap({ counts, selected, onSelect }: Props) {
  return (
    <View>
      <View style={[s.map, { aspectRatio: WIDTH / HEIGHT }]} accessibilityLabel={tr('Схема районов Бишкека')}>
        <Svg width="100%" height="100%" viewBox={`-4 -4 ${WIDTH + 8} ${HEIGHT + 8}`}>
          {SHAPES.map(shape => {
            const on = selected === shape.name;
            return (
              <G key={shape.name} onPress={() => onSelect(on ? null : shape.name)}>
                <Path
                  d={shape.d}
                  fill={on ? '#f2b78b' : FILLS[shape.name] ?? colors.photoBg}
                  stroke={on ? colors.accentDark : '#ffffff'}
                  strokeWidth={on ? 3 : 2}
                  opacity={selected && !on ? 0.55 : 1}
                />
              </G>
            );
          })}
          {SHAPES.map(shape => {
            const n = counts[shape.name] ?? 0;
            return (
              <G key={shape.name + '-count'} onPress={() => onSelect(selected === shape.name ? null : shape.name)}>
                <Circle cx={shape.cx} cy={shape.cy} r={13} fill={n ? colors.ink : '#9aa3aa'} />
                <SvgText x={shape.cx} y={shape.cy + 5} fill="#ffffff" fontSize={14} fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">
                  {String(n)}
                </SvgText>
                <SvgText
                  x={shape.cx}
                  y={LABEL_ABOVE.has(shape.name) ? shape.cy - 19 : shape.cy + 28}
                  fill={colors.ink}
                  fontSize={11}
                  fontWeight="600"
                  fontFamily="sans-serif"
                  textAnchor="middle">
                  {tr(shape.name)}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </View>
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={tr('Район')}>
        <Chip label={tr('Все районы')} on={!selected} onPress={() => onSelect(null)} />
        {SHAPES.map(shape => (
          <Chip
            key={shape.name}
            label={`${tr(shape.name)} · ${counts[shape.name] ?? 0}`}
            on={selected === shape.name}
            onPress={() => onSelect(selected === shape.name ? null : shape.name)}
          />
        ))}
      </View>
      <Text style={s.credit}>{tr('Контуры районов © участники OpenStreetMap, ODbL. Точки — центры районов, не адреса.')}</Text>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" aria-checked={on} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  map: { width: '100%', maxHeight: 380, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  credit: { fontSize: 11, color: colors.muted, marginTop: 8 },
});
