import { getLife, getYearFromDate } from "./dates.js";
import { wikipediaLink } from "./wikipedia.js";

// Articles for these are in wikipedia.js.
// [region, start, end (or null), English, Spanish, Catalan, Portuguese]
const HISTORY = [
  ["world", 1789, null, "French Revolution", "Revolución francesa", "Revolució Francesa", "Revolução Francesa"],
  ["world", 1815, null, "Battle of Waterloo", "Batalla de Waterloo", "Batalla de Waterloo", "Batalha de Waterloo"],
  ["world", 1848, null, "Revolutions across Europe", "Revoluciones en toda Europa", "Revolucions arreu d'Europa", "Revoluções por toda a Europa"],
  ["world", 1869, null, "Suez Canal opens", "Se abre el canal de Suez", "S'obre el canal de Suez", "Abertura do Canal de Suez"],
  ["world", 1876, null, "Bell patents the telephone", "Bell patenta el teléfono", "Bell patenta el telèfon", "Bell patenteia o telefone"],
  ["world", 1889, null, "Eiffel Tower opens", "Se inaugura la torre Eiffel", "S'inaugura la torre Eiffel", "Inauguração da Torre Eiffel"],
  ["world", 1895, null, "First public film screening, in Paris", "Primera proyección pública de cine, en París", "Primera projecció pública de cinema, a París", "Primeira exibição pública de cinema, em Paris"],
  ["world", 1903, null, "The Wright brothers fly", "Vuelo de los hermanos Wright", "Vol dels germans Wright", "Voo dos irmãos Wright"],
  ["world", 1912, null, "The Titanic sinks", "Se hunde el Titanic", "S'enfonsa el Titanic", "O Titanic afunda"],
  ["world", 1914, 1918, "First World War", "Primera Guerra Mundial", "Primera Guerra Mundial", "Primeira Guerra Mundial"],
  ["world", 1917, null, "Russian Revolution", "Revolución rusa", "Revolució Russa", "Revolução Russa"],
  ["world", 1918, 1920, "Influenza pandemic", "Pandemia de gripe", "Pandèmia de grip", "Pandemia de gripe"],
  ["world", 1929, null, "Wall Street crash", "Crac de la bolsa de Nueva York", "Crac de la borsa de Nova York", "Quebra da bolsa de Nova York"],
  ["world", 1939, 1945, "Second World War", "Segunda Guerra Mundial", "Segona Guerra Mundial", "Segunda Guerra Mundial"],
  ["world", 1945, null, "United Nations founded", "Fundación de las Naciones Unidas", "Fundació de les Nacions Unides", "Fundação das Nações Unidas"],
  ["world", 1957, null, "Sputnik, the first satellite", "Sputnik, el primer satélite", "Sputnik, el primer satèl·lit", "Sputnik, o primeiro satélite"],
  ["world", 1961, null, "Berlin Wall goes up", "Se levanta el Muro de Berlín", "S'aixeca el Mur de Berlín", "Construção do Muro de Berlim"],
  ["world", 1969, null, "First people on the Moon", "Primeras personas en la Luna", "Primeres persones a la Lluna", "Primeiras pessoas na Lua"],
  ["world", 1973, null, "Oil crisis", "Crisis del petróleo", "Crisi del petroli", "Crise do petróleo"],
  ["world", 1986, null, "Chernobyl disaster", "Accidente de Chernóbil", "Accident de Txernòbil", "Acidente de Chernobyl"],
  ["world", 1989, null, "Berlin Wall falls", "Cae el Muro de Berlín", "Cau el Mur de Berlín", "Queda do Muro de Berlim"],
  ["world", 1991, null, "The World Wide Web opens to the public", "La World Wide Web se abre al público", "La World Wide Web s'obre al públic", "A World Wide Web se abre ao público"],
  ["world", 2001, null, "September 11 attacks", "Atentados del 11 de septiembre", "Atemptats de l'11 de setembre", "Ataques de 11 de setembro"],
  ["world", 2007, null, "The first iPhone", "El primer iPhone", "El primer iPhone", "O primeiro iPhone"],
  ["world", 2008, null, "Global financial crisis", "Crisis financiera mundial", "Crisi financera mundial", "Crise financeira mundial"],
  ["world", 2020, 2023, "Covid-19 pandemic", "Pandemia de covid-19", "Pandèmia de covid-19", "Pandemia de covid-19"],
  ["world", 2022, null, "Russia invades Ukraine", "Rusia invade Ucrania", "Rússia envaeix Ucraïna", "Rússia invade a Ucrânia"],

  ["spain", 1808, 1814, "Peninsular War", "Guerra de la Independencia", "Guerra del Francès", "Guerra Peninsular"],
  ["spain", 1812, null, "Constitution of Cádiz", "Constitución de Cádiz", "Constitució de Cadis", "Constituição de Cádis"],
  ["spain", 1868, null, "Glorious Revolution", "Revolución Gloriosa", "Revolució Gloriosa", "Revolução Gloriosa"],
  ["spain", 1873, 1874, "First Spanish Republic", "Primera República", "Primera República", "Primeira República Espanhola"],
  ["spain", 1898, null, "Spain loses Cuba, Puerto Rico and the Philippines", "España pierde Cuba, Puerto Rico y Filipinas", "Espanya perd Cuba, Puerto Rico i les Filipines", "A Espanha perde Cuba, Porto Rico e Filipinas"],
  ["spain", 1923, 1930, "Dictatorship of Primo de Rivera", "Dictadura de Primo de Rivera", "Dictadura de Primo de Rivera", "Ditadura de Primo de Rivera"],
  ["spain", 1931, null, "Second Spanish Republic proclaimed", "Proclamación de la Segunda República", "Proclamació de la Segona República", "Proclamação da Segunda República Espanhola"],
  ["spain", 1936, 1939, "Spanish Civil War", "Guerra Civil", "Guerra Civil", "Guerra Civil Espanhola"],
  ["spain", 1939, 1975, "Franco dictatorship", "Dictadura de Franco", "Dictadura de Franco", "Ditadura de Franco"],
  ["spain", 1977, null, "First democratic elections since the war", "Primeras elecciones democráticas desde la guerra", "Primeres eleccions democràtiques des de la guerra", "Primeiras eleições democráticas desde a guerra"],
  ["spain", 1978, null, "Spanish Constitution", "Constitución española", "Constitució espanyola", "Constituição espanhola"],
  ["spain", 1981, null, "23-F coup attempt", "Intento de golpe de Estado del 23-F", "Intent de cop d'estat del 23-F", "Tentativa de golpe de 23-F"],
  ["spain", 1986, null, "Spain joins the European Community", "España entra en la Comunidad Europea", "Espanya entra a la Comunitat Europea", "A Espanha entra na Comunidade Europeia"],
  ["spain", 2002, null, "Euro coins and notes arrive", "Llegan las monedas y los billetes de euro", "Arriben les monedes i els bitllets d'euro", "Chegam as moedas e notas de euro"],
  ["spain", 2004, null, "Madrid train bombings", "Atentados del 11-M en Madrid", "Atemptats de l'11-M a Madrid", "Atentados de 11 de março em Madri"],
  ["spain", 2010, null, "Spain wins the football World Cup", "España gana el Mundial de fútbol", "Espanya guanya el Mundial de futbol", "A Espanha vence a Copa do Mundo"],

  ["catalonia", 1848, null, "Barcelona–Mataró railway opens", "Se inaugura el tren Barcelona–Mataró", "S'inaugura el tren Barcelona–Mataró", "Inauguração da ferrovia Barcelona–Mataró"],
  ["catalonia", 1888, null, "Barcelona Universal Exposition", "Exposición Universal de Barcelona", "Exposició Universal de Barcelona", "Exposição Universal de Barcelona"],
  ["catalonia", 1909, null, "Tragic Week in Barcelona", "Semana Trágica de Barcelona", "Setmana Tràgica de Barcelona", "Semana Trágica de Barcelona"],
  ["catalonia", 1914, null, "Commonwealth of Catalonia created", "Se crea la Mancomunidad de Cataluña", "Es crea la Mancomunitat de Catalunya", "Criação da Mancomunidade da Catalunha"],
  ["catalonia", 1929, null, "Barcelona International Exposition", "Exposición Internacional de Barcelona", "Exposició Internacional de Barcelona", "Exposição Internacional de Barcelona"],
  ["catalonia", 1932, null, "Catalan Statute of Autonomy", "Estatuto de Autonomía de Cataluña", "Estatut d'Autonomia de Catalunya", "Estatuto de Autonomia da Catalunha"],
  ["catalonia", 1979, null, "Catalan autonomy restored by statute", "Nuevo Estatuto de Autonomía de Cataluña", "Nou Estatut d'Autonomia de Catalunya", "Novo Estatuto de Autonomia da Catalunha"],
  ["catalonia", 1992, null, "Barcelona Olympic Games", "Juegos Olímpicos de Barcelona", "Jocs Olímpics de Barcelona", "Jogos Olímpicos de Barcelona"],
  ["catalonia", 2017, null, "Catalan independence referendum", "Referéndum de independencia de Cataluña", "Referèndum d'independència de Catalunya", "Referendo de independência da Catalunha"],
];

export const REGIONS = ["world", "spain", "catalonia"];
export const LOCALES = ["en-US", "es-ES", "ca-ES", "pt-BR"];

export const historyBetween = (from, to, regions, locale) => {
  const column = 3 + Math.max(0, LOCALES.indexOf(locale));
  return HISTORY.filter(
    ([region, start, end]) => regions.includes(region) && (end ?? start) >= from && start <= to,
  ).map(([region, start, end, ...names]) => ({
    kind: "history",
    region,
    year: start,
    endYear: end,
    title: names[column - 3],
    article: wikipediaLink(names[0], column - 3),
  }));
};

// Everything that happened in someone's lifetime: their own milestones, their
// close family's, and history. Ages are the ones they turned that year.
export const lifeEvents = (person, family, regions, locale) => {
  const life = getLife(person);
  if (life.birth === null) return [];
  const last = life.end ?? life.birth + 90;
  const { father, mother, partners, siblings, children } = family.relativesOf(person.id);
  const events = [{ kind: "born", year: life.birth, date: person.birth_day }];

  const addRelatives = (relatives, kind, field) =>
    relatives.filter(Boolean).forEach((relative) => {
      const year = getYearFromDate(relative[field]);
      if (year === null || year < life.birth || year > last) return;
      if (kind === "siblingBorn" && relative[field] <= person.birth_day) return;
      events.push({ kind, year, date: relative[field], person: relative });
    });
  addRelatives(siblings, "siblingBorn", "birth_day");
  addRelatives(children, "childBorn", "birth_day");
  addRelatives([father, mother], "parentDied", "death_day");
  partners.forEach((partner) => {
    const { date = "", place = "" } = family.unionOf(person.id, partner.id) || {};
    const year = getYearFromDate(date);
    if (year === null || year < life.birth || year > last) return;
    events.push({ kind: "union", year, date, place, person: partner });
  });
  addRelatives(partners, "partnerDied", "death_day");
  addRelatives(siblings, "siblingDied", "death_day");
  addRelatives(children, "childDied", "death_day");
  if (life.death !== null) {
    events.push({ kind: "died", year: life.death, date: person.death_day });
  }
  events.push(...historyBetween(life.birth, last, regions, locale));

  const rank = { born: 0, died: 3, history: 1 };
  return events
    .sort(
      (a, b) =>
        Math.max(a.year, life.birth) - Math.max(b.year, life.birth) ||
        (rank[a.kind] ?? 2) - (rank[b.kind] ?? 2) ||
        (a.date || "").localeCompare(b.date || ""),
    )
    .map((event) => ({
      ...event,
      age: Math.max(event.year, life.birth) - life.birth,
      endAge: event.endYear ? Math.min(event.endYear, last) - life.birth : null,
    }));
};
