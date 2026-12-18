// Build settings for sites made with the website maker.
import { defineConfig } from "astro/config";
export default defineConfig({
  site: process.env.SITE_ORIGIN || "http://localhost",
  output: "static",
  devToolbar: { enabled: false },
});
