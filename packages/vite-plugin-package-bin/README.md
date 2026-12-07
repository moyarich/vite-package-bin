# Vite Plugin Package Bin

Build installable Node.js command-line tools with Vite. Declare your commands in `package.json`, point the plugin at their source files, and get executable bundles at the paths npm expects.

## Features

- Build one independent bundle per CLI command.
- Use explicit source mappings or discover TypeScript entry points automatically.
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
      sources: {
        hello: "src/cli/hello.ts",
      },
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

Then map the commands to their sources:

```ts
packageBin({
  emptyOutDir: true,
  outDir: "dist/bin",
  sources: {
    hello: "src/cli/hello.ts",
    "check-dist": "src/cli/check-dist.ts",
    setup: "src/cli/setup.sh",
  },
});
```

Shell scripts must include their own shebang, such as `#!/usr/bin/env bash`. Each Node command is bundled separately.

## Automatic discovery

When command names match source basenames, omit `sources` and optionally narrow discovery:

```ts
packageBin({
  emptyOutDir: true,
  outDir: "dist/bin",
  entries: [
    { pattern: "src/cli/**/*.ts" },
    { pattern: "src/cli/**/*.sh", bin: "./dist/bin/[name].sh" },
  ],
});
```

Discovery uses manifest destinations by default. Specify a bin template to restrict matching or use explicit source mappings for exceptions. Ambiguous matches fail the build.

For entry files named `<command>-cli.ts`, configure a source name template instead of listing each source:

```ts
packageBin({
  emptyOutDir: true,
  outDir: "dist/bin",
  entries: { pattern: "src/**/*-cli.ts", name: "[name]-cli" },
});
```

For example, `src/release-cli.ts` matches the `release` command in `package.json#bin`. The template describes the source basename without its extension. Use `[name]` for the manifest command, with literal text before or after it (for example, `cli-[name]` or `[name].command`). The default is `[name]`.


## Standalone entry discovery

Use `discoverEntries()` directly in native Vite configuration, without the
`packageBin()` plugin:

```ts
import { defineConfig } from "vite";
import { discoverEntries } from "@moyarich/vite-plugin-package-bin";

export default defineConfig({
  build: {
    ssr: true,
    outDir: "dist/bin",
    target: "node24",
    rolldownOptions: {
      input: discoverEntries("src/**/*-cli.ts", {
        name: "[name]-cli",
        manifest: "bin",
      }),
      output: { entryFileNames: "[name].mjs" },
    },
  },
});
```

The synchronous utility returns a `Record<string, string>` of names to absolute
source paths. Omit `manifest` for general entry discovery. Use an array of
strings or rule objects for mixed naming conventions; the optional second
argument supplies shared defaults (`root`, `name`, and `manifest`).
`manifest: "bin"` filters by declared command names and requires all declared
commands to be matched across manifest-enabled rules for the same root.
The `[name]` placeholder follows Vite naming conventions. Duplicate names from
different files are rejected. Discovery alone does not configure executable
permissions, shebangs, independent bundles, or manifest output destinations.


## Multiple build configurations

Pass one options object or an array. Each configuration can have its own source
rules, output directory and build options.

```ts
packageBin([
  {
    outDir: "dist/bin",
    emptyOutDir: true,
    entries: { pattern: "src/cli/**/*.ts", name: "[name]-cli" },
  },
  {
    outDir: "scripts/bin",
    emptyOutDir: true,
    entries: { pattern: "src/scripts/**/*.sh" },
  },
]);
```

The manifest determines executable destinations. Destination templates are
optional filters in plugin configuration. With multiple configurations,
an explicit `outDir` scopes each configuration to manifest destinations under
that directory. Every command must be assigned exactly once; explicit source
mappings take precedence over automatic discovery. All assignments are checked
before cleanup. Overlapping cleanup directories are cleaned once; cleanup that
would remove an input or overlap a non-cleaning configuration is rejected.

`packageBin()` and `packageBin({})` use manifest-driven default discovery.
Cleanup defaults to false and requires an explicit `outDir` when enabled.

## Configuration

| Option        | Default                        | Purpose                                                                                      |
| ------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `sources`     | —                              | Map command names to exact source paths.                                                     |
| `entries`     | TypeScript and shell discovery | Configure source globs and destination templates.                                            |
| `emptyOutDir` | `false`                       | Choose whether to clean the output directory before building.                                |
| `outDir`      | —                          | Scope multiple configurations and set the cleanup target.                                         |
| `target`      | `node24`                       | Set the Node.js build target.                                                                |
| `external`    | `[]`                           | Leave additional dependencies outside the bundle.                                            |
| `sourcemap`   | `false`                        | Generate source maps.                                                                        |
| `minify`      | `false`                        | Minify Node bundles.                                                                         |
| `validate`    | `true`                         | Check that declared executables exist, have executable permissions and start with a shebang. |

## Important behavior

- Output paths come from the manifest. Use `.mjs` for ESM or `.cjs` for CommonJS; `.js` output is ESM and should be used with `"type": "module"`.
- Each executable has its own bundle; shared chunks are not generated between commands.
- Imports beginning with `node:` are externalized automatically. List other runtime dependencies in `external` when they should remain installed separately.
- With `emptyOutDir: true`, the configured output directory is removed before building. Use a dedicated generated directory, never a source directory. All bin destinations must be inside that directory.
- Shell scripts need a compatible shell on the target machine.

## Documentation and examples

- [Getting started](docs/01-getting-started/page.mdx)
- [Building package bins](https://github.com/moyarich/vite-plugin-package-bin/tree/main/docs/02-guides/01-building-package-bins/page.mdx)
- [API reference](https://github.com/moyarich/vite-plugin-package-bin/tree/main/docs/03-reference/01-package-bin/page.mdx)

## License

[MIT](LICENSE)
