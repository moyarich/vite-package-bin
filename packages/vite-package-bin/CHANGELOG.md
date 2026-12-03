# Changelog

All notable user-facing changes to the installable `@moyarich/vite-package-bin` package are documented in this file.

## [Unreleased]

## [0.1.0] - Initial Release

### CLI bundle generation

- **Manifest-driven builds** — Build standalone Node.js CLI executables from `package.json#bin` declarations.
- **Source discovery** — Automatically discover TypeScript entry points or explicitly map commands to source files.
- **Output formats** — Generate ESM and CommonJS executables at declared destinations.
- **Build configuration** — Customize output directories, Node.js targets, external dependencies, source maps and minification.

### Executables and validation

- **Executable output** — Automatically add Node.js shebangs and executable permissions.
- **Shell commands** — Copy shell scripts alongside bundled commands.
- **Build validation** — Detect missing or ambiguous sources, conflicting output paths, unsafe destinations and invalid executables.
