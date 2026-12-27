import { useMemo, useState } from "react";
import { familyStats } from "../stats";
import { useApp } from "../ui";
import { Dialog, PersonChip } from "./Common";

const MOST_NAMES = 40;

const Bars = ({ title, entries }) => (
  <section className="section">
    <h3>{title}</h3>
    <ul className="bars">
      {entries.slice(0, 6).map(({ label, count }) => (
        <li key={label}>
          <span className="bars-label">{label}</span>
          <span className="bars-count">{count}</span>
          <span className="bars-track">
            <span style={{ width: `${(count / entries[0].count) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  </section>
);

const Decades = ({ decades, onSelect }) => {
  const { t } = useApp();
  const [open, setOpen] = useState(null);
  const most = Math.max(...decades.map(({ people }) => people.length));
  const every = Math.ceil(decades.length / 8);
  const shown = decades.find(({ decade }) => decade === open);
  const describe = ({ decade, people }) =>
    t("statsDecade", { from: decade, to: decade + 9, count: people.length });
  return (
    <section className="section stats-wide">
      <h3>{t("statsBirths")}</h3>
      <div className="decades">
        {decades.map((entry, index) => (
          <button
            key={entry.decade}
            type="button"
            className="decade"
            aria-pressed={open === entry.decade}
            aria-label={describe(entry)}
            title={describe(entry)}
            disabled={!entry.people.length}
            onClick={() => setOpen(open === entry.decade ? null : entry.decade)}
          >
            <span className="decade-plot">
              {entry.people.length > 0 && (
                <span
                  className="decade-bar"
                  style={{ height: `${(entry.people.length / most) * 100}%` }}
                >
                  {(decades.length <= 14 ||
                    entry.people.length === most ||
                    open === entry.decade) && (
                    <span className="decade-count">{entry.people.length}</span>
                  )}
                </span>
              )}
            </span>
            <span className="decade-label">{index % every === 0 ? entry.decade : ""}</span>
          </button>
        ))}
      </div>
      {shown ? (
        <div className="stats-people">
          {shown.people.map((person) => (
            <PersonChip key={person.id} person={person} onClick={() => onSelect(person.id)} />
          ))}
        </div>
      ) : (
        <p className="quiet">{t("statsBirthsHint")}</p>
      )}
    </section>
  );
};

export const StatsDialog = ({ photos, onSelect, onClose }) => {
  const { t, family } = useApp();
  const stats = useMemo(() => familyStats(family, photos), [family, photos]);

  const totals = [
    ["statsPeople", stats.people],
    ["statsLiving", stats.living],
    ["statsGenerations", stats.generations],
    ["statsCouples", stats.couples],
    ["photos", stats.photos],
  ];
  const inYears = (record) =>
    record && [record.person, t("years", { count: record.age })];
  const records = [
    ["statsLongestLife", inYears(stats.longestLife)],
    ["statsOldest", inYears(stats.oldest)],
    ["statsYoungest", inYears(stats.youngest)],
    [
      "statsMostPhotos",
      stats.mostPhotographed && [
        stats.mostPhotographed.person,
        t("statsPhotoCount", { count: stats.mostPhotographed.count }),
      ],
    ],
  ].filter(([, record]) => record);
  const complete = [
    ["birthDate", stats.missing.birthDate],
    ["birthPlace", stats.missing.birthPlace],
    ["portrait", stats.missing.portrait],
    ["description", stats.missing.description],
    ["photos", stats.missing.photos],
  ];

  return (
    <Dialog title={t("stats")} className="is-wide" onClose={onClose}>
      <dl className="totals">
        {totals.map(([key, value]) => (
          <div key={key}>
            <dt>{t(key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {stats.people > 0 && (
        <div className="stats-grid">
          {stats.decades.length > 0 && <Decades decades={stats.decades} onSelect={onSelect} />}
          {(records.length > 0 || stats.biggestFamily) && (
            <section className="section">
              <h3>{t("statsRecords")}</h3>
              <ul className="records">
                {records.map(([key, [person, note]]) => (
                  <li key={key}>
                    <span className="quiet">{t(key)}</span>
                    <PersonChip person={person} note={note} onClick={() => onSelect(person.id)} />
                  </li>
                ))}
                {stats.biggestFamily && (
                  <li>
                    <span className="quiet">{t("statsBiggestFamily")}</span>
                    {stats.biggestFamily.parents.map((person) => (
                      <PersonChip
                        key={person.id}
                        person={person}
                        note={t("statsChildCount", { count: stats.biggestFamily.count })}
                        onClick={() => onSelect(person.id)}
                      />
                    ))}
                  </li>
                )}
                {stats.averageAge !== null && (
                  <li>
                    <span className="quiet">{t("statsAverageAge")}</span>
                    <strong className="records-value">
                      {t("years", { count: stats.averageAge })}
                    </strong>
                  </li>
                )}
              </ul>
            </section>
          )}
          <div className="stats-column">
            {stats.places.length > 0 && <Bars title={t("statsPlaces")} entries={stats.places} />}
            {stats.names.length > 0 && <Bars title={t("statsNames")} entries={stats.names} />}
          </div>
          <section className="section stats-wide">
            <h3>{t("statsComplete")}</h3>
            <p className="quiet">{t("statsCompleteHint")}</p>
            <div className="bars">
              {complete.map(([key, missing]) => {
                const count = stats.people - missing.length;
                const row = (
                  <>
                    <span className="bars-label">{t(key)}</span>
                    <span className="bars-count">
                      {t("statsOf", { count, total: stats.people })}
                    </span>
                    <span className="bars-track">
                      <span style={{ width: `${(count / stats.people) * 100}%` }} />
                    </span>
                  </>
                );
                if (!missing.length) {
                  return (
                    <div key={key} className="bars-row">
                      {row}
                    </div>
                  );
                }
                return (
                  <details key={key}>
                    <summary className="bars-row">{row}</summary>
                    <div className="missing">
                      {missing.slice(0, MOST_NAMES).map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          className="link-button"
                          onClick={() => onSelect(person.id)}
                        >
                          {person.name}
                        </button>
                      ))}
                      {missing.length > MOST_NAMES && (
                        <span className="quiet">
                          {t("statsMore", { count: missing.length - MOST_NAMES })}
                        </span>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </Dialog>
  );
};
