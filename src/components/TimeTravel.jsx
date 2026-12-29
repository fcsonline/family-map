import { useEffect, useMemo, useState } from "react";
import { LuPause, LuPlay, LuX } from "react-icons/lu";
import { getLife, getYearFromDate } from "../dates";
import { historyBetween, lifeEvents } from "../events";
import { useApp } from "../ui";
import { HistoryEvent, PersonChip, PersonFinder } from "./Common";

const SPEEDS = [1, 2, 4];

export const TimeTravel = ({ range, traveler, onTraveler, year, onYear, onClose }) => {
  const { t, family, locale, regions, selectPerson } = useApp();
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);

  useEffect(() => {
    if (!isPlaying) return undefined;
    if (year >= range.max) {
      setIsPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => onYear(year + 1), 1000 / speed);
    return () => clearTimeout(timer);
  }, [isPlaying, year, range.max, speed, onYear]);

  const living = family.people.filter((person) => {
    const { birth, end } = getLife(person);
    return birth !== null && birth <= year && (end === null || end >= year);
  }).length;
  const travelers = useMemo(
    () => family.people.filter((person) => getLife(person).birth !== null),
    [family],
  );
  const follow = (id) => {
    setIsPlaying(false);
    onTraveler(id);
  };
  const news = useMemo(() => {
    // Following someone: only what mattered in their life, told from their side.
    if (traveler) {
      return lifeEvents(traveler, family, regions, locale)
        .filter((event) => event.year <= year && year <= (event.endYear ?? event.year))
        .map((event) => {
          if (event.kind === "history") return { text: event.title, event };
          if (event.person) {
            return { person: event.person, text: t(event.kind, { name: event.person.name }) };
          }
          const key = event.kind === "born" ? "personBorn" : "personDied";
          return { person: traveler, text: t(key, { name: traveler.name }) };
        });
    }
    return [
      ...family.people
        .filter((person) => getYearFromDate(person.birth_day) === year)
        .map((person) => ({ person, text: t("personBorn", { name: person.name }) })),
      ...family.people
        .filter((person) => getYearFromDate(person.death_day) === year)
        .map((person) => ({ person, text: t("personDied", { name: person.name }) })),
      ...family.unions
        .filter((union) => getYearFromDate(union.date) === year)
        .map(({ partners }) => {
          const [left, right] = partners.map((id) => family.byId.get(id));
          return { person: left, text: t("coupleUnion", { left: left.name, right: right.name }) };
        }),
      ...historyBetween(year, year, regions, locale).map((event) => ({ text: event.title, event })),
    ];
  }, [traveler, family, year, regions, locale, t]);

  return (
    <section className="time" aria-label={t("timeTravel")}>
      <div className="time-who">
        {traveler ? (
          <>
            <PersonChip
              person={traveler}
              note={t("age", { age: year - range.min })}
              onClick={() => selectPerson(traveler.id)}
            />
            <button type="button" className="text-button" onClick={() => follow("")}>
              {t("travelEveryone")}
            </button>
          </>
        ) : (
          <PersonFinder
            label={t("travelWith")}
            placeholder={t("travelWith")}
            people={travelers}
            onPick={(person) => follow(person.id)}
          />
        )}
      </div>
      <div className="time-row">
        <button
          type="button"
          className="time-play"
          onClick={() => {
            if (!isPlaying && year >= range.max) onYear(range.min);
            setIsPlaying(!isPlaying);
          }}
          aria-label={isPlaying ? t("pause") : t("play")}
        >
          {isPlaying ? <LuPause /> : <LuPlay />}
        </button>
        <output className="time-year">{year}</output>
        <input
          type="range"
          min={range.min}
          max={range.max}
          value={year}
          aria-label={t("year")}
          style={{ "--fill": `${((year - range.min) / (range.max - range.min || 1)) * 100}%` }}
          onChange={(event) => {
            setIsPlaying(false);
            onYear(Number(event.target.value));
          }}
        />
        <button
          type="button"
          className="text-button"
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          aria-label={`${t("speed")}: ${speed}×`}
        >
          {speed}×
        </button>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t("close")}>
          <LuX />
        </button>
      </div>
      <div className="time-news">
        <strong>{t("livingCount", { count: living })}</strong>
        {news.map(({ person, text, event }) =>
          person ? (
            <button
              key={text}
              type="button"
              className="link-button"
              onClick={() => selectPerson(person.id)}
            >
              {text}
            </button>
          ) : (
            <span key={text}>
              <HistoryEvent event={event} />
            </span>
          ),
        )}
      </div>
    </section>
  );
};
