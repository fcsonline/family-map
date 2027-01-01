import { useMemo } from "react";
import { comingUp } from "../comingUp";
import { useApp } from "../ui";
import { Dialog, PersonChip } from "./Common";

const Event = ({ event, onSelect }) => {
  const { t, locale } = useApp();
  const { kind, date, years, people, isToday } = event;
  const day = new Date(date);
  const format = (options) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(day);
  return (
    <li className={isToday ? "coming is-today" : "coming"}>
      <time className="coming-date" dateTime={date}>
        <span className="coming-day">{format({ day: "numeric" })}</span>
        <span>{isToday ? t("comingToday") : format({ weekday: "short" })}</span>
      </time>
      <div className="coming-what">
        {kind === "anniversary" && (
          <p className="coming-kind">
            {t("comingAnniversary", {
              years: new Intl.NumberFormat(locale, {
                style: "unit",
                unit: "year",
                unitDisplay: "long",
              }).format(years),
            })}
          </p>
        )}
        <div className="coming-people">
          {people.map((person) => (
            <PersonChip
              key={person.id}
              person={person}
              note={kind === "birthday" ? t("comingBirthday", { age: years }) : undefined}
              onClick={() => onSelect(person.id)}
            />
          ))}
        </div>
      </div>
    </li>
  );
};

export const ComingUpDialog = ({ onSelect, onClose }) => {
  const { t, locale, family } = useApp();
  const { months, leftOut } = useMemo(() => comingUp(family), [family]);
  const monthName = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <Dialog title={t("comingUp")} onClose={onClose}>
      {months.map(({ month, events }) => (
        <section key={month} className="coming-month">
          <h3>{monthName.format(new Date(`${month}-01`))}</h3>
          <ol>
            {events.map((event) => (
              <Event
                key={`${event.kind}-${event.people.map(({ id }) => id).join("__")}`}
                event={event}
                onSelect={onSelect}
              />
            ))}
          </ol>
        </section>
      ))}
      {!months.length && <p>{t("comingEmpty")}</p>}
      {leftOut > 0 && <p className="quiet">{t("comingLeftOut", { count: leftOut })}</p>}
    </Dialog>
  );
};
