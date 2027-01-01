# Windhawk 简体中文补充包

给 Windhawk 插件的名称、简介、设置和说明补上简体中文。内置 **1,157 个插件**的中文名称和简介，新出现的英文内容可在本机按需翻译。两个版本均适用于 Windows x64。

## 按 Windhawk 版本下载

先在 Windhawk 的「关于」中确认版本。两个安装包的工作方式不同，请按下表选择。

| 你安装的 Windhawk | 汉化版本 | 安装包 | 发布说明与校验值 |
| --- | --- | --- | --- |
| **1.7.3** | v1.0.1 稳定版 | [下载稳定版 ZIP](https://github.com/zimiaonei/Windhawk-zh-CN/releases/download/v1.0.1/Windhawk-zh-CN-v1.0.1-win-x64.zip) | [稳定版说明](https://github.com/zimiaonei/Windhawk-zh-CN/releases/tag/v1.0.1) · [SHA-256](https://github.com/zimiaonei/Windhawk-zh-CN/releases/download/v1.0.1/Windhawk-zh-CN-v1.0.1-win-x64.zip.sha256) |
| **2.0.0 Beta 1** | v1.1.0-beta.1 预发布版 | [下载 2.0 适配版 ZIP](https://github.com/zimiaonei/Windhawk-zh-CN/releases/download/v1.1.0-beta.1/Windhawk-zh-CN-v1.1.0-beta.1-win-x64.zip) | [预发布说明](https://github.com/zimiaonei/Windhawk-zh-CN/releases/tag/v1.1.0-beta.1) · [SHA-256](https://github.com/zimiaonei/Windhawk-zh-CN/releases/download/v1.1.0-beta.1/Windhawk-zh-CN-v1.1.0-beta.1-win-x64.zip.sha256) |

**仍在使用 1.7.3 的用户可以继续用稳定版。** 仓库的 [Latest](https://github.com/zimiaonei/Windhawk-zh-CN/releases/latest) 指向稳定版。上表提供可直接安装的 ZIP，GitHub 自动生成的 Source code 供开发者构建使用。

这是非官方汉化包，不会自动升级 Windhawk。请把 ZIP 解压到独立文件夹，保留完整目录，方便以后还原。可用 PowerShell 的 `Get-FileHash -Algorithm SHA256 -LiteralPath .\文件名.zip` 核对下载包。

## Windhawk 2.0 Beta 1

适用于 [Windhawk 2.0.0-beta.1](https://github.com/ramensoftware/windhawk/releases/tag/2.0.0-beta.1) 的 **x64 标准安装**，需要安装官方开发工具中的编译器。暂不支持便携版、自定义数据目录或其他 2.0 版本。

### 安装与迁移

1. 如果正从已汉化的 1.7.3 升级，先备份配置，退出 Windhawk，使用旧汉化包中的 `一键还原.cmd`，再安装 Windhawk 2.0 Beta 1。已经装好 2.0 Beta 1 可直接从下一步开始。
2. 保存编辑内容，关闭管理窗口。运行新版解压目录中的 **`install.cmd`**，按 Windows 提示确认管理员权限。若提示找不到编译器，请用同版本的官方安装程序补装开发工具。
3. 首次安装会从上游下载约 125 MB 依赖，并用 Windhawk 官方命令行编译本地插件。重新打开 Windhawk，在插件列表中确认 **Windhawk 中文翻译** 已启用，顶部出现 **翻译管理** 即可使用。

预发布版通过[官方界面扩展接口](https://github.com/ramensoftware/windhawk/blob/2.0.0-beta.1/src/windhawk-core/ui/src/extension/mod.rs)加载。它只作用于 Windhawk 管理界面，保留已有插件的源码、开关和设置。

### 翻译管理

| 想做什么 | 操作 |
| --- | --- |
| 用中文找插件 | 在「翻译管理」的搜索框输入中文、英文或插件 ID，点击结果打开对应详情 |
| 对照英文原文 | 切换中文、双语或原文，字号可选 90%、100%、110% 或 120% |
| 修正一处翻译 | 按住 **Ctrl** 单击译文。人工纠错优先于内置词典和机翻，可以导出或导入 JSON |
| 补齐新插件 | 「一键预翻译」查询官方目录，补齐新增或更新的名称与简介 |
| 提前翻译设置和说明 | 「全量预翻译」逐个读取插件公开说明与设置，耗时较长，可暂停、继续或停止。此操作不会安装这些插件 |
| 临时停用或卸载 | 在插件列表中关闭「Windhawk 中文翻译」即可暂停。要移除汉化，关闭管理窗口后运行 **`restore.cmd`** |

**切换 Windhawk 版本前请先还原。** `restore.cmd` 只移除本汉化插件及校验通过的配套文件，保留其他插件和个人词典，不会降级 Windhawk。更多用法见 [2.0 版安装与还原说明](beta/README.txt)。

普通翻译在本机完成。主动预翻译时才会调用 Windhawk 仓库命令获取目录和公开内容。自动译文最多缓存 10 万条，人工纠错单独保存。清除自动缓存不会删除纠错。数据位于 `%LOCALAPPDATA%\Windhawk-zh-CN`，其中 `ui-status.json` 只记录界面计数和时间。

## Windhawk 1.7.3 稳定版

1. 保存编辑内容并退出 Windhawk，完整解压上表中的 **v1.0.1**，双击 `安装汉化.cmd`。
2. 再次启动 Windhawk，选择简体中文。顶部出现「自动翻译 · 开」表示已加载，可切换中英对照。
3. 需要恢复原界面时退出 Windhawk，运行 **`一键还原.cmd`**。升级 Windhawk 前请先完成此步。

| 稳定版工具 | 用途 |
| --- | --- |
| `预下载依赖.cmd` | 提前准备个人下载缓存，便于离线安装 |
| `检查安装.cmd` | 检查界面、备份和翻译引擎文件 |
| `仅保留人工汉化.cmd` | 切换到静态词典并移除自动翻译引擎 |

1.7.3 使用旧版管理扩展，在备份后修改 `webview/index.html` 和 `package.json`，保留原版 `dist/extension.js`。如文件校验失败，请先核对版本并保留备份。[稳定版详细说明](https://github.com/zimiaonei/Windhawk-zh-CN/blob/v1.0.1/docs/usage.txt)

<details>
<summary>查看 1.7.3 设置页示例</summary>

| 自动翻译 | 中英对照 |
| --- | --- |
| [![1.7.3 中文设置页](docs/translated.png)](docs/translated.png) | [![1.7.3 中英对照设置页](docs/settings.png)](docs/settings.png) |

示例在隔离环境中加载 Windhawk 1.7.3 界面和离线引擎，使用 Taskbar Thumbnail Size 1.2.1 的英文设置与默认值，模拟安装状态，未执行该插件。

</details>

## 翻译范围和依赖

- 主要覆盖插件卡片、详情、设置标签、说明和更新日志。代码、链接地址、用户输入和独立弹窗保持原样。2.0 版只翻译可以识别的静态下拉标签。复杂排版、长段落或包含路径的文字可能保留英文，重要选项建议对照原文。
- 两个版本均可在本机 CPU 上离线翻译，无需翻译服务密钥。Windhawk 自身的目录和更新功能仍按原设置联网。
- 安装包不附带第三方运行库、模型权重或个人数据。首次安装自动翻译会从 Python.org、PyPI 文件服务及 Argos 获取 [7 个上游文件](runtime/dependencies.json)，合计 124,805,302 字节，下载和解压后分别校验 SHA-256。两版共用已核验的依赖清单和下载缓存 `%LOCALAPPDATA%\Windhawk-zh-CN\cache\v1.0.1`。[第三方运行库核查](THIRD_PARTY.md)

## 开发与验证

2.0 适配代码位于 `beta/`，翻译面板位于 `src/panel.js`，离线引擎和词典位于 `runtime/`、`data/`。使用 Node.js 18+ 和 Python 3.10+ 构建。以下命令只生成和封装安装包，不安装 Windhawk。

```powershell
node build-beta.cjs
python -I -B tools/release.py --beta .\release
```

`dist-beta/` 应恰好包含 12 个文本文件。打包脚本会核验文件清单和安装器内置摘要，输出 ZIP 与 `.sha256`。对照 [v1.0.1 标签的构建说明](https://github.com/zimiaonei/Windhawk-zh-CN/tree/v1.0.1#构建与验证) 可构建 1.7.3 稳定版。

运行以下隔离测试需要 Chrome 或 Edge。`WH_ZH_TEST_RUNTIME` 指向含 `python`、`mtlib` 和 `mtmodel` 的已解压运行库目录。最后一项需要另备 Taskbar Thumbnail Size 1.2.1 的源文件，测试只读取设置定义。

```powershell
npm install --no-save --ignore-scripts --no-package-lock playwright-core@1.66.1 js-yaml@5.6.2
$env:WH_ZH_TEST_RUNTIME = 'C:\Program Files\Windhawk\Windhawk-zh-CN'
node tests/beta-ui.cjs
python -I -B tests/cache_test.py
python -I -B tests/test_preload.py "$env:WH_ZH_TEST_RUNTIME\mtlib"
node tests/beta-settings.cjs .\taskbar-thumbnail-size.wh.cpp
```
