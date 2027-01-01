# Windhawk 简体中文补充包

给 **Windows x64 版 Windhawk 1.7.3** 的插件目录和设置页补充中文。内置 1,157 条插件名称与简介，遇到未收录的英文时，按需在本机翻译。可一键切换中英对照。

**[下载 v1.0.0 离线安装包](https://github.com/zimiaonei/Windhawk-zh-CN/releases/tag/v1.0.0)** · [安装与还原说明](docs/usage.txt) · [第三方组件](THIRD_PARTY.md)

这是非官方补充包。请先安装 Windhawk，下载 Release 附件中的 `Windhawk-zh-CN-v1.0.0-win-x64.zip`。GitHub 自动生成的 Source code 压缩包不含模型和运行时。

## 安装

1. 保存编辑内容，退出 Windhawk。完整解压下载包，保留里面的 `runtime.zip`。
2. 双击 `安装汉化.cmd`。安装器自动查找安装目录，在写入前校验原文件并保留备份。便携版或多副本请参阅[路径指定方法](docs/usage.txt)。
3. 启动 Windhawk，选择简体中文。顶部出现 **自动翻译 · 开** 即已加载。首次显示的翻译自检会在约 35 秒后收起，也可手动关闭。

| 操作 | 效果 |
| --- | --- |
| 中英对照 | 同时显示中文和英文，便于核实开关含义 |
| 关闭自动翻译 | 保留插件自带中文和人工词典，随时可再开启 |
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

## 构建与验证

源码在 `src/` 和 `runtime/`，词典在 `data/`。使用 Node.js 18 或更高版本执行 `node build.cjs --ui-only` 可生成两份界面脚本。

完整构建还需要 Python 3.10 或更高版本，以及从 v1.0.0 离线安装包解出的 `runtime.zip`。模型和二进制依赖在 Release 中保存。构建会验证原压缩包的 SHA-256 及 628 个条目，然后打包工作区的翻译引擎源码。请将原压缩包放在 `dist/` 以外。

```powershell
node build.cjs .\runtime.zip
.\tests\cycle.ps1 -WindhawkRoot "C:\Program Files\Windhawk"
```

产物位于 `dist/`。安装回归测试只读取指定安装中的原文件或备份，所有安装和还原操作都在临时副本内完成。

若本机已装自动翻译，可用以下命令运行额外的界面测试。需要 Chrome，非默认路径可设置环境变量 `CHROME_PATH`。测试使用模拟插件数据和实际翻译引擎。

```powershell
npm install --no-save --ignore-scripts --no-package-lock playwright-core@1.66.1
node tests/ui.cjs "C:\Program Files\Windhawk"
```
