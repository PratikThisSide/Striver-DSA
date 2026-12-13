import { executeJavaCode, executeBatchJavaCode } from "../services/judge0.js";
import Problem from "../models/Problem.js";

function validateRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }
  if (typeof body.code !== "string" || !body.code.trim()) {
    return "Code must be a non-empty string";
  }
  if (typeof body.slug !== "string" || !body.slug.trim()) {
    return "Problem slug must be a non-empty string";
  }
  return null;
}

export function createExecutionController({
  problemModel = Problem,
  runJavaCode = executeJavaCode,
  submitJavaCode = executeBatchJavaCode,
} = {}) {
  async function runCode(req, res) {
    const validationError = validateRequest(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    try {
      const { code, slug } = req.body;
      const problem = await problemModel.findOne({ where: { slug } });
      if (!problem) return res.status(404).json({ error: "Problem not found" });

      // Run only the first sample test case for "Run" (fastest feedback)
      const firstSample = problem.sampleTestCases?.[0];
      if (!firstSample) return res.status(400).json({ error: "No sample test cases" });

      const result = await runJavaCode(code, firstSample.input);
      const expected = firstSample.expectedOutput.trim();
      const actual = (result.stdout || "").trim();

      return res.json({
        ...result,
        passed: actual === expected && result.passed,
        expected,
        actual,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  async function submitCode(req, res) {
    const validationError = validateRequest(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    try {
      const { code, slug } = req.body;
      const problem = await problemModel.findOne({ where: { slug } });
      if (!problem) return res.status(404).json({ error: "Problem not found" });

      const allTestCases = [...(problem.sampleTestCases || []), ...(problem.hiddenTestCases || [])];
      if (allTestCases.length === 0) return res.status(400).json({ error: "No test cases" });

      // Execute all test cases in parallel via batch API
      const results = await submitJavaCode(code, allTestCases);

      const mapped = results.map((result, i) => {
        const expected = allTestCases[i].expectedOutput.trim();
        const actual = (result.stdout || "").trim();
        return {
          passed: actual === expected && result.passed,
          expected,
          actual,
          time: result.time,
          memory: result.memory,
        };
      });

      const allPassed = mapped.every((r) => r.passed);
      const maxTime = Math.max(...mapped.map((r) => parseFloat(r.time) || 0));
      const lastMem = mapped[mapped.length - 1]?.memory || "N/A";

      return res.json({
        passed: allPassed,
        passedCount: mapped.filter((r) => r.passed).length,
        totalCount: mapped.length,
        results: mapped,
        runtime: maxTime.toFixed(3) + "s",
        memory: lastMem,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return { runCode, submitCode };
}

const controller = createExecutionController();
export const { runCode, submitCode } = controller;
