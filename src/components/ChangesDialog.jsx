import { useEffect, useState } from "react";
import { LuImage, LuUpload, LuUserRound } from "react-icons/lu";
import { useApp } from "../ui";
import { Avatar, Dialog } from "./Common";

const FIELD_NAMES = {
  name: "name",
  birth_day: "birthDate",
  death_day: "deathDate",
  birth_place: "birthPlace",
  father: "father",
  mother: "mother",
  partners: "partners",
  unions: "changeUnion",
  avatar_url: "portrait",
  info: "description",
  caption: "photoCaption",
  taken_on: "photoDate",
  place: "photoPlace",
  tags: "changeTags",
};

const Change = ({ change, onSelect }) => {
  const { t, locale, family } = useApp();
  const { kind, at, person_id: id, count } = change;
  const person = family.byId.get(id);
  // People who are no longer in the tree keep the name they had.
  const name = person?.name || change.name;
  const fields = (change.fields || []).map((field) => t(FIELD_NAMES[field]).toLowerCase());
  const Icon = { person: LuUserRound, photo: LuImage, people: LuUpload }[kind.split("-")[0]];
  const content = (
    <>
      {person ? (
        <Avatar person={person} />
      ) : (
        <span className="avatar change-icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className="change-text">
        {name && <span className="person-chip-name">{name}</span>}
        <span>{t(`change_${kind}`, { count, fields: fields.join(", ") })}</span>
        <time className="quiet" dateTime={at}>
          {new Date(at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
        </time>
      </span>
    </>
  );
  return person ? (
    <button type="button" className="person-chip" onClick={() => onSelect(id)}>
      {content}
    </button>
  ) : (
    <div className="change">{content}</div>
  );
};

export const ChangesDialog = ({ loadChanges, onSelect, onClose }) => {
  const { t } = useApp();
  const [changes, setChanges] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    loadChanges().then(
      (list) => isCurrent && setChanges(list),
      () => isCurrent && setHasFailed(true),
    );
    return () => {
      isCurrent = false;
    };
  }, [loadChanges]);
  return (
    <Dialog title={t("changes")} onClose={onClose}>
      {hasFailed && (
        <p className="form-error" role="alert">
          {t("changesFailed")}
        </p>
      )}
      {changes?.length === 0 && <p>{t("changesEmpty")}</p>}
      {changes?.length > 0 && (
        <ol className="changes">
          {changes.map((change) => (
            <li key={change.id}>
              <Change change={change} onSelect={onSelect} />
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
};
