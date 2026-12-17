// Presentational shell for the sectioned Business Console Settings console.
//
// This module owns ONLY layout: the sticky left sub-nav, the anchored column of
// cards, the right rail of derived state, the single store-settings SaveBar and
// the one shared IntersectionObserver that drives the scroll-spy. It contains NO
// api() calls, NO window.confirm strings and NO Editor coercion — every form,
// write handler and validation attribute stays in main.tsx and is handed in as a
// per-section `content` React node plus callbacks. That keeps the store-settings
// write path (a single PUT /api/admin/settings via save()) at exactly one call
// site and makes zero-behaviour-change structural rather than a matter of care.

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  navGroups,
  pickActiveSection,
  saveBarState,
  type SettingsSection,
} from "./settings";
import { ChevronRight, Save, RotateCcw } from "./symbols";

export type SettingsPageProps = {
  // The sections to render, in reading order, already filtered for gating
  // (e.g. Customer access is dropped unless authMode === "invite-password").
  sections: SettingsSection[];
  // section id -> the fully-wired content node built in main.tsx.
  content: Record<string, React.ReactNode>;
  // Right rail of derived state (production readiness, counts) built in main.tsx.
  rail: React.ReactNode;
  // The pending store-settings edit object (null when clean).
  edit: unknown;
  busy: boolean;
  // The single store-settings save() invocation.
  onSave: () => void;
  // Resets edit to null (Discard).
  onDiscard: () => void;
  // change() — used by the Governance -> Activity log nav-action.
  onNavigate: (page: string) => void;
};

// The one store-settings SaveBar. There is exactly one Save control for the
// whole three-card store-settings form and one Discard; no per-card Save exists.
export function SaveBar({
  edit,
  busy,
  onSave,
  onDiscard,
}: {
  edit: unknown;
  busy: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const state = saveBarState(edit);
  return (
    <div
      className={"settings-savebar is-" + (state.dirty ? "dirty" : "clean")}
      role="region"
      aria-label="Store settings"
    >
      <span className="settings-savebar-status">
        <span className="status-dot" />
        {state.dirty
          ? "You have unsaved store settings"
          : "All store settings saved"}
      </span>
      <div className="settings-savebar-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy || !edit}
          onClick={onDiscard}
        >
          <RotateCcw size={15} /> Discard
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || !edit}
          onClick={onSave}
        >
          <Save size={15} /> {busy ? "Saving…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}

export function SettingsPage({
  sections,
  content,
  rail,
  edit,
  busy,
  onSave,
  onDiscard,
  onNavigate,
}: SettingsPageProps) {
  const cards = useMemo(
    () => sections.filter((s) => s.kind === "card"),
    [sections],
  );
  const orderedIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const [active, setActive] = useState<string | null>(orderedIds[0] ?? null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  // One shared IntersectionObserver for the whole page. The rootMargin pulls the
  // detection line below the fixed header + sticky save-bar so a card counts as
  // active only once its heading clears them. A separate scroll listener forces
  // the final card active at the bottom of the page (it can never reach the top
  // of the viewport). The nav-action section is never observed.
  useEffect(() => {
    if (orderedIds.length === 0) return;
    const visible = new Set<string>();
    const recompute = () => {
      const doc = document.documentElement;
      const atBottom =
        window.innerHeight + window.scrollY >= doc.scrollHeight - 4;
      const next = pickActiveSection(orderedIds, [...visible], atBottom);
      if (next) setActive(next);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute("data-section-id");
          if (!id) continue;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        recompute();
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 },
    );
    for (const id of orderedIds) {
      const el = cardRefs.current[id];
      if (el) observer.observe(el);
    }
    window.addEventListener("scroll", recompute, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", recompute);
    };
  }, [orderedIds.join("|")]);

  // Anchor navigation scrolls the card into view WITHOUT stealing focus, so a
  // keyboard user reading the nav is not yanked out of whatever they were typing.
  const jumpTo = (id: string) => {
    const el = cardRefs.current[id];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="settings-console">
      <nav className="settings-subnav" aria-label="Settings sections">
        {navGroups(sections).map(({ group, sections: groupSections }) => (
          <div className="settings-subnav-group" key={group}>
            <span className="eyebrow">{group}</span>
            {groupSections.map((section) =>
              section.kind === "nav-action" ? (
                <button
                  key={section.id}
                  type="button"
                  className="settings-subnav-link is-action"
                  onClick={() => onNavigate("audit")}
                >
                  {section.label}
                  <ChevronRight size={14} />
                </button>
              ) : (
                <a
                  key={section.id}
                  href={"#settings-" + section.id}
                  className="settings-subnav-link"
                  aria-current={active === section.id ? "true" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    setActive(section.id);
                    jumpTo(section.id);
                  }}
                >
                  {section.label}
                </a>
              ),
            )}
          </div>
        ))}
      </nav>

      <div className="settings-main">
        {cards.map((section) => (
          <section
            key={section.id}
            id={"settings-" + section.id}
            data-section-id={section.id}
            className="panel settings-card"
            aria-labelledby={"settings-" + section.id + "-title"}
            ref={(el) => {
              cardRefs.current[section.id] = el;
            }}
          >
            <div className="settings-card-head">
              <h3 id={"settings-" + section.id + "-title"}>{section.label}</h3>
              <p className="muted">{section.description}</p>
            </div>
            <div className="settings-card-body">{content[section.id]}</div>
          </section>
        ))}
        <SaveBar
          edit={edit}
          busy={busy}
          onSave={onSave}
          onDiscard={onDiscard}
        />
      </div>

      <aside className="settings-rail" aria-label="Store status">
        {rail}
      </aside>
    </div>
  );
}
