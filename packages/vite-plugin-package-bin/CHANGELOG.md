# Changelog

## [Unreleased]

### Breaking changes

- Rename the package to `@moyarich/vite-plugin-package-bin`, the plugin factory to `packageBin()`, and its options type to `PackageBinOptions`.
- Require a nonempty `builds` array with explicit `input` for each build. Use source paths, arrays of paths, or command-to-source mappings instead of implicit source discovery.
- Configure `outDir` and `emptyOutDir` once at plugin level; configure bundling options independently for each build.
- Build executables in native Vite environments. Use `vite build` (or `vite build --app`) for CLI builds and `createBuilder().buildApp()` for programmatic builds instead of the single-environment `build()` API.

### Source discovery

- Export `discoverEntries()` as a standalone utility that returns named Vite inputs without reading the package manifest.
- Discover files using glob patterns and extract command names using glob captures or regular expressions, including prefix and suffix conventions.
- Combine discovery rules with explicit command mappings and reject ambiguous or duplicate names from different source files.

### CLI builds

- Use `package.json#bin` as the read-only authority for command names and executable destinations, supporting both string and object declarations.
- Build independent executable bundles with per-build Node.js targets, external dependencies, source maps and minification.
- Support ESM `.mjs` and `.js` output, CommonJS `.cjs` output, and shared executable destinations for compatible command aliases.
- Preserve configured native Vite build environments and standard plugin hooks, including composition with companion plugins.
- Validate command assignments before cleaning the shared output directory once. Cleanup is disabled by default and requires an explicit `outDir` when enabled.

### Executables and validation

- Generate Node.js shebangs through Rolldown's native `postBanner` and set executable permissions.
- Copy shell scripts without bundling, preserving their existing shebangs.
- Print a copyable expected `package.json#bin` declaration before validation, including suggested paths for missing or invalid declarations, without modifying the manifest.
- Reject missing or conflicting command assignments, unsafe destinations and invalid executables; verify generated files, permissions and shebangs.

### Compatibility

- Support Node.js 22.12.0 or newer and Vite 8.3.1 or newer. Generated executables target Node.js 24 by default, with configurable targets for older supported runtimes.
