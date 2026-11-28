const { test } = require("node:test");
const assert = require("node:assert/strict");
const { classifyHorn } = require("../hornPolicy");
test("the third press in the window starts a repeat flag", () => {
  assert.deepEqual(
    [1, 2, 3, 4].map((count) => classifyHorn(count).repeated),
    [false, false, true, true],
  );
});
