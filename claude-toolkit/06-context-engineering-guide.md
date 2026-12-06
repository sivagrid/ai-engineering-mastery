# Context Engineering Guide

Context engineering means deciding **which tokens the model sees at each step**. For agents and long Claude Code
sessions, it matters more than prompt wording.

## The budget

| Consumer | Keep it small by |
|---|---|
| System prompt / CLAUDE.md | < 200 lines; move detail into path-scoped rules and skills |
| Tool definitions (incl. MCP) | Enable only needed servers; fewer, higher-level tools |
| Retrieved documents | Hybrid retrieval + reranking; top 3–8 chunks; contextual chunk headers |
| Conversation history | `/clear` between tasks; `/compact` with a focus; API compaction / context editing |
| Tool results | Concise outputs; pagination; truncate; summarise large files |
| Memory | Retrieve only relevant notes |

Check it: `/context` in Claude Code shows what fills the window; in the API, log `usage.input_tokens` per step.

## Techniques

1. **Just-in-time retrieval:** give the agent tools to look things up (`grep`, search, `get_document`) instead of preloading everything.
2. **Progressive disclosure:** skills load descriptions first and bodies on demand; reference files load only when needed.
3. **Sub-agents for exploration:** a subagent reads 40 files and returns a 20-line summary. The main context stays clean.
4. **Structured notes:** for long tasks, keep `PLAN.md`/`NOTES.md` updated. They survive `/clear` and compaction.
5. **Compaction:** summarise older turns. In Claude Code: `/compact Focus on the API decisions`.
6. **Clear stale tool results:** old outputs rarely matter (API context editing does this automatically).
7. **Stable prefix for caching:** stable content (system prompt, tools, shared docs) first; volatile content last.
8. **Typed hand-offs between agents:** pass validated artefacts, not transcripts.

## Session hygiene in Claude Code

| Situation | Action |
|---|---|
| Switching to an unrelated task | `/clear` |
| Long task, context > ~60% | `/compact <focus>` or write a plan file, then `/clear` and continue from the file |
| Wide codebase search | Ask for the Explore subagent |
| Many MCP servers, few used | Disable unused ones in `/mcp` |
| Repeated instructions | Move them to CLAUDE.md, a rule or a skill |

## Anti-patterns

- Pasting entire repositories or log files "just in case".
- Giant CLAUDE.md files full of rarely relevant details.
- Carrying an hour of unrelated conversation into a new task.
- Tools that return thousands of lines of raw JSON.
- Timestamps or random ids at the start of system prompts (breaks prompt caching).
