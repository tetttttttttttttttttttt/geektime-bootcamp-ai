---
description: Execute a SQL query against the database query tool and export the result to a CSV or JSON file in one automated step.
---

## User Input

```text
$ARGUMENTS
```

## Overview

This command automates the "execute query + export result" workflow for the
smart database query tool located at `w2/db_query/`. Instead of manually
clicking "Execute" and then "Export" in the UI, this command triggers the
backend one-click export endpoint (`POST /api/v1/dbs/{name}/query/export`)
and saves the returned file locally.

The underlying "export data" task is decomposed into coordinated sub-tasks:

1. **Resolve parameters** - parse database name, SQL, and target format
2. **Health check** - confirm the backend API is reachable
3. **Execute + export** - call the one-click endpoint, which runs the query
   and streams the formatted file back in a single request
4. **Save file** - write the response body to a timestamped file
5. **Verify + report** - confirm the file exists and summarize row count

## Execution Flow

### Step 1: Parse Arguments

Parse `$ARGUMENTS`. Expected forms (be lenient, ask for missing pieces):

- `<database> <format> <sql...>` e.g. `mydb csv SELECT * FROM users LIMIT 100`
- `<database> <sql...>` (defaults `format=csv`)

Extract:

- `DB_NAME` - target database connection name
- `FORMAT` - `csv` (default) or `json`
- `SQL` - the SQL query string

If any of these are missing or ambiguous, ask the user before proceeding.

### Step 2: Pre-flight Checks

1. Determine the API base URL. Default to `http://localhost:8000`. If the
   `VITE_API_BASE_URL` or a local env override is present, prefer it.
2. Verify the backend is reachable:

   ```bash
   curl -sS -o /dev/null -w "%{http_code}" http://localhost:8000/health
   ```

   If not `200`, tell the user to start the backend (`make dev-backend` from
   `w2/db_query/`) and stop.

### Step 3: Execute Query and Export

Call the one-click export endpoint. Use a timestamped output filename so
repeated runs do not overwrite each other.

```bash
curl -sS -X POST "http://localhost:8000/api/v1/dbs/${DB_NAME}/query/export?format=${FORMAT}" \
  -H "Content-Type: application/json" \
  -d "{\"sql\": \"${SQL_ESCAPED}\"}" \
  -o "${OUTPUT_FILE}"
```

Notes for the agent:

- Escape double quotes and backslashes in `SQL` before embedding in JSON.
- Pick `OUTPUT_FILE` as `exports/${DB_NAME}_$(date +%Y%m%dT%H%M%SZ).${FORMAT}`,
  creating the `exports/` directory under the repo root if it does not exist.
- If the HTTP status is not `200`, read the response body and surface the
  `detail` error message to the user instead of saving a partial file.

### Step 4: Verify and Report

1. Confirm the file was created and report its size.
2. For CSV, print the header line and the first 3 data rows as a preview.
   For JSON, print the first 2 array elements as a preview.
3. Print a concise summary:

   ```
   Exported <rows> rows from <DB_NAME> to <OUTPUT_FILE> (<size> bytes)
   ```

## Proactive User Interaction (Optional)

After a successful export, proactively offer follow-up actions to mirror the
"AI assistant asks" interaction pattern from the assignment:

- "需要将这次查询结果导出为另一种格式吗？" (export the same query in the other format)
- "需要把这次导出的文件用 NotebookLM / 其他工具做进一步分析吗？"

Only offer when the previous step succeeded, and keep it to a single sentence.

## Examples

```text
/export-query mydb csv SELECT * FROM orders LIMIT 500

/export-query analytics "SELECT count(*) FROM events WHERE created_at > '2026-01-01'"
```

## Notes

- This command relies on the backend export endpoint added in
  `w2/db_query/backend/app/api/v1/queries.py` (`POST /{name}/query/export`).
- The endpoint validates SQL and caps results, so dangerously large exports
  are avoided by the same safeguards as the interactive query path.
