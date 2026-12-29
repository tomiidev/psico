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
require("esbuild").buildSync({
  entryPoints: ["src/presentation/mobile/mobile.css"],
  bundle: true,
  outfile: out + "/mobile.css",
});
fs.copyFileSync("src/presentation/mobile/patient.html", out + "/patient.html");
