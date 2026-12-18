// Report a problem: builds a report from what the person typed and the
// details from /api/diagnostics. It only leaves this computer if they copy it
// or open the issue page themselves.
(() => {
  const $ = (s) => document.querySelector(s);
  let details = null;

  function detailsText(d) {
    if (!d) return "(Sprout couldn't read its details.)";
    const lines = [
      `Sprout ${d.sprout}`,
      `Node ${d.node} on ${d.system}`,
      `Pages: ${d.pages}`,
      d.fullSite ? `Full site: Docker ${d.fullSite.docker ? "yes" : "no"}, missing parts ${d.fullSite.missingParts}` : "Full site: unknown",
      `AIs connected: ${d.ais.length ? d.ais.map((a) => `${a.kind}${a.model ? " (" + a.model + ")" : ""}${a.tested ? "" : " [still being tested]"}${a.signedIn === false ? " [not signed in]" : ""}`).join(", ") : "none"}`,
      "",
      d.recentErrors.length ? "Recent errors:" : "No recent errors.",
      ...d.recentErrors.slice(-10).map((e) => `- ${e.at} ${e.where} ${e.status || ""} ${e.message}`),
    ];
    return lines.join("\n");
  }

  function report() {
    const kind = $("#rKind").value;
    const title = `${kind}: ${$("#rTitle").value.trim() || "(no title)"}`;
    const body = [
      "**What happened**",
      $("#rTitle").value.trim(),
      "",
      "**What I did just before**",
      $("#rSteps").value.trim() || "(not given)",
      "",
      "**What I expected**",
      $("#rExpect").value.trim() || "(not given)",
      "",
      "**Details from Sprout**",
      "```",
      $("#rDetails").value,
      "```",
    ].join("\n");
    return { title, body, kind };
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Clipboard needs https or localhost; fall back to selecting the text.
      const t = document.createElement("textarea");
      t.value = text;
      document.body.append(t);
      t.select();
      const ok = document.execCommand && document.execCommand("copy");
      t.remove();
      return Boolean(ok);
    }
  }

  $("#rCopy").addEventListener("click", async () => {
    const r = report();
    $("#rResult").textContent = (await copy(`${r.title}\n\n${r.body}`)) ? "Copied. Paste it wherever you're sending it." : "Your browser wouldn't copy it. Select the details above and copy them by hand.";
  });

  $("#rOpen").addEventListener("click", () => {
    if (!$("#rTitle").value.trim()) return ($("#rResult").textContent = "Add a few words about what happened first.");
    const r = report();
    const label = r.kind === "Idea" ? "idea" : r.kind === "AI" ? "ai-choice" : "bug";
    const q = new URLSearchParams({ title: r.title, body: r.body.slice(0, 6000), labels: label });
    window.open(`${details.issuesUrl}/new?${q}`, "_blank", "noopener");
    $("#rResult").textContent = "GitHub opened in a new tab. Check it there, then press Submit. You'll need a free GitHub account.";
  });

  fetch("/api/diagnostics")
    .then((r) => r.json())
    .then((d) => {
      details = d;
      $("#rDetails").value = detailsText(d);
      const can = /^https:\/\/github\.com\//.test(d.issuesUrl || "");
      $("#rOpen").classList.toggle("hidden", !can);
      $("#rNoIssues").classList.toggle("hidden", can);
    })
    .catch(() => {
      $("#rDetails").value = detailsText(null);
      $("#rNoIssues").classList.remove("hidden");
    });
})();
