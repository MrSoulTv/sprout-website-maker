import { passages } from "../../lib/catalog.mjs";
export function GET() {
  return new Response(JSON.stringify(passages()), { headers: { "content-type": "application/json" } });
}
