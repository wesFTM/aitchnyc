"use client";

import { useEffect } from "react";
import { useI18n } from "@/components/LanguageProvider";

export function SectionLoading() {
  const { t } = useI18n();
  useEffect(() => {
    document.documentElement.dataset.sectionLoading = "1";
    window.dispatchEvent(new Event("aitch-section-loading"));
    return () => {
      delete document.documentElement.dataset.sectionLoading;
      window.dispatchEvent(new Event("aitch-section-loading"));
    };
  }, []);
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-black" aria-hidden />
      <p className="text-sm text-neutral-500">{t("nav.loading")}</p>
    </div>
  );
}
