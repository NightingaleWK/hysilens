<!-- TRELLIS:START -->
# Trellis Instructions

These instructions are for AI assistants working in this project.

This project is managed by Trellis. The working knowledge you need lives under `.trellis/`:

- `.trellis/workflow.md` — development phases, when to create tasks, skill routing
- `.trellis/spec/` — package- and layer-scoped coding guidelines (read before writing code in a given layer)
- `.trellis/workspace/` — per-developer journals and session traces
- `.trellis/tasks/` — active and archived tasks (PRDs, research, jsonl context)

If a Trellis command is available on your platform (e.g. `/trellis:finish-work`, `/trellis:continue`), prefer it over manual steps. Not every platform exposes every command.

If you're using Codex or another agent-capable tool, additional project-scoped helpers may live in:
- `.agents/skills/` — reusable Trellis skills
- `.codex/agents/` — optional custom subagents

Managed by Trellis. Edits outside this block are preserved; edits inside may be overwritten by a future `trellis update`.

<!-- TRELLIS:END -->

## 实施任务的体验交付

每次完成本仓库的实施或修改任务，用最终改动构建并验证一份内置完整题库的体验 APK。体验包存放在本机 `dist/`，用于用户验收。向用户报告任务完成时，同时附上可打开的 APK 链接和体验构建号。

正式发布按用户明确要求安排。正式版本、体验构建号、APK 命名及验包规则见 [Android 构建与发布约定](.trellis/spec/backend/android-build-release.md#8-local-preview-numbering-and-delivery)。
