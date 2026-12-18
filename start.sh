#!/bin/sh
# Start Sprout's getting-started page.
cd "$(dirname "$0")" || exit 1
# Docker is optional. Without it Sprout still makes pages, and "Download my
# site" gives them as plain web pages. With Docker and the ChudFungus editor
# image on this computer, make Sprout's editor image once (nothing is downloaded).
CMS_IMAGE="${MAKER_CMS_IMAGE:-sprout-cms:20261217}"
if command -v docker >/dev/null 2>&1 \
  && docker image inspect chudfungus-cms:mcp-copy-step3-20261216 >/dev/null 2>&1 \
  && ! docker image inspect "$CMS_IMAGE" >/dev/null 2>&1; then
  DOCKER_BUILDKIT=0 docker build --pull=false -t "$CMS_IMAGE" site/cms-sprout \
    || echo "Sprout: couldn't make the editor image; the rest of Sprout still works."
fi
exec node server.mjs
