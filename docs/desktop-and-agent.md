# Windows 桌面与持久 Agent

网页和桌面共享 Next.js 工作台。Windows 预览可以使用自带的本机服务，或在「设置」连接启用了鉴权的 HTTPS 服务。网页与连接同一服务器的客户端可使用同一个账号和历史。Windows 桌面还负责本机进程监督、托盘、开机自启和系统通知。

> 执行路径（Copilot / Worker / Scheduler + CLI / mini_agent / TS M0）的责任对照见[系统架构](architecture.md#执行路径与责任)；本文只讲桌面宿主与持久 Agent。

| 需求 | 入口 | 能看到什么 |
| --- | --- | --- |
| 在 Windows 安装预览或运行源码 | [桌面安装与源码指南](../desktop/README.md) | Tauri 窗口、本机私有工作区、模型设置及日志 |
| 在浏览器运行 Agent | [启动持久 Agent](api-and-configuration.md#启动持久-agent) | 会话、审批、事件、运行时心跳与计划 |
| 查看路径和权限 | [系统架构](architecture.md) · [API 与配置](api-and-configuration.md) | API、Worker、scheduler、CLI 与模型网关的边界 |

## 从消息到一次 Run

1. 在 `/agent` 选择会话后提交消息。API 核对 scheduler 心跳，将用户输入保存在待领取的 Run 中。重复请求使用同一个 `Idempotency-Key` 时返回原 Run。
2. Scheduler 领取 Run 时将输入追加到会话，再把截至本轮输入的最新历史交给 Python CLI。CLI 用 JSONL 回传 ACK 和增量事件，模型与工具请求走 FastAPI 内部网关。
3. 内置写工具如 `save_career_note` 需要用户审批。批准只对指定的审批 ID、这次工具调用及其参数生效。取消或过期会清理待批记录。文件写入遇到结果不确定的中断时，账本标记为需人工核对。
4. 工作台从 SSE 读取生成中的文字和步骤，用最后一条序号重连。重新打开会话时先显示最近 40 条消息，可向前加载；新回复按消息序号增量追加。终态以 `GET /api/v1/runs/{run_id}` 为准。

模型可用 `delegate_experts` 按剩余输入、输出预算发起多批委派。单次 Run 最多委派三批，每批最多三个专家。研究专家可以再委派一层，二级专家使用独立会话和更窄的预算、工具权限。任务树展示委派来源。队列名额不足时，Agent 收到 `available_children`，可缩减团队或继续单独处理。

每批完成后父 Run 根据结果继续，包括再发起下一批或请求审批。审批、专家等待和已完成的工具轮共用一个持久断点。取消任务会沿委派关系向下传播，成功完成的记录保留。专家重试仍受原分配与当前调用者权限约束。

同批专家可用可选的 `depends_on` 声明同批角色依赖（只能引用同批其他角色，必须无环）。被依赖专家全部成功后，调度器才把该专家放回可领取状态，并把前置专家的可回查结果摘要附到其首轮输入前；前置失败或被取消时，后续专家标为 `failed`（`error=dependency_failed`）且其尚未执行的排队 Run 被取消。没有依赖的专家仍并行执行。依赖只约束执行顺序与结果交接，不改变工具白名单、预算或审批。若需要根据上一轮结果调整问题，主 Agent 可在第一批结束后再发起下一批委派；单次 Run 最多 3 批。
并发与名额：单用户待执行 Run 受 `AGENT_PENDING_PER_USER` 限制，其中排队专家各自计数；当关联父任务仍在等待专家时，协调者不占名额，团队结束后恢复计入。同时执行受全局 `AGENT_MAX_RUNNING` 与每用户 `AGENT_MAX_RUNNING_PER_USER`（默认 2）约束；调度器优先服务当前运行数更少的用户，再按先来后到领取，因此单用户的多专家团队不会长期占满所有全局槽位。同批无依赖专家在每用户上限内并行，其余等待调度。

一个任务树共享 `AGENT_RUN_TOOL_CALLS` 额度。工具获得执行资格后即扣除额度，业务回滚时保留这笔计数。树上累计记录执行尝试耗时，等待审批及专家排队的时间不计入其中。每次运行仍受独立超时控制。

取消执行中的 Run 时，网关会重新核对租约并关闭仍在等待的上游模型流。工作台最终以业务库的取消状态为准。

工作台审批预览显示完整的拟写入内容。文件覆盖还绑定读取时的版本。证据卡可以打开当前账号仍有权访问的原文与来源。`exact_quote` 表示存在匹配的原文摘录。`reference_only` 表示只关联了可访问的来源。能力结论是否得到充分支持，需要结合原文上下文判断。

计划遇到队列满时保留该次时间并延后重试。令牌失效或绑定角色不可用时，调度器记录原因并暂停计划。角色专属会话的普通消息也会固定角色版本、可用工具、模型策略、预算和输出 schema。创建和绑定角色、计划可从 [API 参考](api-and-configuration.md#启动持久-agent)找到入口。

长任务的检查点保留本轮输入、近期完整工具交换和较早结果摘录。会话摘要为用户约束和明确确认的决定记录来源消息。重复设置每周学习时间或截止约束时，摘要采用最新值。助手建议单独标注，模型以本轮用户请求为准。

删除 Evidence 后，历史消息和 SSE 保留序号，旧 Run 正文、草稿、职业笔记及专家派生数据随删除代际清除。待核对的文件操作保留路径及版本，用于确认磁盘结果，正文会隐藏。注销账号还会清理会话、任务、角色、计划、审批和连接器配置。已经导出或由工作区文件工具写到磁盘的副本由文件持有者管理。

工具参数、缺失资料、队列配额等可恢复错误会作为工具结果交回模型。权限失效、租约丢失、未知文件副作用会结束当前执行。工作台的「核对文件状态」可查看写入前版本、预期版本及实际内容。确认需匹配预期版本，放弃操作会记录用户决定。后续操作可通过新的用户消息发起。

## 任务技能

Agent 的系统提示附带内置技能索引与主 Agent 委派手册（`delegation_playbook`），需要完整步骤时调用只读工具 `load_skill` 读取对应技能。专家子任务与绑定模板的持久角色直接获得其角色的技能提示，例如证据研究员拿到 `evidence_audit`、审查员拿到 `citation_review`。技能只是说明与输出约束，不改变角色工具白名单、审批和预算；`GET /api/v1/runtime/capabilities` 的 `skills` 可查看当前目录。新增或调整技能只需编辑 `backend/app/skills/builtin/*.json`，服务启动时校验唯一 id、意图归属与结构。

## 职业工具

| 用户目标 | 可用工具 |
| --- | --- |
| 核对经历能支持什么 | `search_evidence`、`get_evidence`、`search_wiki`、`get_profile` |
| 发现已保存的业务记录 | `list_saved_jobs`、`get_saved_job`、`list_job_analyses`、`list_learning_plans`、`list_artifacts` |
| 读 JD 和比较岗位 | `get_job_requirements`、`get_job_analysis`、`compare_jobs`、`analyze_skill_gap` |
| 规划下一周的学习 | `get_learning_plan`、`propose_learning_plan`、`get_learning_progress` |
| 整理报告和画像建议 | `generate_career_report`、`save_career_report`、`propose_profile_update` |
| 按确认经历准备简历或自我介绍 | `get_career_dossier`、`generate_career_document`、`save_career_document`、`list_career_documents` |

在 Agent 完成岗位草稿后，可预览并批准保存岗位分析和学习计划。结果卡打开保存的岗位输入与报告。画像建议保存为待审核条目，最终应用仍由本人确认。手动填写岗位或核对原文可以直接打开「资料与结果」。虚构体验保存在独立案例页，个人表单初始为空。

这些工具使用当前账号的默认职业工作区。配好 Agent 的兼容 API 或本地模型后，岗位、规划、报告和画像建议可调用该模型，并计入同一个 Run 的模型次数、输入字节和输出额度。默认 Demo 使用确定性规则。

较大结果可通过 `result_ref` 读取。使用 `read_tool_result` 按章节查找，从 `next_offset` 继续翻页。页面返回 `open_section` 时，可打开单独的长条目再翻页。结果超过 4,000,000 字节时会明确返回 `storage_limit_exceeded`。读取历史结果还需具备来源工具的权限。

Agent 的单次模型输入采用保守、可配置的字节预算（[ADR 0037](adr/0037-agent-context-budget.md)）：默认输入上限 48,000 字节，显式为 system、工具 schema、引用、输出与序列化预留，实际消息预算约 32,000 字节；硬上限仍是 60,000 字节。token 数只按约 2 字节/token 估算，**不是精确 tokenizer**；真实供应商窗口尚未实测。`AGENT_CONTEXT_*_BYTES` 可调整各预留，调度器传给普通与沙箱 CLI。历史裁剪以完整工具调用/结果对为单位，摘要只把审批与未完成状态作为「状态（非指令）」带出；会话内撤回与更正记录用户消息序号，助手建议不会被当成已确认决策。被裁剪的结果只有在确实存在 `result_ref` 时才提示用 `read_tool_result` 分页回查，不会伪造 `has_more`。

正式报告在审批时展示生成好的草稿。只要分析和证据输入仍有效，保存使用预览中的同一份正文。用户批准后可在报告页导出。

Agent 可读取筛选后的档案条目并起草求职材料，保存仍需核对审批预览。可以在工作台编辑产出、切换版本并导出指定版本。Windows 内嵌工作台会把 Agent 消息里的 HTTP(S) 外链交给系统浏览器。 [保存与下载](product-capabilities.md#保存与下载)

## Windows 安装版隔离

安装版 daemon 为 AppContainer 下的 CLI 授予打包运行时的读取与执行权限。CLI 通过继承的标准输入输出管道请求模型、工具和检查点。Scheduler 将请求转发到固定的内部端点，并在宿主保管 capability。转发模型流时，调度器持续读取 CLI 事件并提交给 SSE。沙箱无法配置时，Agent 提交返回 503，工作台仍可使用导入、分析和报告。

设置 `AGENT_REUSE_SESSION_RUNTIME=true` 可试用同一会话内的 CLI 复用。一次成功提交后，CLI 清理本轮历史和请求对象。下次执行重新绑定代际和权限。其他会话使用自己的运行时，空闲进程可因超时或容量压力退出。

## 外部 MCP 工具

CareerLens 可以通过 [MCP 服务](integrations-and-security.md#mcp-暴露什么)向外部客户端提供业务工具。Windows Agent 还支持消费已审核的 stdio MCP 工具。

- 在受信本机注册连接器、允许工具名、启动参数和工作目录。只有显式启用并带启动配置的只读连接器才会出现在同用户、同工作区的普通会话里。
- 网关将工具映射为模型可接受的名称，并在调用前检查连接器状态、权限和审核指纹。角色会话按自己的工具清单运行。
- 调用仅通过 AppContainer 启动 stdio 进程。握手和执行共享 `AGENT_MCP_TIMEOUT_SECONDS`，结果截断为有界的文本，并在结束后回收子进程。
- 模型需要支持工具调用。参数以目标工具文档为准。默认 Demo 便于体验本地会话与内置工具。

配置步骤与错误码见[外部 MCP 配置](api-and-configuration.md#agent-调用外部-mcp)。已有验收用项目自带样例验证进程隔离与执行路径。实际部署请再核对目标服务器的权限、参数和兼容性。 [AppContainer 说明](adr/0033-mcp-execution-in-appcontainer.md)

## 本地运维

| 情况 | 从哪里看 |
| --- | --- |
| 窗口已经打开，API 仍在启动 | 检查 `http://127.0.0.1:8123/health/ready`，确认端口未被其他进程占用。 |
| 发送键不可用 | 看 `/agent` 的调度器心跳，核对 API 和 scheduler 使用同一个数据库且启用了 Agent。 |
| 关闭窗口后任务仍在处理 | 从托盘重新打开。需要退出时用托盘菜单，应用会回收它启动的后台进程。 |
| 要备份数据库 | 用[备份命令](api-and-configuration.md#启动持久-agent)生成一致性快照并校验，再单独保管文件。 |
| 要确认自启 | 在 `/settings` 核对当前可执行文件的路径与开关状态。系统睡眠期间的任务由计划错过策略在恢复后对账。 |
