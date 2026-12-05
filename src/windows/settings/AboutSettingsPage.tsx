import { SettingsGroup } from "../../components/settings/SettingsGroup";
import { SettingsLinkButton } from "../../components/settings/SettingsLinkButton";
import { SettingsRow } from "../../components/settings/SettingsRow";
import { ProjectCreditSection, ProjectIdentitySection } from "../../features/updater/ProjectSettingsSection";
import { UpdateSettingsSection } from "../../features/updater/UpdateSettingsSection";
import { GithubMirrorSettingsSection } from "../../features/updater/GithubMirrorSettingsSection";
import { AppLogSettingsSection } from "../../features/diagnostics/AppLogSettingsSection";
import { useTranslation } from "../../i18n";
import { quitIsland } from "./api";

/**
 * About: the island, updates, the credit to fly-island, and quitting. Vibe Island fork: the
 * changelog is fly-island's release notes, so it is not shown; this fork's notes are VIBE-ISLAND.md.
 */
export function AboutSettingsPage() {
  const text = useTranslation().settings.project;

  return (
    <>
      <ProjectIdentitySection />
      <UpdateSettingsSection />
      <GithubMirrorSettingsSection />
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
