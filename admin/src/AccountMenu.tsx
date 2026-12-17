import React, { useEffect, useRef, useState } from "react";
import { Settings, LogOut } from "./symbols";
import {
  accountMenuItems,
  displayName,
  initials,
  roleLabel,
  type AccountUser,
} from "./account";

// Accessible account menu-button for the Business Console header. Self-contained:
// owns its open state, focus management and dismissal. All identity derivation
// comes from account.ts; the sign-out/navigation actions are passed in so this
// component knows nothing about the API or the router.
export default function AccountMenu({
  user,
  onSettings,
  onSignOut,
}: {
  user: AccountUser;
  onSettings: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // One ref per menu item, for roving focus and the focus trap.
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const items = accountMenuItems(user);

  // On open, move focus into the menu (first item). Runs after render so the
  // items exist.
  useEffect(() => {
    if (open) itemRefs.current[0]?.focus();
  }, [open]);

  const close = (returnFocus = false) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  // Wrap-around focus between the menu items (roving tabindex / focus trap).
  const focusItem = (index: number) => {
    const buttons = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    if (buttons.length === 0) return;
    const wrapped = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons[wrapped].focus();
  };

  const currentIndex = () => {
    const buttons = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    return buttons.indexOf(document.activeElement as HTMLButtonElement);
  };

  // Keyboard handling while the menu is open: arrows/Home/End move focus,
  // Escape closes and returns focus to the trigger, Tab is trapped inside the
  // menu. Enter/Space activate items via the native button click.
  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "ArrowDown":
        e.preventDefault();
        focusItem(currentIndex() + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusItem(currentIndex() - 1);
        break;
      case "Home":
        e.preventDefault();
        focusItem(0);
        break;
      case "End":
        e.preventDefault();
        focusItem(items.length - 1);
        break;
      case "Tab":
        // Trap focus: keep Tab / Shift+Tab cycling within the menu items.
        e.preventDefault();
        focusItem(currentIndex() + (e.shiftKey ? -1 : 1));
        break;
      default:
        break;
    }
  };

  // ArrowUp/ArrowDown on the closed trigger opens the menu (focus lands on the
  // first item via the open effect).
  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
      e.preventDefault();
      setOpen(true);
    }
  };

  const activate = (id: string) => {
    if (id === "settings") onSettings();
    else if (id === "logout") onSignOut();
    close();
  };

  return (
    <div className="account-menu">
      <button
        ref={triggerRef}
        type="button"
        className="avatar account-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${displayName(user)}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
      >
        {initials(user?.name)}
      </button>
      {open && (
        <>
          {/* Transparent full-viewport catcher: dismisses on any outside click
              (and on a second trigger click). NOT the screen-dimming .overlay
              modal background. */}
          <button
            type="button"
            className="account-menu__catcher"
            onClick={() => close()}
            aria-label="Close menu"
            tabIndex={-1}
          />
          <div
            className="panel account-menu__panel"
            role="menu"
            aria-label="Account"
            onKeyDown={onMenuKeyDown}
          >
            <div className="account-menu__head" role="presentation">
              <span className="avatar">{initials(user?.name)}</span>
              <div>
                <strong>{displayName(user)}</strong>
                <small>{roleLabel(user)}</small>
              </div>
            </div>
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="account-menu__item"
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                onClick={() => activate(item.id)}
              >
                {item.id === "settings" ? (
                  <Settings size={16} />
                ) : (
                  <LogOut size={16} />
                )}
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
