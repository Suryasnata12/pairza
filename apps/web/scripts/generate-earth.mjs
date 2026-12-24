
import { writeFileSync } from "node:fs";

const url =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson";

const response = await fetch(url);

if (!response.ok) {
  throw new Error(`Map download failed: ${response.status}`);
}

const data = await response.json();
const polygons = [];

for (const feature of data.features) {
  const geometry = feature.geometry;

  if (!geometry) continue;

  if (geometry.type === "Polygon") {
    polygons.push(geometry.coordinates);
  } else if (geometry.type === "MultiPolygon") {
    polygons.push(...geometry.coordinates);
  }
}

function insideRing(lon, lat, ring) {
  let inside = false;

  for (
    let i = 0, j = ring.length - 1;
    i < ring.length;
    j = i++
  ) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];

    if (
      (yi > lat) !== (yj > lat) &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }

  return inside;
}

const regions = polygons.map((rings) => {
  const outer = rings[0];

  return {
    rings,
    minLon: Math.min(...outer.map((p) => p[0])),
    maxLon: Math.max(...outer.map((p) => p[0])),
    minLat: Math.min(...outer.map((p) => p[1])),
    maxLat: Math.max(...outer.map((p) => p[1])),
  };
});

function isLand(lon, lat) {
  return regions.some((region) => {
    if (
      lon < region.minLon ||
      lon > region.maxLon ||
      lat < region.minLat ||
      lat > region.maxLat
    ) {
      return false;
    }

    return (
      insideRing(lon, lat, region.rings[0]) &&
      !region.rings.slice(1).some(
        (hole) => insideRing(lon, lat, hole)
      )
    );
  });
}

const points = [];
const spacing = 0.95;

for (let lat = -89; lat <= 89; lat += spacing) {
  const lonStep =
    spacing / Math.max(0.05, Math.cos(lat * Math.PI / 180));

  for (let lon = -180; lon < 180; lon += lonStep) {
    if (isLand(lon, lat)) {
      points.push([
        Number(lat.toFixed(3)),
        Number(lon.toFixed(3)),
      ]);
    }
  }
}

const output = new URL(
  "../components/globe/land-points.json",
  import.meta.url
);

writeFileSync(output, JSON.stringify(points));

console.log(`Generated ${points.length} Earth land points.`);
