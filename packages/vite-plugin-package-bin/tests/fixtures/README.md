# Shared test fixtures

`project/` contains one reusable multi-command consumer project. The Vitest builder in `test.ts` copies it into an isolated temporary directory for each test that requests `project`. The `manifest` fixture sets test-specific bin declarations, and `compile` builds with the supplied plugin configuration. No separate Vite configuration or single-command project is needed.
