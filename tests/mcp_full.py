#!/usr/bin/env python3
"""Test every tool on Sprout's AI link like an MCP client would (Streamable HTTP, JSON-RPC)."""
import base64, json, sys, urllib.request, urllib.error
BASE, PATH = sys.argv[1], sys.argv[2]
results = []

def rpc(method, params=None, id_=1, headers=None, path=PATH):
    body = {"jsonrpc": "2.0", "method": method}
    if id_ is not None: body["id"] = id_
    if params is not None: body["params"] = params
    h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18"}
    h.update(headers or {})
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers=h, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:200]

def check(name, ok, info=""):
    results.append(ok)
    print(("PASS" if ok else "FAIL"), name, "-", str(info)[:220])

def call(name, args=None):
    st, r = rpc("tools/call", {"name": name, "arguments": args or {}})
    res = r["result"]
    txt = res["content"][0]["text"]
    try: val = json.loads(txt)
    except Exception: val = txt
    return res.get("isError", False), val

st, r = rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "sprout-test", "version": "1"}})
check("initialize", st == 200 and r["result"]["serverInfo"]["name"] == "sprout", r["result"]["protocolVersion"])
st, r = rpc("notifications/initialized", id_=None)
check("initialized note", st == 202, st)
st, r = rpc("tools/list")
names = [t["name"] for t in r["result"]["tools"]]
check("tools/list", set(names) >= {"get_site", "get_page_format", "list_pages", "get_page", "save_draft", "undo_draft", "save_image"}, names)
si = [t for t in r["result"]["tools"] if t["name"] == "save_image"][0]
check("save_image has ChatGPT file meta", si.get("_meta", {}).get("openai/fileParams") == ["image"], si.get("_meta"))
err, v = call("get_site"); check("get_site", not err and "name" in v, v)
err, v = call("get_page_format"); check("get_page_format", not err and "Hero" in v and "Banner" in v, len(v))
err, v = call("list_pages"); check("list_pages", not err and isinstance(v, list), v)

png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
err, v = call("save_image", {"data": base64.b64encode(png).decode()})
check("save_image from data", not err and v["src"].startswith("/media/") and v["src"].endswith(".png"), v)
src_data = v.get("src") if isinstance(v, dict) else ""
err, v = call("save_image", {"image": {"download_url": "https://www.gstatic.com/images/branding/product/1x/googleg_48dp.png", "file_id": "file_1", "mime_type": "image/png", "file_name": "g.png"}})
check("save_image from a ChatGPT-style file", not err and str(v.get("src", "")).startswith("/media/"), v)
err, v = call("save_image", {"url": "https://192.168.0.50:18360/logo.png"}); check("refuses home-network link", err and "private" in v, v)
err, v = call("save_image", {"url": "http://example.com/a.png"}); check("refuses plain http", err and "https" in v, v)
err, v = call("save_image", {"data": base64.b64encode(b"<svg onload=alert(1)></svg>" * 2).decode()}); check("refuses a non-picture", err, v)

page = {"title": "Link test", "slug": "link-test", "blocks": [
    {"type": "Hero", "title": "Testing the AI link", "body": "Made through MCP.", "style": "accent", "layout": "center", "label": "Say hi", "href": "/contact"},
    {"type": "Image", "src": src_data, "alt": "a dot", "caption": "Saved with save_image"},
    {"type": "Banner", "title": "Done", "body": "All tools work.", "label": "Back", "href": "/"}]}
err, v = call("save_draft", {"page": page}); check("save_draft new page", not err and v.get("saved") and v.get("status") == "draft", v)
err, v = call("get_page", {"slug": "link-test"}); check("get_page", not err and v["blocks"][1]["src"] == src_data, [b["type"] for b in v["blocks"]] if isinstance(v, dict) else v)
page["blocks"][0]["title"] = "Second version"
err, v = call("save_draft", {"page": page}); check("save_draft change", not err and v.get("saved"), v)
err, v = call("undo_draft", {"slug": "link-test"}); check("undo_draft", not err and v.get("undone"), v)
err, v = call("get_page", {"slug": "link-test"}); check("undo put first version back", not err and v["blocks"][0]["title"] == "Testing the AI link", v["blocks"][0]["title"] if isinstance(v, dict) else v)
err, v = call("list_pages"); check("list_pages shows it", not err and any(p.get("slug") == "link-test" for p in v), len(v))
st, r = rpc("tools/list", path="/sprout" + PATH); check("works under /sprout/mcp too", st == 200 and "result" in r, st)
st, r = rpc("tools/list", path="/mcp/wrong-secret"); check("wrong secret refused", st == 404, st)
st, r = rpc("tools/list", headers={"CF-Ray": "abc"}); check("through Cloudflare without sign-in check: refused", st == 403, r)
with urllib.request.urlopen(BASE + src_data, timeout=10) as m:
    check("picture is served", m.status == 200 and m.headers["Content-Type"] == "image/png", m.headers["Content-Type"])
print(f"RESULT {sum(results)}/{len(results)} passed")
