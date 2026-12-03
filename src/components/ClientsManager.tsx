"use client";

/* Logos are user uploads, so skip the image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import { ClientDocuments, type ClientDocumentItem } from "@/components/ClientDocuments";
import { ClientStageBar, ClientTimeline } from "@/components/ClientPipeline";
import { ClientDeals, type ListingOption, type PersonOption } from "@/components/DealsManager";
import type { DealItem } from "@/lib/deal-view";
import { ClientFlagControl, HideRecordButton, RemoveFromMyListButton } from "@/components/MasterListActions";
import { TypeDeleteDialog } from "@/components/TypeDeleteDialog";
import { sendJson } from "@/lib/client-api";
import { clientLogoUrl } from "@/lib/client-logo";
import { hideStreetNumber } from "@/lib/address";
import { PropertyMapLoader } from "@/components/PropertyMapLoader";
import { LIKED_PIN_COLOR, formatAddress, formatTourWhen, listingTypeLabel } from "@/lib/format";
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from "@/lib/styles";
import type { ClientTimelineEntry, ListingType, PropertyListItem, User } from "@/lib/types";

const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const savedClientSnapshots = new Map<string, string>();

function clientFormSnapshot(value: {
  name: string;
  email: string;
  phone: string;
  companyWebsite: string;
  companyZip: string;
  selected: string[];
}) {
  return JSON.stringify({
    name: value.name,
    email: value.email,
    phone: value.phone,
    companyWebsite: value.companyWebsite,
    companyZip: value.companyZip,
    selected: [...value.selected].sort(),
  });
}

export function NewClientForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyZip, setCompanyZip] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [open, setOpen] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const created = await sendJson<{ id: string }>("/api/clients", "POST", {
        name,
        email,
        phone,
        companyWebsite,
        companyZip,
      });
      let logoNote: string | null = null;
      if (logoFile) {
        await uploadLogoFile(created.id, logoFile);
      } else if (companyWebsite.trim()) {
        try {
          await sendJson(`/api/clients/${created.id}/logo`, "POST", { website: companyWebsite });
        } catch (caught) {
          logoNote = caught instanceof Error ? caught.message : t("client.logoNotFound");
        }
      }
      setName("");
      setEmail("");
      setPhone("");
      setCompanyWebsite("");
      setCompanyZip("");
      setLogoFile(null);
      setFileKey((current) => current + 1);
      setOpen(false);
      setNotice(logoNote ? t("client.addedWithNote", { note: logoNote }) : t("client.added"));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.addFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-neutral-800">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-lg font-semibold">{t("client.create")}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-500 transition ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open && (
      <div className="space-y-4 border-t border-neutral-800 p-4">
      <div>
        <span className={labelClass}>{t("client.logo")}</span>
        <input
          key={fileKey}
          className="block w-full min-w-0 max-w-full text-sm text-neutral-600 file:mr-3 file:rounded-full file:border file:border-neutral-600 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-black hover:file:border-black"
          type="file"
          accept={LOGO_TYPES.join(",")}
          onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
        />
        <p className="mt-1 text-xs text-neutral-500">
          {t("client.logoHelp")}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("client.name")}>
          <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label={t("client.email")}>
          <input
            className={fieldClass}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t("client.optional")}
          />
        </Field>
        <Field label={t("client.phone")}>
          <input
            className={fieldClass}
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="212 555 0100"
          />
        </Field>
        <Field label={t("client.website")}>
          <input
            className={fieldClass}
            type="text"
            inputMode="url"
            value={companyWebsite}
            onChange={(event) => setCompanyWebsite(event.target.value)}
            placeholder="https://company.com"
          />
        </Field>
        <Field label={t("client.zip")}>
          <input
            className={fieldClass}
            inputMode="numeric"
            value={companyZip}
            onChange={(event) => setCompanyZip(event.target.value)}
            placeholder="10013"
          />
        </Field>
      </div>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? t("client.adding") : t("client.add")}
      </button>
      </div>
      )}
      {error && <p className="px-4 pb-4 text-sm text-red-600">{error}</p>}
      {notice && <p className="px-4 pb-4 text-sm text-neutral-700">{notice}</p>}
    </form>
  );
}

export function ClientSearchList({
  items,
  beforeList,
}: {
  items: { id: string; text: string; card: React.ReactNode }[];
  beforeList?: React.ReactNode;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    const digits = needle.replace(/\D/g, "");
    return items.filter((item) => {
      const text = item.text.toLowerCase();
      if (text.includes(needle)) return true;
      return digits.length >= 3 && text.replace(/\D/g, "").includes(digits);
    });
  }, [items, query]);

  return (
    <div className="space-y-8">
      <input
        className={fieldClass}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("admin.searchClients")}
        aria-label={t("admin.searchClients")}
      />
      {beforeList}
      {visible.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("admin.noClientMatch")}</p>
      ) : (
        <div className="grid gap-4">
          {visible.map((item) => (
            <div key={item.id}>{item.card}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClientCard({
  client,
  properties,
  assignedIds,
  hiddenStreetNumberIds = [],
  likedIds,
  dislikedIds = [],
  maybeIds = [],
  tourIds,
  tourSchedules,
  documents = [],
  deals = [],
  dealClients = [],
  dealListings = [],
  dealAgents = [],
  readOnly = false,
  allowDelete = false,
  allowRemove = false,
  showFlag = false,
  showHide = false,
  editorId = null,
  listingHrefBase = "/properties",
  autoSeen = false,
  timeline = [],
  canManagePipeline = false,
}: {
  client: User;
  properties: PropertyListItem[];
  assignedIds: string[];
  hiddenStreetNumberIds?: string[];
  likedIds: string[];
  dislikedIds?: string[];
  maybeIds?: string[];
  tourIds: string[];
  tourSchedules: Record<string, string>;
  documents?: ClientDocumentItem[];
  deals?: DealItem[];
  dealClients?: PersonOption[];
  dealListings?: ListingOption[];
  dealAgents?: PersonOption[];
  readOnly?: boolean;
  allowDelete?: boolean;
  allowRemove?: boolean;
  showFlag?: boolean;
  showHide?: boolean;
  editorId?: string | null;
  listingHrefBase?: string;
  autoSeen?: boolean;
  timeline?: ClientTimelineEntry[];
  canManagePipeline?: boolean;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email);
  const [phone, setPhone] = useState(client.phone || "");
  const [companyWebsite, setCompanyWebsite] = useState(client.company_website || "");
  const [companyZip, setCompanyZip] = useState(client.company_zip || "");
  const [logoKey, setLogoKey] = useState(client.logo_key);
  const [selected, setSelected] = useState<string[]>(assignedIds);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [logoPending, setLogoPending] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [walkOpen, setWalkOpen] = useState(false);

  useEffect(() => {
    setLogoKey(client.logo_key);
  }, [client.logo_key]);

  const walkPins = useMemo(() => {
    const byId = new Map(properties.map((property) => [property.id, property]));
    const liked = new Set(likedIds);
    return assignedIds.flatMap((id) => {
      const property = byId.get(id);
      if (!property || property.lat == null || property.lng == null) return [];
      const isLiked = liked.has(property.id);
      return [
        {
          id: property.id,
          lat: property.lat,
          lng: property.lng,
          title: formatAddress(property.address, property.unit),
          detail: "",
          priceCents: property.price_cents,
          href: `${listingHrefBase}/${property.id}`,
          listingType: property.listing_type,
          liked: isLiked,
          color: isLiked ? LIKED_PIN_COLOR : undefined,
        },
      ];
    });
  }, [assignedIds, likedIds, listingHrefBase, properties]);

  const preview = readOnly
    ? logoKey
      ? `/api/clients/${client.id}/logo?v=${encodeURIComponent(logoKey)}`
      : null
    : clientLogoUrl(client.share_token, logoKey);
  const saved =
    savedClientSnapshots.get(client.id) ===
    clientFormSnapshot({ name, email, phone, companyWebsite, companyZip, selected });

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await sendJson<{ logoFound: boolean | null }>(`/api/clients/${client.id}`, "PATCH", {
        name,
        email,
        phone,
        companyWebsite,
        companyZip,
      });
      await sendJson(`/api/clients/${client.id}/assignments`, "PUT", { propertyIds: selected });
      savedClientSnapshots.set(
        client.id,
        clientFormSnapshot({ name, email, phone, companyWebsite, companyZip, selected }),
      );
      if (saved.logoFound === false) setMessage(t("client.savedNoLogo"));
      else if (saved.logoFound) setMessage(t("client.savedLogo"));
      else setMessage(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    setConfirmingDelete(false);
    setPending(true);
    setError(null);
    try {
      await sendJson(`/api/clients/${client.id}`, "DELETE");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.removeFailed"));
      setPending(false);
    }
  }

  async function onUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setError(t("client.badLogoType"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError(t("client.logoTooBig"));
      return;
    }
    setLogoPending(true);
    setError(null);
    setMessage(null);
    try {
      const uploaded = await uploadLogoFile(client.id, file);
      setLogoKey(uploaded.logoKey);
      setMessage(t("client.logoUpdated"));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.logoUploadFailed"));
    } finally {
      setLogoPending(false);
    }
  }

  async function onPullLogo() {
    setLogoPending(true);
    setError(null);
    setMessage(null);
    try {
      const uploaded = await sendJson<{ logoKey: string }>(`/api/clients/${client.id}/logo`, "POST", {
        website: companyWebsite,
      });
      setLogoKey(uploaded.logoKey);
      setMessage(t("client.logoFromSite"));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.logoNotFound"));
    } finally {
      setLogoPending(false);
    }
  }

  async function onRemoveLogo() {
    setLogoPending(true);
    setError(null);
    setMessage(null);
    try {
      await sendJson(`/api/clients/${client.id}/logo`, "DELETE");
      setLogoKey(null);
      setMessage(t("client.logoRemoved"));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.logoRemoveFailed"));
    } finally {
      setLogoPending(false);
    }
  }

  return (
    <>
    <form onSubmit={onSave} className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-neutral-800">
      <button
        type="button"
        className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-neutral-50"
        aria-expanded={cardOpen}
        onClick={() => setCardOpen((current) => !current)}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-50">
          {preview ? (
            <img src={preview} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="px-0.5 text-center text-[8px] font-medium uppercase tracking-wide text-neutral-400">{t("client.noLogo")}</span>
          )}
        </div>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-lg font-semibold text-black">{name}</span>
          {client.created_by_name && (
            <span className="block text-xs text-neutral-500">{t("client.addedBy", { name: client.created_by_name })}</span>
          )}
          {Boolean(client.flagged) && (
            <span className="block text-xs font-semibold uppercase tracking-wide text-amber-700">{t("client.flagged")}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-500 transition ${cardOpen ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {cardOpen && (
      <div className="space-y-4 border-t border-neutral-800 p-4">
      {(email.trim() || phone.trim()) && (
        <p className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm font-normal text-black">
          {email.trim() && (
            <a className="min-w-0 break-all underline" href={`mailto:${email.trim()}`}>
              {email.trim()}
            </a>
          )}
          {phone.trim() && (
            <a className="min-w-0 break-all underline" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
              {phone.trim()}
            </a>
          )}
        </p>
      )}
      <ClientLink token={client.share_token} />
      {canManagePipeline && (
        <>
          <ClientStageToggle clientId={client.id} stage={client.pipeline_stage} editable />
          <ClientTimeline clientId={client.id} entries={timeline} canEdit collapsible />
        </>
      )}
      {readOnly ? (
        <AssignedListings properties={properties} assignedIds={assignedIds} />
      ) : (
        <ListingPicker
          properties={properties}
          selected={selected}
          likedIds={likedIds}
          dislikedIds={dislikedIds}
          maybeIds={maybeIds}
          tourIds={tourIds}
          tourSchedules={tourSchedules}
          onToggle={(id) => setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))}
        />
      )}
      <ClientReactions
        clientId={client.id}
        properties={properties}
        likedIds={likedIds}
        dislikedIds={dislikedIds}
        maybeIds={maybeIds}
        tourIds={tourIds}
        tourSchedules={tourSchedules}
        assignedIds={assignedIds}
        readOnly={readOnly}
        editorId={editorId}
      />
      {walkPins.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-neutral-200">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
            aria-expanded={walkOpen}
            onClick={() => setWalkOpen((current) => !current)}
          >
            <span className="text-sm font-semibold">{t("walk.title")}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${walkOpen ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {walkOpen && (
            <PropertyMapLoader pins={walkPins} filterSet="liked" walk visitKey={client.id} autoSeen={autoSeen} />
          )}
        </section>
      )}
      <ClientDocuments clientId={client.id} properties={properties} documents={documents} readOnly={readOnly} />
      {showHide && (
        <StreetNumbers
          clientId={client.id}
          properties={properties}
          assignedIds={assignedIds}
          hiddenIds={hiddenStreetNumberIds}
        />
      )}
      {readOnly && (
        <div className="overflow-hidden rounded-xl border border-neutral-800">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-neutral-50"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((current) => !current)}
          >
            <span className="text-sm font-medium">{t("client.details")}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${detailsOpen ? "rotate-180" : ""}`} />
          </button>
          {detailsOpen && (
            <div className="border-t border-neutral-800 p-3">
              <ClientDeals deals={deals} clients={dealClients} listings={dealListings} agents={dealAgents} />
            </div>
          )}
        </div>
      )}
      {!readOnly && (
      <div className="overflow-hidden rounded-xl border border-neutral-800">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-neutral-50"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((current) => !current)}
        >
          <span className="text-sm font-medium">{t("client.details")}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${detailsOpen ? "rotate-180" : ""}`} />
        </button>
        {detailsOpen && (
          <div className="space-y-4 border-t border-neutral-800 p-3">
            <div className="min-w-0 space-y-2">
              <Field label={t("client.logo")}>
                {preview && (
                  <div className="mb-2 flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-50">
                    <img src={preview} alt="" className="h-full w-full object-contain" />
                  </div>
                )}
                <input
                  className="block w-full min-w-0 max-w-full text-sm text-neutral-600 file:mr-3 file:rounded-full file:border file:border-neutral-600 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-black hover:file:border-black disabled:opacity-50"
                  type="file"
                  accept={LOGO_TYPES.join(",")}
                  onChange={onUpload}
                  disabled={logoPending || pending}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button
                  className={secondaryButtonClass}
                  type="button"
                  onClick={onPullLogo}
                  disabled={logoPending || pending || !companyWebsite.trim()}
                >
                  {t("client.useWebsite")}
                </button>
                {logoKey && (
                  <button className={secondaryButtonClass} type="button" onClick={onRemoveLogo} disabled={logoPending || pending}>
                    {t("client.remove")}
                  </button>
                )}
              </div>
              <p className="text-xs text-neutral-500">
                {logoPending ? t("client.updating") : t("client.logoHint")}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("client.name")}>
                <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} required />
              </Field>
              <Field label={t("client.email")}>
                <input
                  className={fieldClass}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("client.optional")}
                />
              </Field>
              <Field label={t("client.phone")}>
                <input
                  className={fieldClass}
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="212 555 0100"
                />
              </Field>
              <Field label={t("client.website")}>
                <input
                  className={fieldClass}
                  type="text"
                  inputMode="url"
                  value={companyWebsite}
                  onChange={(event) => setCompanyWebsite(event.target.value)}
                  placeholder="https://company.com"
                />
              </Field>
              <Field label={t("client.zip")}>
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={companyZip}
                  onChange={(event) => setCompanyZip(event.target.value)}
                  placeholder="10013"
                />
              </Field>
            </div>
            <ClientDeals deals={deals} clients={dealClients} listings={dealListings} agents={dealAgents} />
          </div>
        )}
      </div>
      )}
      {(!readOnly || showHide || allowRemove || showFlag) && (
        <div className="space-y-3">
          {!readOnly && error && <p className="text-sm text-red-600">{error}</p>}
          {!readOnly && message && <p className="text-sm text-neutral-700">{message}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {!readOnly && (
              <button
                className={
                  saved
                    ? "inline-flex items-center justify-center gap-2 rounded-full bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                    : buttonClass
                }
                type="submit"
                disabled={pending || logoPending}
              >
                {pending ? (
                  t("client.saving")
                ) : saved ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden />
                    {t("client.saved")}
                  </>
                ) : (
                  t("client.save")
                )}
              </button>
            )}
            {!readOnly && allowDelete && (
              <button
                className="inline-flex items-center justify-center rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                type="button"
                onClick={() => setConfirmingDelete(true)}
                disabled={pending || logoPending}
              >
                {t("client.delete")}
              </button>
            )}
            {showHide && <HideRecordButton kind="client" id={client.id} hidden={Boolean(client.hidden)} />}
            {allowRemove && <RemoveFromMyListButton kind="client" id={client.id} />}
            {showFlag && <ClientFlagControl id={client.id} flagged={Boolean(client.flagged)} />}
          </div>
          {showHide && client.created_by_name && (
            <p className="text-xs text-neutral-500">{t("client.addedByAdmin", { name: client.created_by_name })}</p>
          )}
          {!readOnly && editorId && <p className="text-xs text-neutral-500">{t("client.saveOwn")}</p>}
          {readOnly && allowRemove && <p className="text-xs text-neutral-500">{t("client.onYourList")}</p>}
        </div>
      )}
      </div>
      )}
    </form>
    {confirmingDelete && (
      <TypeDeleteDialog
        title={t("client.deleteTitle", { name: client.name })}
        description={t("client.deleteBody")}
        pending={pending}
        onCancel={() => {
          if (!pending) setConfirmingDelete(false);
        }}
        onConfirm={onDelete}
      />
    )}
    </>
  );
}

function ClientStageToggle({
  clientId,
  stage,
  editable,
}: {
  clientId: string;
  stage: string | null;
  editable: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-neutral-800">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-neutral-50"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-sm font-medium">{t("stage.toggle")}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-neutral-800 p-3">
          <ClientStageBar clientId={clientId} stage={stage} editable={editable} showLabel={false} />
        </div>
      )}
    </div>
  );
}

function StreetNumbers({
  clientId,
  properties,
  assignedIds,
  hiddenIds,
}: {
  clientId: string;
  properties: PropertyListItem[];
  assignedIds: string[];
  hiddenIds: string[];
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => new Set(hiddenIds));
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hiddenKey = hiddenIds.join("|");

  useEffect(() => {
    setHidden(new Set(hiddenKey ? hiddenKey.split("|") : []));
  }, [hiddenKey]);

  const byId = new Map(properties.map((property) => [property.id, property]));
  const residential = assignedIds.flatMap((id) => {
    const property = byId.get(id);
    if (!property || property.listing_type === "commercial") return [];
    if (hideStreetNumber(property.address) === property.address.trim()) return [];
    return [property];
  });
  if (residential.length === 0) return null;

  async function toggle(propertyId: string) {
    const next = !hidden.has(propertyId);
    setPendingId(propertyId);
    setError(null);
    try {
      await sendJson(`/api/clients/${clientId}/street-number`, "PATCH", { propertyId, hidden: next });
      setHidden((current) => {
        const updated = new Set(current);
        if (next) updated.add(propertyId);
        else updated.delete(propertyId);
        return updated;
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.streetFailed"));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-800">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-neutral-50"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-sm font-medium">{t("client.hideStreetNumbers")}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
      <div className="space-y-2 border-t border-neutral-800 p-3">
      <p className="text-xs text-neutral-500">{t("client.streetHelp")}</p>
      <ul className="space-y-2">
        {residential.map((property) => {
          const isHidden = hidden.has(property.id);
          return (
            <li key={property.id} className="min-w-0">
              <div className="flex min-w-0 flex-nowrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {formatAddress(property.address, property.unit)}
                </span>
                <button
                  type="button"
                  className={`${secondaryButtonClass} shrink-0 whitespace-nowrap`}
                  disabled={pendingId === property.id}
                  onClick={() => toggle(property.id)}
                >
                  {pendingId === property.id ? t("form.saving") : isHidden ? t("client.showNumber") : t("client.hideNumber")}
                </button>
              </div>
              {isHidden && <p className="mt-0.5 text-xs text-neutral-500">{t("client.hiddenOnPage")}</p>}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>
      )}
    </div>
  );
}

function AssignedListings({
  properties,
  assignedIds,
}: {
  properties: PropertyListItem[];
  assignedIds: string[];
}) {
  const { t } = useI18n();
  const byId = new Map(properties.map((property) => [property.id, property]));
  const assigned = assignedIds.flatMap((id) => {
    const property = byId.get(id);
    return property ? [property] : [];
  });
  return (
    <div>
      <span className={labelClass}>{t("client.listingsOnPage")}</span>
      {assigned.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("client.noneShared")}</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {assigned.map((property) => (
            <li key={property.id}>
              <Link href={`/properties/${property.id}`} className="text-sm font-medium hover:underline">
                {formatAddress(property.address, property.unit)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ClientReactions({
  clientId,
  properties,
  likedIds,
  dislikedIds,
  maybeIds,
  tourIds,
  tourSchedules,
  assignedIds,
  readOnly = false,
  editorId = null,
}: {
  clientId: string;
  properties: PropertyListItem[];
  likedIds: string[];
  dislikedIds: string[];
  maybeIds: string[];
  tourIds: string[];
  tourSchedules: Record<string, string>;
  assignedIds: string[];
  readOnly?: boolean;
  editorId?: string | null;
}) {
  if (likedIds.length === 0 && dislikedIds.length === 0 && maybeIds.length === 0) return null;
  return (
    <div className="space-y-3">
      <LikedListings
        clientId={clientId}
        properties={properties}
        likedIds={likedIds}
        tourIds={tourIds}
        tourSchedules={tourSchedules}
        assignedIds={assignedIds}
        readOnly={readOnly}
        editorId={editorId}
      />
      <ReactionList
        title="listings.group.dislike"
        properties={properties}
        ids={dislikedIds}
        assignedIds={assignedIds}
        readOnly={readOnly}
        editorId={editorId}
      />
      <ReactionList
        title="listings.group.maybe"
        properties={properties}
        ids={maybeIds}
        assignedIds={assignedIds}
        readOnly={readOnly}
        editorId={editorId}
      />
    </div>
  );
}

function listingStaffHref(property: PropertyListItem, readOnly: boolean, editorId: string | null) {
  return !readOnly && (!editorId || property.created_by === editorId)
    ? `/admin/properties/${property.id}`
    : `/properties/${property.id}`;
}

function ReactionList({
  title,
  properties,
  ids,
  assignedIds,
  readOnly,
  editorId,
}: {
  title: "listings.group.dislike" | "listings.group.maybe";
  properties: PropertyListItem[];
  ids: string[];
  assignedIds: string[];
  readOnly: boolean;
  editorId: string | null;
}) {
  const { t } = useI18n();
  const byId = new Map(properties.map((property) => [property.id, property]));
  const assigned = new Set(assignedIds);
  const listings = ids.flatMap((id) => {
    const property = byId.get(id);
    return property ? [property] : [];
  });
  if (listings.length === 0) return null;
  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
      <span className={labelClass}>{t(title)}</span>
      <ul className="mt-2 max-h-96 space-y-2 overflow-y-auto">
        {listings.map((property) => (
          <li key={property.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <Link
              href={listingStaffHref(property, readOnly, editorId)}
              className="min-w-0 truncate text-sm font-medium hover:underline"
            >
              {formatAddress(property.address, property.unit)}
            </Link>
            {assigned.has(property.id) ? null : (
              <span className="shrink-0 text-xs text-neutral-500">{t("client.notOnPage")}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LikedListings({
  clientId,
  properties,
  likedIds,
  tourIds,
  tourSchedules,
  assignedIds,
  readOnly = false,
  editorId = null,
}: {
  clientId: string;
  properties: PropertyListItem[];
  likedIds: string[];
  tourIds: string[];
  tourSchedules: Record<string, string>;
  assignedIds: string[];
  readOnly?: boolean;
  editorId?: string | null;
}) {
  const { locale, t } = useI18n();
  const byId = new Map(properties.map((property) => [property.id, property]));
  const assigned = new Set(assignedIds);
  const tours = new Set(tourIds);
  const [schedules, setSchedules] = useState(tourSchedules);

  useEffect(() => {
    setSchedules(tourSchedules);
  }, [tourSchedules]);
  const liked = likedIds.flatMap((id) => {
    const property = byId.get(id);
    return property ? [property] : [];
  });
  if (liked.length === 0) return null;
  liked.sort((left, right) => Number(tours.has(right.id)) - Number(tours.has(left.id)));

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
      <span className={labelClass}>{t("listings.group.liked")}</span>
      <ul className="mt-2 max-h-96 space-y-3 overflow-y-auto">
          {liked.map((property) => (
            <li key={property.id} className="space-y-2">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <Link
                  href={listingStaffHref(property, readOnly, editorId)}
                  className="min-w-0 truncate text-sm font-medium hover:underline"
                >
                  {formatAddress(property.address, property.unit)}
                </Link>
                <span className="flex shrink-0 items-center gap-2">
                  {tours.has(property.id) && (
                    <span className="rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                      {schedules[property.id] ? t("client.scheduled") : t("listings.tourRequested")}
                    </span>
                  )}
                  {assigned.has(property.id) ? null : (
                    <span className="text-xs text-neutral-500">{t("client.notOnPage")}</span>
                  )}
                </span>
              </div>
              {tours.has(property.id) && readOnly && schedules[property.id] && (
                <p className="text-xs font-semibold text-green-800">{formatTourWhen(schedules[property.id], locale)}</p>
              )}
              {tours.has(property.id) && !readOnly && (
                <TourScheduleForm
                  clientId={clientId}
                  propertyId={property.id}
                  scheduledAt={schedules[property.id] ?? null}
                  onScheduled={(next) =>
                    setSchedules((current) => {
                      const updated = { ...current };
                      if (next) updated[property.id] = next;
                      else delete updated[property.id];
                      return updated;
                    })
                  }
                />
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}

function TourScheduleForm({
  clientId,
  propertyId,
  scheduledAt,
  onScheduled,
}: {
  clientId: string;
  propertyId: string;
  scheduledAt: string | null;
  onScheduled: (scheduledAt: string | null) => void;
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [date, setDate] = useState(scheduledAt?.slice(0, 10) ?? "");
  const [time, setTime] = useState(scheduledAt?.slice(11, 16) ?? "");
  const [current, setCurrent] = useState(scheduledAt);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = date && time ? `${date}T${time.slice(0, 5)}` : "";

  useEffect(() => {
    setDate(scheduledAt?.slice(0, 10) ?? "");
    setTime(scheduledAt?.slice(11, 16) ?? "");
    setCurrent(scheduledAt);
  }, [scheduledAt]);

  async function save(next: string | null) {
    setPending(true);
    setError(null);
    try {
      const saved = await sendJson<{ scheduledAt: string | null }>(`/api/clients/${clientId}/tours`, "PUT", {
        propertyId,
        scheduledAt: next,
      });
      setCurrent(saved.scheduledAt);
      onScheduled(saved.scheduledAt);
      if (!saved.scheduledAt) {
        setDate("");
        setTime("");
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("client.scheduleFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2" onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}>
      {current && <p className="text-xs font-semibold text-green-800">{formatTourWhen(current, locale)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label={t("client.tourDate")}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="min-w-0 rounded-lg border border-neutral-600 bg-white px-2 py-1.5 text-sm text-black outline-none focus:border-black"
        />
        <input
          type="time"
          aria-label={t("client.tourTime")}
          value={time}
          onChange={(event) => setTime(event.target.value.slice(0, 5))}
          className="min-w-0 rounded-lg border border-neutral-600 bg-white px-2 py-1.5 text-sm text-black outline-none focus:border-black"
        />
        <button
          type="button"
          className={buttonClass}
          disabled={pending || !when || when === (current ?? "")}
          onClick={() => save(when)}
        >
          {current ? t("client.updateTime") : t("client.markScheduled")}
        </button>
        {current && (
          <button type="button" className={secondaryButtonClass} disabled={pending} onClick={() => save(null)}>
            {t("listings.clear")}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function ListingPicker({
  properties,
  selected,
  likedIds,
  dislikedIds,
  maybeIds,
  tourIds,
  tourSchedules,
  onToggle,
}: {
  properties: PropertyListItem[];
  selected: string[];
  likedIds: string[];
  dislikedIds: string[];
  maybeIds: string[];
  tourIds: string[];
  tourSchedules: Record<string, string>;
  onToggle: (id: string) => void;
}) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | ListingType>("all");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const likedSet = useMemo(() => new Set(likedIds), [likedIds]);
  const dislikedSet = useMemo(() => new Set(dislikedIds), [dislikedIds]);
  const maybeSet = useMemo(() => new Set(maybeIds), [maybeIds]);
  const tourSet = useMemo(() => new Set(tourIds), [tourIds]);
  const visible = properties.filter((property) => {
    if (kind !== "all" && property.listing_type !== kind) return false;
    const haystack = `${formatAddress(property.address, property.unit)} ${property.neighborhood}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  if (properties.length === 0) {
    return (
      <div>
        <span className={labelClass}>{t("client.listingsOnPage")}</span>
        <p className="text-sm text-neutral-500">{t("client.assignFirst")}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-neutral-50"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>
          <span className={labelClass}>{t("client.listingsOnPage")}</span>
          <span className="text-sm text-neutral-700">
            {t("client.selected", { selected: selected.length, total: properties.length })}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-neutral-500 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-neutral-200">
          <div className="border-b border-neutral-100 p-3">
            <input
              className={fieldClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("client.search")}
              aria-label={t("client.searchListings")}
            />
          </div>
          {visible.length === 0 ? (
            <p className="px-3 py-6 text-sm text-neutral-500">{t("client.noMatch")}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto overscroll-contain">
              {visible.map((property) => {
                const checked = selectedSet.has(property.id);
                return (
                  <li key={property.id} className="border-b border-neutral-100 last:border-b-0">
                    <label className={`flex min-w-0 flex-wrap items-center gap-2 px-3 py-2.5 sm:gap-3 ${checked ? "bg-neutral-50" : "hover:bg-neutral-50"}`}>
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-black"
                        checked={checked}
                        onChange={() => onToggle(property.id)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-black">
                          {formatAddress(property.address, property.unit)}
                        </span>
                        {property.neighborhood && (
                          <span className="block truncate text-xs text-neutral-500">{property.neighborhood}</span>
                        )}
                      </span>
                      {tourSchedules[property.id] ? (
                        <span className="shrink-0 text-right text-[11px] font-semibold uppercase tracking-wide text-green-700">
                          {t("client.scheduled")}
                          <span className="mt-0.5 block font-medium normal-case tracking-normal text-neutral-700">
                            {formatTourWhen(tourSchedules[property.id], locale)}
                          </span>
                        </span>
                      ) : tourSet.has(property.id) ? (
                        <span className="shrink-0 rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                          {t("listings.tourRequested")}
                        </span>
                      ) : likedSet.has(property.id) ? (
                        <span className="shrink-0 rounded-full border border-black px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-black">
                          {t("listings.liked")}
                        </span>
                      ) : dislikedSet.has(property.id) ? (
                        <span className="shrink-0 rounded-full border border-red-700 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-700">
                          {t("listings.dislike")}
                        </span>
                      ) : maybeSet.has(property.id) ? (
                        <span className="shrink-0 rounded-full border border-neutral-500 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-600">
                          {t("listings.maybe")}
                        </span>
                      ) : null}
                      <span className="shrink-0 rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-600">
                        {listingTypeLabel(property.listing_type, locale)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-100 px-3 py-2.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t("client.show")}</span>
            {(
              [
                ["all", t("listings.all")],
                ["rental", t("type.rentals")],
                ["sale", t("type.sales")],
                ["commercial", t("type.commercial")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={kind === id}
                onClick={() => setKind(id)}
                className={
                  kind === id
                    ? "rounded-full bg-black px-2.5 py-1 text-xs font-medium text-white"
                    : "rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-medium text-black hover:border-black"
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 max-w-full">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

function ClientLink({ token }: { token: string | null }) {
  const { t } = useI18n();
  const [href, setHref] = useState(token ? `/c/${token}` : "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!token) return;
    setHref(`${window.location.origin}/c/${token}`);
  }, [token]);

  async function copy() {
    if (!href) return;
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (!token) return null;

  return (
    <div className="flex min-w-0 flex-nowrap items-center gap-2">
      <a
        className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-black px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-800"
        href={`/c/${token}`}
        target="_blank"
        rel="noreferrer"
      >
        {t("client.openPage")}
      </a>
      <button
        className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-black px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-800"
        type="button"
        onClick={copy}
      >
        {copied ? t("listings.copied") : t("client.copyLink")}
      </button>
    </div>
  );
}

async function uploadLogoFile(clientId: string, file: File) {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(`/api/clients/${clientId}/logo`, { method: "POST", body });
  const data = (await response.json().catch(() => ({}))) as { error?: string; logoKey?: string };
  if (!response.ok || !data.logoKey) throw new Error(data.error || "Could not upload that logo.");
  return { logoKey: data.logoKey };
}
