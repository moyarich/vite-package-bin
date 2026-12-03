# Changelog

All notable user-facing changes to the installable `@moyarich/vite-package-bin` package are documented in this file.

## [Unreleased]

## [0.1.0] - Initial Release

### CLI bundle generation

- **Manifest-driven builds** — Build independent Node.js CLI bundles from commands declared in `package.json#bin`, including single-command string declarations.
- **Source discovery** — Discover TypeScript entry points automatically or specify exact command-to-source mappings with `sources`.
- **Output formats and paths** — Generate ESM and CommonJS executables at manifest-defined destinations, including nested output directories.
- **Configurable builds** — Configure build targets, external runtime dependencies, source maps and minification.

### Executables and validation

- **Executable output** — Add Node.js shebangs and executable permissions automatically.
- **Shell commands** — Copy shell scripts alongside Node.js executables without bundling them.
- **Distribution validation** — Check generated bin files for existence, executable permissions and shebangs.
- **Build safeguards** — Detect missing or ambiguous source entries, conflicting output destinations, paths outside the package root and inconsistent cleanup destinations.

### Package and documentation

- **Standalone Vite plugin** — Install `@moyarich/vite-package-bin` as a development dependency and use the `packageBinBuild` API through its ESM export.
- **Package distribution** — Distribute the built plugin, TypeScript source entry point, documentation and MIT license through GitHub Packages.
- **Consumer examples** — Follow getting-started instructions, configuration guidance and single-command and multi-command examples.

### Requirements and limitations

- **Node.js and Vite compatibility** — Requires Node.js 22.12.0 or newer and Vite 8.3.1 or newer. Generated bundles default to `node24` and can target `node22`.
- **Independent bundles** — Each Node executable is bundled separately; commands do not share generated chunks.
- **Shell runtime** — Shell scripts require their own shebang and a compatible shell on the target machine.
