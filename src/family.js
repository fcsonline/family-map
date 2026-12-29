import { readUnions, slugifyId, splitIds } from "../shared/people.js";

// Who is related to whom.
export const fold = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export const searchPeople = (people, term) => {
  const words = fold(term).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return people.filter((person) => {
    const name = fold(person.name);
    return words.every((word) => name.includes(word));
  });
};

// Details the quick editor goes through, and where each one is stored.
export const DETAILS = {
  birthDate: "birth_day",
  birthPlace: "birth_place",
  portrait: "avatar_url",
  description: "info",
};

// `detail` is a key of DETAILS, "any" for people missing at least one, or "all".
export const peopleToFill = (people, detail) => {
  if (detail === "all") return people;
  const fields = detail === "any" ? Object.values(DETAILS) : [DETAILS[detail]];
  return people.filter((person) => fields.some((field) => !person[field]));
};

// An ID made from the name that nobody uses yet.
export const freeId = (byId, name) => {
  const base = slugifyId(name) || "person";
  let id = base;
  for (let suffix = 2; byId.has(id); suffix += 1) id = `${base}-${suffix}`;
  return id;
};

export const byBirth = (left, right) =>
  (left.birth_day || "9999").localeCompare(right.birth_day || "9999") ||
  left.name.localeCompare(right.name);

// Every place written down, to suggest them while typing.
export const knownPlaces = (family) =>
  [
    ...new Set([
      ...family.people.map((person) => person.birth_place),
      ...family.unions.map((union) => union.place),
    ]),
  ]
    .filter(Boolean)
    .sort();

const coupleId = (left, right) => [left, right].sort().join("__");

export const buildFamily = (people) => {
  const byId = new Map(people.map((person) => [person.id, person]));
  const childrenOf = new Map();
  const couples = new Map();
  const coupleOfChild = new Map();

  [...people].sort(byBirth).forEach((person) => {
    const partners = [...new Set([person.father, person.mother])].filter((id) => byId.has(id));
    if (!partners.length) return;
    partners.forEach((id) => childrenOf.set(id, [...(childrenOf.get(id) || []), person.id]));
    const id = [...partners].sort().join("__");
    if (!couples.has(id)) {
      partners.sort((left, right) => byId.get(left).name.localeCompare(byId.get(right).name));
      couples.set(id, { id, partners, children: [] });
    }
    couples.get(id).children.push(person.id);
    coupleOfChild.set(person.id, id);
  });

  // Partners written down on either of the two records count for both.
  const declaredOf = new Map();
  const declare = (id, partner) =>
    declaredOf.set(id, new Set([...(declaredOf.get(id) || []), partner]));
  people.forEach((person) =>
    splitIds(person.partners).forEach((partner) => {
      if (partner === person.id || !byId.has(partner)) return;
      declare(person.id, partner);
      declare(partner, person.id);
      const partners = [person.id, partner].sort();
      const id = partners.join("__");
      if (couples.has(id)) return;
      partners.sort((left, right) => byId.get(left).name.localeCompare(byId.get(right).name));
      couples.set(id, { id, partners, children: [] });
    }),
  );
  const declaredPartnersOf = (id) => [...(declaredOf.get(id) || [])];

  // When and where couples joined. Either of the two records may tell; details
  // about people who are not a couple (any more) are left out.
  const unionByCouple = new Map();
  people.forEach((person) =>
    readUnions(person.unions).forEach(({ partner, date, place }) => {
      const id = coupleId(person.id, partner);
      if (!couples.has(id) || unionByCouple.has(id)) return;
      unionByCouple.set(id, { partners: couples.get(id).partners, date, place });
    }),
  );
  const unions = [...unionByCouple.values()];
  const unionOf = (left, right) => unionByCouple.get(coupleId(left, right)) || null;
  const haveChildren = (left, right) =>
    Boolean(couples.get(coupleId(left, right))?.children.length);

  const lookUp = (ids) =>
    [...new Set(ids)].map((id) => byId.get(id)).filter(Boolean);

  const relativesOf = (id) => {
    const person = byId.get(id);
    if (!person) return { father: null, mother: null, partners: [], siblings: [], children: [] };
    const children = lookUp(childrenOf.get(id) || []);
    const parents = [person.father, person.mother].filter(Boolean);
    return {
      father: byId.get(person.father) || null,
      mother: byId.get(person.mother) || null,
      partners: lookUp([
        ...children
          .flatMap((child) => [child.father, child.mother])
          .filter((other) => other !== id),
        ...declaredPartnersOf(id),
      ]),
      siblings: lookUp(parents.flatMap((parent) => childrenOf.get(parent) || []))
        .filter((sibling) => sibling.id !== id)
        .sort(byBirth),
      children,
    };
  };

  const descendantsOf = (id) => {
    const found = new Set();
    const queue = [id];
    while (queue.length) {
      (childrenOf.get(queue.pop()) || []).forEach((child) => {
        if (found.has(child)) return;
        found.add(child);
        queue.push(child);
      });
    }
    return found;
  };

  // Everyone except the person and their direct line, up and down.
  const partnerOptionsOf = (id) => {
    const excluded = descendantsOf(id).add(id);
    const queue = [id];
    const seen = new Set(queue);
    while (queue.length) {
      const person = byId.get(queue.pop());
      [person?.father, person?.mother].forEach((parent) => {
        if (!byId.has(parent) || seen.has(parent)) return;
        seen.add(parent);
        excluded.add(parent);
        queue.push(parent);
      });
    }
    return people.filter((person) => !excluded.has(person.id));
  };

  // Which parent this person is recorded as, or "" when nobody lists them yet.
  const parentRoleOf = (id) => {
    const child = byId.get(childrenOf.get(id)?.[0]);
    if (!child) return "";
    return child.mother === id ? "mother" : "father";
  };

  const issues = people.flatMap((person) =>
    ["father", "mother"]
      .filter((role) => person[role] && !byId.has(person[role]))
      .map((role) => ({ person, role })),
  );

  return {
    people,
    byId,
    couples,
    coupleOfChild,
    relativesOf,
    declaredPartnersOf,
    unions,
    unionOf,
    haveChildren,
    partnerOptionsOf,
    descendantsOf,
    parentRoleOf,
    issues,
  };
};
