"use client";

import { useState } from "react";
import { ListingReaction } from "@/components/ListingReaction";
import { RequestTourButton } from "@/components/RequestTourButton";
import { ShareButton } from "@/components/ShareButton";
import { TourScheduleNote } from "@/components/TourScheduleNote";
import { useI18n } from "@/components/LanguageProvider";
import { formatPrice } from "@/lib/format";
import type { ListingReaction as Reaction, ListingType } from "@/lib/types";

export function ListingInterest({
  propertyId,
  name,
  reaction: initialReaction,
  tourRequested,
  tourScheduledAt,
  likeEndpoint,
  tourEndpoint,
  detail,
  priceCents,
  listingType,
}: {
  propertyId: string;
  name: string;
  reaction: Reaction | null;
  tourRequested: boolean;
  tourScheduledAt: string | null;
  likeEndpoint: string;
  tourEndpoint: string;
  detail?: string;
  priceCents?: number;
  listingType?: ListingType;
}) {
  const { locale } = useI18n();
  const shareText =
    priceCents != null && listingType ? formatPrice(priceCents, listingType, locale) : detail;
  const [reaction, setReaction] = useState(initialReaction);
  const [tour, setTour] = useState(tourRequested);
  const [scheduledAt, setScheduledAt] = useState(tourScheduledAt);

  function onReaction(next: Reaction | null) {
    setReaction(next);
    if (next !== "like") {
      setTour(false);
      setScheduledAt(null);
    }
  }

  function onTour(next: boolean) {
    setTour(next);
    if (!next) setScheduledAt(null);
  }

  return (
    <div className="space-y-2">
      {reaction === "like" && tour && scheduledAt && <TourScheduleNote scheduledAt={scheduledAt} />}
      <div className="flex flex-wrap items-center gap-2">
        <ListingReaction
          propertyId={propertyId}
          name={name}
          value={reaction}
          endpoint={likeEndpoint}
          size="detail"
          onChange={onReaction}
        />
        {reaction === "like" && (
          <RequestTourButton
            propertyId={propertyId}
            name={name}
            requested={tour}
            endpoint={tourEndpoint}
            onChange={onTour}
          />
        )}
        <ShareButton title={name} text={shareText} />
      </div>
    </div>
  );
}
