import { writeFileSync } from "node:fs";
import { buildTokensCss } from "../src/css";

writeFileSync(new URL("../src/tokens.css", import.meta.url), buildTokensCss());
console.log("wrote src/tokens.css");
