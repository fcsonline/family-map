import { useEffect, useMemo, useRef, useState } from "react";
import {
  LuCalendar,
  LuChevronLeft,
  LuChevronRight,
  LuMapPin,
  LuPause,
  LuPlay,
  LuUsers,
  LuX,
} from "react-icons/lu";
import { mediaUrl } from "../config";
import { formatPhotoDate, sortByDate } from "../slideshow";
import { useApp } from "../ui";

const SLIDE_MS = 6000;
const IDLE_MS = 3000;

export const Slideshow = ({ photos, onSelect, onClose }) => {
  const { t, locale, family } = useApp();
  const dialogRef = useRef(null);
  const stageRef = useRef(null);
  const slides = useMemo(() => sortByDate(photos), [photos]);
  const [currentId, setCurrentId] = useState(slides[0].id);
  const [isPlaying, setIsPlaying] = useState(true);
  const [loadedIds, setLoadedIds] = useState(() => new Set());
  // Changes with every sign of life, to hide the controls some time after it.
  const [activity, setActivity] = useState(0);
  const [isIdle, setIsIdle] = useState(false);

  const index = Math.max(0, slides.findIndex((slide) => slide.id === currentId));
  const photo = slides[index];
  const at = (offset) => slides[(index + offset + slides.length) % slides.length];
  const nextId = at(1).id;
  const isLoaded = loadedIds.has(photo.id);
  // The neighbours are there too, unseen, so they are loaded and can cross-fade.
  // Always in the same order: moving an image in the page would cut its fade short.
  const near = new Set([at(-1), photo, at(1)]);
  const mounted = slides.filter((slide) => near.has(slide));
  const people = photo.tags.map((tag) => family.byId.get(tag.person_id)).filter(Boolean);

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const dialog = dialogRef.current;
    const stage = stageRef.current;
    if (!dialog.open) dialog.showModal();
    dialog.focus();
    // Where this is not possible (iPhone), it still fills the window.
    stage.requestFullscreen?.().catch(() => {});
    let wasFullscreen = false;
    const followFullscreen = () => {
      const isFullscreen = document.fullscreenElement === stage;
      // The browser keeps the Escape that leaves fullscreen to itself. Without
      // the focus it was another window, so go on inside this one.
      if (wasFullscreen && !isFullscreen && document.hasFocus()) closeRef.current();
      wasFullscreen = isFullscreen;
    };
    document.addEventListener("fullscreenchange", followFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", followFullscreen);
      dialog.close();
    };
  }, []);

  // A picture that is still loading does not use up its time.
  useEffect(() => {
    if (!isPlaying || !isLoaded || nextId === photo.id) return undefined;
    const timer = setTimeout(() => setCurrentId(nextId), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, isLoaded, photo.id, nextId]);

  useEffect(() => {
    setIsIdle(false);
    if (!isPlaying) return undefined;
    const timer = setTimeout(() => setIsIdle(true), IDLE_MS);
    return () => clearTimeout(timer);
  }, [activity, isPlaying]);
  const wake = () => setActivity((count) => count + 1);

  const step = (offset) => setCurrentId(at(offset).id);
  const markLoaded = (id) => setLoadedIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));

  return (
    <dialog
      ref={dialogRef}
      className="slideshow"
      tabIndex={-1}
      aria-label={t("slideshow")}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerMove={wake}
      onPointerDown={wake}
      onKeyDown={(event) => {
        wake();
        if (event.key === "ArrowRight") step(1);
        else if (event.key === "ArrowLeft") step(-1);
        else if (event.key === " " && !event.target.closest("button")) {
          event.preventDefault();
          setIsPlaying(!isPlaying);
        }
      }}
    >
      <div ref={stageRef} className={`slideshow-stage ${isIdle ? "is-idle" : ""}`}>
        {mounted.map((slide) => (
          <img
            key={slide.id}
            className={slide.id === photo.id ? "is-current" : ""}
            src={mediaUrl(slide.url)}
            alt={slide.caption}
            aria-hidden={slide.id !== photo.id}
            draggable={false}
            onLoad={() => markLoaded(slide.id)}
            onError={() => markLoaded(slide.id)}
          />
        ))}

        <div className="slideshow-controls">
          <span>
            {index + 1} / {slides.length}
          </span>
          {slides.length > 1 && (
            <button
              type="button"
              className="icon-button"
              onClick={() => setIsPlaying(!isPlaying)}
              aria-label={t(isPlaying ? "pause" : "play")}
              title={t(isPlaying ? "pause" : "play")}
            >
              {isPlaying ? <LuPause /> : <LuPlay />}
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label={t("close")}
            title={t("close")}
          >
            <LuX />
          </button>
        </div>
        {slides.length > 1 && (
          <>
            <button
              type="button"
              className="viewer-step is-previous"
              onClick={() => step(-1)}
              aria-label={t("photoPrevious")}
            >
              <LuChevronLeft />
            </button>
            <button
              type="button"
              className="viewer-step is-next"
              onClick={() => step(1)}
              aria-label={t("photoNext")}
            >
              <LuChevronRight />
            </button>
          </>
        )}

        <div className="slideshow-info" aria-live={isPlaying ? "off" : "polite"}>
          {photo.caption && <h2>{photo.caption}</h2>}
          {(photo.place || photo.taken_on) && (
            <p>
              {photo.place && (
                <span>
                  <LuMapPin aria-hidden="true" />
                  {photo.place}
                </span>
              )}
              {photo.taken_on && (
                <span>
                  <LuCalendar aria-hidden="true" />
                  {formatPhotoDate(photo.taken_on, locale)}
                </span>
              )}
            </p>
          )}
          {people.length > 0 && (
            <p>
              <LuUsers aria-hidden="true" />
              {people.map((person) => (
                <button key={person.id} type="button" onClick={() => onSelect(person.id)}>
                  {person.name}
                </button>
              ))}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
};
