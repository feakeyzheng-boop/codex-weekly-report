# 中文周报助手

把企微智能总结、工作记录和日程整理成中文周报。输出逐日的上午、下午、晚上，本周回顾和下周计划。用 Codex 桌面端打开本人已登录的 OA 表单时，也可按授权回填和核验。

## 下载与安装

从 [最新 Release](https://github.com/feakeyzheng-boop/codex-weekly-report/releases/latest) 下载对应 ZIP。解压后，把整个 `weekly-report` 文件夹放到下面的技能目录。安装在项目的 `.agents/skills/` 下也可在该项目中使用。

| 系统 | 安装后的文件 | 日程来源 |
|---|---|---|
| Windows | `%USERPROFILE%\.agents\skills\weekly-report\SKILL.md` | 粘贴日程和企微总结 |
| macOS | `~/.agents/skills/weekly-report/SKILL.md` | 粘贴日程，或读取本机 Apple Calendar |

Windows 可在资源管理器地址栏输入 `%USERPROFILE%\.agents\skills`。目录不存在时，先创建对应文件夹。Mac 可在访达用「前往文件夹」打开 `~/.agents/skills/`。安装后打开一个新 Codex 聊天，输入 `$weekly-report` 选择技能。技能未显示时重开 Codex。

也可把下面的话连同解压后的文件夹一起交给 Codex。

> 帮我把解压后的 weekly-report 文件夹安装到当前用户的 .agents/skills/ 下，确认 SKILL.md 位于 .agents/skills/weekly-report/，然后告诉我怎么调用。

[Codex 技能目录说明](https://learn.chatgpt.com/docs/build-skills)

## 先写一份周报

> 用 $weekly-report 写本周周报，先给我可粘贴的成稿。下面是企微智能总结和我补充的日程。

粘贴企微智能总结。补日程时，每行写日期、起止时间和标题即可，例如 `2026-12-30 14:30–15:00 模拟服务复盘`。只贴总结也可出稿。Mac 用 Apple Calendar 时，按系统提示授予所需访问权限，或直接粘贴日程。

## 配置 OA 回填

1. 把安装包里的 `weekly-report/assets/profile.example.json` 复制为用户目录下的 `.weekly-report/profile.json`。Windows 完整路径为 `%USERPROFILE%\.weekly-report\profile.json`，macOS 为 `~/.weekly-report/profile.json`。也可以在聊天中指定一份本地 JSON 配置路径。
2. 按自己的流程填写配置。OA 地址与字段索引取自本人有权访问的实际周报表单。仓库样例使用虚构地址和演示布局，请按真实页面核对。

| 配置项 | 内容 |
|---|---|
| `weekStartsOn` | 周首，周日为 0，周一为 1 |
| `timeZone` | 周报采用的时区 |
| `calendarNames` | 用于周报的 Apple Calendar 名称，空数组表示从本机日历输出按材料核对相关事件 |
| `writingNotes`、`recurringMeetings` | 本人写法和例会排期 |
| `oa.url`、`oa.fieldSelector`、`oa.layout` | 目标地址、输入框选择器以及单周的计划、三个时段和回顾索引 |

在自己的浏览器登录 OA，打开目标周。然后在 Codex 桌面端选择已连接的 Chrome、Edge 或可用的内置浏览器标签页，再发这句。

> 用 $weekly-report 把这份周报填到我刚打开的 OA 标签页，只填空格，填完逐格核对，停在保存前。

账号和登录状态留在本人浏览器里。工作材料与真实配置留在本机。保存和提交按分别获得的授权执行；保存后应逐周重开核对。浏览器连接不上时可继续使用成稿。

[Codex 浏览器连接说明](https://learn.chatgpt.com/docs/chrome-extension)

## 从源码打包

运行 `python3 packaging/build.py .build/dist`，会生成两个 ZIP。macOS 包额外带有只读的 Apple Calendar 脚本。两个包的成稿规则、本地配置模板和 OA 辅助脚本来自同一技能目录。Windows 的成稿与浏览器流程由 Codex 执行。
