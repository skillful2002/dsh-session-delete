# dsh-session-delete（会话删除）

[English](README.md) | 中文

永久删除 DSH 会话及其存储的事件日志。

DSH 没有提供会话删除接口——归档只把会话藏起来、文件一个都不少，持久化层也没有删除方法。本插件把已验证的原语（会话解析、持久化产物定位、带活动停止的持久归档、工作区成员摘除）组合成一个完整操作，并通过三个入口暴露：侧边栏垃圾桶图标、`delete_session` 工具、`/delete-session` 命令。

## 功能

- **侧边栏删除按钮** —— 每个会话行末尾（悬停时显示）有垃圾桶图标，行 `...` 菜单里也有同样的项（供触屏使用）。点击弹出不可恢复确认框，显示会话标题和明确的「不可恢复——没有回收站」提示。删除成功后行立即消失（不留「未分组」残留），底部用短暂 TOAST 提示「会话已删除」。
- **`delete_session` 工具** —— `delete_session(session_id, force?, dry_run?, allow_self?)`
- **`/delete-session` 命令** —— `/delete-session <id> [--force] [--dry-run] [--allow-self]`（前缀是 `/`，不是 `!`）

删除活跃会话需要 `force`（先归档并停掉其活动）；否则拒绝。`dry_run` 预览将要删除的确切目录，不做任何改动。删除不可恢复。

## 安装

本插件只通过 GitHub 分发，不发布到 npm。

通过 **插件** > **添加插件** 填入仓库地址，或在终端执行：

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete
```

需要固定版本就追加 tag 或 commit：

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete#v0.1.2
```

也可以直接装 Release 里附带的 tgz，内容完全相同，但不经过 git：

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete/releases/download/v0.1.2/skillful2002-dsh-session-delete-0.1.2.tgz
```

登记 PR 合并后，本插件会出现在社区插件索引（dsh-market.com 与 awesome-dsh-plugin）中。

升级到最新提交：

```sh
dsh plugin --profile desktop update @skillful2002/dsh-session-delete
```

## 已知限制

- 文件位置来自持久化后端的 `stat().location`；没有物化产物的后端无法删除，DSH 默认的 JSONL 后端支持。
- 活跃会话的内存对象不可驱逐（DSH 未提供会话销毁 API）：删除后保持归档惰性状态，重启后彻底消失。
- 会话 id 必须精确，不支持模糊匹配或按标题删除。

更详尽的说明见 [`docs/DETAIL.zh.md`](docs/DETAIL.zh.md)。
