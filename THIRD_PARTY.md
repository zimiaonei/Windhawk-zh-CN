# 第三方运行库核查与发布范围

**适用版本为 Windhawk 简体中文补充包 v1.0.1，核查平台为 Windows x64。**

公开附件仅提供汉化脚本、词典、安装器、说明、下载清单及文件校验值。仓库和新版附件均不保存 Python 发行包、第三方 wheel、原生库、模型权重、分词模型或下载缓存。完整翻译由使用者在本机按需从上游获取依赖。上游仍分别决定使用和再分发条件，请勿把个人缓存或安装目录作为本项目的发布包转发。

## 核查方法

- 对照 v1.0.0 运行时压缩包和 [628 项旧版清单](https://github.com/zimiaonei/Windhawk-zh-CN/blob/v1.0.1/runtime/legacy-v1.sha256)，所有文件摘要一致。其中含 60 个 EXE、DLL 或 PYD，Python 标准库 ZIP 内另有 504 个源码文件。5 个 Python 包内有 577 份文件的 RECORD 摘要可供交叉核对，均一致。旧版附件已撤出公开下载，保留摘要以便核验和还原已安装的副本。
- v1.0.1 对照 Python 发布页、PyPI 版本元数据与上游模型包，固定 [7 个下载文件](https://github.com/zimiaonei/Windhawk-zh-CN/blob/v1.0.1/runtime/dependencies.json) 的 HTTPS 地址、大小和 SHA-256。原始模型包使用本次复核并与旧版本比对过的摘要。解压仅选取 [614 个上游文件](https://github.com/zimiaonei/Windhawk-zh-CN/blob/v1.0.1/runtime/files.sha256)，再校验这批文件和两份自有脚本。保留所取包中随附的 LICENSE、NOTICE、元数据和模型 README。
- 文件摘要验证内容是否匹配，授权范围取决于对应许可及实际取得的权利。本次核查依据发布文件、元数据和公开条款，未取得用户的商业授权记录，也不将静态链接的全部组件视为已获独立转发许可。

## 有额外分发条件的组件

| 组件 | 证据和处理 |
| --- | --- |
| Microsoft Visual C++ | CPython 带 vcruntime140 和 vcruntime140_1，NumPy 和 SentencePiece 的 .libs 带重命名的 msvcp140，后者还带 vcomp140。旧包中 Python/LICENSE.txt 与 NumPy 主许可有微软条款。微软对工具许可、可分发文件和分发条件另有要求。本项目不再转发这些文件，使用者直接取得上游完整包。[微软分发说明](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files) · [许可目录](https://visualstudio.microsoft.com/license-terms/) |
| Intel OpenMP / oneMKL | 旧包的 CTranslate2 带 libiomp5md.dll，主 DLL 中也有 Intel 数学库标识。Intel 条款用对应版本的可分发文件清单界定范围。本次未能核定现有副本的完整授权链，项目不再提供其二进制文件。用户安装时从 PyPI 取原 wheel，CPU 运行保留需要的 OpenMP 组件。[Intel EULA](https://www.intel.com/content/www/us/en/developer/articles/license/end-user-license-agreement.html) |
| NVIDIA cuDNN | 旧包的 CTranslate2 带 cudnn64_9.dll。NVIDIA 对可分发部分、应用集成与下游条款有专门要求。使用者从 PyPI 取得的完整 wheel 内仍含此 DLL，但新版不将它解压到翻译引擎。CPU 英译中已验证无需此 DLL。[cuDNN 协议](https://docs.nvidia.com/cudnn/reference/eula/) · [CTranslate2 安装文档](https://opennmt.net/CTranslate2/installation.html) |

## 上游包及许可

| 上游 | 主项目声明与随附内容 |
| --- | --- |
| [CPython 3.14.11 Windows x64 嵌入包](https://www.python.org/downloads/release/python-31411/) | [PSF 许可及第三方说明](https://docs.python.org/3.14/license.html)，本机保留 python/LICENSE.txt。此版本替代旧包中自行裁剪的 3.12.16。详见 [Python 官方 SPDX 清单](https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip.spdx.json)。 |
| [CTranslate2 4.9.5](https://pypi.org/project/ctranslate2/4.9.5/) | 主项目为 [MIT](https://github.com/OpenNMT/CTranslate2/blob/v4.9.5/LICENSE)。该声明不覆盖所有厂商库。Windows wheel 没有单独的主许可文件，此处列出原文来源。 |
| [NumPy 2.6.0](https://pypi.org/project/numpy/2.6.0/) | 所选 wheel 声明 BSD-3-Clause、0BSD、MIT、CC0-1.0 的组合。保留 numpy-2.6.0.dist-info/licenses 及子项，含 SIMD、排序、FFT、随机数等组件。另列 [OpenBLAS](https://github.com/OpenMathLib/OpenBLAS/blob/develop/LICENSE)、[LAPACK](https://github.com/Reference-LAPACK/lapack/blob/master/LICENSE)、[GCC 运行库例外](https://gcc.gnu.org/onlinedocs/libstdc++/manual/license.html) 和微软条款。 |
| [SentencePiece 0.2.3](https://pypi.org/project/sentencepiece/0.2.3/) | [Apache-2.0](https://github.com/google/sentencepiece/blob/master/LICENSE)。wheel 未单列主许可文件。相关组件另参见 [Protobuf 许可](https://github.com/protocolbuffers/protobuf/blob/main/LICENSE) 及上方微软条款。 |
| [OpenCC Python 0.1.7](https://pypi.org/project/opencc-python-reimplemented/0.1.7/) | [Apache-2.0](https://github.com/yichen0831/opencc-python)，保留 dist-info/LICENSE.txt 及 opencc/NOTICE.txt 中的 [OpenCC 字典来源](https://github.com/BYVoid/OpenCC)。 |
| [PyYAML 6.0.5](https://pypi.org/project/PyYAML/6.0.5/) | [MIT](https://github.com/yaml/pyyaml/blob/main/LICENSE)，保留 dist-info/licenses/LICENSE。另见 [LibYAML](https://github.com/yaml/libyaml/blob/master/License)。 |
| [Argos 英译中 1.9](https://github.com/argosopentech/argospm-index/blob/main/index.json) | [原始下载](https://argos-net.com/v1/translate-en_zh-1_9.argosmodel) 内的 README.md 将原始 OPUS 模型标为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。Jörg Tiedemann、Santhosh Thottingal，[OPUS-MT，EAMT 2020](https://aclanthology.org/2020.eamt-1.61/)。保留原说明和署名，选择六个原始文件，未修改权重或分词器，省略 Stanza，使用独立的分句与术语处理。此说明不向其他同名模型或整个依赖包延伸授权。 |

Python 的标准库和原生扩展还涉及 [OpenSSL](https://github.com/openssl/openssl/blob/openssl-3.5.10/LICENSE.txt)、[libffi](https://github.com/libffi/libffi/blob/master/LICENSE)、[Expat](https://github.com/libexpat/libexpat/blob/master/expat/COPYING)、[SQLite](https://sqlite.org/copyright.html)、[zlib](https://www.zlib.net/zlib_license.html)、[XZ/liblzma](https://github.com/tukaani-project/xz/blob/master/COPYING)、[Zstandard](https://github.com/facebook/zstd/blob/dev/LICENSE)、[LibTomMath](https://github.com/libtom/libtommath/blob/develop/LICENSE) 等。bzip2、mpdecimal、HACL*、zlib-ng 等构建依赖参见 Python SPDX 和随附许可。SPDX 中有未给出许可证结论的条目，清单中的构建依赖也不一定全部装入此嵌入包。旧包日期或文件版本与新包不同，不能把新版的许可结论直接套用到旧版。

## 管理界面与插件

本包为非官方项目，不提供 Windhawk 程序、原始扩展入口、插件源码或插件 DLL。安装期间根据目标机已校验文件建立管理扩展入口副本。插件匹配字串和示例源于 [插件目录](https://mods.windhawk.net/catalogs/zh-CN.json) 和 [插件仓库](https://github.com/ramensoftware/windhawk-mods)，原始项目和插件分别适用其作者的许可。启动自检采用 m417z 的 [Taskbar Thumbnail Size](https://windhawk.net/mods/taskbar-thumbnail-size) 1.2.1 的七个英文设置名。图片为隔离界面测试示例。本页只核查翻译运行依赖，不对全部插件或品牌授权作统一声明。
