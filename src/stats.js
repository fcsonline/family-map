import { getAgeYears, getLife, getYearFromDate } from "./dates.js";
import { fold } from "./family.js";

// How many generations the longest line of descent has.
const countGenerations = (family) => {
  const depths = new Map();
  const depthOf = (id) => {
    if (depths.has(id)) return depths.get(id);
    depths.set(id, 0); // Stops records that loop back to themselves.
    const { father, mother } = family.byId.get(id);
    const parents = [father, mother].filter((parent) => family.byId.has(parent));
    const depth = 1 + Math.max(0, ...parents.map(depthOf));
    depths.set(id, depth);
    return depth;
  };
  return family.people.reduce((most, person) => Math.max(most, depthOf(person.id)), 0);
};

// Groups by text, ignoring accents and capitals; the most frequent first.
const countBy = (values) => {
  const groups = new Map();
  values.filter(Boolean).forEach((value) => {
    const key = fold(value);
    const group = groups.get(key) || { label: value, count: 0 };
    group.count += 1;
    groups.set(key, group);
  });
  return [...groups.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
};

const top = (entries, valueOf) =>
  entries.reduce(
    (best, entry) => (valueOf(entry) > (best ? valueOf(best) : 0) ? entry : best),
    null,
  );

export const familyStats = (family, photos) => {
  const { people, byId } = family;
  const living = people.filter((person) => getLife(person).isAlive);
  const lives = people
    .filter((person) => person.birth_day && person.death_day)
    .map((person) => ({ person, age: getAgeYears(person.birth_day, person.death_day) }))
    .filter(({ age }) => age !== null);
  const ages = living
    .map((person) => ({ person, age: getAgeYears(person.birth_day) }))
    .filter(({ age }) => age !== null)
    .sort((a, b) => a.person.birth_day.localeCompare(b.person.birth_day));

  const photosOf = new Map();
  const shownPhotos = photos.filter((photo) => {
    const known = photo.tags.filter((tag) => byId.has(tag.person_id));
    known.forEach(({ person_id: id }) => photosOf.set(id, (photosOf.get(id) || 0) + 1));
    return known.length > 0;
  });
  const [mostPhotographed, photoCount] =
    top([...photosOf], ([, count]) => count) || [];

  const couples = [...family.couples.values()].filter(({ partners }) => partners.length === 2);
  const biggest = top([...family.couples.values()], ({ children }) => children.length);

  const bornIn = new Map();
  people.forEach((person) => {
    const year = getYearFromDate(person.birth_day);
    if (year === null) return;
    const decade = Math.floor(year / 10) * 10;
    bornIn.set(decade, [...(bornIn.get(decade) || []), person]);
  });
  const decades = [];
  if (bornIn.size) {
    const last = Math.max(...bornIn.keys());
    for (let decade = Math.min(...bornIn.keys()); decade <= last; decade += 10) {
      decades.push({ decade, people: bornIn.get(decade) || [] });
    }
  }

  const missing = (isPresent) => people.filter((person) => !isPresent(person));
  return {
    people: people.length,
    living: living.length,
    generations: countGenerations(family),
    couples: couples.length,
    photos: shownPhotos.length,
    averageAge: lives.length
      ? Math.round(lives.reduce((sum, { age }) => sum + age, 0) / lives.length)
      : null,
    longestLife: top(lives, ({ age }) => age),
    oldest: ages[0] || null,
    youngest: ages.length > 1 ? ages.at(-1) : null,
    // Being in a single photo is no record.
    mostPhotographed: photoCount > 1
      ? { person: byId.get(mostPhotographed), count: photoCount }
      : null,
    biggestFamily: biggest && {
      parents: biggest.partners.map((id) => byId.get(id)),
      count: biggest.children.length,
    },
    decades,
    places: countBy(people.map((person) => person.birth_place.trim())),
    names: countBy(people.map((person) => person.name.trim().split(/\s+/)[0])).filter(
      ({ count }) => count > 1,
    ),
    missing: {
      birthDate: missing((person) => person.birth_day),
      birthPlace: missing((person) => person.birth_place),
      portrait: missing((person) => person.avatar_url),
      description: missing((person) => person.info),
      photos: missing((person) => photosOf.has(person.id)),
    },
  };
};
