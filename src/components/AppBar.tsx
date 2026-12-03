"use client";

import { createContext, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useI18n } from "@/components/LanguageProvider";
import type { User } from "@/lib/types";

const NavPendingContext = createContext<{
  href: string | null;
  setHref: Dispatch<SetStateAction<string | null>>;
}>({ href: null, setHref: () => {} });

function NavPendingProvider({ children }: { children: ReactNode }) {
  const [href, setHref] = useState<string | null>(null);
  const value = useMemo(() => ({ href, setHref }), [href]);
  return <NavPendingContext.Provider value={value}>{children}</NavPendingContext.Provider>;
}

function pathMatches(href: string, pathname: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AdminNavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  const { href: pendingHref, setHref } = useContext(NavPendingContext);
  const selected = pendingHref ? pendingHref === href : active;
  return (
    <Link
      href={href}
      prefetch
      className="inline-flex"
      aria-current={active ? "page" : undefined}
      onClick={() => {
        if (!pathMatches(href, window.location.pathname)) setHref(href);
      }}
    >
      <span className={pillClass(selected)}>{label}</span>
    </Link>
  );
}

function pillClass(selected: boolean) {
  const shared =
    "mt-[2.6px] mr-1.5 inline-flex shrink-0 items-center justify-center rounded-full border border-black px-[13.8px] pt-[5.06px] pb-[4.6px] text-[13.8px] leading-[18.4px] font-semibold";
  return selected ? `${shared} bg-black text-white` : `${shared} bg-white text-black`;
}

function AppBarView({ user }: { user: User }) {
  const dashboard = user.role === "super_admin" || user.role === "admin";
  const superAdmin = user.role === "super_admin";
  const pathname = usePathname();
  const { t } = useI18n();
  const adminsSelected = pathname === "/admin/admins" || pathname.startsWith("/admin/admins/");
  const clientsSelected = pathname === "/admin/clients" || pathname.startsWith("/admin/clients/");
  const dealsSelected = pathname === "/admin/deals" || pathname.startsWith("/admin/deals/");
  const dashboardSelected =
    !adminsSelected && !clientsSelected && !dealsSelected && (pathname === "/admin" || pathname.startsWith("/admin/"));

  const { href: pendingHref, setHref } = useContext(NavPendingContext);
  const [sectionLoading, setSectionLoading] = useState(false);

  useEffect(() => {
    const sync = () => {
      const loading = document.documentElement.dataset.sectionLoading === "1";
      setSectionLoading(loading);
      if (!loading) setHref(null);
    };
    window.addEventListener("aitch-section-loading", sync);
    return () => window.removeEventListener("aitch-section-loading", sync);
  }, [setHref]);

  useEffect(() => {
    if (!pendingHref || !pathMatches(pendingHref, pathname)) return;
    const id = window.setTimeout(() => {
      if (document.documentElement.dataset.sectionLoading !== "1") setHref(null);
    }, 300);
    return () => window.clearTimeout(id);
  }, [pendingHref, pathname, setHref]);

  const showProgress = Boolean(pendingHref) || sectionLoading;

  return (
    <header className="relative border-b border-neutral-200 bg-white text-black">
      {showProgress && (
        <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-neutral-200" role="progressbar" aria-label={t("nav.loading")}>
          <div className="nav-progress h-full bg-black" />
        </div>
      )}
      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:h-16 md:flex-nowrap md:py-0">
        <Link href={dashboard ? "/admin" : "/account"} className="shrink-0">
          <Image src="/aitchLogo.svg" alt="Aitch NYC" width={132} height={48} className="h-8 w-auto sm:h-12" unoptimized />
        </Link>
        <nav className="order-3 flex w-full min-w-0 flex-wrap items-center gap-2 md:order-none md:w-auto md:flex-1">
          {dashboard ? (
            <>
              <AdminNavLink href="/admin" label={t("nav.dashboard")} active={dashboardSelected} />
              <AdminNavLink href="/admin/clients" label={t("nav.clients")} active={clientsSelected} />
              <AdminNavLink href="/admin/deals" label={t("nav.deals")} active={dealsSelected} />
              {superAdmin && <AdminNavLink href="/admin/admins" label={t("nav.admins")} active={adminsSelected} />}
            </>
          ) : (
            <Link href="/account" className="hover:underline">
              {t("nav.yourListings")}
            </Link>
          )}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-3 text-sm sm:ml-0">
          <LanguageToggle />
          <span className="hidden max-w-40 truncate text-neutral-500 md:inline">{user.name}</span>
          <form action="/api/auth/logout" method="post">
            <button className="font-semibold hover:underline" type="submit">
              {t("nav.signOut")}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

export function AppBar({ user }: { user: User }) {
  return (
    <NavPendingProvider>
      <AppBarView user={user} />
    </NavPendingProvider>
  );
}
