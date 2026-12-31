import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BaseEdge,
  Handle,
  NodeToolbar,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  getStraightPath,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/style.css";
import { LuMaximize, LuMinus, LuPlus } from "react-icons/lu";
import { formatDate, formatLifespan, getLife } from "../dates";
import { CARD, layoutFamily } from "../familyLayout";
import { useApp } from "../ui";
import { Avatar } from "./Common";

// What changes while browsing. Kept apart from the nodes so that selecting
// someone or moving through time does not lay the tree out again.
const ViewContext = createContext(null);

const timeState = (person, year) => {
  if (year === null) return "";
  const { birth, end } = getLife(person);
  if (birth === null) return "is-unborn";
  if (year < birth) return "is-unborn";
  return end !== null && year > end ? "is-past" : "";
};

const PersonCard = memo(({ data: { person } }) => {
  const view = useContext(ViewContext);
  const { t } = useApp();
  const { birth } = getLife(person);
  const time = timeState(person, view.year);
  const isSelected = view.selectedId === person.id;
  const isFaded =
    view.year === null && view.closeIds && !view.closeIds.has(person.id);
  const note =
    view.year !== null && !time
      ? t("age", { age: view.year - birth })
      : [formatLifespan(person), person.birth_place].filter(Boolean).join(" · ");
  return (
    <div
      role="button"
      tabIndex={0}
      data-person-id={person.id}
      aria-pressed={isSelected}
      className={`card ${isSelected ? "is-selected" : ""} ${isFaded ? "is-faded" : ""} ${
        view.matchIds?.has(person.id) ? "is-match" : ""
      } ${view.issueIds.has(person.id) ? "has-issue" : ""} ${
        view.travelerId === person.id ? "is-traveler" : ""
      } ${time}`}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        view.onSelect(person.id);
      }}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <Handle type="source" id="left" position={Position.Left} isConnectable={false} />
      <Handle type="source" id="right" position={Position.Right} isConnectable={false} />
      <Handle type="source" id="bottom" position={Position.Bottom} isConnectable={false} />
      <Avatar person={person} />
      <span className="card-text">
        <span className="card-name">{person.name}</span>
        <span className="card-note">{note || t("noDates")}</span>
      </span>
    </div>
  );
});

// Where the lines of two partners meet. Pointing at it tells about their union.
const MeetingPoint = memo(({ data: { union } }) => {
  const { locale } = useApp();
  const [isPointed, setIsPointed] = useState(false);
  return (
    <span
      className={`meeting ${union ? "has-union" : ""}`}
      onMouseEnter={() => setIsPointed(true)}
      onMouseLeave={() => setIsPointed(false)}
    >
      <Handle type="target" id="left" position={Position.Left} isConnectable={false} />
      <Handle type="target" id="right" position={Position.Right} isConnectable={false} />
      <Handle type="source" id="bottom" position={Position.Bottom} isConnectable={false} />
      {union && (
        <NodeToolbar
          isVisible={isPointed}
          position={Position.Bottom}
          offset={16}
          className="union-tip"
          role="tooltip"
        >
          {[formatDate(union.date, locale), union.place].filter(Boolean).join(" · ")}
        </NodeToolbar>
      )}
    </span>
  );
});

const FamilyLine = memo(({ id, sourceX, sourceY, targetX, targetY, targetPosition, data }) => {
  const view = useContext(ViewContext);
  const { people, child, under, busY } = data;
  // A child almost under its parents gets a plain line, not a tiny kink.
  const isStraight = child && Math.abs(sourceX - targetX) < 24;
  const isClose = child
    ? view.selectedId === child ||
      (people.includes(view.selectedId) && child !== view.selectedId)
    : people.includes(view.selectedId);
  let path;
  if (isStraight) {
    [path] = getStraightPath({ sourceX, sourceY, targetX: sourceX, targetY });
  } else if (child || under) {
    [path] = getSmoothStepPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition: Position.Bottom,
      targetPosition,
      centerY: busY,
      borderRadius: 14,
      offset: under ? 6 : 12,
    });
  } else {
    [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  }
  return <BaseEdge id={id} path={path} className={isClose ? "line is-close" : "line"} />;
});

const nodeTypes = { person: PersonCard, meeting: MeetingPoint };
const edgeTypes = { family: FamilyLine };
const MEETING = 12;

const Canvas = ({ family, theme, selectedId, startId, onSelect, onMenu, panelWidth, controlsRef }) => {
  const { t } = useApp();
  const flow = useReactFlow();
  const rootRef = useRef(null);
  const layout = useMemo(() => layoutFamily(family), [family]);

  const nodes = useMemo(
    () => [
      ...[...layout.positions].map(([id, position]) => ({
        id,
        type: "person",
        position,
        width: CARD.width,
        height: CARD.height,
        data: { person: family.byId.get(id) },
      })),
      ...layout.meetings.map(({ id, partners, x, y }) => ({
        id,
        type: "meeting",
        position: { x: x - MEETING / 2, y: y - MEETING / 2 },
        width: MEETING,
        height: MEETING,
        data: { union: family.unionOf(...partners) },
      })),
    ],
    [layout, family],
  );
  const edges = useMemo(
    () =>
      layout.lines.map(({ id, source, target, side, ...data }) => ({
        id,
        source,
        target,
        type: "family",
        sourceHandle: data.child || data.under ? "bottom" : side === "left" ? "right" : "left",
        targetHandle: data.child ? undefined : side,
        focusable: false,
        data,
      })),
    [layout],
  );

  const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450;
  const showAll = useCallback(
    (time = duration) =>
      flow.fitView({
        duration: time,
        maxZoom: 1.1,
        padding: { top: "96px", bottom: "72px", left: "40px", right: `${panelWidth + 40}px` },
      }),
    [flow, panelWidth, duration],
  );

  const centerOn = useCallback(
    (position, zoom, time) => {
      const size = rootRef.current.getBoundingClientRect();
      flow.setViewport(
        {
          x: (size.width - panelWidth) / 2 - (position.x + CARD.width / 2) * zoom,
          y: size.height * 0.45 - (position.y + CARD.height / 2) * zoom,
          zoom,
        },
        { duration: time },
      );
    },
    [flow, panelWidth],
  );

  // Start at the person chosen in Settings. Without one, show everybody, unless
  // the screen is too small to read them: then start next to whoever is closest
  // to the middle of the tree.
  const showStart = async () => {
    const chosen = layout.positions.get(startId);
    if (chosen) {
      centerOn(chosen, 0.85, 0);
      return;
    }
    await showAll(0);
    if (flow.getViewport().zoom >= 0.4) return;
    const all = [...layout.positions.values()];
    const middle = {
      x: (Math.min(...all.map((at) => at.x)) + Math.max(...all.map((at) => at.x))) / 2,
      y: (Math.min(...all.map((at) => at.y)) + Math.max(...all.map((at) => at.y))) / 2,
    };
    const away = (at) => Math.hypot(at.x - middle.x, at.y - middle.y);
    centerOn(all.reduce((best, at) => (away(at) < away(best) ? at : best)), 0.7, 0);
  };

  // Bring the selected card into the free part of the canvas, but leave the
  // view alone when it is already comfortable to read there. If the tree is
  // rearranged, the selected card stays where it was on the screen.
  const lastRef = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const last = lastRef.current;
      const position = layout.positions.get(selectedId);
      lastRef.current = { id: selectedId, position };
      if (!position) {
        if (!last) showStart();
        return;
      }
      const view = flow.getViewport();
      if (last?.id === selectedId && last.position) {
        const x = view.x + (last.position.x - position.x) * view.zoom;
        const y = view.y + (last.position.y - position.y) * view.zoom;
        if (x !== view.x || y !== view.y) flow.setViewport({ x, y, zoom: view.zoom });
        return;
      }
      const size = rootRef.current.getBoundingClientRect();
      const left = position.x * view.zoom + view.x;
      const top = position.y * view.zoom + view.y;
      const isVisible =
        left > 16 &&
        top > 80 &&
        left + CARD.width * view.zoom < size.width - panelWidth - 16 &&
        top + CARD.height * view.zoom < size.height - 24;
      if (last && isVisible && view.zoom >= 0.55) return;
      centerOn(position, Math.min(Math.max(view.zoom, 0.85), 1.1), last ? duration : 0);
    });
    return () => cancelAnimationFrame(frame);
    // Only follow changes of person or tree, not of panel size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, layout]);

  useEffect(() => {
    controlsRef.current = {
      center: (id) => {
        const position = layout.positions.get(id);
        if (position) centerOn(position, Math.min(Math.max(flow.getViewport().zoom, 0.7), 1.1), duration);
      },
      // Paper has its own shape: resize the canvas to it, print, and go back.
      print: async () => {
        const before = flow.getViewport();
        const settle = () => new Promise((resolve) => setTimeout(resolve, 150));
        const root = document.documentElement;
        const { theme: screenTheme } = root.dataset;
        root.classList.add("is-printing");
        root.dataset.theme = "light";
        await settle();
        await flow.fitView({ duration: 0, padding: 0.03, maxZoom: 1 });
        await settle();
        window.print();
        root.classList.remove("is-printing");
        root.dataset.theme = screenTheme;
        await settle();
        flow.setViewport(before);
      },
    };
  }, [flow, controlsRef, layout, centerOn, duration]);

  return (
    <ReactFlow
      ref={rootRef}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      forceColorMode={theme}
      minZoom={0.05}
      maxZoom={2}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      elementsSelectable={false}
      zoomOnDoubleClick={false}
      onNodeClick={(_event, node) => {
        if (node.type === "person") onSelect(node.id);
      }}
      // Also a long press on Android, and the menu key on a focused card.
      onNodeContextMenu={(event, node) => {
        if (node.type !== "person") return;
        event.preventDefault();
        onMenu({ personId: node.id, x: event.clientX, y: event.clientY });
      }}
    >
      <Background gap={28} size={1.6} />
      <div className="zoom-controls" role="group">
        <button type="button" onClick={() => flow.zoomIn({ duration: 200 })} aria-label={t("zoomIn")} title={t("zoomIn")}>
          <LuPlus />
        </button>
        <button type="button" onClick={() => flow.zoomOut({ duration: 200 })} aria-label={t("zoomOut")} title={t("zoomOut")}>
          <LuMinus />
        </button>
        <button type="button" onClick={() => showAll()} aria-label={t("fit")} title={t("fit")}>
          <LuMaximize />
        </button>
      </div>
    </ReactFlow>
  );
};

export const FamilyCanvas = ({ matchIds, issueIds, year, travelerId, ...props }) => {
  const { family, selectedId, onSelect } = props;
  const closeIds = useMemo(() => {
    if (!family.byId.has(selectedId)) return null;
    const { father, mother, partners, siblings, children } = family.relativesOf(selectedId);
    return new Set(
      [father, mother, ...partners, ...siblings, ...children]
        .filter(Boolean)
        .map((person) => person.id)
        .concat(selectedId),
    );
  }, [family, selectedId]);
  const view = useMemo(
    () => ({ selectedId, closeIds, matchIds, issueIds, year, travelerId, onSelect }),
    [selectedId, closeIds, matchIds, issueIds, year, travelerId, onSelect],
  );
  return (
    <ViewContext value={view}>
      <ReactFlowProvider>
        <Canvas {...props} />
      </ReactFlowProvider>
    </ViewContext>
  );
};
