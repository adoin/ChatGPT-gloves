# ABC Studio

在 Codex Desktop 的项目里选择 ABC Studio 的默认提示，或发送：

> 使用 $abc-studio 在当前项目创建或恢复三个协作对话，允许三者互发任务和回执。先让我选择 ChatGPT 或 Gemini，在 C 中自动打开对应网站，每张图新开会话，下载验证后归档或结束临时会话并关闭。

| 入口 | 分工 |
| --- | --- |
| A 主程 | 整理规格、代码、素材接入和验证 |
| B 视觉中台 | Astra 审图、接收修改、派发和验收 |
| C 生图 | 只接本组 B 的可核实派单；直接要求改图会收到 B 的链接 |

同一批次重复启动先复用配对。每张图与返工都使用独立网页会话。ChatGPT 下载验证后归档并关闭；Gemini 优先临时对话，核对账号支持的最新生图能力，临时模式不可用时先报告。不会删除历史记录、代购额度或替用户通过审批。

需要支持 codex_app 跨对话工具、内置浏览器和 Astra 的本地 Codex Desktop。隐藏对话的开页请求可能排队，点开 C 即可触发，登录由本人完成。C 的分流由角色指令和派单来源核验实现，不是客户端硬权限。

日常安装使用本仓库的 GitHub 市场 `chatgpt-gloves`，安装标识为 `abc-studio@chatgpt-gloves`。不需要另行注册工作区路径作为市场；后续 ABC 版本随同一个 Gloves 市场更新发布。不需 npm 服务或 API 密钥。

[启动流程](skills/abc-studio/SKILL.md) · [编排代码](skills/abc-studio/launch.js)
