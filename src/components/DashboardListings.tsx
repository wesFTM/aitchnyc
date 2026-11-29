"use client";

import { useMemo, useState } from "react";
import { PropertyMapLoader } from "@/components/PropertyMapLoader";
import { SavedListings } from "@/components/SavedListings";
import type { MapPin } from "@/components/PropertyMap";
import { useI18n } from "@/components/LanguageProvider";
import { listingTypeLabel } from "@/lib/format";
import type { Locale } from "@/lib/locale";
import { fieldClass } from "@/lib/styles";
import type { PropertyListItem } from "@/lib/types";

function matchesListing(property: PropertyListItem, query: string, locale: Locale) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const text = [property.address, property.unit, property.neighborhood, property.created_by_name, listingTypeLabel(property.listing_type, locale)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (text.includes(needle)) return true;
  const digits = needle.replace(/\D/g, "");
  return digits.length >= 3 && text.replace(/\D/g, "").includes(digits);
}

export function DashboardListings({
  properties,
  pins,
  showMap,
  editableStatus,
  hrefBase,
  editorId,
  canHide,
  canRemove,
}: {
  properties: PropertyListItem[];
  pins: MapPin[];
  showMap: boolean;
  editableStatus: boolean;
  hrefBase: string;
  editorId: string | null;
  canHide: boolean;
  canRemove: boolean;
}) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState("");
  const matched = useMemo(
    () => properties.filter((property) => matchesListing(property, query, locale)),
    [locale, properties, query],
  );
  const matchedIds = useMemo(() => new Set(matched.map((property) => property.id)), [matched]);
  const mapPins = useMemo(() => pins.filter((pin) => matchedIds.has(pin.id)), [matchedIds, pins]);
  const searching = query.trim().length > 0;

  return (
    <div className="space-y-8">
      <input
        className={fieldClass}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("saved.search")}
        aria-label={t("saved.search")}
      />
      {showMap && (
        <div className="h-[420px] w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-neutral-200">
          <PropertyMapLoader pins={mapPins} />
        </div>
      )}
      {properties.length > 0 && (
        <SavedListings
          properties={matched}
          editableStatus={editableStatus}
          hrefBase={hrefBase}
          editorId={editorId}
          canHide={canHide}
          canRemove={canRemove}
          emptyMessage={searching ? t("saved.noMatch") : null}
        />
      )}
    </div>
  );
}
