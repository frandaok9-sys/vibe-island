import { SettingsGroup } from "../../components/settings/SettingsGroup";
import { SettingsLinkButton } from "../../components/settings/SettingsLinkButton";
import { SettingsRow } from "../../components/settings/SettingsRow";
import { ProjectCreditSection, ProjectIdentitySection } from "../../features/updater/ProjectSettingsSection";
import { AppLogSettingsSection } from "../../features/diagnostics/AppLogSettingsSection";
import { useTranslation } from "../../i18n";
import { quitIsland } from "./api";

/**
 * About: the island, the credit to fly-island, the log, and quitting. Vibe Island is built from
 * its own repository, so there is no update check here: fly-island's releases would install
 * fly-island over it. This fork's notes are VIBE-ISLAND.md.
 */
export function AboutSettingsPage() {
  const text = useTranslation().settings.project;

  return (
    <>
      <ProjectIdentitySection />
      <ProjectCreditSection />
      <AppLogSettingsSection />
      <SettingsGroup>
        <SettingsRow
          title={text.quit}
          description={text.quitHint}
          control={
            <SettingsLinkButton tone="danger" onClick={() => void quitIsland().catch((error) => console.error("Failed to quit the island", error))}>
              {text.quitAction}
            </SettingsLinkButton>
          }
        />
      </SettingsGroup>
    </>
  );
}
