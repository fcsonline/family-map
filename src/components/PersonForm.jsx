import { useEffect, useId, useMemo, useState } from "react";
import { LuArrowLeft, LuArrowLeftRight, LuArrowRight, LuTrash2, LuX } from "react-icons/lu";
import { joinIds, splitIds, withUnion } from "../../shared/people.js";
import { isBefore, isFullDate, isIsoDate } from "../dates";
import { DETAILS, freeId, knownPlaces, peopleToFill } from "../family";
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
  partners: "",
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

const PartnersField = ({ value, options, onChange }) => {
  const { t, family } = useApp();
  const ids = splitIds(value);
  return (
    <Field label={t("partners")}>
      {(id) => (
        <>
          {ids.map((partnerId) => {
            const partner = family.byId.get(partnerId) || { ...empty, id: partnerId, name: partnerId };
            const remove = () => onChange(joinIds(ids.filter((other) => other !== partnerId)));
            return (
              <div key={partnerId} className="picked">
                <PersonChip person={partner} onClick={remove} title={t("clear")} />
                <button
                  type="button"
                  className="icon-button"
                  onClick={remove}
                  aria-label={`${t("clear")}: ${partner.name}`}
                >
                  <LuX />
                </button>
              </div>
            );
          })}
          <PersonFinder
            inputId={id}
            label={t("partners")}
            people={options.filter((entry) => !ids.includes(entry.id))}
            placeholder={t("pickPerson")}
            onPick={(person) => onChange(joinIds([...ids, person.id]))}
          />
        </>
      )}
    </Field>
  );
};

// Browsers show date inputs empty for partial dates, so "1865" is edited as text.
const DateField = ({ label, initial, value, ...props }) => (
  <Field label={label}>
    {(id) => (
      <input
        id={id}
        type={!initial || isFullDate(initial) ? "date" : "text"}
        value={value}
        {...props}
      />
    )}
  </Field>
);

const QuickHeader = ({ quick }) => {
  const { t, family } = useApp();
  const id = useId();
  const count = (detail) => peopleToFill(family.people, detail).length;
  const options = [
    ["any", t("quickAny", { count: count("any") })],
    ...Object.keys(DETAILS).map((detail) => [
      detail,
      t("quickMissing", { detail: t(detail).toLowerCase(), count: count(detail) }),
    ]),
    ["all", t("quickAll", { count: count("all") })],
  ];
  return (
    <div className="field quick-header">
      <label htmlFor={id}>{t("quickWho")}</label>
      <select
        id={id}
        value={quick.detail}
        onChange={(event) => quick.onDetail(event.target.value)}
      >
        {options.map(([detail, text]) => (
          <option
            key={detail}
            value={detail}
            disabled={detail !== quick.detail && !count(detail)}
          >
            {text}
          </option>
        ))}
      </select>
      <progress
        max={quick.total}
        value={quick.position}
        aria-label={t("statsOf", { count: quick.position, total: quick.total })}
      />
    </div>
  );
};

// `person` edits someone; otherwise a new person is created from `preset`.
// `quick` walks through several people: { detail, position, total, onDetail }.
export const PersonForm = ({ person, preset, sibling, quick, onSaved, onCancel, onDelete }) => {
  const { t, family, savePerson, unlinkPartners, uploadPortrait, setDirty, notify } = useApp();
  // Fixed when the form opens. Partners may be written down on their own record.
  const [initial] = useState(() => ({
    ...empty,
    ...preset,
    ...person,
    ...(person && { partners: joinIds(family.declaredPartnersOf(person.id)) }),
  }));
  const [draft, setDraft] = useState(initial);
  const [customId, setCustomId] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const set = (field) => (value) => setDraft((prev) => ({ ...prev, [field]: value }));
  const onInput = (field) => (event) => set(field)(event.target.value);

  // While filling in details, start at the first one that is missing.
  const [focused] = useState(() => {
    if (!quick) return "name";
    if (DETAILS[quick.detail]) return DETAILS[quick.detail];
    return Object.values(DETAILS).find((field) => !initial[field]) || "name";
  });
  const placesId = useId();
  const places = useMemo(() => knownPlaces(family), [family]);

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

  const partnerIds = splitIds(draft.partners);
  const partnerOptions = useMemo(
    () => (person ? family.partnerOptionsOf(person.id) : family.people),
    [family, person],
  );

  // `step` is 1 for the next person and -1 for the previous one.
  const submit = async (event, step = 1) => {
    event.preventDefault();
    if (isBusy) return;
    if (quick && !isDirty) {
      onSaved(person, step);
      return;
    }
    if (!draft.name.trim()) {
      setError(t("nameRequired"));
      return;
    }
    const isBadDate = (field) =>
      draft[field] && draft[field] !== initial[field] && !isIsoDate(draft[field].trim());
    if (isBadDate("birth_day") || isBadDate("death_day")) {
      setError(t("dateInvalid"));
      return;
    }
    if (draft.birth_day && draft.death_day && isBefore(draft.death_day, draft.birth_day)) {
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
      let next = { ...draft, id };
      if (person) {
        const removed = splitIds(initial.partners).filter((other) => !partnerIds.includes(other));
        await unlinkPartners(id, removed);
        next = removed
          .filter((other) => !family.haveChildren(id, other))
          .reduce((record, other) => withUnion(record, other, null), next);
      }
      const saved = await savePerson(next);
      setDirty(false);
      await onSaved(saved, step);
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
      {quick && <QuickHeader quick={quick} />}

      <Field label={t("name")}>
        {(id) => (
          <input
            id={id}
            type="text"
            autoFocus={focused === "name"}
            value={draft.name}
            onChange={onInput("name")}
          />
        )}
      </Field>
      <div className="field-pair">
        <DateField
          label={t("birthDate")}
          initial={initial.birth_day}
          value={draft.birth_day}
          onChange={onInput("birth_day")}
          autoFocus={focused === "birth_day"}
        />
        <DateField
          label={t("deathDate")}
          initial={initial.death_day}
          value={draft.death_day}
          onChange={onInput("death_day")}
        />
      </div>
      <Field label={t("birthPlace")}>
        {(id) => (
          <input
            id={id}
            type="text"
            list={placesId}
            autoFocus={focused === "birth_place"}
            value={draft.birth_place}
            onChange={onInput("birth_place")}
          />
        )}
      </Field>
      <datalist id={placesId}>
        {places.map((place) => (
          <option key={place} value={place} />
        ))}
      </datalist>

      <ParentField
        label={t("father")}
        value={draft.father}
        options={parentOptions.filter(
          (entry) => entry.id !== draft.mother && !partnerIds.includes(entry.id),
        )}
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
        options={parentOptions.filter(
          (entry) => entry.id !== draft.father && !partnerIds.includes(entry.id),
        )}
        onChange={set("mother")}
      />

      {sibling && !preset.father && !preset.mother && !draft.father && !draft.mother && (
        <p className="quiet">{t("siblingHint")}</p>
      )}

      <PartnersField
        value={draft.partners}
        options={partnerOptions.filter(
          (entry) => entry.id !== draft.father && entry.id !== draft.mother,
        )}
        onChange={set("partners")}
      />

      <div className="field">
        <span className="field-label">{t("portrait")}</span>
        <div className="portrait-field">
          <Avatar person={{ ...draft, id: draft.id || "new", name: draft.name || "?" }} />
          <label className="button">
            {t("portraitChoose")}
            <input
              type="file"
              accept="image/*"
              autoFocus={focused === "avatar_url"}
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
            person={draft}
            autoFocus={focused === "info"}
            onChange={set("info")}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                event.currentTarget.closest("form").requestSubmit();
              }
            }}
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
        {quick ? (
          <div className="button-row quick-steps">
            <button
              type="button"
              className="button"
              onClick={(event) => submit(event, -1)}
              disabled={isBusy || quick.position === 1}
            >
              <LuArrowLeft />
              {t("previous")}
            </button>
            <span className="quiet" aria-hidden="true">
              {t("statsOf", { count: quick.position, total: quick.total })}
            </span>
            <button type="submit" className="button is-primary" disabled={isBusy}>
              {quick.position === quick.total
                ? t(isDirty ? "saveFinish" : "finish")
                : t(isDirty ? "saveNext" : "next")}
              {quick.position < quick.total && <LuArrowRight />}
            </button>
          </div>
        ) : (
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
        )}
      </footer>
    </form>
  );
};
