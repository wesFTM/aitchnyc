"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/LanguageProvider";
import { sendJson } from "@/lib/client-api";
import type { ListingReaction as Reaction } from "@/lib/types";

const CHOICES: {
  id: Reaction;
  label: "listings.like" | "listings.maybe" | "listings.dislike";
  idle: "listings.likeName" | "listings.maybeName" | "listings.dislikeName";
  pressed: "listings.unlikeName" | "listings.clearMaybe" | "listings.clearDislike";
}[] = [
  { id: "like", label: "listings.like", idle: "listings.likeName", pressed: "listings.unlikeName" },
  { id: "maybe", label: "listings.maybe", idle: "listings.maybeName", pressed: "listings.clearMaybe" },
  { id: "dislike", label: "listings.dislike", idle: "listings.dislikeName", pressed: "listings.clearDislike" },
];

const selectedClass: Record<Reaction, string> = {
  like: "border-black bg-black text-white",
  maybe: "border-neutral-700 bg-neutral-700 text-white",
  dislike: "border-red-700 bg-red-700 text-white",
};

export function ListingReaction({
  propertyId,
  name,
  value,
  endpoint,
  onChange,
  size = "card",
}: {
  propertyId: string;
  name: string;
  value: Reaction | null;
  endpoint: string;
  onChange?: (reaction: Reaction | null) => void;
  size?: "card" | "detail";
}) {
  const { t } = useI18n();
  const [current, setCurrent] = useState(value);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setCurrent(value);
  }, [value]);

  async function choose(next: Reaction) {
    if (pending) return;
    const applied = current === next ? null : next;
    const previous = current;
    setCurrent(applied);
    setPending(true);
    try {
      await sendJson(endpoint, "PUT", { propertyId, reaction: applied });
      onChange?.(applied);
    } catch {
      setCurrent(previous);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`grid grid-cols-3 gap-1.5 ${size === "detail" ? "min-w-56" : ""}`}>
      {CHOICES.map((choice) => {
        const on = current === choice.id;
        return (
          <button
            key={choice.id}
            type="button"
            aria-pressed={on}
            aria-label={t(on ? choice.pressed : choice.idle, { name })}
            disabled={pending}
            onClick={() => choose(choice.id)}
            className={`rounded-full border font-semibold disabled:opacity-50 ${
              size === "detail" ? "px-3 py-2 text-sm" : "px-2 py-2 text-xs"
            } ${on ? selectedClass[choice.id] : "border-neutral-300 bg-white text-black hover:border-black"}`}
          >
            {t(choice.label)}
          </button>
        );
      })}
    </div>
  );
}
