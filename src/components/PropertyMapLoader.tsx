"use client";

import dynamic from "next/dynamic";
import type { MapFilterSet, MapPin } from "@/components/PropertyMap";

const PropertyMap = dynamic(() => import("@/components/PropertyMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-neutral-100" />,
});

export function PropertyMapLoader({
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
  return <PropertyMap pins={pins} filters={filters} filterSet={filterSet} walk={walk} visitKey={visitKey} autoSeen={autoSeen} />;
}
