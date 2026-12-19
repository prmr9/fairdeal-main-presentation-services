import { test } from "node:test";
import assert from "node:assert/strict";
import { authReturnUrl, demoLabel } from "./environment.ts";

test("the sign-in page names the hosted environment instead of calling it local", () => {
  assert.equal(demoLabel({ environment: "staging" }), "STAGING DEMO");
  assert.equal(demoLabel({ environment: "development" }), "DEVELOPMENT DEMO");
  assert.equal(demoLabel({ environment: "" }), "LOCAL DEMO");
  assert.equal(demoLabel({}), "LOCAL DEMO");
});

test("a reset link returns to the site that asked for it", () => {
  assert.equal(authReturnUrl({}, "https://3.7.203.63"), "https://3.7.203.63/");
  assert.equal(authReturnUrl({}, "http://127.0.0.1:5173"), "http://127.0.0.1:5173/");
});

test("the API can name the return address when Supabase would refuse this one", () => {
  const url = "https://ref.supabase.co/functions/v1/open-console/development";
  assert.equal(authReturnUrl({ adminReturnUrl: url }, "https://65.1.184.156"), url);
});
