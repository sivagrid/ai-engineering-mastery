/** Walk-through of each technique. Run: npm run demo (LLM_PROVIDER=anthropic to use Claude). */
import { z } from "zod";
import { createProvider, loadEnv } from "../llm/factory.js";
import { completeStructured } from "../output/structured.js";
import { classifyDescribed, classifyFewShot, extractContactRequest, summarizeRequest } from "../templates/library.js";
import { loadExamplePool } from "../eval/datasets.js";

loadEnv();
const llm = createProvider();
console.log(`Provider: ${llm.name}\n`);

const ticket = "The courier says my parcel was delivered but it never arrived. Order #ZX-99812.";
const zeroShot = await llm.complete(classifyDescribed.build({ ticket }));
console.log("1) Zero-shot classification ->", zeroShot.text.trim());

const fewShotReq = classifyFewShot(loadExamplePool(), 3).build({ ticket });
console.log("\n2) Few-shot prompt sent to the model:\n" + fewShotReq.messages[0]!.content);
console.log("-> label:", (await llm.complete(fewShotReq)).text.trim());

const Contact = z.object({ name: z.string().nullable(), email: z.string().nullable(), order_id: z.string().nullable(), amount: z.number().nullable() });
const extracted = await completeStructured(llm, extractContactRequest("Hello, this is Priya Shah (priya.shah@example.com). I paid $120.50 for order ORD-77821 but got the wrong size."), Contact);
console.log("\n3) Structured extraction (attempts:", extracted.attempts + ")", extracted.data);

const summary = await llm.complete(summarizeRequest("The payment service migration is two weeks late because the vendor SDK lacks idempotency keys. We propose shipping behind a feature flag on Monday with manual reconciliation, which adds about four hours of finance work per week until the vendor fix lands in Q3.", 30));
console.log("\n4) Summary ->", summary.text.trim());
console.log("\nUsage of last call:", summary.usage);
