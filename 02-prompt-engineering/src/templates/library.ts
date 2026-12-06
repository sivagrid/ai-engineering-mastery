import type { CompletionRequest } from "../llm/types.js";
import { formatExamples, selectExamples, type Example } from "./few-shot.js";
import { PromptTemplate } from "./prompt-template.js";

export const TICKET_LABELS = ["billing", "technical", "account", "shipping", "other"] as const;
export type TicketLabel = (typeof TICKET_LABELS)[number];

/**
 * A prompt *variant* turns task variables into a provider request.
 * Keeping variants as data makes them easy to A/B test in the eval harness.
 */
export interface PromptVariant<V> {
  name: string;
  description: string;
  build(vars: V): CompletionRequest;
}

export interface TicketVars {
  ticket: string;
}

// --- Variant A: zero-shot, bare labels (a typical first attempt) -----------------------------
const bareTemplate = new PromptTemplate(
  "Classify this support ticket.\n<labels>\nbilling\ntechnical\naccount\nshipping\nother\n</labels>\n<ticket>{{ticket}}</ticket>",
);

export const classifyBare: PromptVariant<TicketVars> = {
  name: "bare",
  description: "Zero-shot, label names only, no output format instructions",
  build: ({ ticket }) => ({ task: "classify-ticket", messages: [{ role: "user", content: bareTemplate.render({ ticket }) }] }),
};

// --- Variant B: role + label definitions + explicit output contract --------------------------
const SYSTEM_CLASSIFIER = [
  "You are a support-ticket triage assistant for an e-commerce SaaS company.",
  "Your job is to route each ticket to exactly one queue so the right team responds first time.",
  "Respond with the label only — no explanation, no punctuation.",
].join(" ");

const describedTemplate = new PromptTemplate(
  [
    "Classify the ticket into exactly one label. Use the definitions; if several apply, choose the one the customer most needs resolved.",
    "<labels>",
    "billing: invoice, charge, charged, refund, payment, card, subscription price, receipt",
    "technical: error, bug, crash, api, timeout, not loading, 500, integration, slow",
    "account: login, password, 2fa, locked, email change, delete my account, sign in, access",
    "shipping: delivery, package, tracking, courier, arrived, damaged in transit, address",
    "other: anything that fits none of the above, e.g. feedback or partnership requests",
    "</labels>",
    "<ticket>{{ticket}}</ticket>",
    "Answer with one label from the list.",
  ].join("\n"),
);

export const classifyDescribed: PromptVariant<TicketVars> = {
  name: "described",
  description: "System role + label definitions with keywords + output contract",
  build: ({ ticket }) => ({
    task: "classify-ticket",
    system: SYSTEM_CLASSIFIER,
    maxTokens: 10,
    messages: [{ role: "user", content: describedTemplate.render({ ticket }) }],
  }),
};

// --- Variant C: B + dynamically selected few-shot examples -----------------------------------
export function classifyFewShot(pool: Example[], k = 3): PromptVariant<TicketVars> {
  return {
    name: `few-shot-${k}`,
    description: `Variant B plus ${k} similar labelled examples selected per ticket`,
    build: ({ ticket }) => {
      const examples = formatExamples(selectExamples(ticket, pool, k));
      const base = classifyDescribed.build({ ticket });
      const user = base.messages[0]!.content.replace("<ticket>", `${examples}\n<ticket>`);
      return { ...base, messages: [{ role: "user", content: user }] };
    },
  };
}

// --- Structured extraction ------------------------------------------------------------------
const extractTemplate = new PromptTemplate(
  [
    "Extract contact and order details from the message.",
    "Return ONLY a JSON object with exactly these keys:",
    '{"name": string|null, "email": string|null, "order_id": string|null, "amount": number|null}',
    "Use null when a value is not present. Do not invent values.",
    "<input>{{input}}</input>",
  ].join("\n"),
);

export function extractContactRequest(message: string): CompletionRequest {
  return {
    task: "extract-contact",
    system: "You are a precise information-extraction engine. You output valid JSON only.",
    messages: [{ role: "user", content: extractTemplate.render({ input: message }) }],
  };
}

// --- Summarisation with constraints ----------------------------------------------------------
const summaryTemplate = new PromptTemplate(
  "Summarise the text for a busy engineering manager in at most {{max_words}} words. Lead with the decision or risk.\n<text>{{text}}</text>",
);

export function summarizeRequest(text: string, maxWords = 40): CompletionRequest {
  return {
    task: "summarize",
    messages: [{ role: "user", content: summaryTemplate.render({ text, max_words: String(maxWords) }) }],
  };
}
