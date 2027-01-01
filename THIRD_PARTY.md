# 第三方组件与来源

Windhawk 1.7.3 本机离线翻译引擎

英译简中模型使用 Helsinki-NLP 的 OPUS-MT，由 Argos Open Technologies 转换为 en_zh 1.9 语言包。
Jörg Tiedemann and Santhosh Thottingal, “OPUS-MT — Building open translation services for the World”, EAMT 2020, Lisbon, Portugal.
原始权重与分词器沿用 CC BY 4.0 许可，未改权重。省略 Stanza，使用独立的分句、术语保护和简体转换逻辑。
https://aclanthology.org/2020.eamt-1.61/
https://argos-net.com/v1/translate-en_zh-1_9.argosmodel
https://creativecommons.org/licenses/by/4.0/
模型包 SHA-256 433e7c4f034d87fbe2353161e05f18646d7999452f801a4e1f0378522b9850ab

离线运行时使用 Python 3.12.16、CTranslate2 4.9.5、SentencePiece 0.2.3、NumPy 2.6.0、PyYAML 6.0.5、opencc-python-reimplemented 0.1.7 及相关依赖。随附项目与依赖的许可文本见 runtime.zip 的 notices/、python/LICENSE.txt 和 mtlib 各安装包的 dist-info。
https://github.com/OpenNMT/CTranslate2
https://github.com/google/sentencepiece
https://github.com/yichen0831/opencc-python
安装时根据当前 1.7.3 版的本地 Webview 扩展，生成只增加离线翻译消息处理和功能标记的入口脚本副本。Windhawk 原始代码与项目授权位于本机 Windhawk 扩展目录和 https://github.com/ramensoftware/windhawk 。

## Windhawk 及插件

本项目为非官方简体中文补充包。Windhawk、插件及相关标识归各自权利人所有。安装包不含 Windhawk 程序、原版扩展脚本、插件源码或编译后的插件。安装时从本机经过版本校验的文件生成入口副本。

- [Windhawk](https://github.com/ramensoftware/windhawk)
- [插件目录](https://mods.windhawk.net/catalogs/zh-CN.json) 和 [插件仓库](https://github.com/ramensoftware/windhawk-mods) 提供用于匹配的标题、说明和设置名称。插件原文、许可证和作者信息以对应项目为准。
- 启动自检使用 m417z 的 [Taskbar Thumbnail Size](https://windhawk.net/mods/taskbar-thumbnail-size) 1.2.1 的 7 条英文标签。示例图来自该插件设置数据与隔离的 Windhawk 1.7.3 界面。
- 运行时使用 CPU 推理。依赖包中还包含编译工具链提供的运行库，包括 Microsoft Visual C++、Intel OpenMP 和 NVIDIA cuDNN 相关文件。保留各组件原有许可。此版本作私人备份，未逐一核实这些运行库的公开再分发条件。
