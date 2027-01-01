# Windhawk 简体中文补充包

给 **Windows x64 版 Windhawk 1.7.3** 的插件目录和设置页补充中文。内置 1,157 条插件名称与简介，遇到未收录的英文时，按需在本机翻译。可一键切换中英对照。

**[下载 v1.0.1 安装包](https://github.com/zimiaonei/Windhawk-zh-CN/releases/download/v1.0.1/Windhawk-zh-CN-v1.0.1-win-x64.zip)** · [版本与校验值](https://github.com/zimiaonei/Windhawk-zh-CN/releases/tag/v1.0.1) · [安装与还原](docs/usage.txt) · [第三方运行库核查](THIRD_PARTY.md)

这是非官方补充包。**首次全新安装自动翻译需下载约 125 MB，安装后翻译可离线使用。** 只使用人工词典无需联网。v1.0.0 附件已撤下，已装用户可以继续使用，新安装器能离线识别和还原完整的旧版引擎。

## 安装

1. 保存编辑内容，退出 Windhawk。下载并完整解压上方安装包。GitHub 自动生成的 Source code 供开发者构建使用。
2. 双击 `安装汉化.cmd`。安装器自动查找安装目录，先核验版本，再从 Python.org、PyPI 文件服务、Argos 获取缺失依赖。每个下载包和安装文件均校验 SHA-256。便携版和多副本可[指定目录](docs/usage.txt)。
3. 启动 Windhawk，选择简体中文。顶部出现 **自动翻译 · 开** 即已加载。首次显示的翻译自检会在约 35 秒后收起，也可手动关闭。

| 操作 | 效果 |
| --- | --- |
| 中英对照 | 同时显示中文和英文，便于核实开关含义 |
| 关闭自动翻译 | 保留插件自带中文和人工词典，随时可再开启 |
| `预下载依赖.cmd` | 提前准备个人缓存，不修改 Windhawk。稍后可断网安装 |
| `检查安装.cmd` | 核对界面、备份、模型和运行时文件 |
| `仅保留人工汉化.cmd` | 切换到静态词典，移除离线翻译引擎 |
| `一键还原.cmd` | 恢复原始界面和扩展清单，清理本包文件 |

**升级 Windhawk 前请先还原。** 安装器只接受已知版本的文件。如遇校验不符，请保留当前备份并检查版本。安装或还原时先关闭管理窗口，运行库被占用时可等待约 90 秒再试。

## 翻译效果

| 自动翻译 | 中英对照 |
| --- | --- |
| [![中文设置页](docs/translated.png)](docs/translated.png) | [![中英对照设置页](docs/settings.png)](docs/settings.png) |

图中使用 Taskbar Thumbnail Size 1.2.1 的英文设置与默认值，在隔离环境中加载 Windhawk 1.7.3 界面及离线引擎。测试模拟了已安装状态，没有执行该插件。

- 主要覆盖插件卡片、详情、设置项、选项和更新日志。英文长文按可见区域分批翻译，术语或复杂排版可能出现误译及漏译。
- 代码、链接地址、输入值和独立弹窗不在翻译范围内。重要设置建议对照作者原文。
- 本机 CPU 运行翻译模型，无需翻译密钥。Windhawk 自身的在线目录和更新功能仍按原设置联网。
- 只在管理扩展目录内增加翻译文件、修改 `webview/index.html` 和 `package.json`，通过原版扩展入口的本地副本处理翻译请求。保留原版 `dist/extension.js`，不改 Windhawk 的 EXE、原有 DLL、插件代码和配置。

## 安装时的联网范围

公开附件不附带第三方运行库或权重。[7 个原始下载包](runtime/dependencies.json) 共 124,805,302 字节。依赖缓存位于 `%LOCALAPPDATA%\Windhawk-zh-CN\cache\v1.0.1`，可以在安装后清理。还原操作保留缓存。请勿将缓存作为本项目附件转发。

若需完全离线安装，可在同一账户下提前运行 `预下载依赖.cmd`，再于安装包目录运行 `.\manage.ps1 -Action Install -Offline`。缺少依赖或校验失败时安装会停止，已有的界面入口保持不变。

## 构建与验证

源码在 `src/` 和 `runtime/`，词典在 `data/`。使用 Node.js 18 或更高版本执行 `node build.cjs --ui-only` 可生成两份界面脚本。

在干净的检出目录执行以下命令。第一步只用 Node.js 构建脚本和词典。第二步联网准备测试缓存，第三步用 Python 3.10+ 从缓存独立核对 614 项安装清单。最后两步分别执行隔离测试、按白名单封装纯文本附件。

```powershell
node build.cjs
.\dist\manage.ps1 -Action Prepare -CachePath .\cache
python -I -B tools/runtime.py .\cache
.\tests\cycle.ps1 -WindhawkRoot "C:\Program Files\Windhawk" -CachePath .\cache -Offline
python -I -B tools/release.py .\release
```

产物位于 `dist/`。安装回归测试只读取指定安装中的原文件或备份，所有安装和还原操作都在临时副本内完成。

若本机已装自动翻译，可用以下命令运行额外的界面测试。需要 Chrome，非默认路径可设置环境变量 `CHROME_PATH`。测试使用模拟插件数据和实际翻译引擎。

```powershell
npm install --no-save --ignore-scripts --no-package-lock playwright-core@1.66.1
node tests/ui.cjs "C:\Program Files\Windhawk"
```
