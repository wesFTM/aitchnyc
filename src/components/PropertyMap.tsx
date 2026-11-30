"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { divIcon, type DivIcon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useI18n } from "@/components/LanguageProvider";
import { LIKED_PIN_COLOR, LISTING_COLORS, LISTING_TYPE_OPTIONS, formatPrice, listingTypeLabel } from "@/lib/format";
import {
  metersBetween,
  planWalk,
  SCOUT_SEEN_MAX_ACCURACY_METERS,
  SCOUT_SEEN_METERS,
  walkDistance,
  walkMinutes,
  type WalkModifier,
  type WalkPlan,
  type WalkStep,
} from "@/lib/walk-route";
import type { MessageKey } from "@/lib/messages";
import type { ListingType } from "@/lib/types";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  detail: string;
  href: string;
  listingType: ListingType;
  priceCents?: number;
  color?: string;
  liked?: boolean;
};

export type MapFilterSet = "type" | "liked";

type MapFilter = "all" | "liked" | ListingType;
type GeoStatus = "idle" | "pending" | "ready" | "denied" | "unavailable";
type Here = { lat: number; lng: number; accuracy: number };

const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 };

function toHere(position: GeolocationPosition): Here {
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracy: position.coords.accuracy,
  };
}

const TYPE_FILTER_IDS: MapFilter[] = ["all", ...LISTING_TYPE_OPTIONS.map((option) => option.id)];

const MANHATTAN: [number, number] = [40.7831, -73.9712];
const VISITED_PIN_COLOR = "#7c3aed";

function directionLabel(modifier: WalkModifier, t: (key: MessageKey, values?: Record<string, string | number>) => string) {
  switch (modifier) {
    case "left":
      return t("walk.dir.left");
    case "right":
      return t("walk.dir.right");
    case "slight left":
      return t("walk.dir.slightLeft");
    case "slight right":
      return t("walk.dir.slightRight");
    case "sharp left":
      return t("walk.dir.sharpLeft");
    case "sharp right":
      return t("walk.dir.sharpRight");
    case "straight":
      return t("walk.dir.straight");
    case "uturn":
      return t("walk.dir.uturn");
    default:
      return "";
  }
}

function describeWalkStep(
  step: WalkStep,
  title: string,
  t: (key: MessageKey, values?: Record<string, string | number>) => string,
) {
  const direction = directionLabel(step.modifier, t);
  const street = step.street;
  if (step.kind === "arrive") return t("walk.step.arrive", { name: title || street });
  if (step.kind === "roundabout") {
    const exit = step.exit ?? 1;
    return street ? t("walk.step.roundabout", { exit, street }) : t("walk.step.roundaboutPlain", { exit });
  }
  if (step.kind === "depart") {
    if (street && direction && step.modifier !== "straight") return t("walk.step.head", { direction, street });
    if (street) return t("walk.step.start", { street });
    if (direction) return t("walk.step.headPlain", { direction });
    return t("walk.step.startPlain");
  }
  if (step.kind === "turn") {
    if (street && direction) return t("walk.step.turn", { direction, street });
    if (direction) return t("walk.step.turnPlain", { direction });
    if (street) return t("walk.step.continue", { street });
    return t("walk.step.continuePlain");
  }
  if (street) return t("walk.step.continue", { street });
  return t("walk.step.continuePlain");
}

function visitStorageKey(visitKey: string | undefined) {
  return visitKey ? `aitch-walk-seen:${visitKey}` : "";
}

function readVisited(visitKey: string | undefined) {
  const storageKey = visitStorageKey(visitKey);
  if (!storageKey || typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function spreadPins(pins: MapPin[]) {
  const seen = new Map<string, number>();
  return pins.map((pin) => {
    const key = `${pin.lat.toFixed(5)},${pin.lng.toFixed(5)}`;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return pin;
    const angle = count * 0.9;
    const radius = 0.00028 * count;
    return {
      ...pin,
      lat: pin.lat + Math.sin(angle) * radius,
      lng: pin.lng + Math.cos(angle) * radius,
    };
  });
}

function pinIcon(label: string, fill: string) {
  return divIcon({
    className: "aitch-pin",
    html: `<span style="display:flex;height:22px;width:22px;align-items:center;justify-content:center;border-radius:9999px;border:2px solid #fff;background:${fill};color:#fff;font:700 11px/1 sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.35)">${label}</span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

const youIcon = divIcon({
  className: "aitch-pin",
  html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:#2563eb;border:2px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.28)"></span>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function FitPins({ pins }: { pins: MapPin[] }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (pins.length === 0) {
      map.setView(MANHATTAN, 12);
      return;
    }
    if (pins.length === 1) {
      map.setView([pins[0].lat, pins[0].lng], 15);
      return;
    }
    map.fitBounds(
      pins.map((pin) => [pin.lat, pin.lng] as [number, number]),
      { padding: [36, 36] },
    );
  }, [map, pins]);
  return null;
}

function FitRoute({ line }: { line: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    if (line.length === 1) {
      map.setView(line[0], 16);
      return;
    }
    map.fitBounds(line, { padding: [40, 40] });
  }, [map, line]);
  return null;
}

function FlyTo({ tick, here }: { tick: number; here: Here | null }) {
  const map = useMap();
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    const point = hereRef.current;
    if (tick === 0 || !point) return;
    map.flyTo([point.lat, point.lng], Math.max(map.getZoom(), 16), { duration: 0.5 });
  }, [tick, map]);
  return null;
}

function useMyLocation(active: boolean) {
  const [here, setHere] = useState<Here | null>(null);
  const [status, setStatus] = useState<GeoStatus>("idle");

  useEffect(() => {
    if (!active) return;
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        setHere(toHere(position));
        setStatus("ready");
      },
      () => {
        setStatus((current) => (current === "ready" || current === "denied" || current === "unavailable" ? current : "idle"));
      },
      GEO_OPTIONS,
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [active]);

  function request(onFix?: (point: Here) => void) {
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    setStatus((current) => (current === "ready" ? current : "pending"));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = toHere(position);
        setHere(point);
        setStatus("ready");
        onFix?.(point);
      },
      (error) => {
        setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      GEO_OPTIONS,
    );
  }

  return { here, status, request };
}

export default function PropertyMap({
  pins,
  filters = true,
  filterSet = "type",
  walk = false,
  visitKey,
  autoSeen = false,
}: {
  pins: MapPin[];
  filters?: boolean;
  filterSet?: MapFilterSet;
  walk?: boolean;
  visitKey?: string;
  autoSeen?: boolean;
}) {
  const { locale, t } = useI18n();
  const [filter, setFilter] = useState<MapFilter>("all");
  const [visited, setVisited] = useState<string[]>(() => (walk ? readVisited(visitKey) : []));
  const [routeOn, setRouteOn] = useState(false);
  const [routeNonce, setRouteNonce] = useState(0);
  const [plan, setPlan] = useState<WalkPlan | null>(null);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState<"failed" | "allSeen" | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const awaitingFix = useRef(false);
  const { here, status, request } = useMyLocation(walk);
  const hereRef = useRef(here);
  hereRef.current = here;

  useEffect(() => {
    if (!walk) return;
    setVisited(readVisited(visitKey));
  }, [walk, visitKey]);

  const options =
    filterSet === "liked"
      ? [
          { id: "all" as const, label: t("listings.all") },
          { id: "liked" as const, label: t("listings.liked"), color: LIKED_PIN_COLOR },
        ]
      : TYPE_FILTER_IDS.map((id) => ({
          id,
          label: id === "all" || id === "liked" ? t("listings.showAll") : listingTypeLabel(id, locale),
          color: id === "all" || id === "liked" ? undefined : LISTING_COLORS[id],
        }));
  const visible = useMemo(() => {
    if (!filters || filter === "all") return pins;
    if (filter === "liked") return pins.filter((pin) => pin.liked);
    return pins.filter((pin) => pin.listingType === filter);
  }, [filter, filters, pins]);
  const placed = useMemo(() => spreadPins(visible), [visible]);
  const visitedSet = useMemo(() => new Set(visited), [visited]);
  const byId = useMemo(() => new Map(placed.map((pin) => [pin.id, pin])), [placed]);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const visitedRef = useRef(visitedSet);
  visitedRef.current = visitedSet;
  const routeKey = visible
    .filter((pin) => !visitedSet.has(pin.id))
    .map((pin) => `${pin.id}:${pin.lat.toFixed(5)},${pin.lng.toFixed(5)}`)
    .join("|");

  useEffect(() => {
    if (!walk || !routeOn) return;
    const currentVisible = visibleRef.current;
    const seen = visitedRef.current;
    const remaining = currentVisible.filter((pin) => !seen.has(pin.id));
    if (currentVisible.length === 0) {
      setPlan(null);
      setRouting(false);
      return;
    }
    if (remaining.length === 0) {
      setPlan(null);
      setRouteError("allSeen");
      setRouting(false);
      return;
    }
    const start = hereRef.current;
    awaitingFix.current = start == null;
    let cancelled = false;
    setRouting(true);
    setRouteError(null);
    planWalk(
      remaining.map((pin) => ({ id: pin.id, lat: pin.lat, lng: pin.lng })),
      start ? { lat: start.lat, lng: start.lng } : null,
    )
      .then((next) => {
        if (!cancelled) setPlan(next);
      })
      .catch(() => {
        if (!cancelled) {
          setPlan(null);
          setRouteError("failed");
        }
      })
      .finally(() => {
        if (!cancelled) setRouting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [walk, routeOn, routeNonce, routeKey]);

  useEffect(() => {
    if (!here || !routeOn || !awaitingFix.current) return;
    awaitingFix.current = false;
    setRouteNonce((current) => current + 1);
  }, [here, routeOn]);

  useEffect(() => {
    if (!walk || !autoSeen || !routeOn || !here) return;
    if (!Number.isFinite(here.accuracy) || here.accuracy > SCOUT_SEEN_MAX_ACCURACY_METERS) return;
    const seen = visitedRef.current;
    const hits = pins.filter(
      (pin) => !seen.has(pin.id) && metersBetween(here, pin) <= SCOUT_SEEN_METERS,
    );
    if (hits.length === 0) return;
    setVisited((current) => {
      const next = [...current];
      for (const pin of hits) {
        if (!next.includes(pin.id)) next.push(pin.id);
      }
      if (next.length === current.length) return current;
      const storageKey = visitStorageKey(visitKey);
      if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }, [autoSeen, here, pins, routeOn, visitKey, walk]);

  function toggleVisited(id: string) {
    setVisited((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      const storageKey = visitStorageKey(visitKey);
      if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }

  const order = useMemo(() => new Map((plan?.orderedIds ?? []).map((id, index) => [id, index + 1])), [plan]);
  const icons = useMemo(() => {
    const next = new Map<string, DivIcon>();
    if (!walk) return next;
    for (const pin of placed) {
      const seen = visitedSet.has(pin.id);
      const number = order.get(pin.id);
      if (!seen && !number) continue;
      const fill = seen ? VISITED_PIN_COLOR : (pin.color ?? LISTING_COLORS[pin.listingType]);
      next.set(pin.id, pinIcon(seen ? "✓" : String(number), fill));
    }
    return next;
  }, [walk, placed, visitedSet, order]);

  const remainingStops = (plan ? plan.orderedIds.flatMap((id) => byId.get(id) ?? []) : placed).filter(
    (pin) => !visitedSet.has(pin.id),
  );
  const seenPins = placed.filter((pin) => visitedSet.has(pin.id));
  const distance = plan ? walkDistance(plan.distanceMeters) : null;
  const distanceLabel = distance ? t(distance.unit === "feet" ? "walk.feet" : "walk.miles", { count: distance.count }) : "";

  return (
    <div className={walk ? "flex w-full min-w-0 max-w-full flex-col overflow-hidden bg-white" : "flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden bg-white"}>
      {filters && (
        <div className="flex flex-wrap gap-2 border-b border-neutral-200 p-2">
          {options.map((option) => {
            const selected = filter === option.id;
            const color = option.color;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(option.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  selected ? "border-black bg-black text-white" : "border-neutral-300 bg-white text-black"
                }`}
              >
                {color && (
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full border border-white"
                    style={{ backgroundColor: color, boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.45)" }}
                  />
                )}
                {option.label}
              </button>
            );
          })}
        </div>
      )}
      <div className={walk ? "relative h-[420px] w-full min-w-0 overflow-hidden" : "relative min-h-0 w-full min-w-0 flex-1 overflow-hidden"}>
        <MapContainer center={MANHATTAN} zoom={12} scrollWheelZoom className="h-full w-full max-w-full text-black">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {walk && plan && plan.line.length > 0 ? <FitRoute line={plan.line} /> : <FitPins pins={placed} />}
          {walk && <FlyTo tick={focusTick} here={here} />}
          {walk && plan && plan.line.length > 1 && (
            <Polyline positions={plan.line} pathOptions={{ color: "#111111", weight: 5, opacity: 0.88 }} />
          )}
          {walk && here && here.accuracy >= 5 && here.accuracy <= 80 && (
            <Circle
              center={[here.lat, here.lng]}
              radius={here.accuracy}
              pathOptions={{ color: "#2563eb", weight: 1, fillColor: "#2563eb", fillOpacity: 0.12 }}
            />
          )}
          {walk && here && (
            <Marker position={[here.lat, here.lng]} icon={youIcon} zIndexOffset={1000}>
              <Popup>
                <p className="text-sm font-semibold text-black">{t("walk.you")}</p>
              </Popup>
            </Marker>
          )}
          {placed.map((pin) => {
            const icon = icons.get(pin.id);
            const seen = visitedSet.has(pin.id);
            const popup = (
              <Popup>
                <div className="text-sm text-black">
                  <p className="font-semibold">{pin.title}</p>
                  <p className="mt-1 text-neutral-600">
                    {listingTypeLabel(pin.listingType, locale)} ·{" "}
                    {pin.priceCents != null ? formatPrice(pin.priceCents, pin.listingType, locale) : pin.detail}
                  </p>
                  <a href={pin.href} className="mt-2 inline-block font-semibold underline">
                    {t("listings.open")}
                  </a>
                  {walk && (
                    <button type="button" className="mt-2 block font-semibold underline" onClick={() => toggleVisited(pin.id)}>
                      {seen ? t("walk.notYet") : t("walk.seen")}
                    </button>
                  )}
                </div>
              </Popup>
            );
            if (icon) {
              return (
                <Marker key={`${pin.id}:${seen ? "seen" : order.get(pin.id)}`} position={[pin.lat, pin.lng]} icon={icon} zIndexOffset={seen ? 0 : 500}>
                  {popup}
                </Marker>
              );
            }
            return (
              <CircleMarker
                key={`${pin.id}:${pin.color ?? pin.listingType}`}
                center={[pin.lat, pin.lng]}
                radius={8}
                pathOptions={{
                  color: "#ffffff",
                  weight: 2,
                  fillColor: pin.color ?? LISTING_COLORS[pin.listingType],
                  fillOpacity: 1,
                }}
              >
                {popup}
              </CircleMarker>
            );
          })}
        </MapContainer>
        {filter === "liked" && visible.length === 0 && (
          <p className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-neutral-600 shadow">
            {t("listings.noLiked")}
          </p>
        )}
      </div>
      {walk && (
        <div className="border-t border-neutral-200">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
            <button
              type="button"
              disabled={routing || visible.length === 0}
              onClick={() => {
                if (!hereRef.current) request();
                setRouteOn(true);
                setRouteNonce((current) => current + 1);
              }}
              className="inline-flex items-center justify-center rounded-full bg-black px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {routing ? t("walk.routing") : routeOn ? t("walk.update") : t("walk.route")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (hereRef.current) {
                  setFocusTick((current) => current + 1);
                  return;
                }
                request(() => setFocusTick((current) => current + 1));
              }}
              className="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black"
            >
              {status === "pending" ? t("walk.finding") : t("walk.locate")}
            </button>
            {plan && distance && !routing && (
              <p className="text-xs font-semibold text-neutral-700">
                {t(plan.orderedIds.length === 1 ? "walk.summaryOne" : "walk.summary", {
                  stops: plan.orderedIds.length,
                  minutes: walkMinutes(plan.durationSeconds),
                  distance: distanceLabel,
                })}
              </p>
            )}
          </div>
          {status === "denied" && <p className="px-3 pb-2 text-xs text-neutral-600">{t("walk.denied")}</p>}
          {status === "unavailable" && <p className="px-3 pb-2 text-xs text-neutral-600">{t("walk.unavailable")}</p>}
          {routeError === "failed" && <p className="px-3 pb-2 text-xs text-neutral-600">{t("walk.failed")}</p>}
          {routeError === "allSeen" && <p className="px-3 pb-2 text-xs text-neutral-600">{t("walk.allSeen")}</p>}
          {plan?.approximate && <p className="px-3 pb-2 text-xs text-neutral-500">{t("walk.straight")}</p>}
          {autoSeen && routeOn && <p className="px-3 pb-2 text-xs text-neutral-500">{t("walk.autoSeen")}</p>}
          {plan && plan.steps.length > 0 && !routing && (
            <div className="border-t border-neutral-100">
              <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t("walk.directions")}
              </p>
              <ol className="max-h-64 overflow-y-auto">
                {plan.steps.map((step, index) => {
                  const distance = step.kind === "arrive" ? null : walkDistance(step.distanceMeters);
                  const distanceText = distance
                    ? t(distance.unit === "feet" ? "walk.feet" : "walk.miles", { count: distance.count })
                    : "";
                  const title = step.stopId ? byId.get(step.stopId)?.title ?? "" : "";
                  return (
                    <li
                      key={`${step.kind}:${step.stopId ?? step.street}:${index}`}
                      className={`flex min-w-0 items-start gap-2 px-3 py-2 ${index === 0 ? "bg-neutral-50" : ""}`}
                    >
                      <span className="w-5 shrink-0 text-xs font-semibold text-neutral-500">{index + 1}</span>
                      <span className="min-w-0 flex-1 text-sm text-black">
                        {index === 0 && (
                          <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                            {t("walk.now")}
                          </span>
                        )}
                        {describeWalkStep(step, title, t)}
                      </span>
                      {distanceText && <span className="shrink-0 text-xs text-neutral-500">{distanceText}</span>}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <ul className="max-h-64 overflow-y-auto border-t border-neutral-100">
            {remainingStops.map((pin, index) => (
              <li key={pin.id} className="flex min-w-0 items-center gap-2 border-b border-neutral-100 px-3 py-2 last:border-b-0">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-black"
                  checked={false}
                  aria-label={t("walk.seenName", { name: pin.title })}
                  onChange={() => toggleVisited(pin.id)}
                />
                {plan && <span className="w-5 shrink-0 text-xs font-semibold text-neutral-500">{index + 1}</span>}
                <a href={pin.href} className="min-w-0 flex-1 truncate text-sm font-medium text-black underline">
                  {pin.title}
                </a>
              </li>
            ))}
            {seenPins.length > 0 && (
              <li className="border-b border-neutral-100 px-3 pb-1 pt-3">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: VISITED_PIN_COLOR }} />
                  {t("walk.been")}
                </p>
              </li>
            )}
            {seenPins.map((pin) => (
              <li key={pin.id} className="flex min-w-0 items-center gap-2 border-b border-neutral-100 px-3 py-2 last:border-b-0">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-violet-600"
                  checked
                  aria-label={t("walk.seenName", { name: pin.title })}
                  onChange={() => toggleVisited(pin.id)}
                />
                {plan && <span className="w-5 shrink-0" />}
                <a href={pin.href} className="min-w-0 flex-1 truncate text-sm font-medium text-violet-700 underline">
                  {pin.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
