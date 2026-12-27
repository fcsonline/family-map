import { Component, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BaseEdge,
  ControlButton,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  useReactFlow,
} from "@xyflow/react";
import {
  FaBirthdayCake,
  FaClock,
  FaCloud,
  FaCog,
  FaExternalLinkAlt,
  FaExclamationTriangle,
  FaFileDownload,
  FaFileUpload,
  FaHeart,
  FaHome,
  FaInfoCircle,
  FaMapMarkerAlt,
  FaPen,
  FaPrint,
  FaRegHeart,
  FaSkull,
  FaTrash,
  FaUserPlus,
} from "react-icons/fa";
import "@xyflow/react/style.css";
import "./App.css";
import { PERSON_FIELDS, normalizePerson, slugifyId } from "../shared/people.js";
import { formatDate, getAgeYears, getYearFromDate } from "./dates";
import { alignGenerations, buildPartnerGroups } from "./familyLayout";
import { createEmptyPerson, usePeopleData } from "./usePeopleData";

const personWidth = 220;
const personHeight = 120;
const partnerGap = 60;
const unitGap = 200;
const verticalGap = 220;
const leftPadding = 80;
const topPadding = 60;
const marriageSize = 20;
const childEdgeOffset = 24;
const railOffset = 28;
const railGap = 18;

const baseUrl = import.meta.env.BASE_URL || "/";
const appCommitSha =
  typeof __APP_COMMIT_SHA__ === "string" && __APP_COMMIT_SHA__
    ? __APP_COMMIT_SHA__
    : "unknown";
const appRepoUrl =
  typeof __APP_REPO_URL__ === "string" && __APP_REPO_URL__
    ? __APP_REPO_URL__
    : "https://github.com/fcsonline/family-map";
const withBasePath = (path) => {
  if (!path) return path;
  if (
    /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(path) ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return path;
  }
  if (baseUrl === "/" || path.startsWith(baseUrl)) {
    return path;
  }
  const trimmed = path.startsWith("/") ? path.slice(1) : path;
  return `${baseUrl}${trimmed}`;
};

const focusableSelectors =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

const useModalFocusTrap = (isOpen, modalRef) => {
  const lastFocusedRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    lastFocusedRef.current = document.activeElement;
    const focusable = modalRef.current?.querySelectorAll(focusableSelectors);
    focusable?.[0]?.focus();

    const handleKeyDown = (event) => {
      if (event.key !== "Tab") return;
      const elements = modalRef.current?.querySelectorAll(focusableSelectors);
      if (!elements?.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      lastFocusedRef.current?.focus();
    };
  }, [isOpen, modalRef]);
};

const isPersonInYear = (person, year) => {
  const birthYear = getYearFromDate(person.birth_day);
  const deathYear = getYearFromDate(person.death_day);
  if (birthYear !== null && year < birthYear) return false;
  if (deathYear !== null && year > deathYear) return false;
  return true;
};

const translations = {
  "en-US": {
    title: "Family Tree",
    subtitle: "Your private genealogy map",
    searchPlaceholder: "Search a person",
    settings: "Settings",
    loadCsv: "Load CSV",
    clearHighlight: "Clear highlight",
    modalTitle: "Settings",
    modalSubtitle: "Personalize the tree view",
    close: "Close",
    save: "Save",
    locale: "Locale",
    theme: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    alive: "Alive",
    unknown: "Unknown",
    warningsTitle: "Data warnings",
    warningsShow: "Show warnings",
    warningsHide: "Hide warnings",
    warningMissingPartner: "has a missing partner",
    warningNoReciprocal: "is not reciprocated",
    warningMissingParent: "has a missing parent",
    infoTitle: "About",
    yearsLabel: "years",
    print: "Print",
    timeline: "Time travel",
    timelineTitle: "Time travel",
    timelineSubtitle: "Step through years to see the tree change over time",
    timelineStart: "Start year",
    timelineEnd: "End year",
    timelinePlay: "Start",
    timelineStop: "Stop",
    timelineCancel: "Cancel",
    timelineSpeed: "Speed",
    timelineSpeedSlow: "Slow",
    timelineSpeedNormal: "Normal",
    timelineSpeedFast: "Fast",
    treeErrorTitle: "Tree unavailable",
    treeErrorMessage: "Something went wrong while rendering the family tree.",
    treeErrorAction: "Try again",
    addPerson: "Add person",
    editPerson: "Edit person",
    deletePerson: "Delete",
    importCsv: "Import CSV",
    exportCsv: "Export CSV",
    loading: "Loading data...",
    personModalAddTitle: "Add person",
    personModalEditTitle: "Edit person",
    personModalSubtitle: "Manage the selected person details",
    personNameLabel: "Name",
    personIdLabel: "ID",
    birthDateLabel: "Birth date",
    deathDateLabel: "Death date",
    birthPlaceLabel: "Birth place",
    fatherLabel: "Father",
    motherLabel: "Mother",
    avatarUrlLabel: "Avatar URL",
    avatarUploadLabel: "Upload avatar",
    infoLabel: "Description",
    descriptionAdd: "Add description",
    descriptionEdit: "Edit description",
    descriptionPlaceholder: "Write what you remember: their work, their character, stories…",
    descriptionDiscard: "Discard your changes to this description?",
    importTitle: "Import CSV",
    importSubtitle: "Importing replaces your current data.",
    importColumnsTitle: "CSV columns (in order)",
    importNotesTitle: "Notes",
    importNoteDate: "Dates use YYYY-MM-DD.",
    importNoteBlank: "Leave unknown values blank.",
    importNoteIds: "IDs must be unique and match father/mother entries.",
    importNoteTemplate: "Use Export CSV for a template.",
    importAction: "Import",
    importCancel: "Cancel",
    dataModeLabel: "Mode",
    dataModeLocal: "Cloud",
    dataModeApi: "Self-hosted",
    uploadAvatar: "Upload",
    editorCreate: "Create",
    editorUpdate: "Update",
    editorErrorRequired: "Name and ID are required.",
    editorErrorDuplicate: "This ID already exists.",
    editorErrorSave: "Unable to save the person.",
    editorErrorDelete: "Unable to delete the person.",
    importError: "Unable to import the CSV.",
    importErrorUnchanged: "Your current data has not been changed.",
    importErrorReasons: {
      columns: "The file needs id and name columns.",
      malformed: "The file has unbalanced quotes.",
      empty: "The file has no people.",
      "missing-id": "Every row needs an ID.",
      "duplicate-id": "Some IDs are repeated.",
    },
    exportError: "Unable to export the CSV.",
    deleteConfirm: "Delete this person?",
    dataModeLocalTooltip: "Cloud mode saves to this browser via IndexedDB.",
    dataModeApiTooltip: "Self-hosted mode syncs with the server and SQLite database.",
    modeInfoTitle: "Data modes",
    modeInfoSubtitle: "Pick the storage model that fits your privacy and sync needs.",
    modeInfoCurrent: "Current mode",
    modeInfoPrivacy: "Privacy",
    modeInfoStorage: "Storage",
    modeInfoSync: "Sync",
    modeInfoSelfHostedPrivacy: "Data stays in your own server and network.",
    modeInfoSelfHostedStorage: "SQLite + uploads folder on your host.",
    modeInfoSelfHostedSync: "Shared across devices using this deployment.",
    modeInfoCloudPrivacy: "Data stays in this browser profile.",
    modeInfoCloudStorage: "IndexedDB in your local browser storage.",
    modeInfoCloudSync: "No automatic sync across devices.",
    modeInfoDocs: "Read full docs",
    modeInfoBuild: "Build",
    modeInfoRepo: "GitHub repository",
    modeInfoUnknownCommit: "unknown",
  },
  "es-ES": {
    title: "Árbol familiar",
    subtitle: "Tu mapa genealógico privado",
    searchPlaceholder: "Buscar una persona",
    settings: "Configuración",
    loadCsv: "Cargar CSV",
    clearHighlight: "Quitar resaltado",
    modalTitle: "Configuración",
    modalSubtitle: "Personaliza la vista del árbol",
    close: "Cerrar",
    save: "Guardar",
    locale: "Idioma",
    theme: "Tema",
    themeLight: "Claro",
    themeDark: "Oscuro",
    alive: "Vivo",
    unknown: "Desconocido",
    warningsTitle: "Advertencias de datos",
    warningsShow: "Mostrar advertencias",
    warningsHide: "Ocultar advertencias",
    warningMissingPartner: "tiene una pareja faltante",
    warningNoReciprocal: "no es recíproco",
    warningMissingParent: "tiene un padre/madre faltante",
    infoTitle: "Sobre",
    yearsLabel: "años",
    print: "Imprimir",
    timeline: "Viaje en el tiempo",
    timelineTitle: "Viaje en el tiempo",
    timelineSubtitle: "Recorre los años para ver cómo cambia el árbol",
    timelineStart: "Año de inicio",
    timelineEnd: "Año de fin",
    timelinePlay: "Iniciar",
    timelineStop: "Detener",
    timelineCancel: "Cancelar",
    timelineSpeed: "Velocidad",
    timelineSpeedSlow: "Lenta",
    timelineSpeedNormal: "Normal",
    timelineSpeedFast: "Rápida",
    treeErrorTitle: "Árbol no disponible",
    treeErrorMessage: "Se produjo un error al renderizar el árbol familiar.",
    treeErrorAction: "Intentar de nuevo",
    addPerson: "Agregar persona",
    editPerson: "Editar persona",
    deletePerson: "Eliminar",
    importCsv: "Importar CSV",
    exportCsv: "Exportar CSV",
    loading: "Cargando datos...",
    personModalAddTitle: "Agregar persona",
    personModalEditTitle: "Editar persona",
    personModalSubtitle: "Gestiona los datos seleccionados",
    personNameLabel: "Nombre",
    personIdLabel: "ID",
    birthDateLabel: "Fecha de nacimiento",
    deathDateLabel: "Fecha de fallecimiento",
    birthPlaceLabel: "Lugar de nacimiento",
    fatherLabel: "Padre",
    motherLabel: "Madre",
    avatarUrlLabel: "URL del avatar",
    avatarUploadLabel: "Subir avatar",
    infoLabel: "Descripción",
    descriptionAdd: "Añadir descripción",
    descriptionEdit: "Editar descripción",
    descriptionPlaceholder: "Escribe lo que recuerdes: su trabajo, su carácter, anécdotas…",
    descriptionDiscard: "¿Descartar los cambios de esta descripción?",
    importTitle: "Importar CSV",
    importSubtitle: "La importación reemplaza tus datos actuales.",
    importColumnsTitle: "Columnas del CSV (en orden)",
    importNotesTitle: "Notas",
    importNoteDate: "Las fechas usan YYYY-MM-DD.",
    importNoteBlank: "Deja en blanco los valores desconocidos.",
    importNoteIds: "Los ID deben ser únicos y coincidir con las entradas de padre/madre.",
    importNoteTemplate: "Usa Exportar CSV como plantilla.",
    importAction: "Importar",
    importCancel: "Cancelar",
    dataModeLabel: "Modo",
    dataModeLocal: "Cloud",
    dataModeApi: "Self-hosted",
    uploadAvatar: "Subir",
    editorCreate: "Crear",
    editorUpdate: "Actualizar",
    editorErrorRequired: "Se requiere nombre e ID.",
    editorErrorDuplicate: "Este ID ya existe.",
    editorErrorSave: "No se pudo guardar la persona.",
    editorErrorDelete: "No se pudo eliminar la persona.",
    importError: "No se pudo importar el CSV.",
    importErrorUnchanged: "Tus datos actuales no han cambiado.",
    importErrorReasons: {
      columns: "El archivo necesita las columnas id y name.",
      malformed: "El archivo tiene comillas sin cerrar.",
      empty: "El archivo no contiene personas.",
      "missing-id": "Todas las filas necesitan un ID.",
      "duplicate-id": "Hay ID repetidos.",
    },
    exportError: "No se pudo exportar el CSV.",
    deleteConfirm: "¿Eliminar esta persona?",
    dataModeLocalTooltip: "El modo Cloud guarda en este navegador con IndexedDB.",
    dataModeApiTooltip: "El modo Self-hosted sincroniza con el servidor y SQLite.",
    modeInfoTitle: "Modos de datos",
    modeInfoSubtitle: "Elige el modelo de almacenamiento que mejor encaje en privacidad y sincronización.",
    modeInfoCurrent: "Modo actual",
    modeInfoPrivacy: "Privacidad",
    modeInfoStorage: "Almacenamiento",
    modeInfoSync: "Sincronización",
    modeInfoSelfHostedPrivacy: "Los datos quedan en tu propio servidor y red.",
    modeInfoSelfHostedStorage: "SQLite + carpeta de uploads en tu host.",
    modeInfoSelfHostedSync: "Compartido entre dispositivos en este despliegue.",
    modeInfoCloudPrivacy: "Los datos quedan en este perfil del navegador.",
    modeInfoCloudStorage: "IndexedDB en el almacenamiento local del navegador.",
    modeInfoCloudSync: "Sin sincronización automática entre dispositivos.",
    modeInfoDocs: "Leer documentación",
    modeInfoBuild: "Build",
    modeInfoRepo: "Repositorio de GitHub",
    modeInfoUnknownCommit: "desconocido",
  },
  "ca-ES": {
    title: "Arbre familiar",
    subtitle: "El teu mapa genealògic privat",
    searchPlaceholder: "Cerca una persona",
    settings: "Configuració",
    loadCsv: "Carrega CSV",
    clearHighlight: "Treure ressaltat",
    modalTitle: "Configuració",
    modalSubtitle: "Personalitza la vista de l'arbre",
    close: "Tanca",
    save: "Desa",
    locale: "Idioma",
    theme: "Tema",
    themeLight: "Clar",
    themeDark: "Fosc",
    alive: "Viu",
    unknown: "Desconegut",
    warningsTitle: "Avisos de dades",
    warningsShow: "Mostra avisos",
    warningsHide: "Amaga avisos",
    warningMissingPartner: "té una parella absent",
    warningNoReciprocal: "no és recíproc",
    warningMissingParent: "té un pare/mare absent",
    infoTitle: "Sobre",
    yearsLabel: "anys",
    print: "Imprimeix",
    timeline: "Viatge en el temps",
    timelineTitle: "Viatge en el temps",
    timelineSubtitle: "Recorre els anys per veure com canvia l'arbre",
    timelineStart: "Any d'inici",
    timelineEnd: "Any de fi",
    timelinePlay: "Inicia",
    timelineStop: "Atura",
    timelineCancel: "Cancel·la",
    timelineSpeed: "Velocitat",
    timelineSpeedSlow: "Lenta",
    timelineSpeedNormal: "Normal",
    timelineSpeedFast: "Ràpida",
    treeErrorTitle: "Arbre no disponible",
    treeErrorMessage: "S'ha produït un error en renderitzar l'arbre familiar.",
    treeErrorAction: "Torna-ho a provar",
    addPerson: "Afegeix persona",
    editPerson: "Edita persona",
    deletePerson: "Elimina",
    importCsv: "Importa CSV",
    exportCsv: "Exporta CSV",
    loading: "Carregant dades...",
    personModalAddTitle: "Afegeix persona",
    personModalEditTitle: "Edita persona",
    personModalSubtitle: "Gestiona les dades seleccionades",
    personNameLabel: "Nom",
    personIdLabel: "ID",
    birthDateLabel: "Data de naixement",
    deathDateLabel: "Data de defunció",
    birthPlaceLabel: "Lloc de naixement",
    fatherLabel: "Pare",
    motherLabel: "Mare",
    avatarUrlLabel: "URL d'avatar",
    avatarUploadLabel: "Puja avatar",
    infoLabel: "Descripció",
    descriptionAdd: "Afegeix descripció",
    descriptionEdit: "Edita la descripció",
    descriptionPlaceholder: "Escriu el que recordis: la feina, el caràcter, anècdotes…",
    descriptionDiscard: "Vols descartar els canvis d'aquesta descripció?",
    importTitle: "Importa CSV",
    importSubtitle: "La importació substitueix les dades actuals.",
    importColumnsTitle: "Columnes del CSV (en ordre)",
    importNotesTitle: "Notes",
    importNoteDate: "Les dates fan servir YYYY-MM-DD.",
    importNoteBlank: "Deixa en blanc els valors desconeguts.",
    importNoteIds: "Els ID han de ser únics i coincidir amb les entrades de pare/mare.",
    importNoteTemplate: "Fes servir Exporta CSV com a plantilla.",
    importAction: "Importa",
    importCancel: "Cancel·la",
    dataModeLabel: "Mode",
    dataModeLocal: "Cloud",
    dataModeApi: "Self-hosted",
    uploadAvatar: "Puja",
    editorCreate: "Crea",
    editorUpdate: "Actualitza",
    editorErrorRequired: "Calen nom i ID.",
    editorErrorDuplicate: "Aquest ID ja existeix.",
    editorErrorSave: "No s'ha pogut desar la persona.",
    editorErrorDelete: "No s'ha pogut eliminar la persona.",
    importError: "No s'ha pogut importar el CSV.",
    importErrorUnchanged: "Les dades actuals no han canviat.",
    importErrorReasons: {
      columns: "El fitxer necessita les columnes id i name.",
      malformed: "El fitxer té cometes sense tancar.",
      empty: "El fitxer no conté cap persona.",
      "missing-id": "Totes les files necessiten un ID.",
      "duplicate-id": "Hi ha ID repetits.",
    },
    exportError: "No s'ha pogut exportar el CSV.",
    deleteConfirm: "Vols eliminar aquesta persona?",
    dataModeLocalTooltip: "El mode Cloud desa en aquest navegador amb IndexedDB.",
    dataModeApiTooltip: "El mode Self-hosted sincronitza amb el servidor i SQLite.",
    modeInfoTitle: "Modes de dades",
    modeInfoSubtitle: "Tria el model d'emmagatzematge que millor encaixi en privacitat i sincronització.",
    modeInfoCurrent: "Mode actual",
    modeInfoPrivacy: "Privacitat",
    modeInfoStorage: "Emmagatzematge",
    modeInfoSync: "Sincronització",
    modeInfoSelfHostedPrivacy: "Les dades queden al teu propi servidor i xarxa.",
    modeInfoSelfHostedStorage: "SQLite + carpeta d'uploads al teu host.",
    modeInfoSelfHostedSync: "Compartit entre dispositius en aquest desplegament.",
    modeInfoCloudPrivacy: "Les dades queden en aquest perfil del navegador.",
    modeInfoCloudStorage: "IndexedDB a l'emmagatzematge local del navegador.",
    modeInfoCloudSync: "Sense sincronització automàtica entre dispositius.",
    modeInfoDocs: "Llegir documentació",
    modeInfoBuild: "Build",
    modeInfoRepo: "Repositori de GitHub",
    modeInfoUnknownCommit: "desconegut",
  },
  "pt-BR": {
    title: "Árvore genealógica",
    subtitle: "Seu mapa genealógico privado",
    searchPlaceholder: "Buscar uma pessoa",
    settings: "Configurações",
    loadCsv: "Carregar CSV",
    clearHighlight: "Limpar destaque",
    modalTitle: "Configurações",
    modalSubtitle: "Personalize a visualização",
    close: "Fechar",
    save: "Salvar",
    locale: "Localidade",
    theme: "Tema",
    themeLight: "Claro",
    themeDark: "Escuro",
    alive: "Vivo",
    unknown: "Desconhecido",
    warningsTitle: "Avisos de dados",
    warningsShow: "Mostrar avisos",
    warningsHide: "Ocultar avisos",
    warningMissingPartner: "tem parceiro ausente",
    warningNoReciprocal: "não é recíproco",
    warningMissingParent: "tem pai/mãe ausente",
    infoTitle: "Sobre",
    yearsLabel: "anos",
    print: "Imprimir",
    timeline: "Viagem no tempo",
    timelineTitle: "Viagem no tempo",
    timelineSubtitle: "Percorra os anos para ver como a árvore muda",
    timelineStart: "Ano inicial",
    timelineEnd: "Ano final",
    timelinePlay: "Iniciar",
    timelineStop: "Parar",
    timelineCancel: "Cancelar",
    timelineSpeed: "Velocidade",
    timelineSpeedSlow: "Lenta",
    timelineSpeedNormal: "Normal",
    timelineSpeedFast: "Rápida",
    treeErrorTitle: "Árvore indisponível",
    treeErrorMessage: "Ocorreu um erro ao renderizar a árvore da família.",
    treeErrorAction: "Tentar novamente",
    addPerson: "Adicionar pessoa",
    editPerson: "Editar pessoa",
    deletePerson: "Excluir",
    importCsv: "Importar CSV",
    exportCsv: "Exportar CSV",
    loading: "Carregando dados...",
    personModalAddTitle: "Adicionar pessoa",
    personModalEditTitle: "Editar pessoa",
    personModalSubtitle: "Gerencie os dados selecionados",
    personNameLabel: "Nome",
    personIdLabel: "ID",
    birthDateLabel: "Data de nascimento",
    deathDateLabel: "Data de falecimento",
    birthPlaceLabel: "Local de nascimento",
    fatherLabel: "Pai",
    motherLabel: "Mãe",
    avatarUrlLabel: "URL do avatar",
    avatarUploadLabel: "Enviar avatar",
    infoLabel: "Descrição",
    descriptionAdd: "Adicionar descrição",
    descriptionEdit: "Editar descrição",
    descriptionPlaceholder: "Escreva o que você lembra: o trabalho, o jeito de ser, histórias…",
    descriptionDiscard: "Descartar as alterações desta descrição?",
    importTitle: "Importar CSV",
    importSubtitle: "A importação substitui seus dados atuais.",
    importColumnsTitle: "Colunas do CSV (na ordem)",
    importNotesTitle: "Notas",
    importNoteDate: "As datas usam YYYY-MM-DD.",
    importNoteBlank: "Deixe em branco os valores desconhecidos.",
    importNoteIds: "Os IDs devem ser únicos e corresponder às entradas de pai/mãe.",
    importNoteTemplate: "Use Exportar CSV como modelo.",
    importAction: "Importar",
    importCancel: "Cancelar",
    dataModeLabel: "Modo",
    dataModeLocal: "Cloud",
    dataModeApi: "Self-hosted",
    uploadAvatar: "Enviar",
    editorCreate: "Criar",
    editorUpdate: "Atualizar",
    editorErrorRequired: "Nome e ID são obrigatórios.",
    editorErrorDuplicate: "Este ID já existe.",
    editorErrorSave: "Não foi possível salvar a pessoa.",
    editorErrorDelete: "Não foi possível excluir a pessoa.",
    importError: "Não foi possível importar o CSV.",
    importErrorUnchanged: "Seus dados atuais não foram alterados.",
    importErrorReasons: {
      columns: "O arquivo precisa das colunas id e name.",
      malformed: "O arquivo tem aspas não fechadas.",
      empty: "O arquivo não contém pessoas.",
      "missing-id": "Todas as linhas precisam de um ID.",
      "duplicate-id": "Há IDs repetidos.",
    },
    exportError: "Não foi possível exportar o CSV.",
    deleteConfirm: "Excluir esta pessoa?",
    dataModeLocalTooltip: "O modo Cloud salva neste navegador com IndexedDB.",
    dataModeApiTooltip: "O modo Self-hosted sincroniza com o servidor e SQLite.",
    modeInfoTitle: "Modos de dados",
    modeInfoSubtitle: "Escolha o modelo de armazenamento ideal para privacidade e sincronização.",
    modeInfoCurrent: "Modo atual",
    modeInfoPrivacy: "Privacidade",
    modeInfoStorage: "Armazenamento",
    modeInfoSync: "Sincronização",
    modeInfoSelfHostedPrivacy: "Os dados ficam no seu próprio servidor e rede.",
    modeInfoSelfHostedStorage: "SQLite + pasta de uploads no seu host.",
    modeInfoSelfHostedSync: "Compartilhado entre dispositivos neste deploy.",
    modeInfoCloudPrivacy: "Os dados ficam neste perfil do navegador.",
    modeInfoCloudStorage: "IndexedDB no armazenamento local do navegador.",
    modeInfoCloudSync: "Sem sincronização automática entre dispositivos.",
    modeInfoDocs: "Ler documentação",
    modeInfoBuild: "Build",
    modeInfoRepo: "Repositório do GitHub",
    modeInfoUnknownCommit: "desconhecido",
  },
};

const getTranslations = (locale) => translations[locale] || translations["en-US"];

const getCoupleId = (idA, idB) => {
  if (!idA && !idB) return "";
  if (idA && idB) return [idA, idB].sort().join("__");
  return idA ? `${idA}__solo` : `${idB}__solo`;
};

const buildModel = (people) => {
  const peopleById = new Map();
  people.forEach((person) => {
    if (person.id) {
      peopleById.set(person.id, person);
    }
  });

  const coupleById = new Map();
  const marriageByPerson = new Map();
  const childrenByCouple = new Map();

  const ensureCouple = (idA, idB) => {
    const safeA = idA && peopleById.has(idA) ? idA : "";
    const safeB = idB && peopleById.has(idB) ? idB : "";
    const coupleId = getCoupleId(safeA, safeB);
    if (!coupleId) return "";
    if (!coupleById.has(coupleId)) {
      const partners = [safeA, safeB].filter(Boolean);
      if (partners.length === 2) {
        partners.sort((left, right) => {
          const leftName = peopleById.get(left)?.name || "";
          const rightName = peopleById.get(right)?.name || "";
          return leftName.localeCompare(rightName);
        });
      }
      coupleById.set(coupleId, {
        id: coupleId,
        partners,
        isSolo: partners.length === 1,
      });
    }
    const couple = coupleById.get(coupleId);
    couple.partners.forEach((partnerId) => {
      if (!marriageByPerson.has(partnerId)) {
        marriageByPerson.set(partnerId, coupleId);
      }
    });
    return coupleId;
  };

  people.forEach((person) => {
    if (person.father || person.mother) {
      const coupleId = ensureCouple(person.father, person.mother);
      if (coupleId) {
        const children = childrenByCouple.get(coupleId) || [];
        children.push(person.id);
        childrenByCouple.set(coupleId, children);
      }
    }
  });

  return { peopleById, coupleById, marriageByPerson, childrenByCouple };
};

const computeGenerations = (peopleById) => {
  const generationById = new Map();
  const visiting = new Set();

  const resolve = (id) => {
    if (!id || !peopleById.has(id)) return 0;
    if (generationById.has(id)) return generationById.get(id);
    if (visiting.has(id)) return 0;

    visiting.add(id);
    const person = peopleById.get(id);
    const fatherGen = person.father ? resolve(person.father) : 0;
    const motherGen = person.mother ? resolve(person.mother) : 0;
    const gen = person.father || person.mother ? 1 + Math.max(fatherGen, motherGen) : 0;
    generationById.set(id, gen);
    visiting.delete(id);
    return gen;
  };

  peopleById.forEach((_person, id) => {
    resolve(id);
  });

  return generationById;
};

const buildWarnings = (people, locale) => {
  const copy = getTranslations(locale);
  const peopleById = new Map();
  people.forEach((person) => {
    peopleById.set(person.id, person);
  });

  const warnings = [];
  const warningIds = new Set();
  const warningById = new Map();

  const addWarning = (personId, message) => {
    warnings.push(message);
    warningIds.add(personId);
    const list = warningById.get(personId) || [];
    list.push(message);
    warningById.set(personId, list);
  };

  const isMissingRecord = (parentId) => parentId && !peopleById.has(parentId);

  people.forEach((child) => {
    if (isMissingRecord(child.father)) {
      addWarning(child.id, `${child.name} ${copy.warningMissingParent}.`);
    }
    if (isMissingRecord(child.mother)) {
      addWarning(child.id, `${child.name} ${copy.warningMissingParent}.`);
    }
  });

  return { warnings, warningIds, warningById };
};

const buildGraph = (
  people,
  selectedId,
  locale,
  warningIds,
  warningById,
  matchIds,
  onInfo,
  showWarnings,
  timelineYear,
) => {
  const { peopleById, coupleById, marriageByPerson, childrenByCouple } =
    buildModel(people);
  const highlightedChildIds = new Set();
  if (selectedId) {
    people.forEach((person) => {
      if (person.father === selectedId || person.mother === selectedId) {
        highlightedChildIds.add(person.id);
      }
    });
  }
  const groups = buildPartnerGroups(coupleById);
  const generationById = alignGenerations(
    peopleById,
    groups,
    computeGenerations(peopleById),
  );

  const unitsByGen = new Map();
  const addUnit = (unit) => {
    const gen = Math.max(...unit.members.map((id) => generationById.get(id) ?? 0));
    const list = unitsByGen.get(gen) || [];
    list.push(unit);
    unitsByGen.set(gen, list);
  };

  groups.forEach(addUnit);
  peopleById.forEach((person) => {
    if (!marriageByPerson.has(person.id)) {
      addUnit({ members: [person.id], couples: [] });
    }
  });

  const orderedGenerations = Array.from(unitsByGen.keys()).sort((a, b) => a - b);
  const nodes = [];
  const edges = [];
  const positions = new Map();
  const railCoupleIds = new Set();

  orderedGenerations.forEach((gen) => {
    const units = unitsByGen.get(gen) || [];
    units.sort((left, right) => {
      const getKey = (unit) => {
        const person = peopleById.get(unit.members[0]);
        const parentCouple = getCoupleId(person?.father, person?.mother) || "";
        const name = person?.name || "";
        return `${parentCouple}__${name}`;
      };
      return getKey(left).localeCompare(getKey(right));
    });

    let currentX = leftPadding;
    const y = topPadding + gen * verticalGap;

    units.forEach((unit) => {
      const partners = unit.members;
      const unitWidth =
        partners.length * personWidth + (partners.length - 1) * partnerGap;
      const startX = currentX;

      partners.forEach((partnerId, index) => {
        const x = startX + index * (personWidth + partnerGap);
        const person = peopleById.get(partnerId);
        const isSelected = selectedId === partnerId;
        const isChildHighlighted = highlightedChildIds.has(partnerId);
        const isDimmed = selectedId && selectedId !== partnerId && !isChildHighlighted;
        const node = {
          id: partnerId,
          type: "person",
          position: { x, y },
          data: {
            person,
            isSelected,
            isChildHighlighted,
            isDimmed,
            locale,
            hasWarning: showWarnings && warningIds?.has(partnerId),
            warningMessage: showWarnings
              ? warningById?.get(partnerId)?.join(" ") || ""
              : "",
            isMatch: matchIds?.has(partnerId),
            onInfo,
            isTimelineDimmed: timelineYear
              ? !isPersonInYear(person, timelineYear)
              : false,
          },
        };
        nodes.push(node);
        positions.set(partnerId, { x, y });
      });

      let railCount = 0;
      unit.couples.forEach((couple) => {
        const indexes = couple.partners.map((id) => partners.indexOf(id));
        const last = Math.max(...indexes);
        const lastX = startX + last * (personWidth + partnerGap);
        const isAdjacent = !couple.isSolo && last - Math.min(...indexes) === 1;
        // With three or more partners some couples have a card between them:
        // their heart hangs below the row, joined by a line under the cards.
        const usesRail = !couple.isSolo && !isAdjacent;
        const centerX = couple.isSolo
          ? lastX + personWidth / 2
          : lastX - partnerGap / 2;
        const centerY = usesRail
          ? y + personHeight + railOffset + railCount * railGap
          : y + personHeight / 2;
        if (usesRail) {
          railCount += 1;
          railCoupleIds.add(couple.id);
        }
        const marriageNodeId = `marriage-${couple.id}`;
        const position = {
          x: centerX - marriageSize / 2,
          y: centerY - marriageSize / 2,
        };
        nodes.push({
          id: marriageNodeId,
          type: "marriage",
          position,
          data: {
            isDimmed: selectedId ? !couple.partners.includes(selectedId) : false,
          },
        });
        positions.set(marriageNodeId, position);
      });

      currentX += unitWidth + unitGap;
    });
  });

  coupleById.forEach((couple) => {
    const marriageNodeId = `marriage-${couple.id}`;
    const marriagePos = positions.get(marriageNodeId);
    couple.partners.forEach((partnerId) => {
      const partnerPos = positions.get(partnerId);
      const isLeft = partnerPos && marriagePos && partnerPos.x < marriagePos.x;
      const targetHandle = isLeft ? "left" : "right";
      const usesRail = railCoupleIds.has(couple.id);
      const sourceHandle = usesRail ? "bottom" : isLeft ? "right" : "left";
      edges.push({
        id: `${partnerId}-${marriageNodeId}`,
        source: partnerId,
        sourceHandle,
        target: marriageNodeId,
        targetHandle,
        type: usesRail ? "smoothstep" : "straight",
      });
    });
    const children = childrenByCouple.get(couple.id) || [];
    children.forEach((childId, index) => {
      const isHighlighted =
        selectedId && highlightedChildIds.has(childId) && couple.partners.includes(selectedId);
      const offsetIndex = index - (children.length - 1) / 2;
      const offset = offsetIndex * childEdgeOffset;
      edges.push({
        id: `${marriageNodeId}-${childId}`,
        source: marriageNodeId,
        target: childId,
        sourceHandle: "bottom",
        type: "family",
        style: isHighlighted
          ? { stroke: "#2563eb", strokeWidth: 3 }
          : undefined,
        data: { offset },
      });
    });
  });

  return { nodes, edges };
};

const PersonNode = ({ data }) => {
  const {
    person,
    isSelected,
    isChildHighlighted,
    isDimmed,
    locale,
    hasWarning,
    warningMessage,
    isMatch,
    onInfo,
    isTimelineDimmed,
  } = data;
  const copy = getTranslations(locale);
  const isDeceased = Boolean(person.death_day);
  const birthLabel = formatDate(person.birth_day, locale) || copy.unknown;
  const deathLabel = person.death_day
    ? formatDate(person.death_day, locale)
    : copy.alive;

  return (
    <div
      tabIndex={0}
      data-person-id={person.id}
      className={`person-card ${isSelected ? "selected" : ""} ${
        isChildHighlighted ? "child-highlighted" : ""
      } ${
        isDimmed ? "dimmed" : ""
      } ${hasWarning ? "warning" : ""} ${isMatch ? "match" : ""} ${
        isTimelineDimmed ? "timeline-dim" : ""
      }`}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <Handle
        type="source"
        id="left"
        position={Position.Left}
        isConnectable={false}
      />
      <Handle
        type="source"
        id="right"
        position={Position.Right}
        isConnectable={false}
      />
      <div
        className={`person-image ${isDeceased ? "deceased" : ""}`}
        style={
          person.avatar_url
            ? { backgroundImage: `url(${withBasePath(person.avatar_url)})` }
            : undefined
        }
      />
      {hasWarning && (
        <div className="person-warning" title={warningMessage}>
          <FaExclamationTriangle />
        </div>
      )}
      {isSelected && (
        <button
          className={person.info ? "person-info" : "person-add-info"}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onInfo?.(person);
          }}
          title={person.info ? copy.infoTitle : copy.descriptionAdd}
          aria-label={person.info ? copy.infoTitle : copy.descriptionAdd}
        >
          {person.info ? (
            <FaInfoCircle />
          ) : (
            <>
              <FaPen />
              {copy.descriptionAdd}
            </>
          )}
        </button>
      )}
      <div className="person-body">
        <div className="person-name">{person.name}</div>
        <div className="person-meta">
          <FaBirthdayCake />
          <span>{birthLabel}</span>
        </div>
        <div className="person-meta">
          {isDeceased ? <FaSkull /> : <FaRegHeart />}
          <span>{deathLabel}</span>
        </div>
        <div className="person-meta">
          <FaMapMarkerAlt />
          <span>{person.birth_place || copy.unknown}</span>
        </div>
      </div>
      <Handle
        type="source"
        id="bottom"
        position={Position.Bottom}
        isConnectable={false}
      />
    </div>
  );
};

const MarriageNode = ({ data }) => (
  <div className={`marriage-node ${data.isDimmed ? "dimmed" : ""}`}>
    <FaHeart />
    <Handle
      type="target"
      id="left"
      position={Position.Left}
      isConnectable={false}
    />
    <Handle
      type="target"
      id="right"
      position={Position.Right}
      isConnectable={false}
    />
    <Handle
      type="source"
      id="bottom"
      position={Position.Bottom}
      isConnectable={false}
    />
  </div>
);

const FamilyEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}) => {
  const offset = data?.offset ?? 0;
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
    offset,
  });

  return <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />;
};

class TreeErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    const { hasError } = this.state;
    const { title, message, actionLabel, onRetry, children } = this.props;

    if (hasError) {
      return (
        <div className="tree-error" role="alert">
          <div className="tree-error-card">
            <div className="tree-error-title">{title}</div>
            <div className="tree-error-message">{message}</div>
            <button className="tree-error-action" type="button" onClick={onRetry}>
              {actionLabel}
            </button>
          </div>
        </div>
      );
    }

    return children;
  }
}

const FlowCanvas = ({
  nodes,
  edges,
  onSelect,
  selectedId,
  onPrint,
  fitViewKey,
  onToggleWarnings,
  showWarnings,
  warningsToggleLabel,
  printLabel,
  dataModeLabel,
  dataModeTooltip,
  dataModeIcon,
  onOpenModeInfo,
  theme,
}) => {
  const { fitView, setCenter } = useReactFlow();
  const nodeTypes = useMemo(
    () => ({ person: PersonNode, marriage: MarriageNode }),
    [],
  );
  const edgeTypes = useMemo(() => ({ family: FamilyEdge }), []);

  const handlePrint = () => {
    fitView({ padding: 0.2, duration: 300 });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => onPrint(), 150);
      });
    });
  };

  useEffect(() => {
    if (!selectedId) return;
    const node = nodes.find((item) => item.id === selectedId);
    if (!node) return;
    setCenter(node.position.x + personWidth / 2, node.position.y + personHeight / 2, {
      zoom: 1.1,
      duration: 600,
    });
  }, [nodes, selectedId, setCenter]);

  useEffect(() => {
    if (fitViewKey === 0) return;
    fitView({ padding: 0.2, duration: 400 });
  }, [fitViewKey, fitView]);

  return (
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        forceColorMode={theme}
        nodesConnectable={false}
        onNodeClick={(_event, node) => {
          if (node.type === "person") {
            onSelect(node.id);
          }
        }}
        defaultEdgeOptions={{
          style: { stroke: "#7b86a4", strokeWidth: 2 },
          pathOptions: { offset: 20 },
          markerEnd: "",
        }}
      >
      <Background gap={16} color="#d6dbe8" />
      <Controls showInteractive={false}>
        <ControlButton
          onClick={onToggleWarnings}
          title={warningsToggleLabel}
          aria-label={warningsToggleLabel}
          aria-pressed={showWarnings}
          className={`warning-toggle ${showWarnings ? "is-on" : "is-off"}`}
        >
          <FaExclamationTriangle />
        </ControlButton>
        <ControlButton onClick={handlePrint} title={printLabel} aria-label={printLabel}>
          <FaPrint />
        </ControlButton>
        <ControlButton
          onClick={onOpenModeInfo}
          title={dataModeTooltip}
          aria-label={`${dataModeLabel}. ${dataModeTooltip}`}
        >
          {dataModeIcon}
        </ControlButton>
      </Controls>
    </ReactFlow>
  );
};

const App = () => {
  const {
    people,
    loading,
    error,
    dataMode,
    loadPeople,
    createPerson,
    updatePerson,
    removePerson,
    importCsv,
    exportCsv,
    uploadAvatar,
  } = usePeopleData();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [pendingNodeFocusId, setPendingNodeFocusId] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [locale, setLocale] = useState("en-US");
  const [theme, setTheme] = useState("light");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [draftLocale, setDraftLocale] = useState("en-US");
  const [draftTheme, setDraftTheme] = useState("light");
  const [showWarnings, setShowWarnings] = useState(true);
  const [fitViewKey, setFitViewKey] = useState(0);
  const [treeErrorKey, setTreeErrorKey] = useState(0);
  const [selectedInfo, setSelectedInfo] = useState(null);
  // Text being written in the info dialog, or null while only reading.
  const [infoDraft, setInfoDraft] = useState(null);
  const [infoError, setInfoError] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [timelineStart, setTimelineStart] = useState("");
  const [timelineEnd, setTimelineEnd] = useState("");
  const [timelineSpeed, setTimelineSpeed] = useState(900);
  const [timelineYear, setTimelineYear] = useState(null);
  const [isTimelineRunning, setIsTimelineRunning] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState("add");
  const [editorDraft, setEditorDraft] = useState(createEmptyPerson());
  const [editorIdLocked, setEditorIdLocked] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [actionError, setActionError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isModeInfoOpen, setIsModeInfoOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importError, setImportError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const timelineEndRef = useRef(0);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const settingsModalRef = useRef(null);
  const timelineModalRef = useRef(null);
  const infoModalRef = useRef(null);
  const editorModalRef = useRef(null);
  const importModalRef = useRef(null);
  const modeInfoModalRef = useRef(null);

  useModalFocusTrap(isSettingsOpen, settingsModalRef);
  useModalFocusTrap(isTimelineOpen, timelineModalRef);
  useModalFocusTrap(Boolean(selectedInfo), infoModalRef);
  useModalFocusTrap(isEditorOpen, editorModalRef);
  useModalFocusTrap(isImportOpen, importModalRef);
  useModalFocusTrap(isModeInfoOpen, modeInfoModalRef);


  useEffect(() => {
    loadPeople();
  }, [loadPeople]);

  const openInfo = (person) => {
    setSelectedInfo(person);
    setInfoDraft(person.info ? null : "");
    setInfoError("");
  };

  const isInfoDirty =
    infoDraft !== null && infoDraft.trim() !== (selectedInfo?.info || "");
  const canCloseInfo = () =>
    !isInfoDirty || window.confirm(getTranslations(locale).descriptionDiscard);

  useEffect(() => {
    const isAnyModalOpen = Boolean(
      isSettingsOpen ||
        isTimelineOpen ||
        selectedInfo ||
        isEditorOpen ||
        isImportOpen ||
        isModeInfoOpen,
    );
    const handleKey = (event) => {
      if (event.key === "Escape") {
        if (isAnyModalOpen) {
          if (!canCloseInfo()) return;
          setIsSettingsOpen(false);
          setIsTimelineOpen(false);
          setSelectedInfo(null);
          setIsEditorOpen(false);
          setIsImportOpen(false);
          setIsModeInfoOpen(false);
          return;
        }
        setSelectedId("");
        setSelectedInfo(null);
        setFitViewKey((value) => value + 1);
        return;
      }
      // Shortcuts must not steal keys from form fields, buttons or open dialogs.
      const isUsingControl =
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, button, a, [contenteditable]");
      if (
        isAnyModalOpen ||
        isUsingControl ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      const person = people.find((entry) => entry.id === selectedId);
      if (!person) return;
      if (event.key === "Enter") {
        // Otherwise this key press also acts on whatever the dialog focuses.
        event.preventDefault();
        openInfo(person);
      }
      if (event.key.toLowerCase() === "e") {
        event.preventDefault();
        event.stopPropagation();
        setEditorMode("edit");
        setEditorDraft(normalizePerson(person));
        setEditorIdLocked(true);
        setEditorError("");
        setIsEditorOpen(true);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [
    selectedId,
    selectedInfo,
    isInfoDirty,
    locale,
    people,
    isSettingsOpen,
    isTimelineOpen,
    isEditorOpen,
    isImportOpen,
    isModeInfoOpen,
  ]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const storedLocale = localStorage.getItem("family-map-locale");
    const storedTheme = localStorage.getItem("family-map-theme");
    const storedWarnings = localStorage.getItem("family-map-show-warnings");
    if (storedLocale && translations[storedLocale]) {
      setLocale(storedLocale);
    }
    if (storedTheme === "light" || storedTheme === "dark") {
      setTheme(storedTheme);
    }
    if (storedWarnings === "false") {
      setShowWarnings(false);
    }
  }, []);

  useEffect(() => {
    if (isSettingsOpen) {
      setDraftLocale(locale);
      setDraftTheme(theme);
    }
  }, [isSettingsOpen, locale, theme]);

  useEffect(() => {
    const handleClick = (event) => {
      if (!searchRef.current) return;
      if (!searchRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (!isTimelineRunning || timelineYear === null) return;
    const timeoutId = setTimeout(() => {
      if (timelineYear >= timelineEndRef.current) {
        setIsTimelineRunning(false);
        setTimelineYear(null);
      } else {
        setTimelineYear(timelineYear + 1);
      }
    }, timelineSpeed);
    return () => clearTimeout(timeoutId);
  }, [isTimelineRunning, timelineYear, timelineSpeed]);


  const copy = getTranslations(locale);
  const { warnings, warningIds, warningById } = useMemo(
    () => buildWarnings(people, locale),
    [people, locale],
  );

  const currentYear = new Date().getFullYear();
  const { minTimelineYear } = useMemo(() => {
    const years = people
      .flatMap((person) => [
        getYearFromDate(person.birth_day),
        getYearFromDate(person.death_day),
      ])
      .filter((year) => Number.isFinite(year));
    if (!years.length) {
      return { minTimelineYear: currentYear };
    }
    return { minTimelineYear: Math.min(...years) };
  }, [people, currentYear]);

  useEffect(() => {
    if (!isTimelineOpen) return;
    setTimelineStart(String(minTimelineYear));
    setTimelineEnd(String(currentYear));
  }, [isTimelineOpen, minTimelineYear, currentYear]);

  const filteredMatches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return [];
    return people.filter((person) => person.name.toLowerCase().includes(term));
  }, [people, searchTerm]);

  const matches = useMemo(() => filteredMatches.slice(0, 8), [filteredMatches]);

  const matchIds = useMemo(
    () => new Set(filteredMatches.map((person) => person.id)),
    [filteredMatches],
  );

  useEffect(() => {
    if (!matches.length) {
      setActiveMatchIndex(0);
    }
  }, [matches]);

  const infoParagraphs = useMemo(() => {
    if (!selectedInfo?.info) return [];
    return selectedInfo.info
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
  }, [selectedInfo]);

  const selectedAge = useMemo(() => {
    if (!selectedInfo?.birth_day) return null;
    return getAgeYears(selectedInfo.birth_day, selectedInfo.death_day);
  }, [selectedInfo]);

  const parsedTimelineStart = Number.parseInt(timelineStart, 10);
  const parsedTimelineEnd = Number.parseInt(timelineEnd, 10);
  const isTimelineRangeValid =
    Number.isFinite(parsedTimelineStart) &&
    Number.isFinite(parsedTimelineEnd) &&
    parsedTimelineEnd > parsedTimelineStart;

  const { nodes, edges } = useMemo(
    () =>
      buildGraph(
        people,
        selectedId,
        locale,
        warningIds,
        warningById,
        matchIds,
        openInfo,
        showWarnings,
        timelineYear,
      ),
    [
      people,
      selectedId,
      locale,
      warningIds,
      warningById,
      matchIds,
      showWarnings,
      timelineYear,
    ],
  );

  const handleStopTimeline = () => {
    setIsTimelineRunning(false);
    setTimelineYear(null);
  };

  const handleToggleWarnings = () => {
    const next = !showWarnings;
    setShowWarnings(next);
    localStorage.setItem("family-map-show-warnings", next ? "true" : "false");
  };

  const handleSelect = (id, options = {}) => {
    const { focusNode = false } = options;
    setSelectedId(id);
    setSelectedInfo(null);
    setPendingNodeFocusId(focusNode ? id : "");
  };

  const warningsToggleLabel = showWarnings
    ? copy.warningsHide
    : copy.warningsShow;
  const dataModeLabel =
    dataMode === "api" ? copy.dataModeApi : copy.dataModeLocal;
  const dataModeTooltip =
    dataMode === "api" ? copy.dataModeApiTooltip : copy.dataModeLocalTooltip;
  const dataModeIcon = dataMode === "api" ? <FaHome /> : <FaCloud />;
  const normalizedRepoUrl = appRepoUrl.replace(/\/+$/g, "");
  const isKnownCommit = appCommitSha && appCommitSha !== "unknown";
  const commitLabel = isKnownCommit
    ? appCommitSha.slice(0, 7)
    : copy.modeInfoUnknownCommit;
  const commitUrl = isKnownCommit ? `${normalizedRepoUrl}/commit/${appCommitSha}` : "";

  const sortedPeople = useMemo(
    () => [...people].sort((left, right) => left.name.localeCompare(right.name)),
    [people],
  );

  const parentOptions = useMemo(
    () => sortedPeople.filter((person) => person.id !== editorDraft.id),
    [sortedPeople, editorDraft.id],
  );

  const focusInfoDialog = (selector) =>
    requestAnimationFrame(() => infoModalRef.current?.querySelector(selector)?.focus());

  const handleEditInfo = () => {
    setInfoDraft(selectedInfo.info);
    focusInfoDialog("textarea");
  };

  const handleSaveInfo = async () => {
    const person = people.find((entry) => entry.id === selectedInfo.id);
    if (!person || isSaving) return;
    setInfoError("");
    setIsSaving(true);
    try {
      const saved = await updatePerson({ ...person, info: infoDraft });
      setSelectedInfo(saved);
      setInfoDraft(null);
      focusInfoDialog(".modal-close");
    } catch (err) {
      setInfoError(copy.editorErrorSave);
    } finally {
      setIsSaving(false);
    }
  };

  const openAddPerson = () => {
    setEditorMode("add");
    setEditorDraft(createEmptyPerson());
    setEditorIdLocked(false);
    setEditorError("");
    setIsEditorOpen(true);
  };

  const openEditPerson = (personId) => {
    const person = people.find((entry) => entry.id === personId);
    if (!person) return;
    setEditorMode("edit");
    setEditorDraft(normalizePerson(person));
    setEditorIdLocked(true);
    setEditorError("");
    setIsEditorOpen(true);
  };

  const closeEditor = () => {
    setIsEditorOpen(false);
    setEditorError("");
  };

  const handleEditorNameChange = (value) => {
    setEditorDraft((prev) => {
      const next = { ...prev, name: value };
      if (!editorIdLocked) {
        next.id = slugifyId(value);
      }
      return next;
    });
  };

  const handleEditorIdChange = (value) => {
    setEditorIdLocked(true);
    setEditorDraft((prev) => ({ ...prev, id: value }));
  };

  const handleSavePerson = async () => {
    setEditorError("");
    if (!editorDraft.name || !editorDraft.id) {
      setEditorError(copy.editorErrorRequired);
      return;
    }
    if (editorMode === "add" && people.some((person) => person.id === editorDraft.id)) {
      setEditorError(copy.editorErrorDuplicate);
      return;
    }
    setIsSaving(true);
    try {
      if (editorMode === "add") {
        await createPerson(editorDraft);
      } else {
        await updatePerson(editorDraft);
      }
      setSelectedId(editorDraft.id);
      closeEditor();
    } catch (err) {
      setEditorError(copy.editorErrorSave);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePerson = async () => {
    if (!editorDraft.id) return;
    if (!window.confirm(copy.deleteConfirm)) return;
    setIsSaving(true);
    try {
      await removePerson(editorDraft.id);
      if (selectedId === editorDraft.id) {
        setSelectedId("");
      }
      closeEditor();
    } catch (err) {
      setEditorError(copy.editorErrorDelete);
    } finally {
      setIsSaving(false);
    }
  };

  const handleImportSubmit = async () => {
    if (!importFile) return;
    setImportError("");
    setIsImporting(true);
    try {
      await importCsv(importFile, "replace");
      setSelectedId("");
      setSearchTerm("");
      setIsSearchOpen(false);
      setIsImportOpen(false);
      setImportFile(null);
    } catch (err) {
      setImportError(
        [
          copy.importError,
          copy.importErrorReasons[err?.code],
          err?.code && copy.importErrorUnchanged,
        ]
          .filter(Boolean)
          .join(" "),
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleExport = async () => {
    setActionError("");
    try {
      const csv = await exportCsv();
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "people.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(copy.exportError);
    }
  };

  const handleAvatarUpload = async (file) => {
    if (!file) return;
    setEditorError("");
    setAvatarUploading(true);
    try {
      const url = await uploadAvatar(file, editorDraft.name);
      if (url) {
        setEditorDraft((prev) => ({ ...prev, avatar_url: url }));
      }
    } catch (err) {
      setEditorError(copy.editorErrorSave);
    } finally {
      setAvatarUploading(false);
    }
  };

  useEffect(() => {
    if (!pendingNodeFocusId || pendingNodeFocusId !== selectedId) return;

    const focusNode = () => {
      const cards = document.querySelectorAll(".person-card[data-person-id]");
      for (const card of cards) {
        if (card.dataset.personId === pendingNodeFocusId) {
          card.focus();
          return true;
        }
      }
      return false;
    };

    if (focusNode()) {
      setPendingNodeFocusId("");
      return;
    }

    const frameId = requestAnimationFrame(() => {
      focusNode();
      setPendingNodeFocusId("");
    });

    return () => cancelAnimationFrame(frameId);
  }, [pendingNodeFocusId, selectedId, nodes]);

  return (
    <div className={`app-shell ${theme}`}>
      <div className="toolbar">
        <div className="title-row">
          <img className="title-icon" src={withBasePath("/favicon.png")} alt="" />
          <div className="title-stack">
            <div className="title">{copy.title}</div>
            <div className="subtitle">{copy.subtitle}</div>
          </div>
        </div>
        <div className="search" ref={searchRef}>
          <input
            ref={searchInputRef}
            type="text"
            placeholder={copy.searchPlaceholder}
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setIsSearchOpen(true);
              setActiveMatchIndex(0);
            }}
            onFocus={() => setIsSearchOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setSearchTerm("");
                setIsSearchOpen(false);
                setActiveMatchIndex(0);
                return;
              }
              if (!matches.length) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveMatchIndex((index) => Math.min(index + 1, matches.length - 1));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveMatchIndex((index) => Math.max(index - 1, 0));
              }
              if (event.key === "Enter") {
                event.preventDefault();
                const chosen = matches[activeMatchIndex] || matches[0];
                if (chosen) {
                  handleSelect(chosen.id, { focusNode: true });
                  setSearchTerm(chosen.name);
                  setIsSearchOpen(false);
                  setActiveMatchIndex(0);
                }
              }
            }}
          />
          {isSearchOpen && matches.length > 0 && (
            <div className="search-results">
              {matches.map((person, index) => (
                <button
                  key={person.id}
                  type="button"
                  className={index === activeMatchIndex ? "active" : ""}
                  onMouseDown={() => {
                    handleSelect(person.id);
                    setSearchTerm(person.name);
                    setIsSearchOpen(false);
                    setActiveMatchIndex(0);
                  }}
                >
                  {person.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="toolbar-actions">
          {selectedId && (
            <button
              className="reset"
              type="button"
              onClick={() => {
                setSelectedId("");
                setSelectedInfo(null);
              }}
            >
              {copy.clearHighlight}
            </button>
          )}
          <button className="settings" type="button" onClick={openAddPerson}>
            <FaUserPlus />
            {copy.addPerson}
          </button>
          {selectedId && (
            <button
              className="settings"
              type="button"
              onClick={() => openEditPerson(selectedId)}
            >
              <FaPen />
              {copy.editPerson}
            </button>
          )}
          <button
            className="settings"
            type="button"
            onClick={() => {
              setImportError("");
              setImportFile(null);
              setIsImportOpen(true);
            }}
          >
            <FaFileUpload />
            {copy.importCsv}
          </button>
          <button className="settings" type="button" onClick={handleExport}>
            <FaFileDownload />
            {copy.exportCsv}
          </button>
          <button
            className={`settings ${isTimelineRunning ? "stop" : ""}`}
            type="button"
            onClick={() => {
              if (isTimelineRunning) {
                handleStopTimeline();
              } else {
                setIsTimelineOpen(true);
              }
            }}
          >
            <FaClock />
            {isTimelineRunning ? copy.timelineStop : copy.timeline}
          </button>
          <button
            className="settings"
            type="button"
            onClick={() => setIsSettingsOpen(true)}
          >
            <FaCog />
            {copy.settings}
          </button>
        </div>
      </div>
      {showWarnings && warnings.length > 0 && (
        <div className="warning-banner">
          <div className="warning-content">
            <span className="warning-title">{copy.warningsTitle}:</span>
            <span className="warning-list">{warnings.join(" ")}</span>
          </div>
          <button
            className="warning-dismiss"
            type="button"
            onClick={handleToggleWarnings}
          >
            {copy.close}
          </button>
        </div>
      )}
      {loading && <div className="loading-banner">{copy.loading}</div>}
      {(error || actionError) && (
        <div className="warning-banner error-banner">
          <div className="warning-content">{error || actionError}</div>
          <button
            className="warning-dismiss"
            type="button"
            onClick={() => setActionError("")}
          >
            {copy.close}
          </button>
        </div>
      )}
      <div className="flow-wrapper">
        <TreeErrorBoundary
          title={copy.treeErrorTitle}
          message={copy.treeErrorMessage}
          actionLabel={copy.treeErrorAction}
          onRetry={() => setTreeErrorKey((value) => value + 1)}
          resetKey={treeErrorKey}
        >
          <ReactFlowProvider key={treeErrorKey}>
            <FlowCanvas
              nodes={nodes}
              edges={edges}
              onSelect={handleSelect}
              selectedId={selectedId}
              onPrint={() => window.print()}
              fitViewKey={fitViewKey}
              onToggleWarnings={handleToggleWarnings}
              showWarnings={showWarnings}
              warningsToggleLabel={warningsToggleLabel}
              printLabel={copy.print}
              dataModeLabel={dataModeLabel}
              dataModeTooltip={dataModeTooltip}
              dataModeIcon={dataModeIcon}
              onOpenModeInfo={() => setIsModeInfoOpen(true)}
              theme={theme}
            />
          </ReactFlowProvider>
        </TreeErrorBoundary>
      </div>
      {isModeInfoOpen && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal mode-info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mode-info-modal-title"
            ref={modeInfoModalRef}
          >
            <div className="modal-header">
              <div>
                <div className="modal-title" id="mode-info-modal-title">
                  {copy.modeInfoTitle}
                </div>
                <div className="modal-subtitle">{copy.modeInfoSubtitle}</div>
              </div>
            </div>
            <div className="modal-body mode-info-grid">
              <div className={`mode-card ${dataMode === "api" ? "is-active" : ""}`}>
                <div className="mode-card-header">
                  <div className="mode-card-title">
                    <FaHome />
                    {copy.dataModeApi}
                  </div>
                  {dataMode === "api" && (
                    <span className="mode-card-badge">{copy.modeInfoCurrent}</span>
                  )}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoPrivacy}:</strong> {copy.modeInfoSelfHostedPrivacy}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoStorage}:</strong> {copy.modeInfoSelfHostedStorage}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoSync}:</strong> {copy.modeInfoSelfHostedSync}
                </div>
              </div>
              <div className={`mode-card ${dataMode === "local" ? "is-active" : ""}`}>
                <div className="mode-card-header">
                  <div className="mode-card-title">
                    <FaCloud />
                    {copy.dataModeLocal}
                  </div>
                  {dataMode === "local" && (
                    <span className="mode-card-badge">{copy.modeInfoCurrent}</span>
                  )}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoPrivacy}:</strong> {copy.modeInfoCloudPrivacy}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoStorage}:</strong> {copy.modeInfoCloudStorage}
                </div>
                <div className="mode-card-line">
                  <strong>{copy.modeInfoSync}:</strong> {copy.modeInfoCloudSync}
                </div>
              </div>
              <a
                className="mode-docs-link"
                href={`${normalizedRepoUrl}#data-modes`}
                target="_blank"
                rel="noreferrer"
              >
                {copy.modeInfoDocs}
                <FaExternalLinkAlt />
              </a>
              <div className="mode-build-meta">
                <span className="mode-build-label">{copy.modeInfoBuild}</span>
                {isKnownCommit ? (
                  <a
                    className="mode-build-link"
                    href={commitUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {commitLabel}
                    <FaExternalLinkAlt />
                  </a>
                ) : (
                  <span className="mode-build-value">{commitLabel}</span>
                )}
              </div>
              <a
                className="mode-docs-link"
                href={normalizedRepoUrl}
                target="_blank"
                rel="noreferrer"
              >
                {copy.modeInfoRepo}
                <FaExternalLinkAlt />
              </a>
            </div>
            <div className="modal-footer">
              <button className="modal-close" type="button" onClick={() => setIsModeInfoOpen(false)}>
                {copy.close}
              </button>
            </div>
          </div>
        </div>
      )}
      {timelineYear !== null && (
        <div className="timeline-toast" role="status" aria-live="polite" aria-atomic="true">
          {timelineYear}
        </div>
      )}
      {isSettingsOpen && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            ref={settingsModalRef}
          >
            <div className="modal-header">
              <div>
                <div className="modal-title" id="settings-modal-title">
                  {copy.modalTitle}
                </div>
                <div className="modal-subtitle">{copy.modalSubtitle}</div>
              </div>
            </div>
            <div className="modal-body">
              <label className="field">
                <span>{copy.locale}</span>
                <select
                  value={draftLocale}
                  onChange={(event) => setDraftLocale(event.target.value)}
                >
                  <option value="en-US">English (US)</option>
                  <option value="es-ES">Español (ES)</option>
                  <option value="ca-ES">Català (ES)</option>
                  <option value="pt-BR">Português (BR)</option>
                </select>
              </label>
              <label className="field">
                <span>{copy.theme}</span>
                <select
                  value={draftTheme}
                  onChange={(event) => setDraftTheme(event.target.value)}
                >
                  <option value="light">{copy.themeLight}</option>
                  <option value="dark">{copy.themeDark}</option>
                </select>
              </label>
            </div>
            <div className="modal-footer">
              <button
                className="modal-close"
                type="button"
                onClick={() => setIsSettingsOpen(false)}
              >
                {copy.close}
              </button>
              <button
                className="modal-save"
                type="button"
                onClick={() => {
                  setLocale(draftLocale);
                  setTheme(draftTheme);
                  localStorage.setItem("family-map-locale", draftLocale);
                  localStorage.setItem("family-map-theme", draftTheme);
                  setIsSettingsOpen(false);
                }}
              >
                {copy.save}
              </button>
            </div>
          </div>
        </div>
      )}
      {isTimelineOpen && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timeline-modal-title"
            ref={timelineModalRef}
          >
            <div className="modal-header">
              <div>
                <div className="modal-title" id="timeline-modal-title">
                  {copy.timelineTitle}
                </div>
                <div className="modal-subtitle">{copy.timelineSubtitle}</div>
              </div>
            </div>
            <div className="modal-body">
              <label className="field">
                <span>{copy.timelineStart}</span>
                <input
                  type="number"
                  min={minTimelineYear}
                  max={currentYear}
                  value={timelineStart}
                  onChange={(event) => setTimelineStart(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{copy.timelineEnd}</span>
                <input
                  type="number"
                  min={minTimelineYear}
                  max={currentYear}
                  value={timelineEnd}
                  onChange={(event) => setTimelineEnd(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{copy.timelineSpeed}</span>
                <select
                  value={timelineSpeed}
                  onChange={(event) => setTimelineSpeed(Number(event.target.value))}
                >
                  <option value={1500}>{copy.timelineSpeedSlow}</option>
                  <option value={900}>{copy.timelineSpeedNormal}</option>
                  <option value={500}>{copy.timelineSpeedFast}</option>
                </select>
              </label>
            </div>
            <div className="modal-footer">
              <button
                className="modal-close"
                type="button"
                onClick={() => setIsTimelineOpen(false)}
              >
                {copy.timelineCancel}
              </button>
              <button
                className="modal-save"
                type="button"
                disabled={!isTimelineRangeValid}
                onClick={() => {
                  if (!isTimelineRangeValid) return;
                  timelineEndRef.current = parsedTimelineEnd;
                  setTimelineYear(parsedTimelineStart);
                  setIsTimelineRunning(true);
                  setIsTimelineOpen(false);
                }}
              >
                {copy.timelinePlay}
              </button>
            </div>
          </div>
        </div>
      )}
      {isEditorOpen && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-modal-title"
            ref={editorModalRef}
          >
            <div className="modal-header">
              <div>
                <div className="modal-title" id="editor-modal-title">
                  {editorMode === "add"
                    ? copy.personModalAddTitle
                    : copy.personModalEditTitle}
                </div>
                <div className="modal-subtitle">{copy.personModalSubtitle}</div>
              </div>
            </div>
            <div className="modal-body">
              <label className="field">
                <span>{copy.personNameLabel}</span>
                <input
                  type="text"
                  value={editorDraft.name}
                  onChange={(event) => handleEditorNameChange(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{copy.personIdLabel}</span>
                <input
                  type="text"
                  value={editorDraft.id}
                  disabled={editorMode === "edit"}
                  onChange={(event) => handleEditorIdChange(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{copy.birthDateLabel}</span>
                <input
                  type="date"
                  value={editorDraft.birth_day}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      birth_day: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>{copy.deathDateLabel}</span>
                <input
                  type="date"
                  value={editorDraft.death_day}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      death_day: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>{copy.birthPlaceLabel}</span>
                <input
                  type="text"
                  value={editorDraft.birth_place}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      birth_place: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>{copy.fatherLabel}</span>
                <select
                  value={editorDraft.father}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      father: event.target.value,
                    }))
                  }
                >
                  <option value="">{copy.unknown}</option>
                  {parentOptions.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{copy.motherLabel}</span>
                <select
                  value={editorDraft.mother}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      mother: event.target.value,
                    }))
                  }
                >
                  <option value="">{copy.unknown}</option>
                  {parentOptions.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </label>
              {dataMode !== "api" && (
                <label className="field">
                  <span>{copy.avatarUrlLabel}</span>
                  <input
                    type="text"
                    value={editorDraft.avatar_url}
                    onChange={(event) =>
                      setEditorDraft((prev) => ({
                        ...prev,
                        avatar_url: event.target.value,
                      }))
                    }
                  />
                </label>
              )}
              {dataMode === "api" && (
                <label className="field">
                  <span>{copy.avatarUploadLabel}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={avatarUploading}
                    onChange={(event) =>
                      handleAvatarUpload(event.target.files?.[0])
                    }
                  />
                </label>
              )}
              <label className="field">
                <span>{copy.infoLabel}</span>
                <textarea
                  rows={4}
                  value={editorDraft.info}
                  onChange={(event) =>
                    setEditorDraft((prev) => ({
                      ...prev,
                      info: event.target.value,
                    }))
                  }
                />
              </label>
              {editorError && <div className="form-error">{editorError}</div>}
            </div>
            <div className="modal-footer">
              {editorMode === "edit" && (
                <button
                  className="modal-delete"
                  type="button"
                  onClick={handleDeletePerson}
                >
                  <FaTrash />
                  {copy.deletePerson}
                </button>
              )}
              <button className="modal-close" type="button" onClick={closeEditor}>
                {copy.close}
              </button>
              <button
                className="modal-save"
                type="button"
                disabled={isSaving}
                onClick={handleSavePerson}
              >
                {editorMode === "add" ? copy.editorCreate : copy.editorUpdate}
              </button>
            </div>
          </div>
        </div>
      )}
      {isImportOpen && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-modal-title"
            ref={importModalRef}
          >
            <div className="modal-header">
              <div>
                <div className="modal-title" id="import-modal-title">
                  {copy.importTitle}
                </div>
                <div className="modal-subtitle">{copy.importSubtitle}</div>
              </div>
            </div>
            <div className="modal-body">
              <div className="field">
                <span>{copy.importColumnsTitle}</span>
                <ul className="import-guidance-list">
                  {PERSON_FIELDS.map((field) => (
                    <li key={field}>
                      <code>{field}</code>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="field">
                <span>{copy.importNotesTitle}</span>
                <ul className="import-guidance-list">
                  <li>{copy.importNoteDate}</li>
                  <li>{copy.importNoteBlank}</li>
                  <li>{copy.importNoteIds}</li>
                  <li>{copy.importNoteTemplate}</li>
                </ul>
              </div>
              <label className="field">
                <span>{copy.importCsv}</span>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(event) => setImportFile(event.target.files?.[0] || null)}
                />
              </label>
              {importError && <div className="form-error">{importError}</div>}
            </div>
            <div className="modal-footer">
              <button
                className="modal-close"
                type="button"
                onClick={() => {
                  setIsImportOpen(false);
                  setImportError("");
                }}
              >
                {copy.importCancel}
              </button>
              <button
                className="modal-save"
                type="button"
                disabled={!importFile || isImporting}
                onClick={handleImportSubmit}
              >
                {copy.importAction}
              </button>
            </div>
          </div>
        </div>
      )}
      {selectedInfo && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-modal-title"
            ref={infoModalRef}
          >
            <div className="modal-header">
              <div className="info-header">
                <div className="modal-title" id="info-modal-title">
                  {copy.infoTitle} {selectedInfo.name}
                </div>
                <div className="info-meta">
                  <span className="info-line">
                    {formatDate(selectedInfo.birth_day, locale) || copy.unknown}
                    {selectedInfo.death_day
                      ? ` - ${formatDate(selectedInfo.death_day, locale)}`
                      : ""}
                    {selectedAge !== null && ` (${selectedAge} ${copy.yearsLabel})`}
                    {` · ${selectedInfo.birth_place || copy.unknown}`}
                  </span>
                </div>
              </div>
            </div>
            <div className="modal-body info-body">
              <div
                className={`info-avatar ${
                  selectedInfo.death_day ? "deceased" : ""
                }`}
                style={
                  selectedInfo.avatar_url
                    ? {
                        backgroundImage: `url(${withBasePath(
                          selectedInfo.avatar_url,
                        )})`,
                      }
                    : undefined
                }
              />
              <div className="info-text">
                {infoDraft === null ? (
                  infoParagraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))
                ) : (
                  <label className="field">
                    <span>{copy.infoLabel}</span>
                    <textarea
                      rows={8}
                      value={infoDraft}
                      placeholder={copy.descriptionPlaceholder}
                      disabled={isSaving}
                      onChange={(event) => setInfoDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                          event.preventDefault();
                          if (isInfoDirty) handleSaveInfo();
                        }
                      }}
                    />
                  </label>
                )}
                {infoError && <div className="form-error">{infoError}</div>}
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="modal-close"
                type="button"
                onClick={() => {
                  if (canCloseInfo()) setSelectedInfo(null);
                }}
              >
                {copy.close}
              </button>
              {infoDraft === null ? (
                <button className="modal-save" type="button" onClick={handleEditInfo}>
                  {selectedInfo.info ? copy.descriptionEdit : copy.descriptionAdd}
                </button>
              ) : (
                <button
                  className="modal-save"
                  type="button"
                  disabled={!isInfoDirty || isSaving}
                  onClick={handleSaveInfo}
                >
                  {copy.save}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
