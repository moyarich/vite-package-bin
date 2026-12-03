# Changelog

## 0.1.0

Initial release of `@moyarich/vite-package-bin`, a Vite plugin for building installable Node.js CLI executables.

### Added

- Build independent CLI bundles directly from commands declared in `package.json#bin`, including single-command string declarations.
- Discover TypeScript entry points automatically or specify exact command-to-source mappings with `sources`.
- Generate ESM and CommonJS executables at manifest-defined paths, including nested output directories.
- Add Node.js shebangs and executable permissions automatically.
- Copy shell script commands alongside Node.js executables without bundling them.
- Validate generated bin files for existence, executable permissions and shebangs.
- Detect missing or ambiguous source entries and reject conflicting Node output destinations.
- Configure build targets, external runtime dependencies, source maps and minification.
- Guard against output paths outside the package root and inconsistent cleanup destinations.
- Include getting-started instructions, configuration guidance and single-command and multi-command examples.

### Package and distribution

- Use `@moyarich/vite-package-bin` as the canonical package name (formerly `@moyarich/vite-plugin-package-bin` during development).
- Maintain the plugin in the standalone repository under `packages/vite-package-bin/`.
- Expose the ESM runtime and TypeScript entry point through the package export map.
- Build the distribution before packing and include documentation and the MIT license in the published archive.
- Configure distribution through GitHub Packages.
- Validate builds, tests, type checking and package packing on Node.js 22.12.0, 22.x and 24.x.

### Requirements and limitations

- Node.js 22.12.0 or newer and Vite 8.3.1 or newer; generated bundles default to `node24` and can target `node22`.
- Each Node executable is bundled independently; commands do not share generated chunks.
- Shell scripts require their own shebang and a compatible shell on the target machine.
