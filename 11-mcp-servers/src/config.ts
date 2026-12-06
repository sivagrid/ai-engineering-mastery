import path from "node:path";
import { fileURLToPath } from "node:url";

export const kbDir = () => path.resolve(process.env.KB_DIR ?? fileURLToPath(new URL("../data/kb", import.meta.url)));
