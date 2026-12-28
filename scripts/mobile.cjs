const fs = require("node:fs");
const out = ".mobile";
require("esbuild").buildSync({
  entryPoints: ["src/mobile/index.jsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  outfile: out + "/patient.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
for (const file of ["mobile.css", "patient.html"])
  fs.copyFileSync("src/presentation/mobile/" + file, out + "/" + file);
