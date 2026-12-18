// Swaps the ChudFungus wording in the built editor for Sprout's.
const fs = require("fs"), path = require("path");
const swaps = [
  [/ChudFungus visual editor/g, "Sprout visual editor"],
  [/Your ChudFungus account/g, "Your Sprout account"],
  [/Account · ChudFungus/g, "Account · Sprout"],
  [/signed in to ChudFungus/g, "signed in to Sprout"],
  [/signed in to Dr Chud’s Emporium/g, "signed in to this site"],
  [/Dr Chud\u2019s Emporium · Editorial access/g, "Sprout · Editorial access"],
  [/Back to the Emporium/g, "Back to the site"],
  [/A few paths through the Emporium/g, "A few paths through the site"],
  [/Explore the Emporium · Meet Dr Chud/g, "Explore the site · Say hello"],
  // Sprout sites have no ChudFungus accounts service: the Google button on
  // the editorial-access screen goes to the editor's own email sign-in.
  [/href:"\/sso\/login\?provider=google&returnTo=%2Fadmin",children:"Continue with Google"/g, 'href:"/admin/login",children:"Sign in with your email"'],
  [/title:(\\?")ChudFungus\1/g, "title:$1Sprout$1"],
  [/defaultFromName:(\s*)(\\?")ChudFungus\2/g, "defaultFromName:$1$2Sprout$2"],
];
let files = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|map|html|json)$/.test(e.name)) {
      const s = fs.readFileSync(p, "utf8"); let t = s;
      for (const [a, b] of swaps) t = t.replace(a, b);
      if (t !== s) { fs.writeFileSync(p, t); files++; }
    }
  }
})(process.argv[2]);
console.log("Sprout wording in", files, "files");
