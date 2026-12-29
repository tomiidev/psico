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
  stdin: {
    contents: '@import "./typography.css"; @import "./mobile/mobile.css";',
    resolveDir: require("node:path").resolve("src/presentation"),
    loader: "css",
  },
  loader: { ".woff2": "dataurl" },
  bundle: true,
  outfile: out + "/mobile.css",
});
fs.copyFileSync("src/presentation/mobile/patient.html", out + "/patient.html");
