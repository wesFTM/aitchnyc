export type WalkStop = { id: string; lat: number; lng: number };

export type WalkPlan = {
  orderedIds: string[];
  line: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  approximate: boolean;
};

type OsrmLeg = {
  distance: number;
  duration: number;
  geometry?: { coordinates?: [number, number][] };
};

type OsrmResponse = {
  code?: string;
  trips?: OsrmLeg[];
  routes?: OsrmLeg[];
  waypoints?: { waypoint_index?: number }[];
};

const OSRM = "https://router.project-osrm.org";

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function nudgeDuplicates(stops: WalkStop[]): WalkStop[] {
  const seen = new Map<string, number>();
  return stops.map((stop) => {
    const key = `${stop.lat.toFixed(5)},${stop.lng.toFixed(5)}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return stop;
    const angle = count * 0.9;
    const radius = 0.00012 * count;
    return {
      ...stop,
      lat: stop.lat + Math.sin(angle) * radius,
      lng: stop.lng + Math.cos(angle) * radius,
    };
  });
}

function nearestOrder(stops: WalkStop[], start: { lat: number; lng: number } | null): WalkStop[] {
  const remaining = [...stops];
  const ordered: WalkStop[] = [];
  let cursor = start;
  if (!cursor && remaining.length > 0) {
    let end = remaining[0];
    for (const stop of remaining) {
      if (stop.lng < end.lng || (stop.lng === end.lng && stop.lat < end.lat)) end = stop;
    }
    ordered.push(end);
    remaining.splice(remaining.indexOf(end), 1);
    cursor = end;
  }
  while (remaining.length > 0 && cursor) {
    let best = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < remaining.length; index += 1) {
      const distance = haversineMeters(cursor, remaining[index]);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    const next = remaining.splice(best, 1)[0];
    ordered.push(next);
    cursor = next;
  }
  return ordered;
}

function geometryLine(coordinates: [number, number][] | undefined) {
  if (!coordinates || coordinates.length < 2) return null;
  return coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
}

async function fetchOsrm(path: string): Promise<OsrmResponse | null> {
  const response = await fetch(`${OSRM}${path}`, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  return (await response.json()) as OsrmResponse;
}

function tripParams(sourceFirst: boolean) {
  const params = new URLSearchParams({
    roundtrip: "false",
    geometries: "geojson",
    overview: "full",
    steps: "false",
  });
  if (sourceFirst) params.set("source", "first");
  return params;
}

export function walkMinutes(seconds: number) {
  if (seconds < 45) return 0;
  return Math.round(seconds / 60);
}

export function walkDistance(meters: number) {
  const miles = meters / 1609.344;
  if (miles < 0.1) return { unit: "feet" as const, count: Math.round(meters * 3.28084) };
  const count = miles < 10 ? miles.toFixed(1) : String(Math.round(miles));
  return { unit: "miles" as const, count };
}

export async function planWalk(stops: WalkStop[], start: { lat: number; lng: number } | null): Promise<WalkPlan> {
  const points = nudgeDuplicates(stops);
  if (points.length === 0) {
    return { orderedIds: [], line: [], distanceMeters: 0, durationSeconds: 0, approximate: false };
  }
  if (points.length === 1 && !start) {
    return {
      orderedIds: [points[0].id],
      line: [[points[0].lat, points[0].lng]],
      distanceMeters: 0,
      durationSeconds: 0,
      approximate: false,
    };
  }

  const input = [...(start ? [start] : []), ...points];
  const coords = input.map((stop) => `${stop.lng},${stop.lat}`).join(";");

  if (input.length <= 100) {
    try {
      const data = await fetchOsrm(`/trip/v1/foot/${coords}?${tripParams(Boolean(start))}`);
      const trip = data?.code === "Ok" ? data.trips?.[0] : undefined;
      const line = geometryLine(trip?.geometry?.coordinates);
      if (trip && line) {
        const offset = start ? 1 : 0;
        const waypoints = data?.waypoints ?? [];
        const orderedIds = points
          .map((stop, index) => ({
            id: stop.id,
            order: waypoints[index + offset]?.waypoint_index ?? index + offset,
          }))
          .sort((left, right) => left.order - right.order)
          .map((stop) => stop.id);
        return {
          orderedIds,
          line,
          distanceMeters: trip.distance,
          durationSeconds: trip.duration,
          approximate: false,
        };
      }
    } catch {
      // Street routing is optional. A local order still gives a walk.
    }
  }

  const ordered = nearestOrder(points, start);
  const routeCoords = [...(start ? [start] : []), ...ordered].map((stop) => `${stop.lng},${stop.lat}`).join(";");
  try {
    const params = new URLSearchParams({ geometries: "geojson", overview: "full", steps: "false" });
    const data = await fetchOsrm(`/route/v1/foot/${routeCoords}?${params}`);
    const route = data?.code === "Ok" ? data.routes?.[0] : undefined;
    const line = geometryLine(route?.geometry?.coordinates);
    if (route && line) {
      return {
        orderedIds: ordered.map((stop) => stop.id),
        line,
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        approximate: false,
      };
    }
  } catch {
    // Fall through to straight lines.
  }

  const path = [...(start ? [start] : []), ...ordered];
  let distanceMeters = 0;
  for (let index = 1; index < path.length; index += 1) {
    distanceMeters += haversineMeters(path[index - 1], path[index]);
  }
  return {
    orderedIds: ordered.map((stop) => stop.id),
    line: path.map((stop) => [stop.lat, stop.lng]),
    distanceMeters,
    durationSeconds: distanceMeters / 1.3,
    approximate: true,
  };
}
