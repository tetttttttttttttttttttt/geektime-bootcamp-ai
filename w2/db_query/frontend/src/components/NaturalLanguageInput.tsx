/** Natural language query input component with one-click export support. */

import React, { useState } from "react";
import { Input, Button, Space, Typography, Alert, Select } from "antd";
import { SendOutlined, LoadingOutlined, DownloadOutlined } from "@ant-design/icons";

const { TextArea } = Input;
const { Text } = Typography;

export type NLActionMode = "generate" | "generate-execute" | "generate-execute-export-csv" | "generate-execute-export-json";

interface NaturalLanguageInputProps {
  onGenerateSQL: (prompt: string, mode: NLActionMode) => void;
  loading?: boolean;
  error?: string | null;
}

export const NaturalLanguageInput: React.FC<NaturalLanguageInputProps> = ({
  onGenerateSQL,
  loading = false,
  error = null,
}) => {
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<NLActionMode>("generate");

  const handleSubmit = () => {
    if (prompt.trim()) {
      onGenerateSQL(prompt.trim(), mode);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      handleSubmit();
    }
  };

  const modeLabel = (m: NLActionMode) => {
    switch (m) {
      case "generate":
        return "GENERATE SQL";
      case "generate-execute":
        return "GENERATE & EXECUTE";
      case "generate-execute-export-csv":
        return "GENERATE, EXECUTE & EXPORT CSV";
      case "generate-execute-export-json":
        return "GENERATE, EXECUTE & EXPORT JSON";
    }
  };

  const modeOptions: { value: NLActionMode; label: string; icon?: React.ReactNode }[] = [
    { value: "generate", label: "仅生成 SQL（可编辑后手动执行）" },
    { value: "generate-execute", label: "生成并执行（查看结果但不导出）" },
    {
      value: "generate-execute-export-csv",
      label: "一键：生成 → 执行 → 导出 CSV",
      icon: <DownloadOutlined />,
    },
    {
      value: "generate-execute-export-json",
      label: "一键：生成 → 执行 → 导出 JSON",
      icon: <DownloadOutlined />,
    },
  ];

  return (
    <Space direction="vertical" style={{ width: "100%" }} size={12}>
      <div>
        <Text strong style={{ fontSize: 13, textTransform: "uppercase" }}>
          Describe your query in natural language
        </Text>
        <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
          (English or Chinese)
        </Text>
      </div>

      <TextArea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="例如：查询所有未完成的订单
或：Show me all active users from the last 30 days"
        rows={4}
        style={{
          fontSize: 15,
          borderWidth: 2,
          borderRadius: 2,
        }}
        disabled={loading}
      />

      {/* Action mode selector */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          操作模式：
        </Text>
        <Select
          value={mode}
          onChange={(val) => setMode(val)}
          options={modeOptions.map((o) => ({
            value: o.value,
            label: o.label,
          }))}
          style={{ flex: 1, minWidth: 200 }}
          disabled={loading}
        />
      </div>

      {error && (
        <Alert
          message="Generation Failed"
          description={error}
          type="error"
          closable
          style={{ borderWidth: 2 }}
        />
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Press Cmd/Ctrl + Enter to {modeLabel(mode).toLowerCase()}
        </Text>
        <Button
          type="primary"
          icon={loading ? <LoadingOutlined /> : mode.includes("export") ? <DownloadOutlined /> : <SendOutlined />}
          onClick={handleSubmit}
          loading={loading}
          disabled={!prompt.trim() || loading}
          size="large"
          style={{
            height: 40,
            paddingLeft: 20,
            paddingRight: 20,
            fontWeight: 700,
          }}
        >
          {modeLabel(mode)}
        </Button>
      </div>
    </Space>
  );
};
