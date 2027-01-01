import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LuBold, LuItalic, LuLink, LuSparkles } from "react-icons/lu";
import { cleanUrl, parseRichText, writeRichText } from "../../shared/richText.js";
import { useApp } from "../ui";

export const RichText = ({ text }) => {
  const paragraphs = [[]];
  parseRichText(text.replace(/\n\s*\n/g, "\n\n")).forEach((run) => {
    run.text.split("\n\n").forEach((part, index) => {
      if (index) paragraphs.push([]);
      if (part) paragraphs.at(-1).push({ ...run, text: part });
    });
  });
  const show = ({ text: content, bold, italic, href }, index) => {
    let node = content;
    if (italic) node = <em>{node}</em>;
    if (bold) node = <strong>{node}</strong>;
    return href ? (
      <a key={index} href={href} target="_blank" rel="noopener noreferrer">
        {node}
      </a>
    ) : (
      <span key={index}>{node}</span>
    );
  };
  return (
    <div className="prose">
      {paragraphs.map((runs, index) => (
        <p key={index}>{runs.map(show)}</p>
      ))}
    </div>
  );
};

// Builds the page elements one by one, never from HTML text.
const fill = (root, text) => {
  root.replaceChildren(
    ...parseRichText(text).flatMap(({ text: content, bold, italic, href }) =>
      content.split("\n").flatMap((part, index) => {
        const nodes = index ? [document.createElement("br")] : [];
        if (!part) return nodes;
        let node = document.createTextNode(part);
        const wrap = (tag) => {
          const element = document.createElement(tag);
          element.append(node);
          node = element;
        };
        if (italic) wrap("i");
        if (bold) wrap("b");
        if (href) {
          wrap("a");
          node.href = href;
        }
        return [...nodes, node];
      }),
    ),
  );
};

const read = (root) => {
  const runs = [];
  let needsBreak = false;
  const visit = (node, format) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.data) return;
      if (needsBreak) runs.push({ text: "\n" });
      needsBreak = false;
      runs.push({ text: node.data, ...format });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.tagName === "BR") {
      runs.push({ text: "\n" });
      needsBreak = false;
      return;
    }
    const isBlock = /^(DIV|P|LI|UL|OL|H\d|BLOCKQUOTE)$/.test(node.tagName);
    if (isBlock && runs.length && !runs.at(-1).text.endsWith("\n")) needsBreak = true;
    const next = {
      bold: format.bold || /^(B|STRONG)$/.test(node.tagName),
      italic: format.italic || /^(I|EM)$/.test(node.tagName),
      href: node.tagName === "A" ? cleanUrl(node.getAttribute("href") || "") : format.href,
    };
    node.childNodes.forEach((child) => visit(child, next));
    if (isBlock && runs.length && !runs.at(-1).text.endsWith("\n")) needsBreak = true;
  };
  root.childNodes.forEach((child) => visit(child, { bold: false, italic: false, href: "" }));
  return writeRichText(runs);
};

const isApple = /Mac|iP(hone|ad)/.test(navigator.platform);
const shortcut = (key) => (isApple ? `⌘${key}` : `Ctrl+${key}`);

// `value` is only read when the editor opens; after that it reports changes.
// `person` is who the text is about.
export const RichTextEditor = ({
  value,
  person,
  onChange,
  onKeyDown,
  labelledBy,
  label,
  placeholder,
  autoFocus = false,
  disabled: isDisabled = false,
}) => {
  const { t, features, enhanceText, notify } = useApp();
  const rootRef = useRef(null);
  const rangeRef = useRef(null);
  const urlId = useId();
  const [isEmpty, setIsEmpty] = useState(!value);
  const [active, setActive] = useState({ bold: false, italic: false, link: false });
  // The address being typed, or null while the link row is closed.
  const [url, setUrl] = useState(null);
  const [isBadUrl, setIsBadUrl] = useState(false);
  // The request to enhance the text while it is running.
  const enhancingRef = useRef(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  // The text before it was enhanced, or null once it is edited again.
  const [original, setOriginal] = useState(null);
  const disabled = isDisabled || isEnhancing;

  const linkAtCursor = () => {
    const node = window.getSelection().anchorNode;
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    const link = element?.closest?.("a");
    return link && rootRef.current.contains(link) ? link : null;
  };

  useEffect(() => {
    const root = rootRef.current;
    fill(root, value);
    if (autoFocus) {
      root.focus();
      window.getSelection().selectAllChildren(root);
      window.getSelection().collapseToEnd();
    }
    const follow = () => {
      if (!root.contains(window.getSelection().anchorNode)) return;
      setActive({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        link: Boolean(linkAtCursor()),
      });
    };
    document.addEventListener("selectionchange", follow);
    return () => {
      document.removeEventListener("selectionchange", follow);
      enhancingRef.current?.abort();
    };
    // The browser owns the text while it is being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = () => {
    const text = read(rootRef.current);
    // An empty line still counts as something on the screen.
    setIsEmpty(!text && rootRef.current.querySelectorAll("br").length < 2);
    onChange(text);
  };
  // Old but supported by every browser, and it keeps undo working.
  const run = (command, argument) => {
    rootRef.current.focus();
    document.execCommand("styleWithCSS", false, false);
    document.execCommand(command, false, argument);
    setActive({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      link: Boolean(linkAtCursor()),
    });
    report();
  };

  // Replaces everything as one edit, so Ctrl+Z also brings the old text back.
  const replaceText = (text) => {
    const content = document.createElement("div");
    fill(content, text);
    rootRef.current.focus();
    window.getSelection().selectAllChildren(rootRef.current);
    document.execCommand("insertHTML", false, content.innerHTML);
    report();
  };
  const enhance = async () => {
    const before = read(rootRef.current);
    const request = new AbortController();
    enhancingRef.current = request;
    setUrl(null);
    setOriginal(null);
    setIsEnhancing(true);
    let text = "";
    let failure = null;
    try {
      const { id, name } = person;
      text = await enhanceText({ text: before, id, name }, request.signal);
    } catch (error) {
      failure = error;
    }
    if (request.signal.aborted) return;
    // The text can only be replaced once it is editable again.
    flushSync(() => setIsEnhancing(false));
    if (failure) {
      const key = { "enhance-key": "enhanceKey", "enhance-long": "enhanceLong" }[failure.code];
      notify(t(key || "enhanceFailed"), "error");
      return;
    }
    replaceText(text);
    setOriginal(before);
  };

  const cancelEnhance = () => {
    enhancingRef.current.abort();
    flushSync(() => setIsEnhancing(false));
    rootRef.current.focus();
  };

  const openLink = () => {
    const selection = window.getSelection();
    if (!rootRef.current.contains(selection.anchorNode)) {
      rootRef.current.focus();
      selection.selectAllChildren(rootRef.current);
      selection.collapseToEnd();
    }
    const link = linkAtCursor();
    if (link) selection.selectAllChildren(link);
    rangeRef.current = selection.getRangeAt(0).cloneRange();
    setIsBadUrl(false);
    setUrl(link ? link.getAttribute("href") : "");
  };
  const backToText = () => {
    rootRef.current.focus();
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(rangeRef.current);
    setUrl(null);
  };
  const applyLink = () => {
    const href = cleanUrl(url);
    if (!href) {
      setIsBadUrl(true);
      return;
    }
    const typed = url.trim();
    backToText();
    if (window.getSelection().isCollapsed) {
      document.execCommand("insertText", false, typed);
      const selection = window.getSelection();
      const { focusNode, focusOffset } = selection;
      if (focusNode.nodeType === Node.TEXT_NODE && focusOffset >= typed.length) {
        selection.setBaseAndExtent(focusNode, focusOffset - typed.length, focusNode, focusOffset);
      }
    }
    run("createLink", href);
    window.getSelection().collapseToEnd();
  };

  const tool = (key, Icon, isActive, onClick, letter) => (
    <button
      type="button"
      className="icon-button"
      aria-label={t(key)}
      aria-pressed={isActive}
      title={`${t(key)} (${shortcut(letter)})`}
      disabled={disabled}
      // Keeps the selected text selected.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon />
    </button>
  );

  return (
    <div className="rich-editor">
      <div className="rich-tools" role="toolbar" aria-label={t("format")}>
        {tool("bold", LuBold, active.bold, () => run("bold"), "B")}
        {tool("italic", LuItalic, active.italic, () => run("italic"), "I")}
        {tool("link", LuLink, active.link, openLink, "K")}
        {features.enhance && (
          <button
            type="button"
            className="text-button rich-enhance"
            disabled={disabled || isEmpty}
            onClick={enhance}
          >
            <LuSparkles />
            {t("enhance")}
          </button>
        )}
      </div>
      {url !== null && (
        <div className="rich-link">
          <label htmlFor={urlId} className="visually-hidden">
            {t("linkAddress")}
          </label>
          <input
            id={urlId}
            type="text"
            inputMode="url"
            autoFocus
            autoComplete="off"
            placeholder={t("linkAddress")}
            value={url}
            aria-invalid={isBadUrl}
            aria-describedby={isBadUrl ? `${urlId}-error` : undefined}
            onChange={(event) => {
              setUrl(event.target.value);
              setIsBadUrl(false);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              } else if (event.key === "Escape") {
                event.preventDefault();
                backToText();
              }
            }}
          />
          <button type="button" className="button" onClick={applyLink}>
            {t("linkApply")}
          </button>
          {active.link && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                backToText();
                run("unlink");
              }}
            >
              {t("linkRemove")}
            </button>
          )}
          {isBadUrl && (
            <p className="form-error" id={`${urlId}-error`} role="alert">
              {t("linkInvalid")}
            </p>
          )}
        </div>
      )}
      <div
        ref={rootRef}
        className={`rich-text ${isEmpty ? "is-empty" : ""}`}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        data-placeholder={placeholder}
        aria-busy={isEnhancing}
        onInput={() => {
          setOriginal(null);
          report();
        }}
        onPaste={(event) => {
          event.preventDefault();
          const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
          text.split("\n").forEach((line, index) => {
            if (index) document.execCommand("insertLineBreak");
            if (line) document.execCommand("insertText", false, line);
          });
        }}
        onDrop={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          const key = event.key.toLowerCase();
          if ((event.ctrlKey || event.metaKey) && !event.altKey) {
            const command = { b: "bold", i: "italic" }[key];
            if (command || key === "k" || key === "u") {
              event.preventDefault();
              event.stopPropagation();
              if (command) run(command);
              if (key === "k") openLink();
              return;
            }
          }
          onKeyDown?.(event);
          if (key === "enter" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
            event.preventDefault();
            document.execCommand("insertLineBreak");
          }
        }}
      />
      {features.enhance && (
        <div className="rich-status" role="status">
          {isEnhancing && (
            <>
              {t("enhancing")}
              <button type="button" className="text-button" onClick={cancelEnhance}>
                {t("cancel")}
              </button>
            </>
          )}
          {original !== null && (
            <>
              {t("enhanced")}
              <button
                type="button"
                className="text-button"
                disabled={disabled}
                onClick={() => {
                  replaceText(original);
                  setOriginal(null);
                }}
              >
                {t("enhanceUndo")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
