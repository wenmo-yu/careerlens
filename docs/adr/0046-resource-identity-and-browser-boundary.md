# 0046. D 批：资源身份收敛、Demo 静态边界与浏览器验收阻塞

- 状态：Accepted（D1/D2 已做）；D3 为**部分完成**：浏览器验收被当前沙箱安全策略阻塞，不记为通过。
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 D1–D3、[ADR 0045](0045-consistency-c1-to-c5.md)

## D1：资源身份与错误反馈

- 首页目标聚合与计划列表都按 `{workspaceServiceIdentity, userId, caseMode, goal}` 资源身份判定；迟到响应、旧目标错误和旧计划反馈不能覆盖当前视图。状态仍由请求 generation/AbortSignal 保护，没有引入全局状态库或无限刷新。
- `describeApiError()` 将 401/403/404/409/410/422/429/5xx 翻译为稳定、可恢复的中文提示；调用方不再直接显示可能包含内部细节的原始异常字符串。计划保存和候选核实草稿均改用该映射。

## D2：Demo 与真实契约一致

核对 `demo-case.ts` / `demo-story.ts` / `demo-guide.ts` / `demo-tracking.ts` / `api.ts` 的实际夹具：同一虚构目标内 `sj-01` 为 current、其他存在岗位为 missing、已删除 ID 为 deleted，预算为空且 actions 为空，不伪造检索或正式计划。Demo 聚合新增 `demo_scope={mode:"static_case",note:"静态案例仅展示……未执行"}`，真实 API 可选，不改变生产契约。新深链只传 ID，不把材料正文写入 URL；已有 analysis/report/proposal URL 仍可读。

## D3：浏览器验收的真实阻塞与防误判

- 当前沙箱的 `safe-delete` 保护在批量删除阈值 50 时拒绝 Next.js 清理 `.next/trace-build` 和 Playwright `test-results`，`npm run build:static` 与默认 `npm run test:static` 因此失败。
- 复用旧 `out/` 的第一次静态 E2E 出现 12 个失败，`/workspace/growth` 返回 404；根因是导出目录只剩 `_next` / `_not-found`，并非业务路由代码。为避免把陈旧导出误判成业务 bug，`scripts/prepare-static-e2e.mjs` 现在先检查 `index.html`、growth、materials、demo/guide 四个导出文件，缺失时明确要求先运行 `npm run build:static`。
- 因此本轮**没有取得** 1440×900 / 1280×720 / 390×844、WebView2、键盘与焦点顺序、真实后端逐屏路径的截图和记录；D3 保持待验收，不把静态单元测试或 CI 成功冒充真人体验。
- 性能基线（20 目标 × 20 岗位、1000 Evidence/分析）未在代表性数据上测量，F25 保持未验证；不提前做批量 overview 或无限缓存优化。

## 边界

D1/D2 的代码改动通过前端 TypeScript / ESLint / 31 单测；D3 的阻塞是环境安全策略与陈旧导出，已留下显式守卫和复现日志。需要可在无批量删除限制的干净环境重建静态导出后，再按规范补齐 12 个静态场景与三种 viewport 的实测记录。
