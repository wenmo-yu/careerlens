import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

// api.ts 使用 Next.js 风格的无扩展名相对导入，注册 resolve 钩子补 .ts。
register(new URL("./ts-import-hook.mjs", import.meta.url));

// F2: 演示模式的 mock 分支也必须把 409/422 等错误响应当作错误抛出，
// 不能把 Response 对象当数据返回。用最小浏览器垫片激活演示传输层。
const storage = new Map();
globalThis.window = {
  location: { search: "?demo=1" },
  sessionStorage: {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => void storage.set(key, String(value)),
    removeItem: (key) => void storage.delete(key),
  },
};

const { ApiError, previewLearningSchedule, saveLearningSchedule, getLearningPlan }
  = await import("./api.ts");

describe("demo transport error handling", () => {
  it("rejects a demo 422 Response as ApiError instead of returning it as data", async () => {
    await assert.rejects(
      previewLearningSchedule("demo-analysis-01", "demo-user", 999),
      (error) => error instanceof ApiError && error.status === 422
        && String(error.message).includes("80"),
    );
  });

  it("rejects a demo 409 Response on schedule commit as ApiError", async () => {
    await assert.rejects(
      saveLearningSchedule("demo-analysis-01", "demo-user", {
        base_revision: 0, fingerprint: "stale-fingerprint", weekly_hours: 6,
        stages: [], algorithm: "sequential-weeks-v1",
      }, "test-request-key"),
      (error) => error instanceof ApiError && error.status === 409,
    );
  });

  it("still parses successful demo responses as data", async () => {
    const plan = await getLearningPlan("demo-analysis-01", "demo-user");
    assert.equal(plan.plan_id, "demo-analysis-01");
    assert.ok(Array.isArray(plan.items));
  });
});
