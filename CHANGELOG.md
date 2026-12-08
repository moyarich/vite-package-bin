# Changelog

- Coordinate output cleanup once through shared `outDir` and `emptyOutDir`, with independent `builds` settings.

## 0.1.0

`@moyarich/vite-plugin-package-bin`, a Vite plugin for building installable Node.js CLI executables.

### Breaking changes

- Replace `entries` and `sources` with native Vite-style `input`; remove destination templates.
- Simplify `discoverEntries()` to object or array rules using Picomatch glob captures or native regular expressions, with no manifest filtering or shared defaults argument.
- Keep manifest ownership and completeness validation in `packageBin()`; never modify the manifest.

### Added

- Print a copyable expected package bin manifest before validation, including on out-of-sync builds.

- Accept single or multiple package bin configurations with manifest-driven destinations, per-configuration build options and coordinated cleanup.

- Export `discoverEntries()` for native Vite entry discovery with mixed naming conventions and no manifest dependency.

- Support glob and regex source name extraction for explicit CLI discovery, including prefix and suffix conventions.

- Build independent CLI bundles directly from commands declared in `package.json#bin`, including single-command string declarations.
- Select source files through required `input`, using declarative discovery or exact command-to-source mappings.
- Generate ESM and CommonJS executables at manifest-defined paths, including nested output directories.
- Add Node.js shebangs and executable permissions automatically.
- Copy shell script commands alongside Node.js executables without bundling them.
- Validate generated bin files for existence, executable permissions and shebangs.
- Detect missing or ambiguous source entries and reject conflicting Node output destinations.
- Configure build targets, external runtime dependencies, source maps and minification.
- Guard against output paths outside the package root and inconsistent cleanup destinations.
- Include getting-started instructions, configuration guidance and single-command and multi-command examples.

### Requirements

- Node.js 22.12.0 or newer and Vite 8.3.1 or newer; generated bundles default to `node24` and can target `node22`.

### limitations
- Each Node executable is bundled independently; commands do not share generated chunks.
- Shell scripts require their own shebang and a compatible shell on the target machine.
