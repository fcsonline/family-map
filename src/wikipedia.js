// Wikipedia articles for the historical events, by the event's English name:
// [English, Spanish, Catalan, Portuguese]. Empty when there is no article.
const ARTICLES = {
  "French Revolution": ["French Revolution", "Revolución francesa", "Revolució Francesa", "Revolução Francesa"],
  "Battle of Waterloo": ["Battle of Waterloo", "Batalla de Waterloo", "Batalla de Waterloo", "Batalha de Waterloo"],
  "Revolutions across Europe": ["Revolutions of 1848", "Revoluciones de 1848", "Revolució de 1848", "Revoluções de 1848"],
  "Suez Canal opens": ["Suez Canal", "Canal de Suez", "Canal de Suez", "Canal de Suez"],
  "Bell patents the telephone": ["Alexander Graham Bell", "Alexander Graham Bell", "Alexander Graham Bell", "Alexander Graham Bell"],
  "Eiffel Tower opens": ["Eiffel Tower", "Torre Eiffel", "Torre Eiffel", "Torre Eiffel"],
  "First public film screening, in Paris": ["Lumière brothers", "Hermanos Lumière", "Germans Lumière", "Auguste e Louis Lumière"],
  "The Wright brothers fly": ["Wright Flyer", "Wright Flyer", "Wright Flyer", "Wright Flyer"],
  "The Titanic sinks": ["Sinking of the Titanic", "Hundimiento del RMS Titanic", "Enfonsament del Titanic", "Naufrágio do RMS Titanic"],
  "First World War": ["World War I", "Primera Guerra Mundial", "Primera Guerra Mundial", "Primeira Guerra Mundial"],
  "Russian Revolution": ["Russian Revolution", "Revolución rusa", "Revolució Russa", "Revolução Russa de 1917"],
  "Influenza pandemic": ["Spanish flu", "Pandemia de gripe de 1918", "Pandèmia de grip de 1918", "Gripe espanhola"],
  "Wall Street crash": ["Wall Street crash of 1929", "Crac del 29", "Crac del 29", "Quinta-Feira Negra"],
  "Second World War": ["World War II", "Segunda Guerra Mundial", "Segona Guerra Mundial", "Segunda Guerra Mundial"],
  "United Nations founded": ["United Nations", "Organización de las Naciones Unidas", "Organització de les Nacions Unides", "Organização das Nações Unidas"],
  "Sputnik, the first satellite": ["Sputnik 1", "Sputnik 1", "Spútnik 1", "Sputnik-1"],
  "Berlin Wall goes up": ["Berlin Wall", "Muro de Berlín", "Mur de Berlín", "Muro de Berlim"],
  "First people on the Moon": ["Apollo 11", "Apolo 11", "Apollo 11", "Apollo 11"],
  "Oil crisis": ["1973 oil crisis", "Crisis del petróleo de 1973", "Crisi del petroli del 1973", "Crise petrolífera de 1973"],
  "Chernobyl disaster": ["Chernobyl disaster", "Accidente de Chernóbil", "Accident de Txornòbil", "Acidente nuclear de Chernobil"],
  "Berlin Wall falls": ["Fall of the Berlin Wall", "Caída del Muro de Berlín", "Caiguda del mur de Berlín", "Queda do Muro de Berlim"],
  "The World Wide Web opens to the public": ["World Wide Web", "World Wide Web", "World Wide Web", "World Wide Web"],
  "September 11 attacks": ["September 11 attacks", "Atentados del 11 de septiembre de 2001", "Atemptats de l'11 de setembre de 2001", "Ataques de 11 de setembro de 2001"],
  "The first iPhone": ["IPhone (1st generation)", "IPhone (1.ª generación)", "IPhone (1a generació)", "IPhone (1.ª geração)"],
  "Global financial crisis": ["2008 financial crisis", "Crisis financiera de 2007-2008", "Crisi financera global del 2007-2012", "Crise financeira de 2007–2008"],
  "Covid-19 pandemic": ["COVID-19 pandemic", "Pandemia de COVID-19", "Pandèmia de COVID-19", "Pandemia de COVID-19"],
  "Russia invades Ukraine": ["Russo-Ukrainian war (2022–present)", "Guerra ruso-ucraniana", "Invasió russa d'Ucraïna del 2022", "Invasão da Ucrânia pela Rússia (2022–presente)"],
  "Peninsular War": ["Peninsular War", "Guerra de la Independencia española", "Guerra del Francès", "Guerra Peninsular"],
  "Constitution of Cádiz": ["Spanish Constitution of 1812", "Constitución española de 1812", "Constitució Espanyola de 1812", "Constituição de Cádis"],
  "Glorious Revolution": ["Glorious Revolution (Spain)", "Revolución de 1868", "Revolució de 1868", "Revolução de 1868"],
  "First Spanish Republic": ["First Spanish Republic", "Primera República española", "Primera República Espanyola", "Primeira República Espanhola"],
  "Spain loses Cuba, Puerto Rico and the Philippines": ["Spanish–American War", "Guerra hispano-estadounidense", "Guerra hispano-estatunidenca", "Guerra Hispano-Americana"],
  "Dictatorship of Primo de Rivera": ["Dictatorship of Miguel Primo de Rivera", "Dictadura de Primo de Rivera", "Dictadura de Primo de Rivera", "Ditadura de Primo de Rivera"],
  "Second Spanish Republic proclaimed": ["Second Spanish Republic", "Segunda República española", "Segona República Espanyola", "Segunda República Espanhola"],
  "Spanish Civil War": ["Spanish Civil War", "Guerra civil española", "Guerra Civil espanyola", "Guerra Civil Espanhola"],
  "Franco dictatorship": ["Francoist Spain", "Dictadura de Francisco Franco", "Franquisme", "Espanha Franquista"],
  "First democratic elections since the war": ["1977 Spanish general election", "Elecciones generales de España de 1977", "Eleccions generals espanyoles de 1977", "Eleições gerais na Espanha em 1977"],
  "Spanish Constitution": ["Constitution of Spain", "Constitución española de 1978", "Constitució espanyola de 1978", "Constituição espanhola de 1978"],
  "23-F coup attempt": ["1981 Spanish coup attempt", "Golpe de Estado en España de 1981", "Cop d'estat del 23 de febrer de 1981", "Golpe de Estado na Espanha em 1981"],
  "Spain joins the European Community": ["Accession Treaty of Spain to the European Economic Community", "Adhesión de España a las Comunidades Europeas", "Adhesió d'Espanya a la Comunitat Europea", ""],
  "Euro coins and notes arrive": ["Euro", "Euro", "Euro", "Euro"],
  "Madrid train bombings": ["2004 Madrid train bombings", "Atentados del 11 de marzo de 2004", "Atemptat de Madrid de l'11 de març de 2004", "Atentados de 11 de março de 2004 em Madrid"],
  "Spain wins the football World Cup": ["2010 FIFA World Cup", "Copa Mundial de Fútbol de 2010", "Copa del Món de Futbol de 2010", "Copa do Mundo FIFA de 2010"],
  "Barcelona–Mataró railway opens": ["", "Línea Barcelona-Mataró-Massanet-Massanas", "Línia Barcelona - Mataró - Maçanet Massanes", ""],
  "Barcelona Universal Exposition": ["1888 Barcelona Universal Exposition", "Exposición Universal de Barcelona (1888)", "Exposició Universal de Barcelona", "Exposição Universal de Barcelona de 1888"],
  "Tragic Week in Barcelona": ["Tragic Week (Spain)", "Semana Trágica (España)", "Setmana Tràgica", "Semana Trágica (Espanha)"],
  "Commonwealth of Catalonia created": ["Commonwealth of Catalonia", "Mancomunidad de Cataluña", "Mancomunitat de Catalunya", "Mancomunidade da Catalunha"],
  "Barcelona International Exposition": ["1929 Barcelona International Exposition", "Exposición Internacional de Barcelona (1929)", "Exposició Internacional de Barcelona", "Exposição Internacional de Barcelona de 1929"],
  "Catalan Statute of Autonomy": ["Statute of Autonomy of Catalonia of 1932", "Estatuto de Autonomía de Cataluña de 1932", "Estatut d'Autonomia de Catalunya de 1932", "Estatuto de Autonomia da Catalunha de 1932"],
  "Catalan autonomy restored by statute": ["Statute of Autonomy of Catalonia of 1979", "Estatuto de Autonomía de Cataluña", "Estatut d'Autonomia de Catalunya de 1979", "Estatuto de Autonomia da Catalunha de 1979"],
  "Barcelona Olympic Games": ["1992 Summer Olympics", "Juegos Olímpicos de Barcelona 1992", "Jocs Olímpics d'Estiu de 1992", "Jogos Olímpicos de Verão de 1992"],
  "Catalan independence referendum": ["2017 Catalan independence referendum", "Referéndum de independencia de Cataluña de 2017", "Referèndum sobre la independència de Catalunya de 2017", "Referendo sobre a independência da Catalunha em 2017"],
};
const SITES = ["en", "es", "ca", "pt"];

// The article in the app's language, or else in English or Spanish.
export const wikipediaLink = (name, column) => {
  const titles = ARTICLES[name] || [];
  const site = [column, 0, 1].find((index) => titles[index]);
  if (site === undefined) return null;
  const title = encodeURIComponent(titles[site].replaceAll(" ", "_"));
  return { lang: SITES[site], url: `https://${SITES[site]}.wikipedia.org/wiki/${title}` };
};
