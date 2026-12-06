import { Annotation, END, START, StateGraph } from "@langchain/langgraph";

/**
 * Evaluator–optimizer loop: writer drafts, reviewer critiques, writer revises — until the reviewer approves
 * or the iteration budget is spent. Cycles are what LangGraph adds over linear chains.
 * Writer and reviewer are injected functions (deterministic in tests, LLM calls in production).
 */
export interface Review {
  approved: boolean;
  feedback: string[];
}
export type Writer = (task: string, previous: string | undefined, feedback: string[]) => Promise<string>;
export type Reviewer = (task: string, draft: string) => Promise<Review>;

export const LoopState = Annotation.Root({
  task: Annotation<string>(),
  draft: Annotation<string | undefined>(),
  feedback: Annotation<string[]>({ reducer: (_o, n) => n, default: () => [] }),
  approved: Annotation<boolean>({ reducer: (_o, n) => n, default: () => false }),
  iterations: Annotation<number>({ reducer: (o, n) => o + n, default: () => 0 }),
  history: Annotation<string[]>({ reducer: (o, n) => o.concat(n), default: () => [] }),
});

export function buildReviewLoop(writer: Writer, reviewer: Reviewer, maxIterations = 3) {
  return new StateGraph(LoopState)
    .addNode("write", async (s) => {
      const draft = await writer(s.task, s.draft, s.feedback);
      return { draft, iterations: 1, history: [`draft ${s.iterations + 1}: ${draft}`] };
    })
    .addNode("review", async (s) => {
      const r = await reviewer(s.task, s.draft!);
      return { approved: r.approved, feedback: r.feedback, history: [`review: ${r.approved ? "approved" : r.feedback.join("; ")}`] };
    })
    .addEdge(START, "write")
    .addEdge("write", "review")
    .addConditionalEdges("review", (s) => (s.approved || s.iterations >= maxIterations ? END : "write"), ["write", END])
    .compile();
}

/** Deterministic reviewer for the demo/tests: checks a commit message against team conventions. */
export const commitMessageReviewer: Reviewer = async (_task, draft) => {
  const feedback: string[] = [];
  const [subject = ""] = draft.split("\n");
  if (!/^[A-Z]+-\d+: /.test(subject)) feedback.push("start with a ticket id like ABC-123:");
  if (subject.length > 72) feedback.push("keep the subject under 72 characters");
  if (/\.$/.test(subject)) feedback.push("no trailing period in the subject");
  return { approved: feedback.length === 0, feedback };
};

/** Deterministic writer that applies feedback (stands in for an LLM). */
export const rulesWriter: Writer = async (task, previous, feedback) => {
  let msg = previous ?? `${task}.`;
  if (feedback.some((f) => f.includes("ticket"))) msg = `OPS-42: ${msg}`;
  if (feedback.some((f) => f.includes("trailing period"))) msg = msg.replace(/\.$/, "");
  if (feedback.some((f) => f.includes("72"))) msg = msg.slice(0, 72);
  return msg;
};
