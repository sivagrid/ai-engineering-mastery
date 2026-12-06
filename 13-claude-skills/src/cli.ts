/** Usage: npm run validate  (or: npx tsx src/cli.ts <dir>) */
import path from "node:path";
import { validateTree } from "./validate.js";

const root = path.resolve(process.argv[2] ?? ".");
const issues = validateTree(root);
for (const i of issues) console.log(`${i.level === "error" ? "✖ error  " : "⚠ warning"} ${path.relative(root, i.file)}: ${i.message}`);
const errors = issues.filter((i) => i.level === "error").length;
console.log(errors ? `\n${errors} error(s), ${issues.length - errors} warning(s)` : `\nAll Claude extensions valid (${issues.length} warning(s)).`);
process.exit(errors ? 1 : 0);
