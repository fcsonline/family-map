import { useEffect, useId, useRef, useState } from "react";
import { LuX } from "react-icons/lu";
import { mediaUrl } from "../config";
import { searchPeople } from "../family";
import { formatLifespan, getLife } from "../dates";
import { useApp } from "../ui";

const initialsOf = (name) => {
  const words = name.split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words[1] : ""]
    .map((word) => [...(word || "")][0] || "")
    .join("")
    .toUpperCase();
};
const toneOf = (id) => [...id].reduce((sum, char) => sum + char.codePointAt(0), 0) % 6;

export const Avatar = ({ person, className = "" }) => {
  const [failedUrl, setFailedUrl] = useState("");
  const showImage = person.avatar_url && failedUrl !== person.avatar_url;
  return (
    <span
      className={`avatar tone-${toneOf(person.id)} ${
        getLife(person).isDeceased ? "is-deceased" : ""
      } ${className}`}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={mediaUrl(person.avatar_url)}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(person.avatar_url)}
        />
      ) : (
        initialsOf(person.name)
      )}
    </span>
  );
};

export const PersonChip = ({ person, note, onClick, ...props }) => (
  <button type="button" className="person-chip" onClick={onClick} {...props}>
    <Avatar person={person} />
    <span className="person-chip-text">
      <span className="person-chip-name">{person.name}</span>
      <span className="person-chip-note">{note ?? formatLifespan(person)}</span>
    </span>
  </button>
);

// A historical event, linked to its Wikipedia article.
export const HistoryEvent = ({ event }) => {
  if (!event.article) return event.title;
  return (
    <a
      className="article"
      href={event.article.url}
      hrefLang={event.article.lang}
      target="_blank"
      rel="noreferrer"
      title={`Wikipedia (${event.article.lang})`}
    >
      {event.title}
    </a>
  );
};

export const Dialog = ({ title, onClose, children, footer, className = "" }) => {
  const { t } = useApp();
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t("close")}>
            <LuX />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-footer">{footer}</footer>}
      </div>
    </dialog>
  );
};

// Text box that finds a person. Used for search, parents and photo tags.
export const PersonFinder = ({
  people,
  onPick,
  onTermChange,
  onCancel,
  label,
  placeholder,
  suggestions = [],
  autoFocus = false,
  clearOnPick = true,
  inputRef,
  inputId,
  icon,
  hint,
}) => {
  const { t } = useApp();
  const [term, setTerm] = useState("");
  const [isOpen, setIsOpen] = useState(autoFocus);
  const [active, setActive] = useState(0);
  const listId = useId();
  const trimmed = term.trim();
  const results = (trimmed ? searchPeople(people, trimmed) : suggestions).slice(0, 8);
  const showList = isOpen && (results.length > 0 || trimmed);

  // The list is shorter than its results: keep the active one in sight. Not when the
  // mouse chose it, or the list would move under the pointer.
  const activeRef = useRef(null);
  const isPointing = useRef(false);
  useEffect(() => {
    if (!isPointing.current) activeRef.current?.scrollIntoView({ block: "nearest" });
    isPointing.current = false;
  }, [active, showList, term]);

  const change = (value) => {
    setTerm(value);
    setActive(0);
    onTermChange?.(value);
  };
  const pick = (person) => {
    if (clearOnPick) change("");
    setIsOpen(false);
    onPick(person);
  };

  return (
    <div
      className="finder"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      {icon}
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={inputId ? undefined : label}
        aria-expanded={Boolean(showList)}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && results[active] ? `${listId}-${active}` : undefined
        }
        placeholder={placeholder}
        value={term}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(event) => {
          change(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setIsOpen(true);
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((index) => Math.min(Math.max(index + step, 0), results.length - 1));
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (showList && results[active]) pick(results[active]);
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            change("");
            setIsOpen(false);
            if (onCancel) onCancel();
            else event.target.blur();
          }
        }}
      />
      {hint && !term && <kbd className="finder-hint">{hint}</kbd>}
      {showList && (
        <div className="finder-list" id={listId} role="listbox" aria-label={label}>
          {results.map((person, index) => (
            <div
              key={person.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className="finder-option"
              ref={index === active ? activeRef : undefined}
              onMouseMove={(event) => {
                // Scrolling under a still mouse also fires this event.
                if (index === active || (!event.movementX && !event.movementY)) return;
                isPointing.current = true;
                setActive(index);
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(person)}
            >
              <Avatar person={person} />
              <span className="person-chip-text">
                <span className="person-chip-name">{person.name}</span>
                <span className="person-chip-note">
                  {[formatLifespan(person), person.birth_place].filter(Boolean).join(" · ")}
                </span>
              </span>
            </div>
          ))}
          {!results.length && (
            <div className="finder-empty">{t("searchEmpty", { term: trimmed })}</div>
          )}
        </div>
      )}
    </div>
  );
};

export const Field = ({ label, children }) => {
  const id = useId();
  return (
    <div className="field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      {children(id)}
    </div>
  );
};

// Holds the ID of one person, or "" for nobody.
export const PersonField = ({ label, value, options, onChange, placeholder }) => {
  const { t, family } = useApp();
  const person = family.byId.get(value);
  return (
    <Field label={label}>
      {(id) =>
        value ? (
          <div className="picked">
            <PersonChip
              id={id}
              person={person || { id: value, name: value }}
              onClick={() => onChange("")}
              title={t("clear")}
            />
            <button
              type="button"
              className="icon-button"
              onClick={() => onChange("")}
              aria-label={`${t("clear")}: ${label}`}
            >
              <LuX />
            </button>
          </div>
        ) : (
          <PersonFinder
            inputId={id}
            label={label}
            people={options}
            placeholder={placeholder || t("pickPerson")}
            onPick={(picked) => onChange(picked.id)}
          />
        )
      }
    </Field>
  );
};
