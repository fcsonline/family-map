import { useEffect, useMemo, useRef, useState } from "react";
import {
  LuChevronLeft,
  LuChevronRight,
  LuCircleUserRound,
  LuScanFace,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import { mediaUrl } from "../config";
import { cropPortrait } from "../images";
import { useApp } from "../ui";
import { PersonChip, PersonFinder } from "./Common";

const clamp = (value, max = 1) => Math.min(Math.max(value, 0), max);

// Saves when leaving the field, so there is no extra button to press.
const DetailField = ({ id, label, value, placeholder, onSave }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft.trim() !== value) onSave(draft.trim());
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.target.blur();
        }}
      />
    </div>
  );
};

export const PhotoViewer = ({ photos, photoId, person, startTagging, onShow, onClose }) => {
  const { t, canEdit, family, updatePhoto, deletePhoto, savePerson, uploadPortrait, selectPerson, ask, notify } =
    useApp();
  const dialogRef = useRef(null);
  const frameRef = useRef(null);
  const dragRef = useRef(null);
  const [isTagging, setIsTagging] = useState(startTagging && canEdit);
  const [box, setBox] = useState(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  // Tags stay hidden until the picture, or a person in the sidebar, is pointed at.
  const [showTags, setShowTags] = useState(false);
  const [pointedId, setPointedId] = useState(null);
  const pointerTypeRef = useRef("mouse");

  const index = photos.findIndex((photo) => photo.id === photoId);
  const photo = photos[index];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    // Otherwise the first tag gets the focus, and a focused tag is visible.
    dialog.focus();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    setBox(null);
    setShowTags(false);
    setPointedId(null);
  }, [photoId]);

  const tags = useMemo(
    () =>
      photo.tags
        .map((tag) => ({ ...tag, person: family.byId.get(tag.person_id) }))
        .filter((tag) => tag.person),
    [photo, family],
  );
  const placed = tags
    .filter((tag) => tag.box)
    .sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);
  const personTag = tags.find((tag) => tag.person_id === person.id);

  // Likely faces first: people known to be here but not marked, then family.
  const suggestions = useMemo(() => {
    const done = new Set(placed.map((tag) => tag.person_id));
    const { father, mother, partners, siblings, children } = family.relativesOf(person.id);
    const likely = [
      ...tags.filter((tag) => !tag.box).map((tag) => tag.person),
      person,
      ...partners,
      ...children,
      father,
      mother,
      ...siblings,
    ].filter((entry) => entry && !done.has(entry.id));
    return [...new Map(likely.map((entry) => [entry.id, entry])).values()];
  }, [tags, placed, family, person]);

  const save = async (changes) => {
    setIsBusy(true);
    try {
      await updatePhoto({ ...photo, ...changes });
    } catch {
      notify(t("saveFailed"), "error");
    } finally {
      setIsBusy(false);
    }
  };
  const tagPerson = (chosen) => {
    const others = photo.tags.filter((tag) => tag.person_id !== chosen.id);
    setBox(null);
    save({ tags: [...others, { person_id: chosen.id, box }] });
  };
  const remove = async (title, body) => {
    if (!(await ask({ title, body, action: t("photoDelete"), isDanger: true }))) return;
    try {
      const next = photos[index + 1] || photos[index - 1];
      if (next) onShow(next.id);
      else onClose();
      await deletePhoto(photo.id);
    } catch {
      notify(t("deleteFailed"), "error");
    }
  };
  const untag = (tag) => {
    if (photo.tags.length === 1) {
      remove(t("tagLast"), t("photoDeleteBody"));
      return;
    }
    save({ tags: photo.tags.filter((entry) => entry.person_id !== tag.person_id) });
  };
  const makePortrait = async () => {
    setIsBusy(true);
    try {
      const portrait = await cropPortrait(mediaUrl(photo.url), personTag?.box);
      const url = await uploadPortrait(portrait, person.name);
      await savePerson({ ...person, avatar_url: url });
      notify(t("portraitSaved"));
    } catch {
      notify(t("saveFailed"), "error");
    } finally {
      setIsBusy(false);
    }
  };

  const pointAt = (event) => {
    const frame = frameRef.current.getBoundingClientRect();
    return {
      x: clamp((event.clientX - frame.left) / frame.width),
      y: clamp((event.clientY - frame.top) / frame.height),
    };
  };
  const startDrawing = (event) => {
    pointerTypeRef.current = event.pointerType;
    if (!isTagging || event.button !== 0 || event.target.closest(".tag-picker")) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = pointAt(event);
    setIsDrawing(true);
    setBox(null);
  };
  const keepDrawing = (event) => {
    if (event.pointerType === "mouse") setShowTags(true);
    if (!dragRef.current) return;
    const from = dragRef.current;
    const to = pointAt(event);
    setBox({
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      w: Math.abs(from.x - to.x),
      h: Math.abs(from.y - to.y),
    });
  };
  const finishDrawing = (event) => {
    if (!dragRef.current) return;
    const from = dragRef.current;
    const to = pointAt(event);
    dragRef.current = null;
    setIsDrawing(false);
    if (Math.abs(from.x - to.x) < 0.02 || Math.abs(from.y - to.y) < 0.02) {
      // A plain click: put a face-sized square around that point.
      const side = 0.16 * Math.min(photo.width, photo.height);
      const w = side / photo.width;
      const h = side / photo.height;
      setBox({ x: clamp(to.x - w / 2, 1 - w), y: clamp(to.y - h / 2, 1 - h), w, h });
    }
  };

  // Touch screens have no hover: a tap on the picture shows or hides the tags.
  const tapPicture = () => {
    if (!isTagging && pointerTypeRef.current !== "mouse") setShowTags(!showTags);
  };

  const step = (amount) => {
    const next = photos[index + amount];
    if (next) onShow(next.id);
  };
  const place = (area) => ({
    left: `${area.x * 100}%`,
    top: `${area.y * 100}%`,
    width: `${area.w * 100}%`,
    height: `${area.h * 100}%`,
  });

  return (
    <dialog
      ref={dialogRef}
      className="viewer"
      tabIndex={-1}
      aria-label={
        photo.caption || t("photoOf", { names: tags.map((tag) => tag.person.name).join(", ") })
      }
      onCancel={(event) => {
        event.preventDefault();
        if (box) setBox(null);
        else if (isTagging) setIsTagging(false);
        else onClose();
      }}
      onKeyDown={(event) => {
        if (event.target.closest("input") || isTagging) return;
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
    >
      <div className="viewer-stage">
        <div
          ref={frameRef}
          className={`viewer-frame ${isTagging ? "is-tagging" : ""} ${
            showTags || isTagging ? "shows-tags" : ""
          }`}
          style={{ "--ratio": photo.width / photo.height }}
          onPointerDown={startDrawing}
          onPointerMove={keepDrawing}
          onPointerUp={finishDrawing}
          onPointerCancel={finishDrawing}
          onPointerLeave={(event) => event.pointerType === "mouse" && setShowTags(false)}
          onClick={tapPicture}
        >
          <img src={mediaUrl(photo.url)} alt={photo.caption} draggable={false} />
          {placed.map((tag) => (
            <button
              key={tag.person_id}
              type="button"
              className={`tag ${tag.person_id === pointedId ? "is-pointed" : ""}`}
              style={place(tag.box)}
              tabIndex={isTagging ? -1 : 0}
              onClick={() => !isTagging && selectPerson(tag.person_id)}
            >
              <span>{tag.person.name}</span>
            </button>
          ))}
          {box && <span className="tag is-new" style={place(box)} />}
          {box && !isDrawing && (
            <div
              className="tag-picker"
              style={{
                ...(box.x + box.w / 2 > 0.5
                  ? { right: `${(1 - box.x - box.w) * 100}%` }
                  : { left: `${box.x * 100}%` }),
                ...(box.y + box.h > 0.6
                  ? { bottom: `calc(${(1 - box.y) * 100}% + 10px)` }
                  : { top: `calc(${(box.y + box.h) * 100}% + 10px)` }),
              }}
            >
              <PersonFinder
                autoFocus
                label={t("tagWho")}
                placeholder={t("tagWho")}
                people={family.people}
                suggestions={suggestions}
                onPick={tagPerson}
                onCancel={() => setBox(null)}
              />
            </div>
          )}
        </div>
        {isTagging && !box && (
          <p className="viewer-hint" role="status">
            {t("tagHint")}
          </p>
        )}
        {index > 0 && !isTagging && (
          <button
            type="button"
            className="viewer-step is-previous"
            onClick={() => step(-1)}
            aria-label={t("photoPrevious")}
          >
            <LuChevronLeft />
          </button>
        )}
        {index < photos.length - 1 && !isTagging && (
          <button
            type="button"
            className="viewer-step is-next"
            onClick={() => step(1)}
            aria-label={t("photoNext")}
          >
            <LuChevronRight />
          </button>
        )}
      </div>

      <aside className="viewer-side">
        <header>
          <span className="quiet">
            {index + 1} / {photos.length}
          </span>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t("close")}>
            <LuX />
          </button>
        </header>
        <section>
          <h3>{t("photoPeople")}</h3>
          <div className="viewer-people">
            {tags.map((tag) => (
              <div
                key={tag.person_id}
                className="picked"
                onPointerEnter={() => setPointedId(tag.person_id)}
                onPointerLeave={() => setPointedId(null)}
                onFocus={() => setPointedId(tag.person_id)}
                onBlur={() => setPointedId(null)}
              >
                <PersonChip
                  person={tag.person}
                  note={tag.box || !canEdit ? undefined : t("tagUnplaced")}
                  onClick={() => selectPerson(tag.person_id)}
                />
                {canEdit && (
                  <button
                    type="button"
                    className="icon-button"
                    disabled={isBusy}
                    onClick={() => untag(tag)}
                    aria-label={t("tagRemove", { name: tag.person.name })}
                    title={t("tagRemove", { name: tag.person.name })}
                  >
                    <LuX />
                  </button>
                )}
              </div>
            ))}
          </div>
          {canEdit && (
            <button
              type="button"
              className={`button ${isTagging ? "is-primary" : ""}`}
              onClick={() => {
                setIsTagging(!isTagging);
                setBox(null);
              }}
            >
              <LuScanFace />
              {isTagging ? t("done") : t("tagStart")}
            </button>
          )}
        </section>
        {canEdit ? (
          <>
            <DetailField
              key={`caption-${photo.id}`}
              id="photo-caption"
              label={t("photoCaption")}
              placeholder={t("photoCaptionHint")}
              value={photo.caption}
              onSave={(caption) => save({ caption })}
            />
            <DetailField
              key={`date-${photo.id}`}
              id="photo-date"
              label={t("photoDate")}
              placeholder={t("photoDateHint")}
              value={photo.taken_on}
              onSave={(date) => save({ taken_on: date })}
            />
            <DetailField
              key={`place-${photo.id}`}
              id="photo-place"
              label={t("photoPlace")}
              placeholder={t("photoPlaceHint")}
              value={photo.place}
              onSave={(name) => save({ place: name })}
            />
            <footer>
              <button type="button" className="text-button" disabled={isBusy} onClick={makePortrait}>
                <LuCircleUserRound />
                {t("photoPortrait", { name: person.name })}
              </button>
              <button
                type="button"
                className="text-button is-danger"
                onClick={() => remove(`${t("photoDelete")}?`, t("photoDeleteBody"))}
              >
                <LuTrash2 />
                {t("photoDelete")}
              </button>
            </footer>
          </>
        ) : (
          (photo.caption || photo.taken_on || photo.place) && (
            <section>
              {photo.caption && <p>{photo.caption}</p>}
              {photo.taken_on && <p className="quiet">{photo.taken_on}</p>}
              {photo.place && <p className="quiet">{photo.place}</p>}
            </section>
          )
        )}
      </aside>
    </dialog>
  );
};
