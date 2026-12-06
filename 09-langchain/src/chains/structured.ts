import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { JsonOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnableLambda } from "@langchain/core/runnables";
import { z } from "zod";

export const Incident = z.object({
  service: z.string(),
  severity: z.enum(["SEV1", "SEV2", "SEV3"]),
  summary: z.string(),
  customerImpact: z.boolean(),
});
export type Incident = z.infer<typeof Incident>;

const prompt = ChatPromptTemplate.fromMessages([
  ["system", "Extract incident fields. Return ONLY JSON with keys service, severity (SEV1|SEV2|SEV3), summary, customerImpact (boolean)."],
  ["human", "{report}"],
]);

/**
 * Portable structured extraction: prompt -> model -> JSON parser -> Zod validation.
 * With ChatAnthropic you can instead use `model.withStructuredOutput(Incident)`, which uses tool calling under the hood.
 */
export function incidentExtractor(model: BaseChatModel) {
  return prompt
    .pipe(model)
    .pipe(new JsonOutputParser())
    .pipe(
      RunnableLambda.from((data: unknown) => {
        const parsed = Incident.safeParse(data);
        if (!parsed.success) throw new Error(`Invalid incident JSON: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
        return parsed.data;
      }),
    );
}
