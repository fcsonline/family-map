// Descriptions are plain text with **bold**, *italic* and [links](https://…).
// They are handled as runs: pieces of text that share the same format,
// { text, bold, italic, href }.

// A web or email address that is safe to link to, or "" if it is not one.
export const cleanUrl = (value) => {
  const text = value.trim();
  if (!text) return "";
  let address = text;
  if (/^[^\s@:/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) address = `mailto:${text}`;
  else if (!/^[a-z][a-z\d+.-]*:(?!\d)/i.test(text)) address = `https://${text}`;
  try {
    const url = new URL(address);
    if (!["http:", "https:", "mailto:"].includes(url.protocol)) return "";
    if (url.protocol !== "mailto:" && !/\.|^localhost$/.test(url.hostname)) return "";
    return url.href.replaceAll("(", "%28").replaceAll(")", "%29");
  } catch {
    return "";
  }
};

const isSpace = (char) => char === undefined || /\s/.test(char);

const parseLine = (line) => {
  const pieces = [];
  const scan = (text, href) => {
    for (let at = 0; at < text.length; ) {
      const rest = text.slice(at);
      const escaped = rest.match(/^\\([\\*[\]])/);
      const stars = rest.match(/^\*+/);
      const link = href ? null : rest.match(/^\[((?:\\.|[^[\]\\])+)\]\(([^()\s]+)\)/);
      const url = link && /^(https?|mailto):/i.test(link[2]) ? cleanUrl(link[2]) : "";
      if (escaped) {
        pieces.push({ text: escaped[1], href });
        at += 2;
      } else if (url) {
        scan(link[1], url);
        at += link[0].length;
      } else if (stars) {
        const count = stars[0].length;
        const isLoose = isSpace(text[at - 1]) && isSpace(text[at + count]);
        pieces.push({ text: stars[0], href, toggles: count > 3 || isLoose ? 0 : count });
        at += count;
      } else {
        pieces.push({ text: text[at], href });
        at += 1;
      }
    }
  };
  scan(line, "");

  // Marks that are never closed are ordinary asterisks.
  const isPaired = (marks) =>
    pieces.filter(({ toggles }) => marks.includes(toggles)).length % 2 === 0;
  const canBold = isPaired([2, 3]);
  const canItalic = isPaired([1, 3]);
  let bold = false;
  let italic = false;
  const runs = [];
  pieces.forEach(({ text, href, toggles }) => {
    const isBold = toggles === 2 || toggles === 3;
    const isItalic = toggles === 1 || toggles === 3;
    if (toggles && (!isBold || canBold) && (!isItalic || canItalic)) {
      if (isBold) bold = !bold;
      if (isItalic) italic = !italic;
      return;
    }
    runs.push({ text, bold, italic, href });
  });
  return runs;
};

const isSame = (a, b) => a.bold === b.bold && a.italic === b.italic && a.href === b.href;

const joinRuns = (runs) =>
  runs.reduce((joined, run) => {
    const last = joined.at(-1);
    if (last && isSame(last, run)) last.text += run.text;
    else joined.push({ ...run });
    return joined;
  }, []);

export const parseRichText = (text) =>
  joinRuns(
    text
      .split("\n")
      .flatMap((line, index) => [
        ...(index ? [{ text: "\n", bold: false, italic: false, href: "" }] : []),
        ...parseLine(line),
      ]),
  );

// Spaces only keep the format that the words on both sides share, so marks
// always touch a word.
const writeLine = (chars) => {
  const plain = { bold: false, italic: false, href: "" };
  const formats = chars.map((char, index) => {
    if (!isSpace(char.text)) return char;
    let before = index;
    let after = index;
    while (before >= 0 && isSpace(chars[before].text)) before -= 1;
    while (after < chars.length && isSpace(chars[after].text)) after += 1;
    const left = chars[before] || plain;
    const right = chars[after] || plain;
    return {
      bold: left.bold && right.bold,
      italic: left.italic && right.italic,
      href: left.href === right.href ? left.href : "",
    };
  });
  let output = "";
  let current = plain;
  const change = (next) => {
    if (current.href && current.href !== next.href) output += `](${current.href})`;
    const isBold = current.bold !== next.bold;
    const isItalic = current.italic !== next.italic;
    output += "*".repeat((isBold ? 2 : 0) + (isItalic ? 1 : 0));
    if (next.href && current.href !== next.href) output += "[";
    current = next;
  };
  chars.forEach((char, index) => {
    if (!isSame(current, formats[index])) change(formats[index]);
    output += /[\\*[\]]/.test(char.text) ? `\\${char.text}` : char.text;
  });
  change(plain);
  return output;
};

export const writeRichText = (runs) => {
  const lines = [[]];
  runs.forEach(({ text, bold = false, italic = false, href = "" }) =>
    [...text.replace(/\u00a0/g, " ")].forEach((char) => {
      if (char === "\n") lines.push([]);
      else lines.at(-1).push({ text: char, bold, italic, href });
    }),
  );
  return lines.map(writeLine).join("\n").trim();
};
