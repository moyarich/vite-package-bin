# Changelog

- Coordinate output cleanup once through shared `outDir` and `emptyOutDir`, with independent `builds` settings.

All notable changes to `@moyarich/vite-plugin-package-bin` are documented in this file.

## [0.1.0]

### Source discovery

- Support glob and regex source name extraction for explicit CLI discovery, including prefix and suffix conventions.

### API naming

- Rename the plugin factory to `packageBin()` and its options type to `PackageBinOptions`.

### CLI builds

- **Manifest-driven builds** — Generate standalone CLI executables from `package.json#bin`.
- **Source discovery** — Automatically discover TypeScript entry points or explicitly map commands to source files.
- **Output formats** — Generate ESM and CommonJS executables.
- **Build configuration** — Customize output directories, Node.js targets, external dependencies, source maps and minification.

### Executables and validation

- **Executable output** — Automatically add Node.js shebangs and executable permissions.
- **Shell commands** — Copy shell scripts alongside bundled commands.
- **Build validation** — Detect ambiguous sources, conflicting output paths, unsafe destinations and invalid executables.
