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

export const CARD = { width: 236, height: 80 };
const PARTNER_GAP = 44;
const SIBLING_GAP = 40;
// Neighbours from different families keep more distance than siblings, and
// families without any relation get a clearly separate part of the canvas.
const FAMILY_GAP = 80;
const TREE_GAP = 280;
const CANVAS_SHAPE = 1.8;
const MAX_STARTS = 12;
const ROW_GAP = 112;
const RAIL_DROP = 18;
const RAIL_STEP = 14;
const BUS_DROP = 38;
const LANE_STEP = 11;
const LANE_CLEARANCE = 30;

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
const spread = (units, wanted, gapBetween) => {
  let start = 0;
  const starts = units.map((unit, index) => {
    if (index) start += units[index - 1].width + gapBetween(units[index - 1], unit);
    return start;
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

// Units (a group of partners, or someone alone) and how they are connected.
const buildUnits = ({ byId, couples, coupleOfChild }) => {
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
  const parentUnit = (id) => {
    const couple = couples.get(coupleOfChild.get(id));
    return couple && unitOf.get(couple.partners[0]);
  };
  units.forEach((unit) => {
    const others = (list) => [...new Set(list)].filter((other) => other && other !== unit);
    unit.parents = others(unit.members.map(parentUnit));
    unit.children = others(
      unit.couples.flatMap((couple) => couple.children).map((id) => unitOf.get(id)),
    );
  });
  return { units, unitOf, parentUnit };
};

// Parents sit right above their children. When a child had to move down to its
// partner's row, everyone it was the only link to moves down with it. Without
// this a long line would run behind the cards of the rows in between.
const closeGaps = (units) => {
  units.forEach((child) =>
    child.parents.forEach((parent) => {
      const gap = child.row - parent.row - 1;
      if (gap <= 0) return;
      const side = new Set([parent]);
      side.forEach((unit) =>
        [...unit.parents, ...unit.children].forEach((other) => {
          if (unit !== parent || other !== child) side.add(other);
        }),
      );
      if (side.has(child)) return;
      side.forEach((unit) => {
        unit.row += gap;
      });
    }),
  );
};

const splitTrees = (units) => {
  const seen = new Set();
  return units.flatMap((start) => {
    if (seen.has(start)) return [];
    const tree = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const unit = queue.pop();
      tree.push(unit);
      [...unit.parents, ...unit.children].forEach((other) => {
        if (seen.has(other)) return;
        seen.add(other);
        queue.push(other);
      });
    }
    return [tree];
  });
};

// Gives families in one row whose horizontal lines would overlap a different
// height each, the way round that makes their lines cross the least.
// Returns how far down the lowest line is.
const assignLanes = (families) => {
  const isInside = (x, { from, to }) => x > from && x < to;
  const overlaps = (a, b) => a.from <= b.to + 12 && b.from <= a.to + 12;
  const crossingsIfAbove = (upper, lower) =>
    upper.ends.filter((x) => isInside(x, lower)).length + (isInside(lower.x, upper) ? 1 : 0);
  const waiting = [...families].sort((a, b) => a.from - b.from);
  const placed = [];
  let depth = 0;
  while (waiting.length) {
    let next = 0;
    let least = Infinity;
    waiting.forEach((family, index) => {
      let cost = 0;
      waiting.forEach((other) => {
        if (other === family || !overlaps(family, other)) return;
        cost += crossingsIfAbove(family, other) - crossingsIfAbove(other, family);
      });
      if (cost < least) {
        least = cost;
        next = index;
      }
    });
    const [family] = waiting.splice(next, 1);
    family.lane = Math.max(
      0,
      ...placed.filter((other) => overlaps(family, other)).map((other) => other.lane + 1),
    );
    placed.push(family);
    family.drop += family.lane * LANE_STEP;
    depth = Math.max(depth, family.drop);
  }
  return depth;
};

// How hard the lines are to follow: crossings, lines behind the cards of
// others, and a little for length.
const tangleOf = (families, units) => {
  const isInside = (x, { from, to }) => x > from && x < to;
  let tangle = 0;
  families.forEach((a) => {
    tangle += (a.to - a.from) / 4000;
    families.forEach((b) => {
      if (a === b || a.unit.row !== b.unit.row) return;
      if (a.lane < b.lane) {
        tangle += a.ends.filter((x) => isInside(x, b)).length + (isInside(b.x, a) ? 1 : 0);
      }
    });
    a.couple.children.forEach((_id, index) => {
      const x = a.ends[index];
      for (const unit of units) {
        if (unit.row > a.unit.row && unit.row < a.childRows[index] && x > unit.x && x < unit.x + unit.width) {
          tangle += 3;
        }
      }
    });
  });
  return tangle;
};

// Left-to-right order of one tree. Everyone reached through the same person
// stays together, so a family is never dealt out between the members of
// another. Families that marry in go to the outer side of the couple, which
// leaves the space between siblings to the siblings.
const orderTree = (start, parentUnit) => {
  const seen = new Set([start]);
  const claim = (units) =>
    units.filter((unit) => {
      if (!unit || seen.has(unit)) return false;
      seen.add(unit);
      return true;
    });
  // Families that end above `unit` fit right next to it; others go around
  // everything that is already there.
  const attach = (order, unit, side, family) => {
    const isAbove = family.every((other) => other.row < unit.row);
    const own = order.indexOf(unit);
    let at = side === "left" ? 0 : order.length;
    if (isAbove) at = side === "left" ? own : own + 1;
    return [...order.slice(0, at), ...family, ...order.slice(at)];
  };

  // How many relatives by marriage a child brings along, not counting the
  // ones who only sit above it.
  const inLawsOf = (child) => {
    const flood = (from, reached) => {
      const queue = [from];
      reached.add(from);
      while (queue.length) {
        const unit = queue.pop();
        [...unit.parents, ...unit.children].forEach((other) => {
          if (seen.has(other) || reached.has(other)) return;
          reached.add(other);
          queue.push(other);
        });
      }
      return reached;
    };
    const descendants = new Set([child]);
    descendants.forEach((unit) =>
      unit.children.forEach((other) => !seen.has(other) && descendants.add(other)),
    );
    let count = 0;
    const counted = new Set(descendants);
    descendants.forEach((unit) =>
      unit.parents.forEach((parent) => {
        if (seen.has(parent) || counted.has(parent)) return;
        const before = counted.size;
        const family = [...flood(parent, counted)].slice(before);
        if (family.some((other) => other.row >= unit.row)) count += family.length;
      }),
    );
    return count;
  };

  // The unit in the middle of its children. The children who bring another
  // family along are the outermost.
  const withChildren = (unit, side) => {
    const children = claim(unit.children).map((child) => ({ child, inLaws: inLawsOf(child) }));
    const left = [];
    const right = [];
    children
      .filter(({ inLaws }) => inLaws)
      .sort((a, b) => a.inLaws - b.inLaws)
      .forEach(({ child }) => {
        const goes = side || (left.length < right.length ? "left" : "right");
        const order = fromParent(child, goes);
        if (goes === "left") left.unshift(...order);
        else right.push(...order);
      });
    const middle = children
      .filter(({ inLaws }) => !inLaws)
      .map(({ child }) => fromParent(child, side || "right"));
    const half = Math.ceil(middle.length / 2);
    return [...left, ...middle.slice(0, half).flat(), unit, ...middle.slice(half).flat(), ...right];
  };

  const fromParent = (unit, side) => {
    const isKnown = unit.members.map((id) => seen.has(parentUnit(id)));
    // Whoever has parents elsewhere stands on the outer side.
    if (unit.members.length === 2 && isKnown[0] !== isKnown[1] && unit.parents.length > 1) {
      if (isKnown[0] !== (side === "right")) {
        unit.members.reverse();
        isKnown.reverse();
      }
    }
    const own = isKnown.indexOf(true);
    const inLaws = unit.members.map((id) => claim([parentUnit(id)])[0]);
    return inLaws.reduce((order, parents, index) => {
      if (!parents) return order;
      const goes = index < own ? "left" : "right";
      return attach(order, unit, goes, fromChild(parents, goes));
    }, withChildren(unit, side));
  };

  // `side` is where this unit lies as seen from the child it was reached from.
  const fromChild = (unit, side) => {
    const above = unit.members.map((id) => claim([parentUnit(id)])[0]);
    const last = unit.members.length - 1;
    return above.reduce((order, parents, index) => {
      if (!parents) return order;
      const goes = last && index <= last / 2 ? "left" : "right";
      return attach(order, unit, goes, fromChild(parents, goes));
    }, withChildren(unit, side));
  };

  return fromChild(start, "");
};

export const layoutFamily = (family) => {
  const { couples, coupleOfChild } = family;
  const { units, unitOf, parentUnit } = buildUnits(family);
  closeGaps(units);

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

  const pullsOf = (unit) => [
    ...unit.members.map((id) => [parentX(id), offsetOf(id)]).filter(([x]) => x !== null),
    ...unit.couples
      .filter((couple) => couple.children.length)
      .map((couple) => [mean(couple.children.map(childX)), meetingOffset(couple)]),
  ];
  const gapBetween = (left, right) =>
    left.parents.some((parent) => right.parents.includes(parent)) ? SIBLING_GAP : FAMILY_GAP;

  const settle = (row) =>
    spread(
      row,
      row.map((unit) => {
        const pulls = pullsOf(unit);
        return pulls.length ? mean(pulls.map(([x, offset]) => x - offset)) : unit.x;
      }),
      gapBetween,
    );

  // Which family the ordering starts from makes a difference, and there is no
  // telling which is best: try some and keep the one with the clearest lines.
  const placeTree = (tree) => {
    const members = new Map(tree.map((unit) => [unit, unit.members]));
    const starts = [...tree]
      .sort((a, b) => b.children.length + b.parents.length - a.children.length - a.parents.length)
      .slice(0, MAX_STARTS);
    let best = null;
    starts.forEach((start) => {
      tree.forEach((unit) => {
        unit.members = [...members.get(unit)];
      });
      const rows = [];
      orderTree(start, parentUnit).forEach((unit) => (rows[unit.row] ||= []).push(unit));
      const filled = rows.filter(Boolean);
      filled.forEach((row) => spread(row, row.map(() => 0), gapBetween));
      for (let sweep = 0; sweep < 20; sweep += 1) {
        [...filled].reverse().forEach(settle);
        filled.forEach(settle);
      }
      const drawn = drawTree(tree, filled);
      if (best && best.tangle <= drawn.tangle) return;
      best = {
        ...drawn,
        places: tree.map((unit) => ({ unit, x: unit.x, y: unit.y, members: unit.members })),
      };
    });
    best.places.forEach(({ unit, ...place }) => Object.assign(unit, place));
    return best;
  };

  const drawTree = (tree, rows) => {
    const left = Math.min(...tree.map((unit) => unit.x));
    const families = [];
    const railsOf = new Map();
    tree.forEach((unit) => {
      let rails = 0;
      unit.couples.forEach((couple) => {
        if (couple.partners.length === 2 && !isTogether(couple)) {
          railsOf.set(couple, rails);
          rails += 1;
        }
        const x = unit.x + meetingOffset(couple);
        const ends = couple.children.map(childX);
        families.push({
          couple,
          unit,
          x,
          drop: BUS_DROP + (rails ? (rails - 1) * RAIL_STEP : 0),
          ends,
          childRows: couple.children.map((id) => unitOf.get(id).row),
          from: Math.min(x, ...ends),
          to: Math.max(x, ...ends),
        });
      });
    });

    // Families whose horizontal lines would overlap each get their own height,
    // and the next row moves down when they need more room.
    let y = 0;
    rows.forEach((row) => {
      const depth = assignLanes(
        families.filter(({ unit, ends }) => ends.length && unit.row === row[0].row),
      );
      row.forEach((unit) => {
        unit.y = y;
      });
      y += CARD.height + Math.max(ROW_GAP, depth + LANE_CLEARANCE);
    });
    return {
      units: tree,
      tangle: tangleOf(families, tree),
      families,
      railsOf,
      left,
      size: tree.reduce((sum, unit) => sum + unit.members.length, 0),
      width: Math.max(...tree.map((unit) => unit.x + unit.width)) - left,
      height: rows.at(-1)[0].y + CARD.height,
    };
  };

  // Every unrelated tree gets its own rectangle: the biggest first, next to
  // each other, and on a new line when the canvas would become too wide.
  const trees = splitTrees(units)
    .map(placeTree)
    .sort((a, b) => b.size - a.size);
  const area = trees.reduce(
    (sum, { width, height }) => sum + (width + TREE_GAP) * (height + TREE_GAP),
    0,
  );
  const maxWidth = Math.max(Math.sqrt(area * CANVAS_SHAPE), ...trees.map(({ width }) => width));
  const positions = new Map();
  const meetings = [];
  const lines = [];
  let nextX = 0;
  let top = 0;
  let shelf = 0;
  trees.forEach((tree) => {
    if (nextX && nextX + tree.width > maxWidth) {
      nextX = 0;
      top += shelf + TREE_GAP;
      shelf = 0;
    }
    const moveX = nextX - tree.left;
    const moveY = top;
    nextX += tree.width + TREE_GAP;
    shelf = Math.max(shelf, tree.height);

    tree.units.forEach((unit) =>
      unit.members.forEach((id) =>
        positions.set(id, {
          x: Math.round(childX(id) - CARD.width / 2 + moveX),
          y: unit.y + moveY,
        }),
      ),
    );
    tree.families.forEach(({ couple, unit, x: meetingX, drop }) => {
      const x = Math.round(meetingX + moveX);
      const y = unit.y + moveY;
      const rail = tree.railsOf.get(couple);
      if (couple.partners.length === 2) {
        const under = rail !== undefined;
        meetings.push({
          id: `meeting-${couple.id}`,
          partners: couple.partners,
          x,
          y: under ? y + CARD.height + RAIL_DROP + rail * RAIL_STEP : y + CARD.height / 2,
        });
        couple.partners.forEach((id) =>
          lines.push({
            id: `${id}>${couple.id}`,
            people: couple.partners,
            source: id,
            target: `meeting-${couple.id}`,
            side: childX(id) + moveX < x ? "left" : "right",
            under,
          }),
        );
      }
      couple.children.forEach((id) =>
        lines.push({
          id: `${couple.id}>${id}`,
          people: [...couple.partners, id],
          child: id,
          source: couple.partners.length === 2 ? `meeting-${couple.id}` : couple.partners[0],
          target: id,
          busY: y + CARD.height + drop,
        }),
      );
    });
  });

  return { positions, meetings, lines };
};
