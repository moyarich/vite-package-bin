# Vite Plugin Package Bin

Build installable Node.js command-line tools with Vite. Declare your commands in `package.json`, point the plugin at their source files, and get executable bundles at the paths npm expects.

## Features

- Build one independent bundle per CLI command.
- Use explicit source mappings or declarative source discovery.
- Support object and string forms of `package.json#bin`.
- Write `.mjs`, `.cjs`, or ESM `.js` files to declared destinations.
- Copy shell scripts without bundling them.
- Add Node.js shebangs and executable permissions, and validate the resulting files.

## Installation

Requires Node.js 22.12.0 or newer and Vite 8.3.1 or newer. Generated executables target Node.js 24 by default. For Node.js 22 consumers, set `target: "node22"` and use compatible runtime APIs and dependencies.

Configure GitHub Packages in your project's `.npmrc`:

```ini
@moyarich:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Set `NODE_AUTH_TOKEN` to a GitHub token with package read access. Never commit the token. When the package is available in the registry, install it as a development dependency:

```sh
npm install -D @moyarich/vite-plugin-package-bin vite typescript
```

## Quick start

### 1. Declare your executable

In your application's `package.json`, include:

```json
{
  "name": "@example/hello-cli",
  "version": "1.0.0",
  "type": "module",
  "bin": {
    "hello": "./dist/bin/hello.mjs"
  },
  "files": ["dist"],
  "scripts": {
    "build": "vite build"
  }
}
```

### 2. Write the command

Create `src/cli/hello.ts`:

```ts
const name = process.argv[2] ?? "world";
console.log(`Hello, ${name}!`);
```

### 3. Configure Vite

Create `vite.config.ts`:

```ts
import { defineConfig } from "vite";
import { packageBin } from "@moyarich/vite-plugin-package-bin";

export default defineConfig({
  plugins: [
    packageBin({
      emptyOutDir: true,
      outDir: "dist/bin",
      builds: [
        {
          input: {
            hello: "src/cli/hello.ts",
          },
        },
      ],
    }),
  ],
});
```

### 4. Build and try it

```sh
npm run build
node dist/bin/hello.mjs Ada
# Hello, Ada!
npm pack --dry-run
```

After installing or publishing your CLI package, npm exposes the declared `hello` command. The plugin itself is build tooling, not a CLI executable.

## Multiple commands

Add each command and its destination to `package.json#bin`:

```json
{
  "bin": {
    "hello": "./dist/bin/hello.mjs",
    "check-dist": "./dist/bin/check-dist.cjs",
    "setup": "./dist/bin/setup.sh"
  }
}
```

Then map the commands to their input:

```ts
packageBin({
  emptyOutDir: true,
  outDir: "dist/bin",
  builds: [
    {
      input: {
        hello: "src/cli/hello.ts",
        "check-dist": "src/cli/check-dist.ts",
        setup: "src/cli/setup.sh",
      },
    },
  ],
});
```

Shell scripts must include their own shebang, such as `#!/usr/bin/env bash`. Each Node command is bundled separately.

## Source discovery

Use `discoverEntries()` to select source files explicitly:

```ts
import { packageBin, discoverEntries } from "@moyarich/vite-plugin-package-bin";

packageBin({
  outDir: "dist/bin",
  emptyOutDir: true,
  builds: [
    {
      input: {
        ...discoverEntries([
          { pattern: "src/**/*-cli.ts", name: "*-cli" },
          { pattern: "src/cli/**/*.sh" },
        ]),
        release: "src/release/main.ts",
      },
    },
  ],
});
```

The plugin also accepts a source path or array of source paths, deriving
command names from their basenames. Use a named mapping for different command
names. Every explicit input must be declared in `package.json#bin`, and all
declared commands must have an input across the configurations.

## Standalone entry discovery

```ts
import { defineConfig } from "vite";
import { discoverEntries } from "@moyarich/vite-plugin-package-bin";

export default defineConfig({
  build: {
    ssr: true,
    outDir: "dist/bin",
    target: "node24",
    rolldownOptions: {
      input: discoverEntries({
        pattern: "src/**/*-cli.ts",
        name: "*-cli",
      }),
      output: { entryFileNames: "[name].mjs" },
    },
  },
});
```

The synchronous utility accepts one rule or an array of rules and returns a
name-to-absolute-source-path map. Each rule has `pattern`, optional `name` (glob or regular expression), and optional `root` (default
current working directory). The name pattern matches the source basename without
its extension and must produce exactly one capture group on a match. Omit it to
use the full basename. For example, `"*-cli"` and `/^(?<name>.+)-cli$/` both
extract `john` from `john-cli.ts`. Nonmatching files are skipped. Duplicate
names from different files are rejected. The utility never reads the package
manifest and does not enforce executable requirements.

## Multiple build configurations

```ts
packageBin({
  outDir: "dist/bin",
  emptyOutDir: true,
  builds: [
    {
      input: discoverEntries({
        pattern: "src/cli/**/*-cli.ts",
        name: "*-cli",
      }),
      external: ["commander"],
    },
    {
      input: discoverEntries({ pattern: "src/scripts/**/*.sh" }),
    },
  ],
});
```

The required `builds` array contains independent input and bundling settings.
The shared `outDir` scopes all manifest destinations. With `emptyOutDir: true`,
the plugin validates all assignments and cleans that directory exactly once,
before any build starts. Every manifest command must be assigned exactly once.
Cleanup defaults to false and requires an explicit `outDir` when enabled.
Manifest destinations remain authoritative, and the plugin never rewrites the manifest.

## Configuration

`outDir` and `emptyOutDir` apply to the plugin; `builds` is required. All other options belong to each build.

| Option        | Default                        | Purpose                                                                                      |
| ------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `builds` | Required | Nonempty array of build configurations. |
| `input` | Required | Source path, path array, or command-to-source mapping. |
| `emptyOutDir` | `false`                       | Choose whether to clean the output directory before building.                                |
| `outDir`      | —                          | Shared scope for all destinations and the cleanup target.                                         |
| `target`      | `node24`                       | Set the Node.js build target.                                                                |
| `external`    | `[]`                           | Leave additional dependencies outside the bundle.                                            |
| `sourcemap`   | `false`                        | Generate source maps.                                                                        |
| `minify`      | `false`                        | Minify Node bundles.                                                                         |
| `validate`    | `true`                         | Check that declared executables exist, have executable permissions and start with a shebang. |

## Manifest diagnostics

The plugin prints one copyable expected `package.json#bin` JSON object before build validation, even when validation fails or Vite logging is silent. Valid declared destinations are preserved; missing or invalid paths are suggested using the shared `outDir` (default suggestion: `bin`), with `.mjs` for Node inputs and `.sh` for shell inputs. Commands without configured inputs are omitted from the suggestion. The manifest is never modified.

## Important behavior

- Output paths come from the manifest. Use `.mjs` for ESM or `.cjs` for CommonJS; `.js` output is ESM and should be used with `"type": "module"`.
- Each executable has its own bundle; shared chunks are not generated between commands.
- Imports beginning with `node:` are externalized automatically. List other runtime dependencies in `external` when they should remain installed separately.
- With `emptyOutDir: true`, the configured output directory is removed before building. Use a dedicated generated directory, never a source directory. All manifest destinations must be inside that directory.
- Shell scripts need a compatible shell on the target machine.

## Documentation and examples

- [Getting started](docs/01-getting-started/page.mdx)
- [Building package bins](https://github.com/moyarich/vite-plugin-package-bin/tree/main/docs/02-guides/01-building-package-bins/page.mdx)
- [API reference](https://github.com/moyarich/vite-plugin-package-bin/tree/main/docs/03-reference/01-package-bin/page.mdx)

## License

[MIT](LICENSE)

## Vite plugin lifecycle

Each Node executable is built in a native Vite build environment. Vite manages
configuration inheritance and plugin hooks for each environment. All environments
share the package output boundary; cleanup runs once before building. Hooks such
as `transform`, `generateBundle`, and `writeBundle` run for each environment,
not once for the entire application. Plugins must support the environment lifecycle.

Use `vite build` with the configured app builder (or `vite build --app`). For
programmatic builds, use Vite's `createBuilder()` followed by `builder.buildApp()`.
The single-environment `build()` API is not an app build.
