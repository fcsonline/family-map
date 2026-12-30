import { useEffect, useLayoutEffect, useRef } from "react";
import { LuHistory, LuLocateFixed, LuLockOpen, LuPencil } from "react-icons/lu";
import { getLifeRange } from "../dates";
import { useApp } from "../ui";

// Focus, arrow keys and ways to close a menu. `close` gets true when the menu
// was dismissed with Escape, to give the focus back.
export const useMenu = (rootRef, isOpen, close) => {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!isOpen) return undefined;
    rootRef.current.querySelector("[role^=menuitem]")?.focus();
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) closeRef.current(false);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [rootRef, isOpen]);

  return (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close(true);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !isOpen) return;
    event.preventDefault();
    const entries = [...rootRef.current.querySelectorAll("[role^=menuitem]")];
    const index = entries.indexOf(document.activeElement);
    entries[(index + step + entries.length) % entries.length].focus();
  };
};

export const MenuItems = ({ items, onClose }) => {
  const { t } = useApp();
  return items.map(({ key, icon: Icon, isOn, onClick }) => (
    <button
      key={key}
      type="button"
      role={isOn === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={isOn}
      onClick={() => {
        onClose(false);
        onClick();
      }}
    >
      <Icon />
      {t(key)}
    </button>
  ));
};

// Opens where a card was right-clicked.
export const PersonMenu = ({ person, x, y, onCenter, onTravel, onEdit, onClose }) => {
  const { canEdit } = useApp();
  const rootRef = useRef(null);
  const close = (isDismissed) => {
    onClose();
    if (isDismissed) {
      document.querySelector(`[data-person-id="${CSS.escape(person.id)}"]`)?.focus();
    }
  };
  const onKeyDown = useMenu(rootRef, true, close);

  // Keep it inside the window.
  useLayoutEffect(() => {
    const { style, offsetWidth, offsetHeight } = rootRef.current;
    style.left = `${Math.max(8, Math.min(x, window.innerWidth - offsetWidth - 8))}px`;
    style.top = `${Math.max(8, Math.min(y, window.innerHeight - offsetHeight - 8))}px`;
  }, [x, y]);

  // The card moves away from the menu when the tree is zoomed or resized.
  useEffect(() => {
    window.addEventListener("wheel", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("wheel", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  });

  return (
    <div
      ref={rootRef}
      className="menu-list is-context"
      role="menu"
      aria-label={person.name}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) onClose();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuItems
        onClose={close}
        items={[
          { key: "center", icon: LuLocateFixed, onClick: () => onCenter(person.id) },
          // Nobody can be followed without a birth date.
          ...(getLifeRange(person)
            ? [{ key: "timeTravel", icon: LuHistory, onClick: () => onTravel(person.id) }]
            : []),
          {
            key: canEdit ? "edit" : "unlock",
            icon: canEdit ? LuPencil : LuLockOpen,
            onClick: () => onEdit(person.id),
          },
        ]}
      />
    </div>
  );
};
