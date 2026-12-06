import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { GatewayModule } from "./api/gateway.module.js";

try { process.loadEnvFile(); } catch { /* defaults */ }
const app = await NestFactory.create(GatewayModule, { bodyParser: true });
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 3016);
await app.listen(port, "0.0.0.0");
Logger.log(`LLM gateway on http://localhost:${port}  (POST /v1/complete, GET /metrics)`, "Bootstrap");
