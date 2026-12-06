import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./api.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(AppModule);
const port = Number(process.env.PORT ?? 3102);
await app.listen(port);
Logger.log(`AI code assistant API on http://localhost:${port}`, "Bootstrap");
