import type Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "../lib/client.js";

/**
 * Manual tool-use loop: Claude asks for a tool -> we execute it -> we send the result back -> repeat.
 * `strict: true` guarantees the tool input matches the schema exactly.
 */
export const tools: Anthropic.Tool[] = [
  {
    name: "get_weather",
    description: "Get the current weather for a city. Use when the user asks about weather conditions.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        location: { type: "string", description: "City name, e.g. 'Berlin'" },
        unit: { type: "string", enum: ["celsius", "fahrenheit"] },
      },
      required: ["location", "unit"],
      additionalProperties: false,
    },
  },
];

const fakeWeather: Record<string, number> = { berlin: 7, paris: 11, chennai: 31, tokyo: 14 };

export function executeTool(name: string, input: unknown): { content: string; isError: boolean } {
  if (name !== "get_weather") return { content: `Unknown tool ${name}`, isError: true };
  const { location, unit } = input as { location: string; unit: "celsius" | "fahrenheit" };
  const c = fakeWeather[location.toLowerCase()];
  if (c === undefined) return { content: `No weather data for ${location}`, isError: true };
  const value = unit === "fahrenheit" ? Math.round((c * 9) / 5 + 32) : c;
  return { content: JSON.stringify({ location, temperature: value, unit, conditions: "partly cloudy" }), isError: false };
}

export async function run(client: Anthropic, question = "What's the weather in Berlin right now, in celsius?") {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
  const trace: string[] = [];
  for (let turn = 0; turn < 5; turn++) {
    const response = await client.messages.create({ model: MODEL(), max_tokens: 4096, tools, messages });
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason !== "tool_use") {
      const answer = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
      console.log("Answer:", answer);
      return { answer, trace, turns: turn + 1 };
    }
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const { content, isError } = executeTool(block.name, block.input);
      trace.push(`${block.name}(${JSON.stringify(block.input)}) -> ${content}`);
      console.log("tool:", trace.at(-1));
      results.push({ type: "tool_result", tool_use_id: block.id, content, is_error: isError });
    }
    // All results for one assistant turn go back in ONE user message (keeps parallel tool use working).
    messages.push({ role: "user", content: results });
  }
  throw new Error("Tool loop exceeded 5 turns");
}
