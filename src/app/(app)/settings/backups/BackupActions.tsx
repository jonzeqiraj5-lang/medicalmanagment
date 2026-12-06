"use client";

import { DatabaseBackup, Eraser } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useConfirm, useToast } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { SubmitButton } from "@/components/ui";

export function BackupActions() {
  const { t } = useT();
  const { busy, run } = useSaver();
  return <SubmitButton busy={busy} onClick={() => run(() => api("/api/backups", { body: {} }))}><DatabaseBackup size={16} />{t("settings.createBackup")}</SubmitButton>;
}

export function RetentionAction() {
  const { t } = useT();
  const confirm = useConfirm();
  const { notify } = useToast();
  const { busy, run } = useSaver();
  return (
    <SubmitButton busy={busy} className="btn-orange" onClick={async () => {
      if (!(await confirm(t("settings.purgeConfirm"), { danger: true }))) return;
      let n = 0;
      await run(async () => { n = (await api<{ anonymized: number }>("/api/privacy/retention", { body: {} })).anonymized; }, () => notify("success", t("settings.anonymizedCount", { n })));
    }}><Eraser size={16} />{t("settings.purgeNow")}</SubmitButton>
  );
}
