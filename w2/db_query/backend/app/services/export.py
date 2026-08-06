"""Data export service for query results.

Supports CSV and JSON formats. The export task is decomposed into focused,
reusable sub-tasks so each step can be reasoned about and tested independently:

1. ``_serialize_value``  - normalize non-JSON-serializable values (datetime/date)
2. ``format_as_csv``     - format query result rows into CSV text
3. ``format_as_json``    - format query result rows into pretty JSON text

These formatters are format-agnostic about the underlying database (PostgreSQL
or MySQL) because they operate on the already-materialized ``QueryResult``.
"""

import csv
import io
import json
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from app.models.schemas import QueryResult


def _serialize_value(value: Any) -> Any:
    """Convert non-serializable values to JSON/CSV-safe representations.

    Database drivers return types that the stdlib ``json`` module cannot encode
    by default:
      - ``datetime`` / ``date``  -> ISO 8601 string
      - ``Decimal`` (DECIMAL cols) -> ``float`` so JSON emits a number
    """
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def format_as_csv(result: QueryResult) -> str:
    """Format a query result as CSV text.

    Args:
        result: Query result with columns and rows.

    Returns:
        CSV-formatted string with a header row followed by one row per record.
        Values containing commas, quotes, or newlines are escaped per RFC 4180.
    """
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    headers = [col.name for col in result.columns]
    writer.writerow(headers)
    for row in result.rows:
        writer.writerow([_serialize_value(row.get(header)) for header in headers])
    return output.getvalue()


def format_as_json(result: QueryResult) -> str:
    """Format a query result as pretty-printed JSON text.

    Args:
        result: Query result with columns and rows.

    Returns:
        JSON array string of row objects, pretty-printed with 2-space indent.
    """
    serializable_rows = [
        {key: _serialize_value(value) for key, value in row.items()}
        for row in result.rows
    ]
    return json.dumps(
        serializable_rows,
        ensure_ascii=False,
        indent=2,
        default=str,
    )
