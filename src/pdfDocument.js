// What the PDF export says, as a pdfmake document. It is meant to be read many
// years from now without this app: everything is written out, and the same data
// is attached as CSV files.
import { peopleCsv, photoRow, photosCsv } from "../shared/export.js";
import { formatDate, formatLifespan, getAgeYears, getLife, getYearFromDate } from "./dates.js";
import { historyBetween, lifeEvents } from "./events.js";
import { byBirth } from "./family.js";
import { CARD, layoutFamily } from "./familyLayout.js";
import { parseRichText } from "../shared/richText.js";
import { formatPhotoDate, sortByDate, sortKey } from "./slideshow.js";
import { familyStats } from "./stats.js";

const INK = "#18241a";
const MUTED = "#566557";
const LINE = "#d5dfd2";
const LEAF = "#2c6e2f";

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const TEXT_WIDTH = A4.width - 2 * MARGIN;
const PORTRAIT = 84;
// Two photos fit on a page.
const PHOTO_HEIGHT = 270;

const plainRows = {
  hLineWidth: (index, node) => (index === 0 || index === node.table.body.length ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => LINE,
  paddingLeft: () => 0,
  paddingRight: () => 10,
  paddingTop: () => 3,
  paddingBottom: () => 3,
};

const toBase64 = (text) => {
  let binary = "";
  new TextEncoder().encode(text).forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
};

const escapeXml = (text) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f]/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const shorten = (text, length) => {
  const chars = [...text];
  return chars.length > length ? `${chars.slice(0, length - 1).join("").trimEnd()}…` : text;
};

// At most two lines, broken between words.
const wrapName = (name, length) => {
  const words = name.split(/\s+/);
  let first = words.shift();
  while (words.length && [...`${first} ${words[0]}`].length <= length) {
    first += ` ${words.shift()}`;
  }
  return [first, words.join(" ")].filter(Boolean).map((line) => shorten(line, length));
};

// The same drawing as on the screen, as vectors: it stays sharp at any size.
export const treeSvg = (family) => {
  const { positions, meetings, lines } = layoutFamily(family);
  const meetingAt = new Map(meetings.map((meeting) => [meeting.id, meeting]));
  const all = [...positions.values()];
  const left = Math.min(...all.map(({ x }) => x)) - 10;
  const top = Math.min(...all.map(({ y }) => y)) - 10;
  const width = Math.max(...all.map(({ x }) => x)) + CARD.width + 10 - left;
  const height = Math.max(...all.map(({ y }) => y)) + CARD.height + 10 - top;

  const paths = lines.map(({ source, target, child, under, busY }) => {
    if (child) {
      const parent = positions.get(source);
      const from = meetingAt.get(source) || {
        x: parent.x + CARD.width / 2,
        y: parent.y + CARD.height,
      };
      const to = positions.get(target);
      const x = to.x + CARD.width / 2;
      // Like on the screen, a child almost under its parents gets a plain line.
      if (Math.abs(from.x - x) < 24) return `M${from.x} ${from.y}V${to.y}`;
      return `M${from.x} ${from.y}V${busY}H${x}V${to.y}`;
    }
    const from = positions.get(source);
    const to = meetingAt.get(target);
    const x = from.x + CARD.width / 2;
    if (under) return `M${x} ${from.y + CARD.height}V${to.y}H${to.x}`;
    return `M${x} ${from.y + CARD.height / 2}H${to.x}`;
  });
  const cards = [...positions].map(([id, { x, y }]) => {
    const person = family.byId.get(id);
    const name = wrapName(person.name, 25);
    const note = [formatLifespan(person), person.birth_place].filter(Boolean).join(" · ");
    const rows = [
      ...name.map((text) => ({ text, size: 15, weight: "bold", color: INK })),
      ...(note ? [{ text: shorten(note, 34), size: 12, weight: "normal", color: MUTED }] : []),
    ];
    const first = y + CARD.height / 2 - (rows.length - 1) * 10 + 5;
    return [
      `<rect x="${x}" y="${y}" width="${CARD.width}" height="${CARD.height}" rx="12" fill="#ffffff" stroke="${LEAF}" stroke-width="1.5"/>`,
      ...rows.map(
        ({ text, size, weight, color }, index) =>
          `<text x="${x + CARD.width / 2}" y="${first + index * 20}" text-anchor="middle" font-family="Roboto" font-size="${size}" font-weight="${weight}" fill="${color}">${escapeXml(text)}</text>`,
      ),
    ].join("");
  });
  return {
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">` +
      `<path d="${paths.join("")}" fill="none" stroke="#7d9a7a" stroke-width="2"/>${cards.join("")}</svg>`,
    isWide: width > height,
  };
};

// `portraits` maps person IDs, and `images` photo IDs, to JPEG data URLs.
// Whatever is not in them could not be read.
export const pdfDocument = ({
  family,
  photos,
  portraits = new Map(),
  images = new Map(),
  regions,
  locale,
  t,
  source = {},
  now = new Date(),
}) => {
  const people = [...family.people].sort(byBirth);
  const album = sortByDate(photos);
  const stats = familyStats(family, photos);
  const names = new Map(people.map(({ id, name }) => [id, name]));
  const personRef = new Map(people.map(({ id }, index) => [id, `person-${index + 1}`]));
  const photoRef = (index) => `photo-${index + 1}`;
  const date = (value) => formatDate(value, locale);
  const exportedOn = t("pdfExported", {
    date: new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(now),
  });

  const nameLink = (id) =>
    personRef.has(id)
      ? { text: names.get(id), linkToDestination: personRef.get(id), color: LEAF }
      : { text: t("pdfNoRecord", { id }) };
  const joined = (parts, separator = ", ") =>
    parts.flatMap((part, index) => (index ? [separator, part] : [part]));
  const withLife = (person) => {
    const life = formatLifespan(person);
    return { text: [nameLink(person.id), life && ` (${life})`].filter(Boolean) };
  };
  const withUnion = (person, partner) => {
    const union = family.unionOf(person.id, partner.id);
    if (!union) return withLife(partner);
    const details = [date(union.date), union.place].filter(Boolean).join(" · ");
    return { text: [withLife(partner), ` (${t("pdfUnion", { details })})`] };
  };
  const chapter = (key, options = {}) => ({
    text: t(key),
    id: `chapter-${key}`,
    style: "chapter",
    pageBreak: "before",
    tocItem: "chapters",
    outline: true,
    outlineId: key,
    ...options,
  });
  const table = (body, widths, options = {}) => ({
    table: { body, widths, dontBreakRows: true },
    layout: plainRows,
    ...options,
  });
  const facts = (rows) =>
    rows
      .filter(([, value]) => value && value.length !== 0)
      .map(([key, value]) => ({
        text: [{ text: `${t(key)}: `, color: MUTED }, value].flat(),
        margin: [0, 1, 0, 1],
      }));

  const birthYears = people
    .map((person) => getYearFromDate(person.birth_day))
    .filter((year) => year !== null);
  const cover = [
    { text: t("title"), style: "title", margin: [0, 190, 0, 8] },
    birthYears.length > 0 && {
      text: `${Math.min(...birthYears)} – ${now.getFullYear()}`,
      style: "subtitle",
    },
    {
      canvas: [{ type: "rect", x: 0, y: 0, w: 72, h: 4, color: LEAF }],
      margin: [0, 22, 0, 22],
    },
    ...facts([
      ["statsPeople", String(stats.people)],
      ["statsGenerations", String(stats.generations)],
      ["photos", String(album.length)],
    ]),
    { text: exportedOn, margin: [0, 22, 0, 4] },
    { text: t("pdfAttached"), color: MUTED },
    {
      text: [
        source.url
          ? { text: t("pdfMadeWith"), link: source.url, color: LEAF }
          : t("pdfMadeWith"),
        source.commit && ` (${source.commit.slice(0, 7)})`,
      ].filter(Boolean),
      color: MUTED,
      margin: [0, 4, 0, 0],
    },
  ].filter(Boolean);

  const contents = [
    { text: t("pdfContents"), style: "chapter", pageBreak: "before" },
    { toc: { id: "chapters", textMargin: [0, 2, 0, 2] } },
    { text: t("statsPeople"), style: "section" },
    { toc: { id: "people", sortBy: "title", sortLocale: locale } },
  ];

  const tree = treeSvg(family);
  const treePage = [
    chapter("pdfTree", { pageOrientation: tree.isWide ? "landscape" : "portrait" }),
    {
      svg: tree.svg,
      fit: tree.isWide
        ? [A4.height - 2 * MARGIN, A4.width - 2 * MARGIN - 50]
        : [TEXT_WIDTH, A4.height - 2 * MARGIN - 50],
      alignment: "center",
    },
  ];

  const photosOf = new Map();
  album.forEach(({ tags, caption }, index) =>
    tags.forEach(({ person_id: id }) => {
      const label = t("pdfPhoto", { number: index + 1 });
      photosOf.set(id, [
        ...(photosOf.get(id) || []),
        {
          text: [
            { text: label, linkToDestination: photoRef(index), color: LEAF },
            caption && `: ${caption}`,
          ].filter(Boolean),
        },
      ]);
    }),
  );

  const describe = (event, person) => {
    if (event.kind === "born") {
      return person.birth_place ? t("bornIn", { place: person.birth_place }) : t("born");
    }
    if (event.kind === "died") return t("died");
    const what = {
      text: t(event.kind, { name: event.person.name }),
      linkToDestination: personRef.get(event.person.id),
      color: LEAF,
    };
    return event.place ? { text: [what, ` · ${event.place}`] } : what;
  };
  const personRecord = (person, index) => {
    const life = getLife(person, now.getFullYear());
    const age = life.isDeceased
      ? person.birth_day && getAgeYears(person.birth_day, person.death_day)
      : life.isAlive && getAgeYears(person.birth_day, now);
    const { partners, siblings, children } = family.relativesOf(person.id);
    const parent = (role) => {
      const id = person[role];
      return id && (family.byId.has(id) ? [withLife(family.byId.get(id))] : [nameLink(id)]);
    };
    const events = lifeEvents(person, family, [], locale);
    const portrait = portraits.get(person.id);
    const header = [
      {
        text: person.name,
        id: personRef.get(person.id),
        style: "person",
        tocItem: "people",
        outline: true,
        outlineParentId: "statsPeople",
      },
      ...facts([
        ["birthDate", date(person.birth_day)],
        ["birthPlace", person.birth_place],
        ["deathDate", date(person.death_day)],
        ["pdfAge", typeof age === "number" && t("years", { count: age })],
        ["father", parent("father")],
        ["mother", parent("mother")],
        ["partners", joined(partners.map((partner) => withUnion(person, partner)))],
        ["siblings", joined(siblings.map(withLife))],
        ["children", joined(children.map(withLife))],
        ["personId", person.id],
        // Other websites may not let us copy the portrait: say where it is.
        [
          "portraitUrl",
          !portrait && /^https?:/i.test(person.avatar_url) && {
            text: person.avatar_url,
            link: person.avatar_url,
            color: LEAF,
          },
        ],
      ]),
    ];
    const divider = {
      canvas: [
        { type: "line", x1: 0, y1: 0, x2: TEXT_WIDTH, y2: 0, lineWidth: 0.5, lineColor: LINE },
      ],
      margin: [0, 16, 0, 14],
    };
    const columns = {
      columns: [
        { width: "*", stack: header },
        ...(portrait ? [{ width: PORTRAIT, image: portrait, fit: [PORTRAIT, PORTRAIT] }] : []),
      ],
      columnGap: 16,
    };
    const appearances = photosOf.get(person.id) || [];
    return [
      { unbreakable: true, stack: index > 0 ? [divider, columns] : [columns] },
      person.info && {
        text: parseRichText(person.info).map(({ text, bold, italic, href }) => ({
          text,
          bold,
          italics: italic,
          ...(href ? { link: href, color: LEAF } : {}),
        })),
        margin: [0, 8, 0, 0],
      },
      events.length > 1 && [
        { text: t("life"), style: "small", headlineLevel: 1 },
        table(
          events.map((event) => [
            date(event.date) || String(event.year),
            describe(event, person),
            {
              text:
                event.kind === "born"
                  ? ""
                  : t("age", { age: getAgeYears(person.birth_day, event.date) ?? event.age }),
              color: MUTED,
              noWrap: true,
            },
          ]),
          [80, "*", "auto"],
        ),
      ],
      appearances.length > 0 && [
        { text: t("photos"), style: "small", headlineLevel: 1 },
        { ul: appearances },
      ],
    ]
      .flat()
      .filter(Boolean);
  };

  // Everything with a known year, the family and the world side by side.
  const moments = [
    ...people.flatMap((person) =>
      [
        ["personBorn", person.birth_day, person.birth_place],
        ["personDied", person.death_day, ""],
      ].map(([key, value, place]) => ({
        year: getYearFromDate(value),
        day: value,
        what: {
          text: [
            {
              text: t(key, { name: person.name }),
              linkToDestination: personRef.get(person.id),
              color: LEAF,
            },
            place && ` · ${place}`,
          ].filter(Boolean),
        },
      })),
    ),
    ...family.unions.map(({ partners: [left, right], date: day, place }) => ({
      year: getYearFromDate(day),
      day,
      what: {
        text: [
          {
            text: t("coupleUnion", { left: names.get(left), right: names.get(right) }),
            linkToDestination: personRef.get(left),
            color: LEAF,
          },
          place && ` · ${place}`,
        ].filter(Boolean),
      },
    })),
    ...album.map((photo, index) => ({
      year: getYearFromDate(sortKey(photo)),
      day: sortKey(photo),
      label: formatPhotoDate(photo.taken_on, locale),
      what: {
        text: [
          {
            text: t("pdfPhoto", { number: index + 1 }),
            linkToDestination: photoRef(index),
            color: LEAF,
          },
          ...[photo.caption, photo.place].filter(Boolean).map((text) => ` · ${text}`),
        ],
      },
    })),
  ].filter(({ year }) => year !== null);
  const years = moments.map(({ year }) => year);
  const history = years.length
    ? historyBetween(Math.min(...years), now.getFullYear(), regions, locale).map((event) => ({
        year: event.year,
        day: String(event.year),
        label: event.endYear ? `${event.year}–${event.endYear}` : String(event.year),
        what: {
          text: event.title,
          italics: true,
          color: MUTED,
          ...(event.article ? { link: event.article.url } : {}),
        },
      }))
    : [];
  const chronology = [...moments, ...history].sort(
    (a, b) => a.year - b.year || a.day.localeCompare(b.day),
  );

  const photoEntry = (photo, index) => {
    const image = images.get(photo.id);
    const middle = ({ box }) => box.x + box.w / 2;
    const placed = photo.tags.filter(({ box }) => box).sort((a, b) => middle(a) - middle(b));
    const unplaced = photo.tags.filter(({ box }) => !box);
    const isOrdered = placed.length > 1;
    const tagged = [
      ...placed.map(({ person_id: id }) => nameLink(id)),
      ...unplaced.map(({ person_id: id }) =>
        isOrdered ? { text: [nameLink(id), ` (${t("tagUnplaced")})`] } : nameLink(id),
      ),
    ];
    return {
      unbreakable: true,
      margin: [0, 0, 0, 22],
      stack: [
        {
          text: t("pdfPhoto", { number: index + 1 }),
          id: photoRef(index),
          style: "small",
          margin: [0, 0, 0, 4],
        },
        image
          ? { image, fit: [TEXT_WIDTH, PHOTO_HEIGHT], margin: [0, 0, 0, 6] }
          : { text: t("pdfPhotoMissing"), italics: true, color: MUTED },
        photo.caption && { text: photo.caption, bold: true },
        ...facts([
          ["photoDate", formatPhotoDate(photo.taken_on, locale)],
          ["photoPlace", photo.place],
          [isOrdered ? "pdfLeftToRight" : "photoPeople", joined(tagged)],
        ]),
      ].filter(Boolean),
    };
  };

  const most = Math.max(1, ...stats.decades.map((entry) => entry.people.length));
  const record = (entry, note) => entry && [nameLink(entry.person.id), ` · ${note}`];
  const inYears = (entry) => record(entry, entry && t("years", { count: entry.age }));
  const counts = (key, entries) =>
    entries.length > 0 && [
      { text: t(key), style: "section" },
      { text: entries.map(({ label, count }) => `${label} (${count})`).join(", ") },
    ];
  const numbers = [
    ...facts([
      ["statsPeople", String(stats.people)],
      ["statsLiving", String(stats.living)],
      ["statsGenerations", String(stats.generations)],
      ["statsCouples", String(stats.couples)],
      ["photos", String(album.length)],
      ["statsAverageAge", stats.averageAge !== null && t("years", { count: stats.averageAge })],
      ["statsLongestLife", inYears(stats.longestLife)],
      ["statsOldest", inYears(stats.oldest)],
      ["statsYoungest", inYears(stats.youngest)],
      [
        "statsMostPhotos",
        record(
          stats.mostPhotographed,
          t("statsPhotoCount", { count: stats.mostPhotographed?.count }),
        ),
      ],
      [
        "statsBiggestFamily",
        stats.biggestFamily && [
          ...joined(stats.biggestFamily.parents.map(({ id }) => nameLink(id))),
          ` · ${t("statsChildCount", { count: stats.biggestFamily.count })}`,
        ],
      ],
    ]),
    stats.decades.length > 0 && [
      { text: t("statsBirths"), style: "section" },
      table(
        stats.decades.map(({ decade, people: born }) => [
          `${decade}–${decade + 9}`,
          { text: String(born.length), alignment: "right" },
          {
            canvas: [
              { type: "rect", x: 0, y: 2, w: (born.length / most) * 330, h: 9, color: LEAF },
            ],
          },
        ]),
        [70, 24, "*"],
      ),
    ],
    counts("statsPlaces", stats.places),
    counts("statsNames", stats.names),
  ];

  // What is not known matters as much to whoever continues the research.
  const gaps = [
    { text: t("statsComplete"), style: "section" },
    ...Object.entries(stats.missing).flatMap(([key, missing]) => [
      {
        text: `${t(key)}: ${t("statsOf", { count: stats.people - missing.length, total: stats.people })}`,
        bold: true,
        headlineLevel: missing.length ? 1 : undefined,
        margin: [0, 6, 0, 2],
      },
      missing.length > 0 && {
        text: [
          { text: `${t("quickMissing", { detail: t(key), count: missing.length })}: `, color: MUTED },
          ...joined(missing.map(({ id }) => nameLink(id))),
        ],
      },
    ]),
    family.issues.length > 0 && [
      {
        text: t("issues", { count: family.issues.length }),
        bold: true,
        margin: [0, 8, 0, 2],
      },
      {
        ul: family.issues.map(({ person, role }) =>
          t("issue", { name: person.name, role: t(role).toLowerCase(), id: person[role] }),
        ),
      },
    ],
  ];

  const csv = (name, text) => ({
    name,
    src: `data:text/csv;base64,${toBase64(text)}`,
    type: "text/csv",
  });
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    language: locale,
    version: "1.7",
    displayTitle: true,
    info: {
      title: t("title"),
      subject: exportedOn,
      creator: "Family Map",
      creationDate: now,
    },
    defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.2, color: INK },
    styles: {
      title: { fontSize: 40, bold: true, color: LEAF },
      subtitle: { fontSize: 18, color: MUTED },
      chapter: { fontSize: 22, bold: true, color: LEAF, margin: [0, 0, 0, 14] },
      section: { fontSize: 14, bold: true, margin: [0, 18, 0, 6] },
      person: { fontSize: 15, bold: true, margin: [0, 0, 0, 4] },
      small: { bold: true, color: LEAF, margin: [0, 10, 0, 3] },
    },
    // No heading stays behind at the bottom of a page.
    pageBreakBefore: (node, { getFollowingNodesOnPage }) =>
      node.headlineLevel === 1 && getFollowingNodesOnPage().length === 0,
    footer: (page, total) =>
      page === 1
        ? null
        : {
            columns: [
              { text: `${t("title")} · ${exportedOn}` },
              { text: `${page} / ${total}`, alignment: "right", width: 80 },
            ],
            fontSize: 8,
            color: MUTED,
            margin: [MARGIN, 18, MARGIN, 0],
          },
    content: [
      ...cover,
      ...contents,
      ...treePage,
      chapter("statsPeople", { pageOrientation: "portrait" }),
      ...people.flatMap(personRecord),
      chronology.length > 0 && [
        chapter("pdfChronology"),
        table(
          chronology.map(({ day, label, what }) => [label || date(day), what]),
          [110, "*"],
        ),
      ],
      album.length > 0 && [chapter("photos"), ...album.map(photoEntry)],
      chapter("stats"),
      ...numbers,
      ...gaps,
    ]
      .flat()
      .filter(Boolean),
    files: {
      people: csv("people.csv", peopleCsv(family.people)),
      photos: csv(
        "photos.csv",
        // There are no image files here: point at the place in this document.
        photosCsv(album.map((photo, index) => photoRow(photo, `#${photoRef(index)}`, names))),
      ),
    },
  };
};
