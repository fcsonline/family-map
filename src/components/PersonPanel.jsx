import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  LuCalendarHeart,
  LuHeart,
  LuImagePlus,
  LuMapPin,
  LuPencil,
  LuPlus,
  LuSearch,
  LuX,
} from "react-icons/lu";
import { joinIds, splitIds } from "../../shared/people.js";
import { mediaUrl } from "../config";
import { formatDate, getAgeYears, getLife, isIsoDate } from "../dates";
import { lifeEvents } from "../events";
import { knownPlaces } from "../family";
import { mapUrl, useApp } from "../ui";
import { Avatar, HistoryEvent, PersonChip, PersonFinder } from "./Common";
import { RichText, RichTextEditor } from "./RichText";

const Description = ({ person }) => {
  const { t, canEdit, savePerson, setDirty, notify } = useApp();
  const [draft, setDraft] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = draft !== null && draft.trim() !== person.info;
  useEffect(() => {
    setDirty(isDirty, "description");
    return () => setDirty(false, "description");
  }, [isDirty, setDirty]);

  const save = async () => {
    if (!isDirty) {
      setDraft(null);
      return;
    }
    setIsSaving(true);
    try {
      await savePerson({ ...person, info: draft });
      setDraft(null);
    } catch {
      notify(t("saveFailed"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Locking only happens once the text is saved or discarded.
  useEffect(() => {
    if (!canEdit) setDraft(null);
  }, [canEdit]);

  if (draft === null && !person.info) {
    if (!canEdit) return null;
    return (
      <button type="button" className="add-row" onClick={() => setDraft("")}>
        <LuPencil />
        {t("descriptionAdd")}
      </button>
    );
  }
  return (
    <section className="section">
      <div className="section-title">
        <h3>{t("description")}</h3>
        {canEdit && draft === null && (
          <button type="button" className="text-button" onClick={() => setDraft(person.info)}>
            {t("edit")}
          </button>
        )}
      </div>
      {draft === null ? (
        <RichText text={person.info} />
      ) : (
        <div className="description-editor">
          <RichTextEditor
            autoFocus
            label={t("description")}
            placeholder={t("descriptionPlaceholder")}
            value={draft}
            person={person}
            disabled={isSaving}
            onChange={setDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                save();
              }
              if (event.key === "Escape" && !isDirty) {
                event.stopPropagation();
                setDraft(null);
              }
            }}
          />
          <div className="button-row">
            <button type="button" className="button" onClick={() => setDraft(null)}>
              {t("cancel")}
            </button>
            <button
              type="button"
              className="button is-primary"
              disabled={isSaving}
              onClick={save}
            >
              {isSaving ? t("saving") : t("save")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

// When and where two partners joined, below the partner's name.
const Union = ({ person, partner }) => {
  const { t, canEdit, family, locale, saveUnion, setDirty } = useApp();
  const union = family.unionOf(person.id, partner.id);
  const stored = { date: union?.date || "", place: union?.place || "" };
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const id = useId();
  const isDirty =
    draft !== null &&
    (draft.date.trim() !== stored.date || draft.place.trim() !== stored.place);
  useEffect(() => {
    setDirty(isDirty, id);
    return () => setDirty(false, id);
  }, [isDirty, setDirty, id]);
  const close = () => {
    setDraft(null);
    setError("");
  };
  useEffect(() => {
    if (!canEdit) close();
  }, [canEdit]);

  const save = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    if (!isDirty) {
      close();
      return;
    }
    const date = draft.date.trim();
    if (date && date !== stored.date && !isIsoDate(date)) {
      setError(t("dateInvalid"));
      return;
    }
    setIsSaving(true);
    try {
      await saveUnion(person, partner, { date, place: draft.place.trim() });
      close();
    } catch {
      setError(t("saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  if (draft === null) {
    if (!union) {
      if (!canEdit) return null;
      return (
        <div className="union">
          <button
            type="button"
            className="text-button"
            aria-label={`${t("unionAdd")}: ${partner.name}`}
            onClick={() => setDraft(stored)}
          >
            <LuHeart />
            {t("unionAdd")}
          </button>
        </div>
      );
    }
    return (
      <div className="union">
        <LuHeart aria-hidden="true" />
        <span className="union-text">
          <span className="visually-hidden">{t("union", { name: partner.name })}: </span>
          {formatDate(union.date, locale)}
          {union.date && union.place && " · "}
          {union.place && (
            <a
              className="article"
              href={mapUrl(union.place)}
              target="_blank"
              rel="noreferrer"
              title={t("openMap")}
            >
              {union.place}
            </a>
          )}
        </span>
        {canEdit && (
          <button
            type="button"
            className="text-button"
            aria-label={t("unionEdit", { name: partner.name })}
            onClick={() => setDraft(stored)}
          >
            {t("edit")}
          </button>
        )}
      </div>
    );
  }
  const onInput = (field) => (event) => {
    const { value } = event.target;
    setError("");
    setDraft((prev) => ({ ...prev, [field]: value }));
  };
  return (
    <form
      className="union-editor"
      aria-label={t("unionEdit", { name: partner.name })}
      noValidate
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isDirty) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className="field-pair">
        <div className="field">
          <label htmlFor={`${id}-date`}>{t("unionDate")}</label>
          <input
            id={`${id}-date`}
            type="text"
            autoFocus
            autoComplete="off"
            placeholder={t("unionDateHint")}
            value={draft.date}
            onChange={onInput("date")}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-place`}>{t("unionPlace")}</label>
          <input
            id={`${id}-place`}
            type="text"
            list={`${id}-places`}
            value={draft.place}
            onChange={onInput("place")}
          />
          <datalist id={`${id}-places`}>
            {knownPlaces(family).map((place) => (
              <option key={place} value={place} />
            ))}
          </datalist>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="button" onClick={close}>
          {t("cancel")}
        </button>
        <button type="submit" className="button is-primary" disabled={isSaving}>
          {isSaving ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
};

const Relatives = ({ person }) => {
  const { t, canEdit, family, savePerson, notify, selectPerson, startAdding } = useApp();
  const [isPicking, setIsPicking] = useState(false);
  useEffect(() => {
    if (!canEdit) setIsPicking(false);
  }, [canEdit]);
  const { father, mother, partners, siblings, children } = family.relativesOf(person.id);
  const parents = [father, mother].filter(Boolean);
  const role = family.parentRoleOf(person.id);

  const addParent = (key, parentRole) => (
    <button
      type="button"
      className="add-row"
      onClick={() => startAdding({}, { childId: person.id, role: parentRole })}
    >
      <LuPlus />
      {t(key)}
    </button>
  );
  const addChild = () => {
    const other = partners.length === 1 ? partners[0].id : "";
    const mine = role || (family.parentRoleOf(other) === "father" ? "mother" : "father");
    startAdding({ [mine]: person.id, [mine === "father" ? "mother" : "father"]: other });
  };
  const linkPartner = async (partner) => {
    setIsPicking(false);
    try {
      await savePerson({
        ...person,
        partners: joinIds([...splitIds(person.partners), partner.id]),
      });
    } catch {
      notify(t("saveFailed"), "error");
    }
  };
  const group = (key, list, addButtons, details) => {
    const extra = canEdit && addButtons;
    if (!list.length && !extra) return null;
    return (
      <div className="relatives">
        <h4>{t(key)}</h4>
        <div className="relatives-list">
          {list.map((relative) => (
            <Fragment key={relative.id}>
              <PersonChip person={relative} onClick={() => selectPerson(relative.id)} />
              {details?.(relative)}
            </Fragment>
          ))}
          {extra}
        </div>
      </div>
    );
  };

  if (!canEdit && !parents.length && !partners.length && !siblings.length && !children.length) {
    return null;
  }

  return (
    <section className="section">
      <div className="section-title">
        <h3>{t("family")}</h3>
      </div>
      {group(
        "parents",
        parents,
        (!person.father || !person.mother) && (
          <div className="add-pair">
            {!person.father && addParent("addFather", "father")}
            {!person.mother && addParent("addMother", "mother")}
          </div>
        ),
      )}
      {group(
        "partners",
        partners,
        isPicking ? (
          <PersonFinder
            autoFocus
            label={t("pickPartner")}
            placeholder={t("pickPerson")}
            people={family
              .partnerOptionsOf(person.id)
              .filter((entry) => !partners.includes(entry))}
            onPick={linkPartner}
            onCancel={() => setIsPicking(false)}
          />
        ) : (
          <div className="add-pair">
            <button
              type="button"
              className="add-row"
              onClick={() => startAdding({ partners: person.id })}
            >
              <LuPlus />
              {t("addPartner")}
            </button>
            {family.people.length > 1 && (
              <button type="button" className="add-row" onClick={() => setIsPicking(true)}>
                <LuSearch />
                {t("pickPartner")}
              </button>
            )}
          </div>
        ),
        (partner) => <Union person={person} partner={partner} />,
      )}
      {group(
        "siblings",
        siblings,
        <button
          type="button"
          className="add-row"
          onClick={() =>
            startAdding(
              { father: father?.id || "", mother: mother?.id || "" },
              { siblingId: person.id },
            )
          }
        >
          <LuPlus />
          {t("addSibling")}
        </button>,
      )}
      {group(
        "children",
        children,
        <button type="button" className="add-row" onClick={addChild}>
          <LuPlus />
          {t("addChild")}
        </button>,
      )}
    </section>
  );
};

const Photos = ({ person, photos, upload, onAdd, onOpen }) => {
  const { t, canEdit, family } = useApp();
  if (!canEdit && !photos.length && !upload) return null;
  return (
    <section className="section">
      <div className="section-title">
        <h3>{t("photos")}</h3>
        {canEdit && photos.length > 0 && (
          <button type="button" className="text-button" onClick={onAdd}>
            {t("addPhotos")}
          </button>
        )}
      </div>
      {photos.length > 0 ? (
        <div className="photo-grid">
          {photos.map((photo) => {
            const box = photo.tags.find((tag) => tag.person_id === person.id)?.box;
            const names = photo.tags
              .map((tag) => family.byId.get(tag.person_id)?.name)
              .filter(Boolean)
              .join(", ");
            return (
              <button
                key={photo.id}
                type="button"
                className="photo-thumb"
                onClick={() => onOpen(photo.id)}
                aria-label={`${t("photoOpen")}: ${photo.caption || names}`}
              >
                <img
                  src={mediaUrl(photo.thumb_url)}
                  alt=""
                  loading="lazy"
                  style={
                    box && {
                      objectPosition: `${(box.x + box.w / 2) * 100}% ${(box.y + box.h / 2) * 100}%`,
                    }
                  }
                />
              </button>
            );
          })}
        </div>
      ) : (
        !upload && (
          <button type="button" className="drop-zone" onClick={onAdd}>
            <LuImagePlus />
            {t("photosEmpty")}
          </button>
        )
      )}
      {upload && (
        <p className="upload-status" role="status">
          {t("photosUploading", upload)}
        </p>
      )}
    </section>
  );
};

const Life = ({ person }) => {
  const { t, canEdit, family, locale, regions, selectPerson } = useApp();
  const [filter, setFilter] = useState("lifeAll");
  const events = useMemo(
    () => lifeEvents(person, family, regions, locale),
    [person, family, regions, locale],
  );
  if (!events.length && !canEdit) return null;
  const shown = events.filter(
    (event) =>
      filter === "lifeAll" || (event.kind === "history") === (filter === "lifeHistory"),
  );
  const describe = (event) => {
    if (event.kind === "history") return <HistoryEvent event={event} />;
    if (event.kind === "born") {
      return person.birth_place ? t("bornIn", { place: person.birth_place }) : t("born");
    }
    if (event.kind === "died") return t("died");
    return (
      <>
        <button type="button" className="link-button" onClick={() => selectPerson(event.person.id)}>
          {t(event.kind, { name: event.person.name })}
        </button>
        {event.place && ` · ${event.place}`}
      </>
    );
  };
  const ageOf = (event) => {
    if (event.kind === "born") return "";
    return event.endAge !== null && event.endAge > event.age
      ? t("ageRange", { from: event.age, to: event.endAge })
      : t("age", { age: event.age });
  };

  return (
    <section className="section">
      <div className="section-title">
        <h3>{t("life")}</h3>
      </div>
      {events.length === 0 ? (
        <p className="quiet">{t("lifeNeedsBirth")}</p>
      ) : (
        <>
          <div className="segments" role="group" aria-label={t("life")}>
            {["lifeAll", "lifeFamily", "lifeHistory"].map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {t(key)}
              </button>
            ))}
          </div>
          <ol className="life">
            {shown.map((event, index) => (
              <li key={index} className={event.kind === "history" ? "is-history" : "is-family"}>
                <span className="life-year">
                  {event.endYear ? `${event.year}–${String(event.endYear).slice(2)}` : event.year}
                </span>
                <span className="life-what">
                  {describe(event)}
                  {" "}
                  <span className="life-age">{ageOf(event)}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
};

export const PersonPanel = ({ person, photos, onClose, onEdit, onOpenPhoto }) => {
  const { t, locale, canEdit, addPhotos, uploads } = useApp();
  const fileRef = useRef(null);
  const headingRef = useRef(null);
  const [isDropping, setIsDropping] = useState(false);
  const life = getLife(person);
  const age =
    life.isDeceased || life.isAlive ? getAgeYears(person.birth_day, person.death_day) : null;
  const dates = [
    formatDate(person.birth_day, locale) || (person.death_day ? "?" : ""),
    formatDate(person.death_day, locale),
  ].filter(Boolean);
  const mine = photos.filter((photo) => photo.tags.some((tag) => tag.person_id === person.id));

  return (
    <div
      className={`panel-content ${isDropping ? "is-dropping" : ""}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        if (canEdit) setIsDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsDropping(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDropping(false);
        if (canEdit) addPhotos([...event.dataTransfer.files], person.id);
      }}
    >
      <header className="person-header">
        <button
          type="button"
          className="icon-button panel-close"
          onClick={onClose}
          aria-label={t("close")}
        >
          <LuX />
        </button>
        <Avatar person={person} className="is-large" />
        <h2 ref={headingRef}>{person.name}</h2>
        <ul className="facts">
          <li>
            <LuCalendarHeart />
            <span>
              {dates.length ? dates.join(" – ") : t("noDates")}
              {age !== null && <strong>{t("years", { count: age })}</strong>}
            </span>
          </li>
          {person.birth_place && (
            <li>
              <LuMapPin />
              <a
                className="article"
                href={mapUrl(person.birth_place)}
                target="_blank"
                rel="noreferrer"
                title={t("openMap")}
              >
                {person.birth_place}
              </a>
            </li>
          )}
        </ul>
        {canEdit && (
          <div className="button-row">
            <button type="button" className="button" onClick={onEdit}>
              <LuPencil />
              {t("edit")}
            </button>
            <button type="button" className="button" onClick={() => fileRef.current.click()}>
              <LuImagePlus />
              {t("addPhotos")}
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            const files = [...event.target.files];
            event.target.value = "";
            addPhotos(files, person.id);
          }}
        />
      </header>
      <Description key={person.id} person={person} />
      <Photos
        person={person}
        photos={mine}
        upload={uploads[person.id]}
        onAdd={() => fileRef.current.click()}
        onOpen={onOpenPhoto}
      />
      <Relatives key={`relatives-${person.id}`} person={person} />
      <Life person={person} />
    </div>
  );
};
