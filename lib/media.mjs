// Pictures saved for the site's pages (data/media). Used by the Draw button and by
// the AI link's save_image tool. Only real PNG, JPEG, WebP or GIF files are kept,
// named by their content, so the same picture is stored once.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { lookup } from "node:dns/promises";
import net from "node:net";
import path from "node:path";

export const MAX_IMAGE = 8 * 1024 * 1024;
export const MEDIA_TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
export const MEDIA_NAME = /^[a-f0-9]{16}\.(png|jpg|webp|gif)$/;

// What kind of picture the bytes are, read from the file itself (not from what anyone says it is).
export function imageKind(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf.toString("ascii", 0, 4) === "GIF8") return "gif";
  return null;
}

export async function saveImage(mediaDir, buf) {
  const kind = imageKind(buf);
  if (!kind) throw new Error("That isn't a PNG, JPEG, WebP or GIF picture.");
  if (buf.length > MAX_IMAGE) throw new Error("That picture is over 8 MB.");
  const name = createHash("sha256").update(buf).digest("hex").slice(0, 16) + "." + kind;
  await mkdir(mediaDir, { recursive: true });
  await writeFile(path.join(mediaDir, name), buf);
  return { src: `/media/${name}`, kind, bytes: buf.length };
}

// Addresses on this machine or the home network are never fetched.
function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("ff");
}

async function checkUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("That picture link isn't a web address.");
  }
  if (u.protocol !== "https:") throw new Error("Picture links have to start with https://.");
  if (u.username || u.password) throw new Error("Picture links can't carry a user name or password.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("That picture link points inside a private network, so Sprout won't fetch it.");
  return u;
}

// Fetch a picture from a public https address: 20 seconds, 8 MB and 3 redirects at most.
export async function fetchImage(raw) {
  let url = await checkUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), headers: { Accept: "image/*" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = await checkUrl(new URL(res.headers.get("location"), url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`The picture link answered ${res.status}.`);
    if (Number(res.headers.get("content-length") || 0) > MAX_IMAGE) throw new Error("That picture is over 8 MB.");
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_IMAGE) throw new Error("That picture is over 8 MB.");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw new Error("The picture link redirected too many times.");
}
