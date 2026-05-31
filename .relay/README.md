# .relay/ — Relay 流水线配置目录

## 快速使用

```bash
relay run sdlc --spec docs/requirements.md
relay status
```

## 自定义流水线

编辑 `pipelines/sdlc.yaml`：

- 添加阶段: 在 `stages` 列表加新条目
- 调整依赖: 修改 `needs` 字段
- 换模型: 改 `model` 字段（每阶段可不同）

### Stage 类型

| 类型 | 说明 | 示例 |
|------|------|------|
| `agent` | AI 干活 | 写代码、写测试、Review |
| `gate` | 暂停等人 | 等人 Approve PR |
| `connector` | 调外部服务 | 提 PR、发通知 |

### 质量门禁

```yaml
gates:
  - type: coverage
    min: 80
  - type: lint
    command: "golangci-lint run"
```
