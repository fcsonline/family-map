import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuPlus, LuTriangleAlert, LuUpload } from "react-icons/lu";
import { EXPORT_FILENAME } from "../shared/export.js";
import { joinIds, readUnions, splitIds, withUnion } from "../shared/people.js";
import "./App.css";
import { ChangesDialog } from "./components/ChangesDialog";
import { ComingUpDialog } from "./components/ComingUpDialog";
import {
  AboutDialog,
  ConfirmDialog,
  ImportDialog,
  SettingsDialog,
  StorageDialog,
} from "./components/Dialogs";
import { FamilyCanvas } from "./components/FamilyCanvas";
import { PersonMenu } from "./components/Menu";
import { PersonForm } from "./components/PersonForm";
import { PersonPanel } from "./components/PersonPanel";
import { PhotoViewer } from "./components/PhotoViewer";
import { Slideshow } from "./components/Slideshow";
import { StatsDialog } from "./components/StatsDialog";
import { TimeTravel } from "./components/TimeTravel";
import { TopBar } from "./components/TopBar";
import { getLife, getLifeRange } from "./dates";
import { LOCALES, REGIONS } from "./events";
import { buildFamily, freeId, peopleToFill, searchPeople } from "./family";
import { makeTranslate } from "./i18n";
import { makePdf, PDF_FILENAME } from "./pdf";
import { AppContext, readRoute, useMediaQuery, useStoredState, writeRoute } from "./ui";
import { useFamilyData } from "./useFamilyData";

const PANEL_WIDTH = 432;
const currentYear = new Date().getFullYear();
const noIds = new Set();

// Earlier versions stored these settings as plain text.
["family-map-locale", "family-map-theme"].forEach((key) => {
  const value = localStorage.getItem(key);
  if (value && !value.startsWith('"')) localStorage.setItem(key, JSON.stringify(value));
});

class TreeBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(previous) {
    if (previous.family !== this.props.family && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    const { t, children } = this.props;
    if (!this.state.hasError) return children;
    return (
      <div className="message" role="alert">
        <h2>{t("treeError")}</h2>
        <button
          type="button"
          className="button is-primary"
          onClick={() => this.setState({ hasError: false })}
        >
          {t("retry")}
        </button>
      </div>
    );
  }
}

const App = () => {
  const data = useFamilyData();
  const { people, photos, loading, loadError, reload, savePerson, addPhoto } = data;
  const [locale, setLocale] = useStoredState("family-map-locale", "en-US", (value) =>
    LOCALES.includes(value),
  );
  const [theme, setTheme] = useStoredState("family-map-theme", "system", (value) =>
    ["system", "light", "dark"].includes(value),
  );
  const [regions, setRegions] = useStoredState(
    "family-map-history",
    REGIONS,
    (value) => Array.isArray(value) && value.every((region) => REGIONS.includes(region)),
  );
  const [showIssues, setShowIssues] = useStoredState(
    "family-map-show-warnings",
    true,
    (value) => typeof value === "boolean",
  );
  // Who the tree is centered on when the app opens; "" for nobody.
  const [startId, setStartId] = useStoredState(
    "family-map-start-person",
    "",
    (value) => typeof value === "string",
  );
  const [selectedId, setSelectedId] = useState(readRoute);
  // null, "edit", { preset, link } while adding someone, or
  // { quick: { detail, ids, index } } while filling in details one by one.
  const [form, setForm] = useState(null);
  // Every visit starts read-only, so nothing changes by accident.
  const [canEdit, setCanEdit] = useState(false);
  const [dialog, setDialog] = useState("");
  const [viewer, setViewer] = useState(null);
  // { personId, x, y } while the menu of a card is open.
  const [cardMenu, setCardMenu] = useState(null);
  const [question, setQuestion] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [uploads, setUploads] = useState({});
  const [term, setTerm] = useState("");
  const [year, setYear] = useState(null);
  // Whose life the time travel follows; "" for everyone.
  const [travelerId, setTravelerId] = useState("");
  const [isIssueListOpen, setIsIssueListOpen] = useState(false);
  // The open editors with unsaved changes; a panel can have several.
  const dirtyRef = useRef(new Set());
  const isExportingRef = useRef(false);
  const searchRef = useRef(null);
  const canvasRef = useRef(null);
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const isWide = useMediaQuery("(min-width: 860px)");
  const activeTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  const t = useMemo(() => makeTranslate(locale), [locale]);
  const family = useMemo(() => buildFamily(people), [people]);
  const person = family.byId.get(selectedId);
  const range = useMemo(() => {
    const births = people.map((entry) => getLife(entry).birth).filter((value) => value !== null);
    const first = births.length ? Math.min(...births) : currentYear - 100;
    return { min: Math.floor(first / 10) * 10, max: currentYear };
  }, [people]);
  const traveler = family.byId.get(travelerId);
  const travelRange = (traveler && getLifeRange(traveler)) || range;
  const matchIds = useMemo(
    () => (term.trim() ? new Set(searchPeople(people, term).map((entry) => entry.id)) : null),
    [people, term],
  );
  const issueIds = useMemo(
    () => (showIssues ? new Set(family.issues.map((issue) => issue.person.id)) : noIds),
    [family, showIssues],
  );

  const setDirty = useCallback((value, editor = "form") => {
    if (value) dirtyRef.current.add(editor);
    else dirtyRef.current.delete(editor);
  }, []);
  const notify = useCallback((text, kind = "info") => {
    const id = Math.random();
    setToasts((prev) => [...prev, { id, text, kind }]);
    setTimeout(
      () => setToasts((prev) => prev.filter((toast) => toast.id !== id)),
      kind === "error" ? 8000 : 3500,
    );
  }, []);
  const ask = useCallback(
    (options) => new Promise((resolve) => setQuestion({ ...options, resolve })),
    [],
  );
  // Every way out of a half-written form goes through here.
  const canLeave = useCallback(async () => {
    if (!dirtyRef.current.size) return true;
    const leave = await ask({
      title: t("discardTitle"),
      body: t("discardBody"),
      action: t("discard"),
      cancel: t("keepEditing"),
      isDanger: true,
    });
    if (leave) dirtyRef.current.clear();
    return leave;
  }, [ask, t]);

  const show = useCallback((id) => {
    if (id !== readRoute()) writeRoute(id);
    setSelectedId(id);
    setForm(null);
    setViewer(null);
  }, []);
  const selectPerson = useCallback(
    async (id) => {
      if (await canLeave()) show(id);
    },
    [canLeave, show],
  );
  const startAdding = useCallback(
    async (preset = {}, link = null) => {
      if (await canLeave()) setForm({ key: Date.now(), preset, link });
    },
    [canLeave],
  );
  const startQuickEdit = async (detail = "any") => {
    if (!(await canLeave())) return;
    const found = peopleToFill(people, detail);
    const kind = found.length ? detail : "all";
    const all = (found.length ? found : people).map((entry) => entry.id);
    // Start at the open person, then go on with the rest.
    const start = Math.max(0, all.indexOf(selectedId));
    // The list is fixed here, so people stay in it once they are complete.
    const ids = [...all.slice(start), ...all.slice(0, start)];
    show(ids[0]);
    setForm({ key: Date.now(), quick: { detail: kind, ids, index: 0 } });
  };
  const stepQuickEdit = (_saved, step) => {
    const { ids, index } = form.quick;
    const id = ids[index + step];
    if (!id) {
      setForm(null);
      notify(t("quickDone"));
      return;
    }
    // Back leaves the quick editor instead of undoing every step.
    writeRoute(id, { replace: true });
    setSelectedId(id);
    setForm({ ...form, quick: { ...form.quick, index: index + step } });
  };
  // Following someone starts the year they were born.
  const travelWith = (id) => {
    const own = family.byId.has(id) && getLifeRange(family.byId.get(id));
    setTravelerId(own ? id : "");
    setYear(own ? own.min : (year ?? range.min));
    if (own) canvasRef.current?.center(id);
  };
  const editPerson = async (id) => {
    // Already open: leave what is being written alone.
    if (form === "edit" && id === selectedId) return;
    if (!(await canLeave())) return;
    setCanEdit(true);
    show(id);
    setForm("edit");
  };
  const toggleLock = async () => {
    if (!canEdit) {
      setCanEdit(true);
    } else if (await canLeave()) {
      setForm(null);
      setCanEdit(false);
    }
  };
  const closeForm = async () => {
    if (await canLeave()) setForm(null);
  };

  useEffect(() => {
    const followAddress = async () => {
      const id = readRoute();
      if (await canLeave()) {
        setSelectedId(id);
        setForm(null);
        setViewer(null);
      } else {
        writeRoute(selectedId);
      }
    };
    window.addEventListener("popstate", followAddress);
    return () => window.removeEventListener("popstate", followAddress);
  }, [canLeave, selectedId]);

  useEffect(() => {
    const warn = (event) => {
      if (dirtyRef.current.size) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = activeTheme;
  }, [locale, activeTheme]);
  useEffect(() => {
    document.title = person ? `${person.name} · ${t("title")}` : t("title");
  }, [person, t]);

  useEffect(() => {
    const onKey = async (event) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") {
        // Otherwise the same key press closes the "discard?" question.
        event.preventDefault();
        if (form) closeForm();
        else if (selectedId) selectPerson("");
        else if (year !== null) setYear(null);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      // Single-key shortcuts must not steal keys from fields or buttons.
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target.closest?.("input, textarea, select, button, a, summary, [contenteditable]")
      ) {
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key.toLowerCase() === "e" && canEdit && person && !form) {
        event.preventDefault();
        if (await canLeave()) setForm("edit");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const addPhotos = useCallback(
    async (files, personId) => {
      if (!files.length) return;
      const added = [];
      for (const [index, file] of files.entries()) {
        setUploads((prev) => ({
          ...prev,
          [personId]: { current: index + 1, total: files.length },
        }));
        try {
          added.push(await addPhoto(file, personId));
        } catch (error) {
          const key = { image: "imageUnreadable", "too-large": "imageTooLarge" }[error.code];
          notify(key ? t(key, { name: file.name }) : t("saveFailed"), "error");
        }
      }
      setUploads(({ [personId]: _done, ...rest }) => rest);
      // One new photo: go straight to marking who is in it.
      if (added.length === 1 && readRoute() === personId && !dirtyRef.current.size) {
        setViewer({ photoId: added[0].id, startTagging: true });
      }
    },
    [addPhoto, notify, t],
  );

  // Siblings are people who share a parent, so give both the same ones.
  const joinSiblings = async (person, sibling) => {
    const { byId } = family;
    let { father, mother } = sibling;
    if (!father && !mother && (byId.has(person.father) || byId.has(person.mother))) {
      await savePerson({ ...sibling, father: person.father, mother: person.mother });
      return;
    }
    if (!father && !mother) {
      const name = t("unknownParent");
      const taken = new Map(byId).set(sibling.id, sibling);
      father = (await savePerson({ id: freeId(taken, name), name })).id;
      await savePerson({ ...sibling, father });
    }
    const next = {
      ...person,
      father: byId.has(person.father) ? person.father : father || person.father,
      mother: byId.has(person.mother) ? person.mother : mother || person.mother,
    };
    if (next.father !== person.father || next.mother !== person.mother) await savePerson(next);
  };
  const finishForm = async (saved) => {
    const link = form?.link;
    const relative = family.byId.get(link?.childId || link?.siblingId);
    if (!relative) {
      show(saved.id);
      return;
    }
    // The new person is already stored, so a problem here must not make the
    // form save them again.
    try {
      if (link.childId) await savePerson({ ...relative, [link.role]: saved.id });
      else await joinSiblings(relative, saved);
    } catch {
      notify(t("saveFailed"), "error");
    }
    show(relative.id);
  };
  // Takes `id` off the records of these partners. Parents of the same child are
  // still a couple, so what is known about their union stays.
  const unlinkPartners = async (id, partnerIds, { keepParents = true } = {}) => {
    for (const partnerId of partnerIds) {
      const partner = family.byId.get(partnerId);
      const ids = splitIds(partner?.partners);
      const dropsUnion =
        !(keepParents && family.haveChildren(id, partnerId)) &&
        readUnions(partner?.unions).some((union) => union.partner === id);
      if (ids.includes(id) || dropsUnion) {
        const next = { ...partner, partners: joinIds(ids.filter((other) => other !== id)) };
        await savePerson(dropsUnion ? withUnion(next, id, null) : next);
      }
    }
  };
  // Changes the record that already has the details, so they are never on two
  // records that disagree.
  const saveUnion = async (person, partner, details) => {
    const holders = [person, partner].filter((entry, index, pair) =>
      readUnions(entry.unions).some((union) => union.partner === pair[1 - index].id),
    );
    for (const holder of holders.length ? holders : [person]) {
      const other = holder === person ? partner : person;
      await savePerson(withUnion(holder, other.id, details));
    }
  };
  const removePerson = async () => {
    const confirmed = await ask({
      title: t("deleteTitle", { name: person.name }),
      body: t("deleteBody"),
      action: t("deletePerson"),
      isDanger: true,
    });
    if (!confirmed) return;
    try {
      // Otherwise someone new who gets the same ID would inherit the partners.
      await unlinkPartners(
        person.id,
        people.map((entry) => entry.id).filter((id) => id !== person.id),
        { keepParents: false },
      );
      await data.deletePerson(person.id);
      // Someone new could get the same ID later.
      if (startId === person.id) setStartId("");
      dirtyRef.current.clear();
      show("");
    } catch {
      notify(t("deleteFailed"), "error");
    }
  };
  const download = async (message, filename, makeFile) => {
    notify(t(message));
    if (isExportingRef.current) return;
    isExportingRef.current = true;
    try {
      const url = URL.createObjectURL(await makeFile());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify(t("exportFailed"), "error");
    } finally {
      isExportingRef.current = false;
    }
  };
  const exportData = () =>
    download("exporting", EXPORT_FILENAME, () => data.exportData(people));
  const exportPdf = () =>
    download("exportingPdf", PDF_FILENAME, () =>
      makePdf({ family, photos, regions, locale, t }),
    );

  const app = {
    t,
    locale,
    canEdit,
    regions,
    family,
    uploads,
    setDirty,
    notify,
    ask,
    selectPerson,
    startAdding,
    addPhotos,
    savePerson,
    unlinkPartners,
    saveUnion,
    uploadPortrait: data.uploadPortrait,
    updatePhoto: data.updatePhoto,
    deletePhoto: data.deletePhoto,
    features: data.features,
    enhanceText: data.enhanceText,
  };
  const quick = form?.quick;
  const isEditing = form === "edit" || Boolean(quick);
  const isPanelOpen = Boolean(form && !isEditing) || Boolean(person);
  const viewerPhotos = person
    ? photos.filter((photo) => photo.tags.some((tag) => tag.person_id === person.id))
    : [];
  const viewerPhoto = viewer && viewerPhotos.some((photo) => photo.id === viewer.photoId);

  return (
    <AppContext value={app}>
      <div className="app">
        <main className="canvas" aria-label={t("title")}>
          {loading ? (
            <div className="message" role="status">
              <p>{t("loading")}</p>
            </div>
          ) : loadError ? (
            <div className="message" role="alert">
              <h2>{t("loadError")}</h2>
              {loadError.code === "blocked" && <p>{t("loadBlocked")}</p>}
              <button type="button" className="button is-primary" onClick={reload}>
                {t("retry")}
              </button>
            </div>
          ) : people.length === 0 ? (
            !isPanelOpen && (
              <div className="message">
                <h2>{t("emptyTitle")}</h2>
                <p>{t("emptyBody")}</p>
                <div className="button-row">
                  <button
                    type="button"
                    className="button is-primary"
                    onClick={() => {
                      setCanEdit(true);
                      startAdding();
                    }}
                  >
                    <LuPlus />
                    {t("addPerson")}
                  </button>
                  <button type="button" className="button" onClick={() => setDialog("import")}>
                    <LuUpload />
                    {t("importCsv")}
                  </button>
                </div>
              </div>
            )
          ) : (
            <TreeBoundary t={t} family={family}>
              <FamilyCanvas
                family={family}
                theme={activeTheme}
                selectedId={person ? selectedId : ""}
                startId={startId}
                onSelect={selectPerson}
                onMenu={setCardMenu}
                matchIds={matchIds}
                issueIds={issueIds}
                year={year}
                travelerId={year === null ? "" : travelerId}
                panelWidth={isPanelOpen && isWide ? PANEL_WIDTH : 0}
                controlsRef={canvasRef}
              />
            </TreeBoundary>
          )}
        </main>

        <TopBar
          searchRef={searchRef}
          onSearch={setTerm}
          onAdd={() => startAdding()}
          onQuickEdit={() => startQuickEdit()}
          isWide={isWide}
          canEdit={canEdit}
          onLock={toggleLock}
          onSlideshow={() =>
            photos.length ? setDialog("slideshow") : notify(t("slideshowEmpty"))
          }
          onComingUp={() => setDialog("comingUp")}
          onStats={() => setDialog("stats")}
          onChanges={() => setDialog("changes")}
          isTimeOpen={year !== null}
          onTime={() => (year === null ? travelWith(selectedId) : setYear(null))}
          onImport={() => setDialog("import")}
          onExport={exportData}
          onExportPdf={exportPdf}
          onPrint={() => canvasRef.current?.print()}
          onSettings={() => setDialog("settings")}
          onStorage={() => setDialog("storage")}
          onAbout={() => setDialog("about")}
        />

        {showIssues && family.issues.length > 0 && !loading && (
          <div className="issues">
            <button
              type="button"
              className="issues-toggle"
              aria-expanded={isIssueListOpen}
              onClick={() => setIsIssueListOpen(!isIssueListOpen)}
            >
              <LuTriangleAlert />
              {t("issues", { count: family.issues.length })}
            </button>
            {isIssueListOpen && (
              <ul>
                {family.issues.map(({ person: child, role }) => (
                  <li key={`${child.id}-${role}`}>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => selectPerson(child.id)}
                    >
                      {t("issue", {
                        name: child.name,
                        role: t(role).toLowerCase(),
                        id: child[role],
                      })}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {year !== null && (
          <TimeTravel
            range={travelRange}
            traveler={travelRange === range ? null : traveler}
            onTraveler={travelWith}
            year={year}
            onYear={setYear}
            onClose={() => setYear(null)}
          />
        )}

        {isPanelOpen && (
          <aside className="panel" key={form?.key || `${selectedId}-${form || "view"}`}>
            {form ? (
              <PersonForm
                key={quick ? person.id : "form"}
                person={isEditing ? person : null}
                preset={form.preset}
                sibling={family.byId.get(form.link?.siblingId)}
                quick={
                  quick && {
                    detail: quick.detail,
                    position: quick.index + 1,
                    total: quick.ids.length,
                    onDetail: startQuickEdit,
                  }
                }
                onSaved={quick ? stepQuickEdit : finishForm}
                onCancel={closeForm}
                onDelete={removePerson}
              />
            ) : (
              <PersonPanel
                person={person}
                photos={photos}
                onClose={() => selectPerson("")}
                onEdit={async () => {
                  if (await canLeave()) setForm("edit");
                }}
                onOpenPhoto={(photoId) => setViewer({ photoId, startTagging: false })}
              />
            )}
          </aside>
        )}

        {cardMenu && family.byId.has(cardMenu.personId) && (
          <PersonMenu
            key={`${cardMenu.personId}-${cardMenu.x}-${cardMenu.y}`}
            {...cardMenu}
            person={family.byId.get(cardMenu.personId)}
            onCenter={(id) => canvasRef.current?.center(id)}
            onTravel={travelWith}
            onEdit={editPerson}
            onClose={() => setCardMenu(null)}
          />
        )}
        {viewerPhoto && (
          <PhotoViewer
            photos={viewerPhotos}
            photoId={viewer.photoId}
            startTagging={viewer.startTagging}
            person={person}
            onShow={(photoId) => setViewer((prev) => ({ ...prev, photoId }))}
            onClose={() => setViewer(null)}
          />
        )}
        {dialog === "settings" && (
          <SettingsDialog
            theme={theme}
            onTheme={setTheme}
            onLocale={setLocale}
            onRegions={setRegions}
            // An import can leave out the chosen person.
            startId={family.byId.has(startId) ? startId : ""}
            onStart={setStartId}
            showIssues={showIssues}
            onShowIssues={setShowIssues}
            onClose={() => setDialog("")}
          />
        )}
        {dialog === "import" && (
          <ImportDialog
            onClose={() => setDialog("")}
            onImport={async (file) => {
              await data.importPeople(file);
              setDialog("");
              show("");
              notify(t("imported"));
            }}
          />
        )}
        {dialog === "slideshow" && photos.length > 0 && (
          <Slideshow
            photos={photos}
            onClose={() => setDialog("")}
            onSelect={(id) => {
              setDialog("");
              selectPerson(id);
            }}
          />
        )}
        {dialog === "comingUp" && (
          <ComingUpDialog
            onClose={() => setDialog("")}
            onSelect={(id) => {
              setDialog("");
              selectPerson(id);
            }}
          />
        )}
        {dialog === "stats" && (
          <StatsDialog
            photos={photos}
            onClose={() => setDialog("")}
            onSelect={(id) => {
              setDialog("");
              selectPerson(id);
            }}
          />
        )}
        {dialog === "changes" && (
          <ChangesDialog
            loadChanges={data.loadChanges}
            onClose={() => setDialog("")}
            onSelect={(id) => {
              setDialog("");
              selectPerson(id);
            }}
          />
        )}
        {dialog === "storage" && <StorageDialog onClose={() => setDialog("")} />}
        {dialog === "about" && <AboutDialog onClose={() => setDialog("")} />}
        {question && (
          <ConfirmDialog
            {...question}
            onAnswer={(answer) => {
              setQuestion(null);
              question.resolve(answer);
            }}
          />
        )}
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map((toast) => (
            <p key={toast.id} className={`toast is-${toast.kind}`}>
              {toast.text}
            </p>
          ))}
        </div>
      </div>
    </AppContext>
  );
};

export default App;
