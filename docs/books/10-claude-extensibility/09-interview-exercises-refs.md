# Interview Questions and Answers

**1. When would you use a skill vs a subagent vs a hook?**
Skill: reusable instructions or expertise loaded on demand. Subagent: a separate context, tools and model, for
isolation, parallelism or least privilege. Hook: deterministic code that must run on events (guardrails, formatting,
logging).

**2. How does Claude decide to use a skill?**
It sees every skill's name and description at session start and loads the full `SKILL.md` when the description
matches the task, unless `disable-model-invocation` is set. Then only a human can invoke it.

**3. What is progressive disclosure and why does it matter?**
Load minimal metadata first and full instructions and resources only when needed. You can install many skills
without filling the context window.

**4. What are the required fields of a subagent and what does the body do?**
`name` and `description`. The Markdown body is the subagent's system prompt.

**5. How do you make a hook block a tool call?**
For `PreToolUse`, return JSON with `hookSpecificOutput.permissionDecision: "deny"` and a reason, or exit with code 2
and write the reason to stderr.

**6. Why give reviewer subagents read-only tools?**
Least privilege and role clarity: reviewers report, writers change. It prevents unreviewed edits and reduces the
blast radius.

**7. What's in a plugin and how is it distributed?**
Skills, commands, agents, hooks, MCP and LSP servers, output styles, and a `plugin.json` manifest. It's distributed via
marketplaces (`.claude-plugin/marketplace.json`) and installed with `claude plugin install name@marketplace`.

**8. A team skill never triggers. What do you check?**
The description's specificity and trigger phrases, YAML validity (a parse error drops all fields),
`disable-model-invocation`, name collisions with higher-priority skills, and whether the skill directory is in a
discovered location.

**9. How do skills relate to the Claude API?**
Agent Skills are an open format. The API can attach skills to requests through the code execution container and
manage custom skills via the Skills API, so the same skill can serve Claude Code, the apps and API agents.

**10. How would you prevent secrets from being written by Claude?**
A `PreToolUse` hook on Write/Edit that scans content and denies matches, deny rules for reading secret files,
secrets kept in a vault or env vars, plus code review and secret scanning in CI.

# Exercises and Solutions

## Exercise 1 — Skill with a script
Create `bundle-size-check`: a script reads `dist/*.js` sizes and prints JSON, and the skill explains regressions
against a budget file.
**Checklist:** a description with triggers ("bundle size", "build got bigger"); `${CLAUDE_SKILL_DIR}/scripts/...`;
`allowed-tools: Bash(node *)`; validator passes.

## Exercise 2 — Stop hook with a loop guard
Write a `Stop` hook that blocks stopping when `npm test` fails, but allows stopping after three consecutive blocks
(track a counter in a temp file keyed by `session_id`).
**Why the guard:** a blocking Stop hook can trap Claude in a loop if tests can't be fixed.

## Exercise 3 — Read-only explorer skill
Create a skill with `context: fork` and `agent: Explore` that produces a module map of an unfamiliar repo and returns
a 30-line summary.

## Exercise 4 — Plugin with MCP
Package project 11's MCP server inside `eng-standards` (`.mcp.json` using `${CLAUDE_PLUGIN_ROOT}`), validate with
`claude plugin validate --strict`, and install from the local marketplace.

## Exercise 5 — Measure a subagent
Run the same review task on five diffs (a) in the main session and (b) via `code-reviewer`. Compare findings, main
context usage (`/context`) and cost (`/usage`).

## Exercise 6 — Team settings rollout
Write a `.claude/settings.json` that enables your plugin via `enabledPlugins` and registers the marketplace via
`extraKnownMarketplaces`, then document the onboarding steps for a new engineer.

# References

Last verified 2026-12-06.

| Resource | URL |
|---|---|
| Claude Code skills | https://code.claude.com/docs/en/skills |
| Subagents | https://code.claude.com/docs/en/sub-agents |
| Hooks | https://code.claude.com/docs/en/hooks |
| Plugin manifest reference | https://code.claude.com/docs/en/plugins-reference |
| Create a plugin | https://code.claude.com/docs/en/plugins/create |
| Marketplace reference | https://code.claude.com/docs/en/plugins/marketplace-reference |
| Agent Skills (platform overview) | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview |
| Using Agent Skills with the API | https://platform.claude.com/docs/en/build-with-claude/skills-guide |
| Anthropic engineering — Equipping agents with Agent Skills | https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills |
| Public skills repository | https://github.com/anthropics/skills |
