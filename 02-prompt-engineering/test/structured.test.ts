import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MockProvider } from "../src/llm/mock-provider.js";
import { completeStructured, extractJson, OutputParseError, parseWithSchema } from "../src/output/structured.js";
import { extractContactRequest } from "../src/templates/library.js";

const Contact = z.object({
  name: z.string().nullable(),
  email: z.string().email().nullable(),
  order_id: z.string().nullable(),
  amount: z.number().nullable(),
});

describe("extractJson", () => {
  it("handles fenced JSON, surrounding prose and nested braces", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! Here it is: {"a":{"b":"x}"}} hope that helps')).toEqual({ a: { b: "x}" } });
  });
  it("throws a typed error when no JSON exists", () => {
    expect(() => extractJson("no json here")).toThrow(OutputParseError);
  });
  it("reports schema violations with paths", () => {
    expect(() => parseWithSchema('{"name":1,"email":null,"order_id":null,"amount":null}', Contact)).toThrow(/name/);
  });
});

describe("completeStructured", () => {
  it("extracts contact details with the default mock", async () => {
    const r = await completeStructured(new MockProvider(), extractContactRequest("Hi, I'm Jane Doe (jane@acme.io). Order #AB-12345 cost $49.99."), Contact);
    expect(r.data).toEqual({ name: "Jane Doe", email: "jane@acme.io", order_id: "AB-12345", amount: 49.99 });
    expect(r.attempts).toBe(1);
  });

  it("repairs invalid output by feeding the error back", async () => {
    const replies = ['{"name": "Jane", "email": "not-an-email"}', '{"name":"Jane","email":"jane@acme.io","order_id":null,"amount":null}'];
    const mock = new MockProvider(() => replies.shift()!);
    const r = await completeStructured(mock, extractContactRequest("Jane, jane@acme.io"), Contact);
    expect(r.attempts).toBe(2);
    expect(mock.calls[1]!.messages.at(-1)!.content).toMatch(/invalid/);
  });

  it("gives up after maxAttempts", async () => {
    const mock = new MockProvider(() => "still not json");
    await expect(completeStructured(mock, extractContactRequest("x"), Contact, 2)).rejects.toThrow(OutputParseError);
    expect(mock.calls).toHaveLength(2);
  });
});
