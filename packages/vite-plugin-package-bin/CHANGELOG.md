# Changelog

## [Unreleased]

Initial release of `@moyarich/vite-plugin-package-bin`, a Vite plugin for building installable Node.js command-line executables from `package.json#bin`.

### Features

- **Manifest-driven builds** — Build standalone executables at the destinations declared in `package.json#bin`, supporting string and object declarations and compatible command aliases.
- **Explicit inputs** — Configure source paths, arrays of paths, or named command-to-source mappings through `packageBin()` and its `PackageBinOptions` API.
- **Source discovery** — Use the standalone `discoverEntries()` utility with glob patterns, glob captures, or regular expressions to discover named Vite inputs. Combine discovery rules with explicit mappings.
- **Native Vite builds** — Build each Node.js executable in an independent Vite environment, with standard plugin hooks and support for companion plugins. Use `vite build` or `createBuilder().buildApp()`.
- **Build configuration** — Define multiple builds with independent Node.js targets, external dependencies, source maps and minification, and shared `outDir` and `emptyOutDir` settings.
- **Executable formats** — Generate ESM (`.mjs` or `.js`) and CommonJS (`.cjs`) bundles, or copy shell scripts without bundling.
- **Executable permissions** — Generate Node.js shebangs using Rolldown's native `postBanner`, set executable permissions, and preserve shell script shebangs.

### Validation

- Validate command assignments and output destinations before cleaning the shared output directory once.
- Detect missing or ambiguous inputs, conflicting assignments, unsafe paths and invalid executables.
- Verify generated files, executable permissions and shebangs.
- Print a copyable expected `package.json#bin` declaration with suggested paths for missing or invalid entries, without modifying the manifest.

### Requirements

- Node.js 22.12.0 or newer and Vite 8.3.1 or newer.
- Generated executables target Node.js 24 by default, with configurable targets for compatible runtimes.
