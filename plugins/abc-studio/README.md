# ABC Studio

在 Codex Desktop 的项目里选择 ABC Studio 的默认提示，或发送：

> 使用 $abc-studio 在当前项目创建或恢复 A、B、C 三对话，由 B 统筹派单与验收，A 负责工程实现，C 专职生图。允许三者互发任务和回执，B 每轮派一个独立 Astra 子代理直接查看本轮本地原图，只回文字。先让我选择 ChatGPT、Gemini 或 Gemini 企业版，在 C 中打开选定网站。ChatGPT 逐图新开；Gemini 关联需求沿用同一网页对话，无关联需求新开，下载验证并在完成后收尾。

| 入口 | 分工 |
| --- | --- |
| A 主程 | 整理规格、代码、素材接入和验证 |
| B 视觉中台 | 指挥、派单与验收，只读项目，工程修改交给 A |
| C 生图 | 只接本组 B 的可核实派单；直接要求改图会收到 B 的链接 |

同一批次重复启动先复用配对。ChatGPT 每张图与返工使用独立网页会话，下载验证后归档并关闭。Gemini 和 [Gemini 企业版](https://enterprise.gemini.google.com/)（含香蕉3/Nano Banana 3）让关联需求和返工沿用同一网页对话，无关联需求再新开。B 标明关联组，C 保存会话对应关系，每张原图独立下载验证，整组完成后再收尾。模型与企业版功能以账号实际界面及组织策略为准。不会删除历史记录、代购额度或替用户通过审批。

需要支持 codex_app 跨对话工具、内置浏览器和 Astra 的本地 Codex Desktop。隐藏对话的开页请求可能排队，点开 C 即可触发，登录由本人完成。C 的分流由角色指令和派单来源核验实现，不是客户端硬权限。

C 向 B 交付本项目的原图路径。每轮由一个新的 Astra 子代理直接查看原图，向 B 返回文字结论。图片可能保存在子代理自己的历史里。缺少子代理能力或没有收到有效结论时，该轮保持待验收。已有团队首次恢复时按[审图与接续说明](skills/abc-studio/SKILL.md)同步新流程。

日常安装使用本仓库的 GitHub 市场 `chatgpt-gloves`，安装标识为 `abc-studio@chatgpt-gloves`。不需要另行注册工作区路径作为市场；后续 ABC 版本随同一个 Gloves 市场更新发布。不需 npm 服务或 API 密钥。

[启动流程](skills/abc-studio/SKILL.md) · [编排代码](skills/abc-studio/launch.js)
