// Writes the logo into a stylesheet, because pages such as X block images loaded from an extension.
import { readFileSync, writeFileSync } from "node:fs";

const logo = readFileSync("src/logo.webp").toString("base64");
writeFileSync(
  "extension/art.css",
  `/* Built from src/logo.webp by "npm run build". */\n[data-ds-media]::after { background-image: url("data:image/webp;base64,${logo}") !important; }\n`,
);
