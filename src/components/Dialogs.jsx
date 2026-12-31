import { useState } from "react";
import { LuDatabase, LuExternalLink, LuHardDrive } from "react-icons/lu";
import { PERSON_FIELDS } from "../../shared/people.js";
import { buildDate, commitSha, dataMode, repoUrl, withBasePath } from "../config";
import { LOCALES, REGIONS } from "../events";
import { useApp } from "../ui";
import { Dialog, PersonField } from "./Common";

const languages = ["English", "Español", "Català", "Português"];

export const SettingsDialog = ({
  theme,
  onTheme,
  onLocale,
  onRegions,
  startId,
  onStart,
  showIssues,
  onShowIssues,
  onClose,
}) => {
  const { t, locale, regions, family } = useApp();
  return (
    <Dialog title={t("settings")} onClose={onClose}>
      <div className="field">
        <label htmlFor="setting-language">{t("language")}</label>
        <select
          id="setting-language"
          value={locale}
          onChange={(event) => onLocale(event.target.value)}
        >
          {LOCALES.map((value, index) => (
            <option key={value} value={value}>
              {languages[index]}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="field">
        <legend>{t("theme")}</legend>
        <div className="segments">
          {[
            ["system", "themeSystem"],
            ["light", "themeLight"],
            ["dark", "themeDark"],
          ].map(([value, key]) => (
            <button
              key={value}
              type="button"
              aria-pressed={theme === value}
              onClick={() => onTheme(value)}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </fieldset>
      {family.people.length > 0 && (
        <PersonField
          label={t("startPerson")}
          placeholder={t("startPersonHint")}
          value={startId}
          options={family.people}
          onChange={onStart}
        />
      )}
      <fieldset className="field">
        <legend>{t("historyFrom")}</legend>
        {REGIONS.map((region) => (
          <label key={region} className="check">
            <input
              type="checkbox"
              checked={regions.includes(region)}
              onChange={(event) =>
                onRegions(
                  REGIONS.filter((entry) =>
                    entry === region ? event.target.checked : regions.includes(entry),
                  ),
                )
              }
            />
            {t(`region_${region}`)}
          </label>
        ))}
      </fieldset>
      <label className="check">
        <input
          type="checkbox"
          checked={showIssues}
          onChange={(event) => onShowIssues(event.target.checked)}
        />
        {t("showIssues")}
      </label>
    </Dialog>
  );
};

export const ImportDialog = ({ onImport, onClose }) => {
  const { t } = useApp();
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const submit = async () => {
    setError("");
    setIsBusy(true);
    try {
      await onImport(file);
    } catch (failure) {
      const reason = failure.name === "CsvImportError" ? `${t(`import_${failure.code}`)} ` : "";
      setError(reason + t("importFailed"));
      setIsBusy(false);
    }
  };
  return (
    <Dialog
      title={t("importCsv")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button" onClick={onClose}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="button is-primary"
            disabled={!file || isBusy}
            onClick={submit}
          >
            {t("importReplace")}
          </button>
        </>
      }
    >
      <p>{t("importBody")}</p>
      <div className="field">
        <label htmlFor="import-file">{t("importFile")}</label>
        <input
          id="import-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            setFile(event.target.files[0] || null);
            setError("");
          }}
        />
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="field">
        <span className="field-label">{t("importColumns")}</span>
        <code className="columns">{PERSON_FIELDS.join(", ")}</code>
      </div>
      <p className="quiet">{t("importNote")}</p>
    </Dialog>
  );
};

export const StorageDialog = ({ onClose }) => {
  const { t } = useApp();
  const isServer = dataMode === "api";
  return (
    <Dialog title={t("storage")} onClose={onClose}>
      <p className="storage-mode">
        {isServer ? <LuDatabase /> : <LuHardDrive />}
        <strong>{t(isServer ? "storageApi" : "storageLocal")}</strong>
      </p>
      <p>{t(isServer ? "storageApiBody" : "storageLocalBody")}</p>
      <p className="storage-links">
        <a href={`${repoUrl}#data-modes`} target="_blank" rel="noreferrer">
          {t("storageDocs")} <LuExternalLink />
        </a>
      </p>
    </Dialog>
  );
};

export const AboutDialog = ({ onClose }) => {
  const { t, locale } = useApp();
  return (
    <Dialog title={t("about")} onClose={onClose}>
      <div className="about-app">
        <img src={withBasePath("/favicon.png")} alt="" />
        <div>
          <strong>{t("title")}</strong>
          <p>{t("aboutBody")}</p>
        </div>
      </div>
      <dl className="about-facts">
        <dt>{t("aboutSource")}</dt>
        <dd>
          <a href={repoUrl} target="_blank" rel="noreferrer">
            {repoUrl.replace(/^https?:\/\//, "")} <LuExternalLink />
          </a>
        </dd>
        <dt>{t("aboutCommit")}</dt>
        <dd>
          {commitSha ? (
            <a
              href={`${repoUrl}/commit/${commitSha}`}
              target="_blank"
              rel="noreferrer"
              title={commitSha}
            >
              <code>{commitSha.slice(0, 7)}</code> <LuExternalLink />
            </a>
          ) : (
            t("aboutUnknown")
          )}
        </dd>
        <dt>{t("aboutBuilt")}</dt>
        <dd>
          {new Date(buildDate).toLocaleString(locale, { dateStyle: "long", timeStyle: "short" })}
        </dd>
        <dt>{t("aboutData")}</dt>
        <dd>{t(dataMode === "api" ? "storageApi" : "storageLocal")}</dd>
        <dt>{t("aboutLicense")}</dt>
        <dd>MIT</dd>
      </dl>
    </Dialog>
  );
};

export const ConfirmDialog = ({ title, body, action, cancel, isDanger, onAnswer }) => {
  const { t } = useApp();
  return (
    <Dialog
      title={title}
      className="is-small"
      onClose={() => onAnswer(false)}
      footer={
        <>
          <button type="button" className="button" autoFocus onClick={() => onAnswer(false)}>
            {cancel || t("cancel")}
          </button>
          <button
            type="button"
            className={`button ${isDanger ? "is-danger" : "is-primary"}`}
            onClick={() => onAnswer(true)}
          >
            {action}
          </button>
        </>
      }
    >
      <p>{body}</p>
    </Dialog>
  );
};
