import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./api.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(AppModule);
const port = Number(process.env.PORT ?? 3103);
await app.listen(port);
Logger.log(`Multi-agent dev platform on http://localhost:${port}/runs`, "Bootstrap");
