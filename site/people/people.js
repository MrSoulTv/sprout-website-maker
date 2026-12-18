// Sprout people service: small helpers for the browser. Works on the site's
// own pages too (shows who's signed in) and on the account page (shrinks a
// picture before upload). Nothing else runs here.
(function () {
  // On the site's normal pages: swap "Sign in" for the person's name.
  var link = document.querySelector("a[data-account]");
  var forum = document.querySelector("a[data-forum]");
  if (link || forum) {
    fetch("/account/me.json", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) {
        if (!me) return;
        if (link && (me.signedIn || me.accounts)) {
          if (me.signedIn) link.textContent = me.name;
          link.hidden = false;
        }
        if (forum) {
          if (me.forum) { forum.hidden = false; forum.textContent = me.forumName || "Forum"; }
          else forum.hidden = true;
        }
      })
      .catch(function () {});
  }

  // Account page: picture upload.
  var file = document.getElementById("avatarFile");
  var data = document.getElementById("avatarData");
  var save = document.getElementById("avatarSave");
  if (file && data && save) {
    file.addEventListener("change", function () {
      var f = file.files && file.files[0];
      save.disabled = true;
      if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return;
      var img = new Image();
      var url = URL.createObjectURL(f);
      img.onload = function () {
        var size = 256, c = document.createElement("canvas");
        c.width = size; c.height = size;
        var s = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        var out = c.toDataURL("image/webp", 0.85);
        if (out.indexOf("data:image/webp") !== 0) out = c.toDataURL("image/jpeg", 0.85);
        data.value = out;
        save.disabled = false;
      };
      img.onerror = function () { URL.revokeObjectURL(url); };
      img.src = url;
    });
  }

  // Copy boxes on the Manage pages select their text when clicked.
  document.querySelectorAll(".copy").forEach(function (el) {
    el.addEventListener("focus", function () { el.select(); });
  });
})();
