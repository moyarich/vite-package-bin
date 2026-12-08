# Changelog

## [Unreleased]

### Features

- Build installable Node.js CLI executables with Vite using commands and destinations declared in `package.json#bin`.
- Configure executable builds with `packageBin()` using explicit source mappings, file paths, or source discovery.
- Discover CLI entry points with `discoverEntries()` using glob patterns and regular expressions.
- Build multiple independent commands with configurable Node.js targets, external dependencies, source maps and minification.
- Use standard Vite plugins alongside executable builds.
- Generate ESM and CommonJS executables and include shell scripts in the package.
- Automatically add Node.js shebangs and executable permissions.
- Share an output directory across builds with optional cleanup.

### Validation

- Detect missing or ambiguous inputs, conflicting command assignments and unsafe output paths.
- Validate generated executables, permissions and shebangs.
- Display suggested `package.json#bin` declarations for missing or invalid entries without modifying the manifest.

### Requirements

- Node.js 22.12.0 or newer.
- Vite 8.3.1 or newer.
