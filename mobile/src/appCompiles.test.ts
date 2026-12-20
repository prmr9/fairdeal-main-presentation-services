/// <reference types="node" />
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// KIRA-51 moved the cart screen's quantity rules into cartQuantity.ts, which the
// other tests cover. The screens themselves (App.tsx, src/ui.tsx) cannot run
// under node, so nothing else in `npm test` would notice if a JSX tag or a
// prop on the cart screen stopped compiling. These tests run the project's own
// type checker over the whole mobile app, so a broken screen fails CI.

const mobileDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const tsc = join(
  dirname(require.resolve("typescript/package.json")),
  "bin",
  "tsc",
);

function runTsc(...args: string[]) {
  return spawnSync(process.execPath, [tsc, "-p", mobileDir, ...args], {
    encoding: "utf8",
  });
}

test("the type checker covers the cart screen and the shared stepper", () => {
  const listed = runTsc("--listFilesOnly");
  assert.equal(listed.status, 0, listed.stderr);
  const files = listed.stdout.split(/\r?\n/).map((f) => f.replace(/\\/g, "/"));
  for (const file of ["/mobile/App.tsx", "/mobile/src/ui.tsx"])
    assert.ok(
      files.some((f) => f.endsWith(file)),
      `${file} must be part of the mobile TypeScript project`,
    );
});

test("the customer app compiles with no type or syntax errors", () => {
  const result = runTsc("--noEmit", "--pretty", "false");
  assert.equal(
    result.status,
    0,
    `tsc reported errors:\n${result.stdout}${result.stderr}`,
  );
});
