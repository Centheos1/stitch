import sanitizeHtml from "sanitize-html";
import type { MailAttachment } from "@shared/schema";
import { signedGet } from "./mail-files";

const allowedTags = sanitizeHtml.defaults.allowedTags.concat([
  "img", "span", "font", "center", "style", "h1", "h2", "u", "s", "table", "thead", "tbody", "tfoot", "tr", "th", "td",
]);

export function htmlToText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}

export function sanitizeMailHtml(html: string, { editable = false, normalizeFont = false } = {}): string {
  return sanitizeHtml(html, {
    allowedTags: editable ? allowedTags.filter((tag) => tag !== "style") : allowedTags,
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      "*": ["style", "class", "align", "valign", "width", "height", "bgcolor", "border", "cellpadding", "cellspacing", "colspan", "rowspan"],
      a: ["href", "name", "target"],
      img: ["src", "alt", "width", "height"],
    },
    transformTags: normalizeFont ? {
      "*": (tagName, attribs) => {
        if (attribs.style) {
          attribs.style = attribs.style.replace(/(^|;)\s*font(?:-family|-size)?\s*:[^;]*/gi, "$1");
          if (!attribs.style.replaceAll(";", "").trim()) delete attribs.style;
        }
        return { tagName, attribs };
      },
    } : undefined,
    allowedSchemes: ["http", "https", "mailto"],
    allowVulnerableTags: true,
  });
}

const stitchFontStylesheet = '<style>@import url("https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap");</style>';
const stitchMailFont = "font-family: Quicksand, Arial, sans-serif; font-size: 14px";

export function styleStitchMail(html: string): string {
  return `${stitchFontStylesheet}<div style="${stitchMailFont}">${html}</div>`;
}

function sameCid(left: string, right: string): boolean {
  return left.replace(/[<>]/g, "").trim().toLowerCase() === right.replace(/[<>]/g, "").trim().toLowerCase();
}

export async function renderMailHtml(html: string, attachments: MailAttachment[]): Promise<string> {
  let rendered = html;
  for (const file of attachments) {
    if (!file.contentId) continue;
    const url = await signedGet(file.key);
    if (!url) continue;
    rendered = rendered.replace(/cid:([^"'>\s]+)/gi, (match, cid: string) => sameCid(cid, file.contentId || "") ? url : match);
  }
  return sanitizeMailHtml(rendered);
}
