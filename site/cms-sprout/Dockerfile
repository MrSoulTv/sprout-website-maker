# Sprout's CMS image: the ChudFungus editor with Sprout's own wording on the
# sign-in, account and editor screens. Built locally from the existing image;
# nothing is downloaded.
FROM chudfungus-cms:mcp-copy-step3-20261216
COPY rename.cjs /tmp/rename.cjs
RUN node /tmp/rename.cjs /app/.next && rm /tmp/rename.cjs
