"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import { sendJson } from "@/lib/client-api";
import { CLIENT_STAGES, TIMELINE_BODY_MAX, TIMELINE_KINDS, clientStage } from "@/lib/client-pipeline";
import { formatLoggedAt } from "@/lib/format";
import type { MessageKey } from "@/lib/messages";
import { fieldClass, labelClass, secondaryButtonClass } from "@/lib/styles";
import type { ClientStage, ClientTimelineEntry, TimelineKind } from "@/lib/types";

const STAGE_KEYS: Record<ClientStage, MessageKey> = {
  attempted_contact: "stage.attempted_contact",
  in_communication: "stage.in_communication",
  actively_working: "stage.actively_working",
  applied_offer: "stage.applied_offer",
  lease_signed: "stage.lease_signed",
};

function stageLines(label: string) {
  const slash = label.split(" / ");
  if (slash.length === 2) return slash;
  const words = label.split(" ");
  if (words.length < 2) return [label];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

const KIND_KEYS: Record<TimelineKind, MessageKey> = {
  note: "timeline.kind.note",
  call: "timeline.kind.call",
  text: "timeline.kind.text",
  email: "timeline.kind.email",
  met_in_person: "timeline.kind.met_in_person",
};

export function ClientStageBar({
  clientId,
  stage,
  editable = false,
  showLabel = true,
}: {
  clientId?: string;
  stage: string | null;
  editable?: boolean;
  showLabel?: boolean;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [current, setCurrent] = useState<ClientStage | null>(clientStage(stage));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const index = current ? CLIENT_STAGES.indexOf(current) : -1;

  useEffect(() => {
    setCurrent(clientStage(stage));
  }, [stage]);

  async function choose(next: ClientStage) {
    if (!editable || !clientId || pending || next === current) return;
    const previous = current;
    setCurrent(next);
    setPending(true);
    setError(null);
    try {
      await sendJson(`/api/clients/${clientId}/stage`, "PATCH", { stage: next });
      router.refresh();
    } catch (caught) {
      setCurrent(previous);
      setError(caught instanceof Error ? caught.message : t("stage.failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {showLabel && <span className={labelClass}>{t("stage.title")}</span>}
      <p className="mb-2 text-sm font-semibold text-black">
        {current ? t(STAGE_KEYS[current]) : t("stage.none")}
      </p>
      <ol className="grid grid-cols-5 gap-1.5" aria-label={t("stage.title")}>
        {CLIENT_STAGES.map((id, step) => {
          const reached = index >= step;
          const active = index === step;
          const label = t(STAGE_KEYS[id]);
          const body = (
            <>
              <span
                className={`block h-1.5 rounded-full ${reached ? "bg-black" : "bg-neutral-200"} ${active ? "h-2" : ""}`}
              />
              <span
                className={`mt-1.5 block text-center text-[10px] leading-tight tracking-tight sm:text-xs ${
                  active ? "font-semibold text-black" : reached ? "text-neutral-700" : "text-neutral-400"
                }`}
              >
                {stageLines(label).map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </span>
            </>
          );
          return (
            <li key={id} aria-current={active ? "step" : undefined}>
              {editable ? (
                <button
                  type="button"
                  className="w-full rounded-md text-left hover:opacity-80 disabled:opacity-60"
                  aria-pressed={active}
                  aria-label={label}
                  disabled={pending}
                  onClick={() => choose(id)}
                >
                  {body}
                </button>
              ) : (
                <div aria-label={label}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      {editable && <p className="mt-2 text-xs text-neutral-500">{t("stage.help")}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function ClientTimeline({
  clientId,
  entries,
  canEdit = false,
  collapsible = false,
  variant = "admin",
}: {
  clientId: string;
  entries: ClientTimelineEntry[];
  canEdit?: boolean;
  collapsible?: boolean;
  variant?: "admin" | "page";
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(entries);
  const [kind, setKind] = useState<TimelineKind>("note");
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftKind, setDraftKind] = useState<TimelineKind>("note");
  const [draftBody, setDraftBody] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pending, setPending] = useState<"log" | "save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(entries);
  }, [entries]);

  if (!collapsible && items.length === 0 && !canEdit) return null;

  async function logMoment() {
    const text = body.trim();
    if (!text) {
      setError(t("timeline.needBody"));
      return;
    }
    setPending("log");
    setError(null);
    try {
      const saved = await sendJson<{ entry: ClientTimelineEntry }>(`/api/clients/${clientId}/timeline`, "POST", {
        kind,
        body: text,
      });
      setItems((current) => [saved.entry, ...current.filter((item) => item.id !== saved.entry.id)]);
      setBody("");
      setKind("note");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("timeline.failed"));
    } finally {
      setPending(null);
    }
  }

  function startEdit(entry: ClientTimelineEntry) {
    setEditingId(entry.id);
    setDraftKind(entry.kind);
    setDraftBody(entry.body);
    setConfirmingId(null);
    setError(null);
  }

  async function saveEdit(entryId: string) {
    const text = draftBody.trim();
    if (!text) {
      setError(t("timeline.needBody"));
      return;
    }
    setPending("save");
    setError(null);
    try {
      await sendJson(`/api/clients/${clientId}/timeline/${entryId}`, "PATCH", { kind: draftKind, body: text });
      setItems((current) =>
        current.map((item) => (item.id === entryId ? { ...item, kind: draftKind, body: text } : item)),
      );
      setEditingId(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("timeline.failed"));
    } finally {
      setPending(null);
    }
  }

  async function remove(entryId: string) {
    setPending("remove");
    setError(null);
    try {
      await sendJson(`/api/clients/${clientId}/timeline/${entryId}`, "DELETE");
      setItems((current) => current.filter((item) => item.id !== entryId));
      if (editingId === entryId) setEditingId(null);
      setConfirmingId(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("timeline.failed"));
    } finally {
      setPending(null);
    }
  }

  const list = (
    <div className="space-y-4">
      {canEdit && (
        <div className="space-y-3">
          <label className="block">
            <span className={labelClass}>{t("timeline.kind")}</span>
            <select
              className={fieldClass}
              value={kind}
              onChange={(event) => setKind(event.target.value as TimelineKind)}
              disabled={pending !== null}
            >
              {TIMELINE_KINDS.map((id) => (
                <option key={id} value={id}>
                  {t(KIND_KEYS[id])}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>{t("timeline.description")}</span>
            <textarea
              className={`${fieldClass} min-h-16 resize-y`}
              value={body}
              maxLength={TIMELINE_BODY_MAX}
              rows={2}
              placeholder={t("timeline.placeholder")}
              onChange={(event) => setBody(event.target.value)}
              disabled={pending !== null}
            />
          </label>
          <button className={secondaryButtonClass} type="button" onClick={logMoment} disabled={pending !== null || !body.trim()}>
            {pending === "log" ? t("timeline.logging") : t("timeline.log")}
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("timeline.empty")}</p>
      ) : (
        <ol className="space-y-0">
          {items.map((entry) => {
            const editing = editingId === entry.id;
            return (
              <li key={entry.id} className="relative border-l border-neutral-300 pb-4 pl-4 last:border-transparent last:pb-0">
                <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-black" aria-hidden />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-black">{t(KIND_KEYS[entry.kind])}</span>
                  <time className="text-xs text-neutral-500" dateTime={entry.created_at}>
                    {formatLoggedAt(entry.created_at, locale)}
                  </time>
                </div>
                {editing ? (
                  <div className="mt-2 space-y-2">
                    <select
                      className={fieldClass}
                      value={draftKind}
                      onChange={(event) => setDraftKind(event.target.value as TimelineKind)}
                      disabled={pending !== null}
                    >
                      {TIMELINE_KINDS.map((id) => (
                        <option key={id} value={id}>
                          {t(KIND_KEYS[id])}
                        </option>
                      ))}
                    </select>
                    <textarea
                      className={`${fieldClass} min-h-16 resize-y`}
                      value={draftBody}
                      maxLength={TIMELINE_BODY_MAX}
                      rows={2}
                      onChange={(event) => setDraftBody(event.target.value)}
                      disabled={pending !== null}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={secondaryButtonClass}
                        type="button"
                        onClick={() => saveEdit(entry.id)}
                        disabled={pending !== null || !draftBody.trim()}
                      >
                        {pending === "save" ? t("timeline.saving") : t("timeline.save")}
                      </button>
                      <button
                        className={secondaryButtonClass}
                        type="button"
                        onClick={() => setEditingId(null)}
                        disabled={pending !== null}
                      >
                        {t("timeline.cancel")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-black">{entry.body}</p>
                )}
                {canEdit && !editing && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {confirmingId === entry.id ? (
                      <>
                        <button
                          className="text-xs font-semibold text-red-700 underline disabled:opacity-50"
                          type="button"
                          onClick={() => remove(entry.id)}
                          disabled={pending !== null}
                        >
                          {pending === "remove" ? t("timeline.removing") : t("timeline.remove")}
                        </button>
                        <button
                          className="text-xs font-semibold text-neutral-600 underline disabled:opacity-50"
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          disabled={pending !== null}
                        >
                          {t("timeline.cancel")}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="text-xs font-semibold text-neutral-700 underline disabled:opacity-50"
                          type="button"
                          onClick={() => startEdit(entry)}
                          disabled={pending !== null}
                        >
                          {t("timeline.edit")}
                        </button>
                        <button
                          className="text-xs font-semibold text-neutral-700 underline disabled:opacity-50"
                          type="button"
                          onClick={() => {
                            setConfirmingId(entry.id);
                            setEditingId(null);
                          }}
                          disabled={pending !== null}
                        >
                          {t("timeline.remove")}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );

  if (!collapsible) {
    return (
      <section className="space-y-3" aria-label={t("timeline.title")}>
        <h2 className="text-lg font-semibold">{t("timeline.title")}</h2>
        {list}
      </section>
    );
  }

  const page = variant === "page";
  return (
    <div className={page ? "overflow-hidden rounded-2xl border border-neutral-200" : "overflow-hidden rounded-xl border border-neutral-800"}>
      <button
        type="button"
        className={`flex w-full items-center justify-between gap-3 text-left ${page ? "px-4 py-3" : "px-3 py-3 hover:bg-neutral-50"}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={page ? "text-lg font-semibold" : "text-sm font-medium"}>
          {t("timeline.title")}
          {items.length > 0 ? ` · ${items.length}` : ""}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className={page ? "border-t border-neutral-200 px-4 py-3" : "border-t border-neutral-800 p-3"}>{list}</div>}
    </div>
  );
}
