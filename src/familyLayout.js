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

export const CARD = { width: 236, height: 92 };
const PARTNER_GAP = 44;
const UNIT_GAP = 40;
const ROW_HEIGHT = CARD.height + 112;
const RAIL_DROP = 18;
const RAIL_STEP = 14;
const BUS_DROP = 38;
const LANE_STEP = 11;
const MAX_LANES = 6;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

const baseGenerations = (byId) => {
  const generations = new Map();
  const visiting = new Set();
  const resolve = (id) => {
    if (!byId.has(id) || visiting.has(id)) return 0;
    if (generations.has(id)) return generations.get(id);
    visiting.add(id);
    const { father, mother } = byId.get(id);
    const generation = father || mother ? 1 + Math.max(resolve(father), resolve(mother)) : 0;
    visiting.delete(id);
    generations.set(id, generation);
    return generation;
  };
  byId.forEach((_person, id) => resolve(id));
  return generations;
};

// Closest positions to `wanted` that keep the order and never overlap
// (least squares, solved by merging neighbours that push on each other).
const spread = (units, wanted) => {
  let start = 0;
  const starts = units.map((unit) => {
    const value = start;
    start += unit.width + UNIT_GAP;
    return value;
  });
  const blocks = [];
  units.forEach((_unit, index) => {
    let block = { sum: wanted[index] - starts[index], count: 1 };
    while (blocks.length && blocks.at(-1).sum / blocks.at(-1).count > block.sum / block.count) {
      const previous = blocks.pop();
      block = { sum: previous.sum + block.sum, count: previous.count + block.count };
    }
    blocks.push(block);
  });
  let index = 0;
  blocks.forEach((block) => {
    for (let step = 0; step < block.count; step += 1) {
      units[index].x = starts[index] + block.sum / block.count;
      index += 1;
    }
  });
};

export const layoutFamily = ({ byId, couples, coupleOfChild }) => {
  const groups = buildPartnerGroups(couples);
  const generations = alignGenerations(byId, groups, baseGenerations(byId));
  const unitOf = new Map();
  const addUnit = (members, unitCouples) => {
    const unit = {
      members,
      couples: unitCouples,
      row: Math.max(...members.map((id) => generations.get(id) ?? 0)),
      width: members.length * CARD.width + (members.length - 1) * PARTNER_GAP,
      x: 0,
    };
    members.forEach((id) => unitOf.set(id, unit));
    return unit;
  };
  const units = groups.map((group) => addUnit([...group.members], group.couples));
  byId.forEach((_person, id) => {
    if (!unitOf.has(id)) units.push(addUnit([id], []));
  });

  const offsetOf = (id) =>
    unitOf.get(id).members.indexOf(id) * (CARD.width + PARTNER_GAP) + CARD.width / 2;
  // Couples who sit together meet in the gap between them. Others meet in the
  // gap next to the outer partner, below the row.
  const meetingOffset = (couple) => {
    if (couple.partners.length === 1) return offsetOf(couple.partners[0]);
    return Math.max(...couple.partners.map(offsetOf)) - (CARD.width + PARTNER_GAP) / 2;
  };
  const isTogether = (couple) =>
    couple.partners.length === 2 &&
    Math.abs(offsetOf(couple.partners[0]) - offsetOf(couple.partners[1])) <
      CARD.width + PARTNER_GAP + 1;
  const parentX = (id) => {
    const couple = couples.get(coupleOfChild.get(id));
    return couple ? unitOf.get(couple.partners[0]).x + meetingOffset(couple) : null;
  };
  const childX = (id) => unitOf.get(id).x + offsetOf(id);

  // Start from a walk through the family so relatives begin near each other.
  const rows = [];
  const seen = new Set();
  const stack = [...units].sort((left, right) => right.row - left.row);
  while (stack.length) {
    const unit = stack.pop();
    if (seen.has(unit)) continue;
    seen.add(unit);
    (rows[unit.row] ||= []).push(unit);
    unit.members.forEach((id) => {
      const couple = couples.get(coupleOfChild.get(id));
      if (couple) stack.push(unitOf.get(couple.partners[0]));
    });
    unit.couples
      .flatMap((couple) => couple.children)
      .reverse()
      .forEach((id) => stack.push(unitOf.get(id)));
  }
  const filledRows = rows.filter(Boolean);
  filledRows.forEach((row) => spread(row, row.map((_unit, index) => index * CARD.width)));

  const birthOf = (unit) =>
    unit.members
      .filter((id) => coupleOfChild.has(id))
      .map((id) => byId.get(id).birth_day || "9999")
      .sort()[0] || "";
  const pullsUp = (unit) =>
    unit.members.map((id) => [parentX(id), offsetOf(id)]).filter(([x]) => x !== null);
  const pullsDown = (unit) =>
    unit.couples
      .filter((couple) => couple.children.length)
      .map((couple) => [mean(couple.children.map(childX)), meetingOffset(couple)]);
  const settle = (row, pullsOf, reorder) => {
    if (reorder) {
      const keys = new Map(
        row.map((unit) => {
          const pulls = pullsOf(unit);
          return [unit, pulls.length ? mean(pulls.map(([x]) => x)) : unit.x + unit.width / 2];
        }),
      );
      row.sort(
        (left, right) =>
          Math.round(keys.get(left) - keys.get(right)) ||
          birthOf(left).localeCompare(birthOf(right)),
      );
      // Turn a group around when each side's parents are on the other side.
      row.forEach((unit) => {
        const first = parentX(unit.members[0]);
        const last = parentX(unit.members.at(-1));
        if (unit.members.length > 1 && first !== null && last !== null && first > last) {
          unit.members.reverse();
        }
      });
    }
    spread(
      row,
      row.map((unit) => {
        const pulls = pullsOf(unit);
        return pulls.length ? mean(pulls.map(([x, offset]) => x - offset)) : unit.x;
      }),
    );
  };

  for (let sweep = 0; sweep < 8; sweep += 1) {
    [...filledRows].reverse().forEach((row) => settle(row, pullsDown, true));
    filledRows.forEach((row) => settle(row, pullsUp, true));
  }
  const pullsBoth = (unit) => [...pullsUp(unit), ...pullsDown(unit)];
  for (let sweep = 0; sweep < 40; sweep += 1) {
    [...filledRows].reverse().forEach((row) => settle(row, pullsBoth, false));
    filledRows.forEach((row) => settle(row, pullsBoth, false));
  }

  const left = units.length ? Math.min(...units.map((unit) => unit.x)) : 0;
  const positions = new Map();
  const meetings = [];
  const lines = [];
  const families = [];
  units.forEach((unit) => {
    const y = unit.row * ROW_HEIGHT;
    unit.members.forEach((id) =>
      positions.set(id, { x: Math.round(childX(id) - CARD.width / 2 - left), y }),
    );
    let rails = 0;
    unit.couples.forEach((couple) => {
      const x = Math.round(unit.x + meetingOffset(couple) - left);
      const bottom = y + CARD.height;
      let from = bottom;
      if (couple.partners.length === 2) {
        const together = isTogether(couple);
        from = together ? y + CARD.height / 2 : bottom + RAIL_DROP + rails * RAIL_STEP;
        if (!together) rails += 1;
        meetings.push({ id: `meeting-${couple.id}`, partners: couple.partners, x, y: from });
        couple.partners.forEach((id) =>
          lines.push({
            id: `${id}>${couple.id}`,
            people: couple.partners,
            source: id,
            target: `meeting-${couple.id}`,
            side: childX(id) - left < x ? "left" : "right",
            under: !together,
          }),
        );
      }
      const ends = couple.children.map((id) => childX(id) - left);
      families.push({
        couple,
        row: unit.row,
        x,
        floor: bottom + BUS_DROP + (rails ? (rails - 1) * RAIL_STEP : 0),
        from: Math.min(x, ...ends),
        to: Math.max(x, ...ends),
      });
    });
  });

  // Families whose horizontal lines would overlap each get their own height.
  const laneEnds = new Map();
  families
    .sort((a, b) => a.from - b.from)
    .forEach(({ couple, row, floor, from, to }) => {
      const ends = laneEnds.get(row) || [];
      laneEnds.set(row, ends);
      let lane = ends.findIndex((end) => end + 12 < from);
      if (lane === -1) lane = ends.length;
      ends[lane] = to;
      couple.children.forEach((id) =>
        lines.push({
          id: `${couple.id}>${id}`,
          people: [...couple.partners, id],
          child: id,
          source:
            couple.partners.length === 2 ? `meeting-${couple.id}` : couple.partners[0],
          target: id,
          busY: floor + (lane % MAX_LANES) * LANE_STEP,
        }),
      );
    });

  return { positions, meetings, lines };
};
