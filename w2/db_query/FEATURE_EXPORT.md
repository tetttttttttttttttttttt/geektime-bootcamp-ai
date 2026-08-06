# FEATURE_EXPORT — 数据导出功能设计文档

> 为“智能数据库查询工具”新增数据导出功能：支持 CSV / JSON 两种格式，并提供“执行查询 + 导出结果”一键自动化流程。

## 1. 功能目标

在第二周构建的 `w2/db_query`（FastAPI + React + Ant Design）智能数据库查询工具基础上，新增一个数据导出功能模块，满足作业的三个核心要求：

1. **导出格式支持**：查询结果可导出为 CSV 与 JSON 两种格式。
2. **自动化流程**：通过 Claude Code 自定义 Command，让“执行查询”与“导出结果”一键完成或由一条简单命令触发。
3. **用户交互**：在查询完成后，AI 助手可主动询问是否导出，并提供后续动作建议。

## 2. 代码库理解与切入点选择

### 2.1 现状梳理

通过 AI 工具快速通读代码后，明确了既有架构：

| 层 | 关键文件 | 职责 |
| --- | --- | --- |
| API 层 | [backend/app/api/v1/queries.py](backend/app/api/v1/queries.py) | 查询执行、历史、自然语言转 SQL |
| 服务层 | [backend/app/services/query.py](backend/app/services/query.py)、[query_wrapper.py](backend/app/services/query_wrapper.py) | SQL 校验、查询执行、历史落库 |
| Schema | [backend/app/models/schemas.py](backend/app/models/schemas.py) | `QueryResult`（columns + rows）等契约 |
| 前端 | [frontend/src/pages/Home.tsx](frontend/src/pages/Home.tsx) | 已有客户端 CSV/JSON 导出（Blob 下载） |

**关键发现**：前端 `Home.tsx` 已具备客户端导出能力（点击 `EXPORT CSV` / `EXPORT JSON`，基于 `Blob` 在浏览器端拼装文件）。

### 2.2 切入点决策

既然前端已有导出，为什么还要在后端加端点？

- **一键自动化**：前端流程是「先 EXECUTE，等结果出来，再点 EXPORT」两步操作；作业要求“执行查询”和“导出结果”可以**一键完成**。把“执行查询 + 格式化 + 生成文件”收敛到后端单一端点，才能真正实现“一条命令触发”。
- **Claude Code 自动化所需**：自定义 Command 需要一个可被 `curl` 调用的稳定入口；后端端点正好是这一入口。
- **复用既有护栏**：后端端点复用 `execute_query_with_service`，自动继承 SQL 校验、行数上限（`limit=1000`）、查询历史落库等既有机制，不绕过任何安全约束。

因此最终方案是**“后端补一个一键导出端点 + Claude Code 自定义 Command + 前端增强（自然语言一键流程）+ 保留前端既有导出按钮”**。前端不做重写，仅在不破坏既有交互的前提下增量增强（见 3.4）。

## 3. 新增功能设计

### 3.1 后端：导出服务（任务分解）

新增 [backend/app/services/export.py](backend/app/services/export.py)，将“导出数据”这一复杂任务**分解为可独立推理、可独立测试的子任务**：

| 子任务 | 函数 | 职责 |
| --- | --- | --- |
| 数值归一化 | `_serialize_value` | 把 `datetime`/`date` 等 JSON 不可序列化对象转成 ISO 8601 字符串 |
| CSV 格式化 | `format_as_csv` | 基于标准库 `csv` 写入表头与数据行，按 RFC 4180 转义 |
| JSON 格式化 | `format_as_json` | 以 2 空格缩进输出 JSON 数组 |

这些格式化函数只依赖已物化的 `QueryResult`，与底层是 PostgreSQL 还是 MySQL 无关，复用性强。

### 3.2 后端：一键导出 API 端点

在 [backend/app/api/v1/queries.py](backend/app/api/v1/queries.py) 新增：

```
POST /api/v1/dbs/{name}/query/export?format=csv|json
Body: {"sql": "SELECT ..."}
```

端点内部串联三个子任务（对应作业“Agent 任务分解”的观察点）：

1. **获取查询结果**：复用 `execute_query_with_service` 执行 SQL，得到 `QueryResult`。
2. **格式化数据**：根据 `format` 选择 `format_as_csv` 或 `format_as_json`。
3. **创建文件**：用 `fastapi.responses.Response` 返回带 `Content-Disposition: attachment` 的下载响应，文件名形如 `{db}_{UTC时间戳}.{format}`。

错误处理与既有 `/query` 端点一致：`SqlValidationError` → 400，其它异常 → 500。

### 3.3 Claude Code 自动化 Command

新增 [.claude/commands/export-query.md](.claude/commands/export-query.md)，在 Claude Code 中以 `/export-query` 触发。Command 将自动化流程分解为：

1. **解析参数**：`<database> <format> <sql...>`（`format` 默认 `csv`）。
2. **前置检查**：`curl /health` 确认后端在线，否则提示 `make dev-backend`。
3. **执行 + 导出**：`curl` 调用一键端点，结果写入 `exports/{db}_{timestamp}.{format}`。
4. **校验 + 报告**：确认文件存在，预览前几行，输出行数与体积摘要。
5. **主动交互**：成功后主动询问“是否导出为另一种格式 / 是否进入进一步分析”，对应作业“AI 助手主动询问”的交互要求。

### 3.4 前端：自然语言一键流程（UI 自动化）

作业要求“执行查询”和“导出结果”可以**一键完成或通过一个简单的命令触发**。后端端点 + Claude Code Command 解决了“命令触发”路径；但用户在浏览器 UI 里同样希望“一句话 → 文件下载”。因此对前端做了**增量增强**，不改动既有 EXPORT 按钮，仅扩展自然语言输入组件。

修改 [frontend/src/components/NaturalLanguageInput.tsx](frontend/src/components/NaturalLanguageInput.tsx) 与 [frontend/src/pages/Home.tsx](frontend/src/pages/Home.tsx)：

1. **操作模式选择器**：在自然语言输入框下方新增一个下拉选择，提供 4 种模式：
   - `仅生成 SQL`（默认，保持原有行为，用户可编辑后手动执行）
   - `生成并执行`（生成 SQL 后自动执行，查看结果但不导出）
   - `一键：生成 → 执行 → 导出 CSV`（三步串联，最终触发浏览器下载）
   - `一键：生成 → 执行 → 导出 JSON`
2. **链式触发**：[Home.tsx](frontend/src/pages/Home.tsx) 的 `handleGenerateSQL` 接受 `mode` 参数，根据模式自动串联「调 `/query/natural` 生成 SQL → 调 `/query` 执行 → 调 `exportToCSV/exportToJSON` 触发 Blob 下载」三个步骤，无需用户中途点击。
3. **按钮态自适应**：主按钮文字与图标随模式变化（导出模式显示 `DownloadOutlined` + "GENERATE, EXECUTE & EXPORT CSV"），给用户清晰的操作预期。

这条路径与 3.2 的后端端点互补：UI 路径复用前端既有的 `exportToCSV/exportToJSON`（浏览器端 Blob 下载，无需多一次网络往返），CLI/Claude Code 路径走后端端点（适合无人值守与脚本化）。两者共享同一套 `QueryResult` 契约。

> 注：NL2SQL 服务当前配置为阿里云 DashScope 兼容端点（`qwen3.7-max` 模型），见 [backend/app/services/nl2sql.py](backend/app/services/nl2sql.py)。前端一键流程依赖该 NL2SQL 服务在线可用。

## 4. 工具链整合：Cursor 与 Claude Code 的分工

作业核心练习点之一是“思考 Cursor 与 Claude Code 各自优势如何在本项目中结合”。

| 工具 | 擅长 | 在本功能中的角色 |
| --- | --- | --- |
| **Cursor** | 快速代码生成、上下文内迭代、可视 diff | 用于编写 `export.py` 服务、`queries.py` 端点等**确定性代码实现**：在编辑器内边写边看类型/导入提示，快速收敛实现细节 |
| **Claude Code** | 多步骤自动化、Agent 任务分解、命令式触发 | 通过 `/export-query` 自定义 Command 串联“解析参数 → 健康检查 → 调端点 → 存文件 → 汇报 → 主动追问”这条**多步骤自动化链路** |

二者互补：Cursor 负责“把功能写对”，Claude Code 负责“把流程跑通并自动化”。后端端点是两者之间的契约接口——Cursor 实现，Claude Code 调用。

## 5. 用户交互设计

满足作业“通过自然语言或简单界面操作触发导出”的要求，提供三条路径：

1. **界面操作（既有 + 兼容）**：前端 `Home.tsx` 的 `EXPORT CSV` / `EXPORT JSON` 按钮保留，适合交互式探索场景；查询结果出来后用户随时可点。
2. **前端自然语言一键流程（新增）**：在 NATURAL LANGUAGE 标签页输入如“查询 customers 表中 2024 年 3 月之后注册的用户”，操作模式下拉选择「一键：生成 → 执行 → 导出 CSV」，点击按钮后自动完成 SQL 生成 → 查询执行 → 文件下载，浏览器直接弹出下载，无需中途手动点 EXECUTE/EXPORT。这条路径对应作业“通过自然语言触发导出”的要求。
3. **Claude Code 命令触发（新增）**：在 Claude Code 中直接说“把 mydb 里 orders 表前 500 行导出成 CSV”，或显式 `/export-query mydb csv SELECT * FROM orders LIMIT 500`。AI 助手解析意图后调用一键端点，并**在完成后主动追问**：“需要导出为 JSON 吗？”或“需要进一步分析吗？”

路径 2 适合在浏览器内交互探索、所见即所得；路径 3 适合无人值守、脚本化批量导出。两者都把导出从“用户记得去点”升级为“一句话/一条命令触发”，降低认知负担。路径 3 的“主动询问”设计进一步把 AI 从被动工具升级为协作者。

## 6. 提交物清单

- 后端导出服务：[backend/app/services/export.py](backend/app/services/export.py)
- 后端一键导出端点：[backend/app/api/v1/queries.py](backend/app/api/v1/queries.py)（`POST /{name}/query/export`）
- Claude Code 自动化 Command：[.claude/commands/export-query.md](.claude/commands/export-query.md)
- 前端自然语言一键流程（新增）：[frontend/src/components/NaturalLanguageInput.tsx](frontend/src/components/NaturalLanguageInput.tsx)（操作模式选择器）、[frontend/src/pages/Home.tsx](frontend/src/pages/Home.tsx)（`handleGenerateSQL` 链式触发 + `exportToCSV/exportToJSON` 支持参数传入）
- NL2SQL 模型配置：[backend/app/services/nl2sql.py](backend/app/services/nl2sql.py)（切换为 `qwen3.7-max` + DashScope 兼容端点）
- 本设计文档：`FEATURE_EXPORT.md`
- 前端导出（既有，保留）：[frontend/src/pages/Home.tsx](frontend/src/pages/Home.tsx) 的 `EXPORT CSV` / `EXPORT JSON` 按钮

## 7. 验证方式

启动后端后（`w2/db_query/` 下 `make dev-backend`），可直接验证一键端点：

```bash
# CSV
curl -sS -X POST "http://localhost:8000/api/v1/dbs/<db>/query/export?format=csv" \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT 1 AS id, '\''foo'\'' AS name"}' \
  -o test.csv

# JSON
curl -sS -X POST "http://localhost:8000/api/v1/dbs/<db>/query/export?format=json" \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT 1 AS id, '\''foo'\'' AS name"}' \
  -o test.json
```

或在 Claude Code 中：

```text
/export-query <db> csv SELECT * FROM <table> LIMIT 100
```

预期：在 `exports/` 下生成带时间戳的文件，终端输出行数与体积摘要，并主动询问后续动作。

### 前端一键流程验证

启动前端（`make dev-frontend`）后，在浏览器打开 UI：

1. 选择左侧已注册的数据库（如 `demo`）。
2. 切换到 **NATURAL LANGUAGE** 标签页。
3. 输入自然语言查询，例如：`查询 customers 表中 2024 年 3 月之后注册的用户`。
4. 在**操作模式**下拉中选择「一键：生成 → 执行 → 导出 CSV」。
5. 点击按钮（按钮文字会变为 "GENERATE, EXECUTE & EXPORT CSV"，图标变为下载图标）。

预期：按钮点击后自动完成 SQL 生成 → 查询执行 → 浏览器弹出 CSV 文件下载，无需中途手动点 EXECUTE 或 EXPORT。查询结果同时展示在 RESULTS 卡片中，可继续点既有 EXPORT JSON 按钮导出另一种格式。

> 已验证示例：输入 `查询 customers 表中 2024 年 3 月之后注册的用户`，NL2SQL 生成 `SELECT * FROM customers WHERE created_at >= '2024-04-01' LIMIT 1000`，执行返回 5 行，CSV 文件自动下载。
