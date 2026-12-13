import test from "node:test";
import assert from "node:assert/strict";
import { createExecutionController } from "../controllers/executionController.js";

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("execution endpoints reject missing and malformed request fields", async () => {
  let problemLookups = 0;
  const controller = createExecutionController({
    problemModel: { findOne: async () => { problemLookups += 1; } },
  });

  for (const endpoint of [controller.runCode, controller.submitCode]) {
    for (const body of [undefined, null, [], { code: " ", slug: "two-sum" }, { code: 4, slug: "two-sum" }, { code: "class Main {}", slug: " " }]) {
      const response = createResponse();
      await endpoint({ body }, response);
      assert.equal(response.statusCode, 400);
      assert.equal(typeof response.body.error, "string");
    }
  }

  assert.equal(problemLookups, 0, "invalid requests should not query the database");
});

test("runCode executes the first sample and compares trimmed output", async () => {
  const calls = [];
  const controller = createExecutionController({
    problemModel: {
      findOne: async ({ where }) => {
        assert.deepEqual(where, { slug: "two-sum" });
        return { sampleTestCases: [{ input: "1 2", expectedOutput: "3\n" }] };
      },
    },
    runJavaCode: async (...args) => {
      calls.push(args);
      return { stdout: "3\n", passed: true };
    },
  });
  const response = createResponse();

  await controller.runCode({ body: { code: "class Main {}", slug: "two-sum" } }, response);

  assert.deepEqual(calls, [["class Main {}", "1 2"]]);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.passed, true);
  assert.equal(response.body.expected, "3");
  assert.equal(response.body.actual, "3");
});

test("submitCode includes sample and hidden cases in the response", async () => {
  let submittedCases;
  const controller = createExecutionController({
    problemModel: {
      findOne: async () => ({
        sampleTestCases: [{ input: "1", expectedOutput: "2" }],
        hiddenTestCases: [{ input: "2", expectedOutput: "4" }],
      }),
    },
    submitJavaCode: async (code, cases) => {
      assert.equal(code, "class Main {}");
      submittedCases = cases;
      return cases.map((testCase) => ({
        stdout: testCase.expectedOutput,
        passed: true,
        time: "0.01",
        memory: 1024,
      }));
    },
  });
  const response = createResponse();

  await controller.submitCode({ body: { code: "class Main {}", slug: "two-sum" } }, response);

  assert.equal(submittedCases.length, 2);
  assert.equal(response.body.passed, true);
  assert.equal(response.body.totalCount, 2);
  assert.equal(response.body.passedCount, 2);
});
