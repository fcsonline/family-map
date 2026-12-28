import { useEffect, useId, useMemo, useState } from "react";
import { LuArrowLeftRight, LuTrash2, LuX } from "react-icons/lu";
import { freeId } from "../family";
import { cropPortrait } from "../images";
import { useApp } from "../ui";
import { Avatar, PersonChip, PersonFinder } from "./Common";
import { RichTextEditor } from "./RichText";

const empty = {
  id: "",
  name: "",
  birth_day: "",
  death_day: "",
  birth_place: "",
  father: "",
  mother: "",
  avatar_url: "",
  info: "",
};

const Field = ({ label, children }) => {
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

const ParentField = ({ label, value, options, onChange }) => {
  const { t, family } = useApp();
  const parent = family.byId.get(value);
  return (
    <Field label={label}>
      {(id) =>
        value ? (
          <div className="picked">
            <PersonChip
              id={id}
              person={parent || { ...empty, id: value, name: value }}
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
            placeholder={t("pickPerson")}
            onPick={(person) => onChange(person.id)}
          />
        )
      }
    </Field>
  );
};

// `person` edits someone; otherwise a new person is created from `preset`.
export const PersonForm = ({ person, preset, sibling, onSaved, onCancel, onDelete }) => {
  const { t, family, savePerson, uploadPortrait, setDirty, notify } = useApp();
  const initial = useMemo(() => ({ ...empty, ...preset, ...person }), [preset, person]);
  const [draft, setDraft] = useState(initial);
  const [customId, setCustomId] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const set = (field) => (value) => setDraft((prev) => ({ ...prev, [field]: value }));
  const onInput = (field) => (event) => set(field)(event.target.value);

  const isDirty =
    Boolean(customId) || Object.keys(empty).some((field) => draft[field] !== initial[field]);
  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const parentOptions = useMemo(() => {
    const younger = person ? family.descendantsOf(person.id) : new Set();
    return family.people.filter((entry) => entry.id !== person?.id && !younger.has(entry.id));
  }, [family, person]);

  const submit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    if (!draft.name.trim()) {
      setError(t("nameRequired"));
      return;
    }
    if (draft.birth_day && draft.death_day && draft.death_day < draft.birth_day) {
      setError(t("datesReversed"));
      return;
    }
    const id = person?.id || customId.trim() || freeId(family.byId, draft.name);
    if (!person && family.byId.has(id)) {
      setError(t("idTaken"));
      return;
    }
    setError("");
    setIsBusy(true);
    try {
      const saved = await savePerson({ ...draft, id });
      setDirty(false);
      await onSaved(saved);
    } catch {
      setError(t("saveFailed"));
      setIsBusy(false);
    }
  };

  const choosePortrait = async (file) => {
    if (!file) return;
    setIsBusy(true);
    try {
      const portrait = await cropPortrait(file).catch(() => null);
      if (!portrait) {
        notify(t("imageUnreadable", { name: file.name }), "error");
        return;
      }
      set("avatar_url")(await uploadPortrait(portrait, draft.name));
    } catch {
      notify(t("saveFailed"), "error");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <form className="panel-content person-form" onSubmit={submit} noValidate>
      <header className="form-header">
        <h2>
          {person && t("formEdit", { name: person.name })}
          {!person && (sibling ? t("formSibling", { name: sibling.name }) : t("formAdd"))}
        </h2>
        <button type="button" className="icon-button" onClick={onCancel} aria-label={t("close")}>
          <LuX />
        </button>
      </header>

      <Field label={t("name")}>
        {(id) => (
          <input id={id} type="text" autoFocus value={draft.name} onChange={onInput("name")} />
        )}
      </Field>
      <div className="field-pair">
        <Field label={t("birthDate")}>
          {(id) => (
            <input id={id} type="date" value={draft.birth_day} onChange={onInput("birth_day")} />
          )}
        </Field>
        <Field label={t("deathDate")}>
          {(id) => (
            <input id={id} type="date" value={draft.death_day} onChange={onInput("death_day")} />
          )}
        </Field>
      </div>
      <Field label={t("birthPlace")}>
        {(id) => (
          <input id={id} type="text" value={draft.birth_place} onChange={onInput("birth_place")} />
        )}
      </Field>

      <ParentField
        label={t("father")}
        value={draft.father}
        options={parentOptions.filter((entry) => entry.id !== draft.mother)}
        onChange={set("father")}
      />
      {(draft.father || draft.mother) && (
        <button
          type="button"
          className="text-button swap"
          onClick={() =>
            setDraft((prev) => ({ ...prev, father: prev.mother, mother: prev.father }))
          }
        >
          <LuArrowLeftRight />
          {t("swapParents")}
        </button>
      )}
      <ParentField
        label={t("mother")}
        value={draft.mother}
        options={parentOptions.filter((entry) => entry.id !== draft.father)}
        onChange={set("mother")}
      />

      {sibling && !preset.father && !preset.mother && !draft.father && !draft.mother && (
        <p className="quiet">{t("siblingHint")}</p>
      )}

      <div className="field">
        <span className="field-label">{t("portrait")}</span>
        <div className="portrait-field">
          <Avatar person={{ ...draft, id: draft.id || "new", name: draft.name || "?" }} />
          <label className="button">
            {t("portraitChoose")}
            <input
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(event) => {
                choosePortrait(event.target.files[0]);
                event.target.value = "";
              }}
            />
          </label>
          {draft.avatar_url && (
            <button type="button" className="text-button" onClick={() => set("avatar_url")("")}>
              {t("portraitRemove")}
            </button>
          )}
        </div>
      </div>
      <Field label={t("description")}>
        {(id) => (
          <RichTextEditor
            labelledBy={`${id}-label`}
            placeholder={t("descriptionPlaceholder")}
            value={draft.info}
            onChange={set("info")}
          />
        )}
      </Field>

      <details className="advanced">
        <summary>{t("advanced")}</summary>
        <Field label={t("personId")}>
          {(id) => (
            <input
              id={id}
              type="text"
              disabled={Boolean(person)}
              value={person ? person.id : customId}
              placeholder={person ? "" : freeId(family.byId, draft.name)}
              onChange={(event) => setCustomId(event.target.value)}
            />
          )}
        </Field>
        <Field label={t("portraitUrl")}>
          {(id) => (
            <input
              id={id}
              type="text"
              value={draft.avatar_url.startsWith("data:") ? "" : draft.avatar_url}
              onChange={onInput("avatar_url")}
            />
          )}
        </Field>
      </details>

      <footer className="form-footer">
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          {person && (
            <button type="button" className="button is-danger" onClick={onDelete} disabled={isBusy}>
              <LuTrash2 />
              {t("deletePerson")}
            </button>
          )}
          <button type="button" className="button push" onClick={onCancel}>
            {t("cancel")}
          </button>
          <button type="submit" className="button is-primary" disabled={isBusy}>
            {person ? t("save") : t("create")}
          </button>
        </div>
      </footer>
    </form>
  );
};
