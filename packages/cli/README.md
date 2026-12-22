# @hostlib/cli

**Find which environments declare an API, compare their globals, and trace a type back to its source.**

## Why use it?

Moving code from a dedicated worker to a service worker changes which
globals you can use. The CLI lets you check those differences before
editing imports or changing your TypeScript configuration. It reads a
bundled index, so you can inspect all profiles without installing the
individual runtime packages.

## Install

Use Node.js 24.11 or newer. Install the CLI as a development dependency.

```sh
npm install --save-dev @hostlib/cli
```

## Usage

### Find the right import

```sh
npx hostlib find clients
```

```text
@hostlib/web/globals/service-worker  globals.clients
```

The first column gives the import path. The second tells you to access
`clients` through the module's `globals` object. Other results can identify
a named value export or a type.

### Compare worker environments

```sh
npx hostlib diff web/globals/dedicated-worker web/globals/service-worker
```

Lines starting with `-` show globals unique to the first profile. Lines
starting with `+` show globals unique to the second. The comparison checks
names only. Two APIs with the same name can have different signatures.

### Trace a declaration

```sh
npx hostlib explain node/fs/promises readFile
```

The output lists the source package, declaration locations and direct
dependencies, including `FileHandle`. It also counts the declarations
reachable through those dependencies.

### List profiles and sources

```sh
npx hostlib list
npx hostlib --version
npx hostlib versions
```

`--version` prints the CLI version. `versions` prints JSON with each indexed
package version and its upstream inputs, including the Worker compatibility date.

Use the profile names printed by `list` as arguments to `diff` and
`explain`. The index describes the CLI release. It does not inspect your
installed packages or detect runtime features in your deployment.
