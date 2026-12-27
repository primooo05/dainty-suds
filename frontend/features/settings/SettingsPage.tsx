import { useState } from "react";
import type { Session } from "@/bindings";
import { SegmentedToggle } from "@/components/ui";
import { AccountsTab } from "./AccountsTab";
import { BackupAndSmsTab } from "./BackupAndSmsTab";

type SettingsSection = "ACCOUNTS" | "INTEGRATIONS";

interface SettingsPageProps {
  session: Session;
}

export function SettingsPage({ session }: SettingsPageProps) {
  const [section, setSection] = useState<SettingsSection>("ACCOUNTS");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <SegmentedToggle<SettingsSection>
          value={section}
          onChange={setSection}
          options={[
            { value: "ACCOUNTS", label: "Accounts" },
            { value: "INTEGRATIONS", label: "Backup & SMS" },
          ]}
        />
      </div>

      {section === "ACCOUNTS" ? (
        <AccountsTab session={session} />
      ) : (
        <BackupAndSmsTab />
      )}
    </div>
  );
}
