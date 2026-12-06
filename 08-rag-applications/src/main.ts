import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { RagModule } from "./rag/rag.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(RagModule);
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 3008);
await app.listen(port);
Logger.log(`RAG API on http://localhost:${port}  (POST /ask {"question": "..."})`, "Bootstrap");
