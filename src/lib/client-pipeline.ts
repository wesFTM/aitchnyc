import type { ClientStage, TimelineKind } from "@/lib/types";

export const CLIENT_STAGES: ClientStage[] = [
  "attempted_contact",
  "in_communication",
  "actively_working",
  "applied_offer",
  "lease_signed",
];

export const TIMELINE_KINDS: TimelineKind[] = ["note", "call", "text", "email", "met_in_person"];

export const TIMELINE_BODY_MAX = 400;

export function clientStage(value: string | null | undefined): ClientStage | null {
  if (!value) return null;
  return CLIENT_STAGES.includes(value as ClientStage) ? (value as ClientStage) : null;
}

export function parseClientStage(value: unknown): ClientStage | { error: string } {
  if (typeof value !== "string" || !CLIENT_STAGES.includes(value as ClientStage)) {
    return { error: "Choose a stage." };
  }
  return value as ClientStage;
}

export function parseTimelineKind(value: unknown): TimelineKind | { error: string } {
  if (typeof value !== "string" || !TIMELINE_KINDS.includes(value as TimelineKind)) {
    return { error: "Choose a timeline type." };
  }
  return value as TimelineKind;
}

export function parseTimelineBody(value: unknown): string | { error: string } {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return { error: "Add a short description." };
  if (text.length > TIMELINE_BODY_MAX) return { error: "Keep the description under 400 characters." };
  return text;
}
