# Design: consolidate-experiences-to-lessons

## Decisions

### 决策 1：文件命名 lesson-NNN-{topic}.md

`NNN` 三位编号，`{topic}` 保留原始描述关键词。好处：按编号排序自然形成话题分组，`lesson-index.md` 中按编号引用。

### 决策 2：lesson-index.md 退化为纯目录

不再内嵌经验内容。每行：编号、标题、一句话描述、关联领域。详细内容在独立文件中。

### 决策 3：每条经验 frontmatter 增加 domain 字段

```yaml
---
tags: [network, proxy, fetch]
domain: [行情数据]
importance: high
---
```
