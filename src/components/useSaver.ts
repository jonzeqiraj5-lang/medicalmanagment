"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/client";
import { useT, useToast } from "@/components/providers";

/** Runs a mutation with busy state, field errors, a success toast and a server refresh. */
export function useSaver() {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  async function run(fn: () => Promise<unknown>, after?: () => void, okMsg?: string) {
    setBusy(true); setErrors({});
    try { await fn(); notify("success", okMsg ?? t("common.saved")); after?.(); router.refresh(); return true; }
    catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); return false; }
    finally { setBusy(false); }
  }
  return { busy, errors, run, setErrors };
}
