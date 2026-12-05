import { useEffect, useRef, type ReactNode } from "react";
import { useCommunityInvite } from "../../features/updater/useCommunityInvite";
import { standalonePages } from "../../features/plugins/placement.ts";
import { usePlacedPlugins } from "../../features/plugins/usePlacedPlugins";
import { useTranslation } from "../../i18n";
import { settingsGroups, type SettingsCategory } from "./categories";
import { hasSettingsIcon, SettingsCategoryIcon } from "./SettingsCategoryIcon";
import { useCategoryTitle } from "./useCategoryTitle";
import "./SettingsSidebar.css";

/**
 * The settings page list: icon and name per page, the groups set apart by a gap rather than
 * headings. Plugins and About follow the AI Agent pages, and under About is a link to the
 * author's site rather than a page.
 */
export function SettingsSidebar({
  category,
  onCategoryChange,
  searchField,
}: {
  category: SettingsCategory;
  onCategoryChange: (category: SettingsCategory) => void;
  /** The search field above the page list, when the host offers settings search. */
  searchField?: ReactNode;
}) {
  const t = useTranslation();
  const text = t.settings.categories;
  const categoryTitle = useCategoryTitle();
  // Plugins with a page of their own follow at the end of Features, as their catalog entry declares.
  const pluginPages = standalonePages(usePlacedPlugins());
  const groups = settingsGroups(pluginPages.map((plugin) => plugin.category as SettingsCategory));
  const listRef = useRef<HTMLDivElement>(null);
  // About keeps a red dot until the community group on it has been opened.
  const community = useCommunityInvite();
  // The list can outgrow a short window or the island; keep the open page in sight.
  useEffect(() => {
    listRef.current?.querySelector(".settings-sidebar__item--active")?.scrollIntoView({ block: "nearest" });
  }, [category]);

  const item = (entry: SettingsCategory) => {
    const plugin = pluginPages.find((item) => item.category === entry);
    const label = categoryTitle(entry);
    const isActive = entry === category;
    return (
      <li key={entry}>
        <button
          className={`settings-sidebar__item${isActive ? " settings-sidebar__item--active" : ""}`}
          type="button"
          aria-current={isActive ? "page" : undefined}
          data-category={entry}
          onClick={() => {
            // One click on the dot clears it for good (用户要求 2026-11-18).
            if (entry === "about" && community.pending) community.markSeen();
            onCategoryChange(entry);
          }}
        >
          {plugin || !hasSettingsIcon(entry)
            ? <SettingsCategoryIcon plugin={{ id: plugin?.id ?? entry, panelIcon: plugin?.external?.manifest.panel?.icon }} />
            : <SettingsCategoryIcon name={entry} />}
          <span>{label}</span>
          {entry === "about" && community.pending && <span className="settings-sidebar__dot" role="img" aria-label={t.settings.project.communityNew} />}
        </button>
      </li>
    );
  };

  return (
    <nav className="settings-sidebar" aria-label={text.label}>
      {searchField}
      <div className="settings-sidebar__list" ref={listRef}>
        {groups.map((group) => (
          <section
            className="settings-sidebar__group"
            key={group.label ?? group.categories.join()}
            aria-label={group.label ? text.groups[group.label] : undefined}
          >
            <ul>
              {/* Vibe Island fork: no link to fly-island's author's site under About; the credit is on About. */}
              {group.categories.map(item)}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
