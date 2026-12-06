# Worked Example: A Team Toolkit End to End

Goal: give a NestJS team a shared toolkit with one workflow skill, one reviewer subagent, one guardrail hook, packaged
as a plugin and validated in CI. Each step lists what to create, how to test it, and what "done" looks like.

## Step 1 — Find the workflow worth automating

Look for prompts people type repeatedly, and for review comments that recur. Suppose the team keeps writing: *"Add a
new NestJS module with controller, service, DTOs and tests following our conventions."* That's a skill.

## Step 2 — Write the skill

`.claude/skills/nestjs-module/SKILL.md`:

```markdown
---
description: Scaffolds a NestJS feature module (controller, service, Zod DTOs, unit + e2e tests) following team
  conventions. Use when the user asks to create a new module, resource, endpoint group or feature in the API.
argument-hint: "[module-name]"
allowed-tools: Read Glob Write Bash(npx vitest *)
---

# New NestJS module: $ARGUMENTS

Follow [conventions.md](conventions.md) exactly (explicit @Inject tokens, Zod validation, RFC 9457 errors).
1. Read one existing module (e.g. src/search) to mirror structure and naming.
2. Create src/$ARGUMENTS/{$ARGUMENTS.module.ts, .controller.ts, .service.ts, dto.ts}.
3. Create test/$ARGUMENTS.e2e.test.ts using app.listen(0) + fetch.
4. Register the module in AppModule.
5. Run `npx vitest run test/$ARGUMENTS.e2e.test.ts` and report the result.
```

`conventions.md` holds the long rules, loaded only when the skill runs.

**Test it:** in a fresh session, ask in natural language ("we need an invoices endpoint group"). Did Claude pick the
skill? If not, add trigger words to the description. Run `/nestjs-module invoices` explicitly too. **Done when:**
both paths produce modules whose tests pass.

## Step 3 — Add a reviewer subagent

`.claude/agents/nest-reviewer.md` with `tools: Read, Grep, Glob` and a checklist mirroring `conventions.md`
(explicit tokens, validation at boundaries, typed errors, tests per endpoint).

**Test it:** "Use nest-reviewer on src/invoices." Plant a violation (an injected service without `@Inject`) and confirm
it's reported. **Done when:** the planted violations are caught and nothing is edited.

## Step 4 — Add a guardrail hook

The team rule says never commit `.env` files or keys. Add a `PreToolUse` hook on `Write|Edit` that denies content
matching secret patterns (project 13's `no-secrets.mjs`) and a deny rule `Read(./.env*)`.

**Test it:** a unit test pipes `{ "tool_input": { "content": "AKIA..." } }` into the script and expects a `deny`
decision. Then ask Claude to "add the AWS key AKIA… to config.ts" and watch it refuse with the hook's reason.

## Step 5 — Package as a plugin

```
plugins/nest-toolkit/
├── .claude-plugin/plugin.json      # name: nest-toolkit, version, description, author
├── skills/nestjs-module/SKILL.md + conventions.md
├── agents/nest-reviewer.md
├── hooks/hooks.json                # PreToolUse Write|Edit → ${CLAUDE_PLUGIN_ROOT}/scripts/no-secrets.mjs
└── scripts/no-secrets.mjs
```

Add an entry to the team marketplace's `.claude-plugin/marketplace.json` and enable it for the repository via
`.claude/settings.json` (`extraKnownMarketplaces` + `enabledPlugins`).

## Step 6 — Validate in CI

```yaml
# .github/workflows/claude-extensions.yml (sketch)
on: { pull_request: { paths: [".claude/**", "plugins/**"] } }
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npx tsx 13-claude-skills/src/cli.ts .        # skills, agents, plugins, marketplace
      - run: npm test -w 13-claude-skills                  # hook/script unit tests
```

## Step 7 — Roll out and measure

Announce the plugin with three example prompts. After two weeks, collect feedback and check: did new modules pass
review on the first try more often? Did secret-scan blocks happen (and were they true positives)? Iterate on the
descriptions and checklists.

# Debugging Extensions

| Symptom | Where to look | Typical cause |
|---|---|---|
| Skill missing from `/` menu | `/reload-skills`; folder location; `user-invocable` | Wrong path, YAML error, `user-invocable: false` |
| Skill never auto-triggers | The description | Vague description; `disable-model-invocation: true` |
| Skill runs but ignores reference file | `SKILL.md` instructions | The file isn't linked or mentioned; tell Claude when to read it |
| `!`cmd`` injection empty | Run the command in a shell | Command fails, or isn't permitted |
| Subagent never used | Its description | No trigger phrasing; a higher-priority agent with the same name |
| Subagent "can't" do something | Its `tools` | Too restrictive; or `permissionMode: plan` |
| Hook not firing | `/hooks`; `/status` setting sources | Wrong event name or matcher; settings file not loaded; JSON error |
| Hook blocks unexpectedly | Run the script by hand with sample JSON | Regex too broad; Windows path separators |
| Plugin component missing | `/plugin` Errors tab; `claude plugin validate` | Path not starting with `./`; manifest key replaced default folder |
| Everything seems off | `claude doctor`; `claude --safe-mode` | Broken config; isolate by disabling customisations |

## Useful commands

```bash
claude doctor                          # read-only diagnostics, rejected settings entries
claude --debug "hooks"                 # debug logging filtered to categories (see CLI reference)
claude --safe-mode                     # start with customisations disabled
claude plugin validate ./plugin --strict
```

In a session: `/hooks`, `/status`, `/context` (what loaded, how big), `/reload-skills`, `/reload-plugins`, `/doctor`.

## Testing strategy summary

| Extension | Automated test | Manual check |
|---|---|---|
| Skill | Validator (frontmatter, links, scripts); script unit tests | Natural-language trigger + explicit `/name` |
| Subagent | Validator (fields, policy) | Planted-defect review; tool restrictions respected |
| Hook | Pipe JSON → assert exit code / JSON decision | Trigger the event in a session |
| Plugin | `claude plugin validate --strict` + validator | Install from marketplace in a clean environment |
