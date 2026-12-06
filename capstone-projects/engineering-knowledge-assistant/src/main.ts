import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./api.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(AppModule, { bodyParser: false });
const express = (await import("express")).default;
app.use(express.json({ limit: "20mb" })); // base64 PDF uploads
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 3101);
await app.listen(port);
Logger.log(`Engineering Knowledge Assistant: http://localhost:${port}`, "Bootstrap");
