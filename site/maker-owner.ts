// Website maker: make the site owner's /admin sign-in, or change its password.
// Reads {"email","password"} as JSON from standard input (never the command line,
// never printed). Runs inside the site's cms container, which must have
// COPY_LOCAL_LOGIN=yes (email + password sign-in).
import { getPayload } from "payload";
import config from "./payload.config";

if (process.env.COPY_LOCAL_LOGIN !== "yes") throw Error("This site has no email + password sign-in.");

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
let input: any = {};
try {
  input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
} catch {}
const email = String(input.email || "").trim().toLowerCase();
const password = String(input.password || "");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
  console.log(JSON.stringify({ ok: false, error: "That email address doesn't look right." }));
  process.exit(1);
}
if (password.length < 8 || password.length > 200) {
  console.log(JSON.stringify({ ok: false, error: "Use 8 to 200 characters for the password." }));
  process.exit(1);
}

const payload = await getPayload({ config });
const owners = (
  await payload.find({
    collection: "staff",
    where: { role: { equals: "owner" } },
    limit: 10,
    overrideAccess: true,
  })
).docs.filter((u: any) => !String(u.subject).startsWith("mcp:"));

if (owners.length > 1) {
  console.log(JSON.stringify({ ok: false, error: `Found ${owners.length} owner accounts. Nothing changed.` }));
  process.exit(1);
}
if (owners.length === 0) {
  await payload.create({
    collection: "staff",
    data: { subject: "local:" + email, email, role: "owner", password } as any,
    overrideAccess: true,
  });
  console.log(JSON.stringify({ ok: true, made: true, email }));
} else {
  const owner: any = owners[0];
  await payload.update({
    collection: "staff",
    id: owner.id,
    data: { email, password, loginAttempts: 0, lockUntil: null } as any,
    overrideAccess: true,
  });
  console.log(JSON.stringify({ ok: true, made: false, email }));
}
process.exit(0);
