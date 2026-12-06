# LangGraph.js Cheat Sheet (@langchain/langgraph 1.x)

```ts
import { Annotation, StateGraph, START, END, MemorySaver, interrupt, Command } from "@langchain/langgraph";

const State = Annotation.Root({
  input: Annotation<string>(),                                                     // last write wins
  log: Annotation<string[]>({ reducer: (a, b) => a.concat(b), default: () => [] }), // append
});

const graph = new StateGraph(State)
  .addNode("work", async (s) => ({ log: [`did ${s.input}`] }))
  .addNode("approve", (s) => {
    const d = interrupt({ question: "ok?" }) as { ok: boolean };   // pauses; needs checkpointer + thread_id
    return new Command({ goto: d.ok ? END : "work" });
  }, { ends: ["work", END] })
  .addEdge(START, "work")
  .addConditionalEdges("work", (s) => (s.log.length > 3 ? END : "approve"), ["approve", END])
  .compile({ checkpointer: new MemorySaver() });

const cfg = { configurable: { thread_id: "t1" } };
await graph.invoke({ input: "x" }, cfg);                       // runs until interrupt
await graph.invoke(new Command({ resume: { ok: true } }), cfg); // resumes
const snap = await graph.getState(cfg);                        // values, next, tasks[].interrupts
for await (const s of graph.getStateHistory(cfg)) { /* time travel */ }
```

**Gotchas:** node names ≠ state keys · resumed node re-runs from its start (keep pre-interrupt code idempotent) ·
`__interrupt__` in results isn't typed · bound loops (`recursionLimit`, iteration counters) · parallel = several edges
out of one node, or `Command({ goto: ["a","b"] })` · durable checkpoints: SQLite/Postgres savers (or project 10's file saver).
