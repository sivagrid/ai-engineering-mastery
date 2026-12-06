import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 3006);
await app.listen(port);
Logger.log(`Search API on http://localhost:${port}  (try /search?q=rollback%20production&mode=hybrid)`, "Bootstrap");
