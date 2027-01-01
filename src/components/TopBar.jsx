import { useRef, useState } from "react";
import {
  LuCake,
  LuChartColumn,
  LuChevronDown,
  LuClock,
  LuDatabase,
  LuDownload,
  LuEllipsis,
  LuEye,
  LuFileText,
  LuHistory,
  LuImages,
  LuInfo,
  LuListChecks,
  LuLock,
  LuLockOpen,
  LuPlus,
  LuPrinter,
  LuSearch,
  LuSettings,
  LuUpload,
} from "react-icons/lu";
import { withBasePath } from "../config";
import { useApp } from "../ui";
import { PersonFinder } from "./Common";
import { MenuItems, useMenu } from "./Menu";

// Opens from an icon, or from a button with text when it has a `label`.
const Menu = ({ label, icon: TriggerIcon = LuEllipsis, isActive = false, items }) => {
  const { t } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const close = (isDismissed) => {
    setIsOpen(false);
    if (isDismissed) rootRef.current.querySelector("button").focus();
  };
  const onKeyDown = useMenu(rootRef, isOpen, close);

  return (
    <div className="menu" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        className={label ? `button is-plain ${isActive ? "is-active" : ""}` : "icon-button"}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={label || t("more")}
        title={label || t("more")}
        onClick={() => setIsOpen(!isOpen)}
      >
        <TriggerIcon />
        {label && (
          <>
            <span>{label}</span>
            <LuChevronDown className="menu-arrow" />
          </>
        )}
      </button>
      {isOpen && (
        <div className="menu-list" role="menu">
          <MenuItems items={items} onClose={close} />
        </div>
      )}
    </div>
  );
};

export const TopBar = ({ searchRef, onSearch, onAdd, onQuickEdit, isWide, canEdit, onLock, onSlideshow, onComingUp, onStats, onChanges, isTimeOpen, onTime, onImport, onExport, onExportPdf, onPrint, onSettings, onStorage, onAbout }) => {
  const { t, family, selectPerson } = useApp();
  // Ways to look at the family. Small screens have no room for a second menu.
  const views = [
    { key: "timeTravel", icon: LuHistory, isOn: isTimeOpen, onClick: onTime },
    { key: "slideshow", icon: LuImages, onClick: onSlideshow },
    { key: "print", icon: LuPrinter, onClick: onPrint },
  ];
  return (
    <header className="top-bar">
      <div className="brand">
        <img src={withBasePath("/favicon.png")} alt="" />
        <h1>{t("title")}</h1>
      </div>
      <PersonFinder
        inputRef={searchRef}
        label={t("search")}
        placeholder={t("search")}
        people={family.people}
        icon={<LuSearch className="finder-icon" />}
        hint="/"
        onTermChange={onSearch}
        onPick={(person) => {
          searchRef.current?.blur();
          selectPerson(person.id);
        }}
      />
      <div className="top-actions">
        {isWide && (
          <Menu label={t("view")} icon={LuEye} isActive={isTimeOpen} items={views} />
        )}
        <button
          type="button"
          className={`button is-plain ${canEdit ? "is-unlocked" : ""}`}
          onClick={onLock}
          title={t(canEdit ? "lock" : "unlock")}
          aria-label={`${t(canEdit ? "unlocked" : "locked")}. ${t(canEdit ? "lock" : "unlock")}`}
        >
          {canEdit ? <LuLockOpen /> : <LuLock />}
          <span>{t(canEdit ? "unlocked" : "locked")}</span>
        </button>
        {canEdit && (
          <button
            type="button"
            className="button is-primary"
            onClick={onAdd}
            title={t("addPerson")}
          >
            <LuPlus />
            <span>{t("addPerson")}</span>
          </button>
        )}
        <Menu
          items={[
            ...(isWide ? [] : views),
            { key: "comingUp", icon: LuCake, onClick: onComingUp },
            { key: "stats", icon: LuChartColumn, onClick: onStats },
            { key: "changes", icon: LuClock, onClick: onChanges },
            ...(canEdit && family.people.length
              ? [{ key: "quickEdit", icon: LuListChecks, onClick: onQuickEdit }]
              : []),
            ...(canEdit ? [{ key: "importCsv", icon: LuUpload, onClick: onImport }] : []),
            { key: "exportData", icon: LuDownload, onClick: onExport },
            ...(family.people.length
              ? [{ key: "exportPdf", icon: LuFileText, onClick: onExportPdf }]
              : []),
            { key: "settings", icon: LuSettings, onClick: onSettings },
            { key: "storage", icon: LuDatabase, onClick: onStorage },
            { key: "about", icon: LuInfo, onClick: onAbout },
          ]}
        />
      </div>
    </header>
  );
};
