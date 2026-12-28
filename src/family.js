import { slugifyId } from "../shared/people.js";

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

const byBirth = (left, right) =>
  (left.birth_day || "9999").localeCompare(right.birth_day || "9999") ||
  left.name.localeCompare(right.name);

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
      partners: lookUp(
        children.flatMap((child) => [child.father, child.mother]).filter((other) => other !== id),
      ),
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

  return { people, byId, couples, coupleOfChild, relativesOf, descendantsOf, parentRoleOf, issues };
};
