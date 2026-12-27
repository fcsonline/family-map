// People who share partners (e.g. someone who remarried) form one group that
// is laid out side by side, so each person appears once, next to their partners.
export const buildPartnerGroups = (coupleById) => {
  const partnersOf = new Map();
  const couplesOf = new Map();
  coupleById.forEach((couple) => {
    couple.partners.forEach((id) => {
      couplesOf.set(id, [...(couplesOf.get(id) || []), couple]);
      const others = couple.partners.filter((partnerId) => partnerId !== id);
      partnersOf.set(id, [...(partnersOf.get(id) || []), ...others]);
    });
  });

  const seen = new Set();
  const groups = [];
  partnersOf.forEach((_partners, startId) => {
    if (seen.has(startId)) return;
    const members = [];
    const queue = [startId];
    seen.add(startId);
    while (queue.length) {
      const id = queue.shift();
      members.push(id);
      partnersOf.get(id).forEach((partnerId) => {
        if (seen.has(partnerId)) return;
        seen.add(partnerId);
        queue.push(partnerId);
      });
    }
    const couples = [...new Set(members.flatMap((id) => couplesOf.get(id)))];
    groups.push({ members: orderMembers(members, couples, partnersOf), couples });
  });
  return groups;
};

// The most-married person goes in the middle: first partner on the left, the
// rest on the right, and partners of partners further out on the same side.
const orderMembers = (members, couples, partnersOf) => {
  if (members.length <= 2) {
    return couples.find((couple) => couple.partners.length === 2)?.partners || members;
  }
  const hub = members.reduce((best, id) =>
    partnersOf.get(id).length > partnersOf.get(best).length ? id : best,
  );
  const order = [hub];
  const placed = new Set(order);
  const extend = (id, side) => {
    partnersOf.get(id).forEach((partnerId) => {
      if (placed.has(partnerId)) return;
      placed.add(partnerId);
      const target = side || (order[0] === hub ? "left" : "right");
      if (target === "left") order.unshift(partnerId);
      else order.push(partnerId);
      extend(partnerId, target);
    });
  };
  extend(hub, "");
  return order;
};

// Everyone in a group shares a row, so children must sit below the whole group.
// Contradictory data (someone married to their own descendant) never settles;
// in that case keep the generations we were given.
export const alignGenerations = (peopleById, groups, baseGenerations) => {
  const generations = new Map(baseGenerations);
  for (let pass = 0; pass <= peopleById.size; pass += 1) {
    let changed = false;
    const raise = (id, value) => {
      if (value > (generations.get(id) ?? 0)) {
        generations.set(id, value);
        changed = true;
      }
    };
    groups.forEach(({ members }) => {
      const row = Math.max(...members.map((id) => generations.get(id) ?? 0));
      members.forEach((id) => raise(id, row));
    });
    peopleById.forEach((person) => {
      [person.father, person.mother].forEach((parentId) => {
        if (peopleById.has(parentId)) {
          raise(person.id, generations.get(parentId) + 1);
        }
      });
    });
    if (!changed) return generations;
  }
  return new Map(baseGenerations);
};
