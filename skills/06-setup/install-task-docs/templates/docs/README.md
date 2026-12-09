# {{PROJECT_NAME}} Documentation

> Last Updated: {{DATE}}

Read [AGENTS.md](../AGENTS.md) once and the assigned GitHub Issue. Use one row below when you need a reference; load only the specific file your task touches.

| Change / Topic | Reference |
| --- | --- |
| Task ownership, ticket template, handoff, checks | [Workflow](WORKFLOW.md); `node scripts/task.mjs list` |
| Verification protocol & required evidence format | [Verification protocol](VERIFICATION.md); `{{VERIFY_CMD}}` |
| Architecture & data ownership | Add project architecture doc link when created |
| UI layout, styling, component boundaries | Add project UI doc link when created |
| Build, lint, deployment & operations | Add project operations doc link when created |
| Retired specs / historical context | [History](history/README.md), on explicit historical lookup only |

## Documentation Standards
- **English-only**: Write all engineering and AI-consumed documentation in English.
- **Dated**: Maintain `> Last Updated: YYYY-MM-DD` at the top of every doc.
- **Kept current**: Update affected documentation and its `Last Updated` date in the same task whenever behavior, contracts, or boundaries change.
- **Single work register**: GitHub Issues (`node scripts/task.mjs`) is the sole task register; `docs/tasks/` is retired. Live source files and fresh checks define current behavior.
