import { geoGraticule10 } from 'd3-geo';
import type { GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';

type WorldTopology = Topology<{
  countries: GeometryCollection;
  land: GeometryCollection;
}>;

const topology = worldAtlas as unknown as WorldTopology;

let cachedLand: GeoPermissibleObjects | null = null;
let cachedCountries: GeoPermissibleObjects | null = null;
let cachedGraticule: GeoPermissibleObjects | null = null;

export function getWorldGeoData() {
  if (!cachedLand) {
    cachedLand = feature(topology, topology.objects.land) as unknown as GeoPermissibleObjects;
  }
  if (!cachedCountries) {
    cachedCountries = feature(topology, topology.objects.countries) as unknown as GeoPermissibleObjects;
  }
  if (!cachedGraticule) {
    cachedGraticule = geoGraticule10() as unknown as GeoPermissibleObjects;
  }
  return {
    land: cachedLand,
    countries: cachedCountries,
    graticule: cachedGraticule,
  };
}
