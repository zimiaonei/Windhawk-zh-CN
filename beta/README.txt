Windhawk 2.0.0-beta.1 简体中文补充包

仅用于 Windows x64 版 Windhawk 2.0.0-beta.1 标准安装，需要官方开发工具中的编译器。暂不支持便携版和自定义数据目录。请保留完整安装包，切换 Windhawk 版本前先还原。
若从 1.7.3 迁移，请先在旧版中使用 v1.0.1 的「一键还原.cmd」，再升级 Windhawk。此包本身不会升级 Windhawk。

使用
在 Windhawk 顶部打开「翻译管理」。内置 1,157 个插件的中文名称和简介，可按中文、英文或 ID 查找，点击结果可打开详情。支持中文、双语和原文，字号可调。
遇到未收录的英文名称、简介、说明和设置会自动在本机翻译。代码、输入框和未能确认来源的下拉值保留原样。部分过长或混合了网址、路径等内容的段落可能保持原文。
按住 Ctrl 单击译文可修改。个人纠错优先于内置词典和机翻，可在管理面板导入、导出。清除自动缓存不会影响个人纠错。
「一键预翻译」通过 Windhawk 官方命令行查询公开目录，补齐新增或更新条目。「全量预翻译」另读取本地和官方插件的说明及设置定义，不安装或运行这些插件。只有主动预翻译才联网读取目录或插件，平时翻译在本机进行。可暂停、继续和停止，关闭管理窗口会结束任务，已缓存的内容保留。
本机数据位于 %LOCALAPPDATA%\Windhawk-zh-CN。translations-v2.sqlite3 保存译文与纠错，ui-status.json 只含界面计数和时间。停用时恢复原文，卸载时保留以上数据。

安装
1. 校验下载包后解压到独立目录。不要直接解压到 Windhawk 安装目录下的 Windhawk-zh-CN 文件夹。
2. 保存编辑内容并关闭 Windhawk 管理窗口。运行 install.cmd，按 Windows 提示确认管理员权限。若提示缺少编译器，请用同版本官方安装程序补装开发工具。
3. 首次安装需要下载已锁定的 Python、推理库和英译中模型，运行时在本机翻译。安装器校验文件并调用官方 windhawk-cli.exe 编译和安装本地插件 local@windhawk-zh-local。
4. 重新打开管理窗口。再次运行安装可更新汉化文件，复用完好的运行库。已设为禁用的本地汉化插件会保留禁用状态。

自定义路径与离线安装
以管理员身份打开 PowerShell，进入解压目录并填写实际路径。以下示例里的缓存必须已备齐 dependencies.json 列出的文件。
.\manage.ps1 -Action Install -WindhawkRoot "C:\Program Files\Windhawk" -CachePath "D:\WindhawkCache" -Offline
不使用 -Offline 时，缺失的依赖会从清单指定的上游下载。使用默认缓存时可省略 -CachePath。检测到多个安装目录时需指定 -WindhawkRoot。

还原
关闭 Windhawk 管理窗口后运行 restore.cmd，或使用以下命令。
.\manage.ps1 -Action Restore -WindhawkRoot "C:\Program Files\Windhawk"
还原移除本地汉化插件及其核验通过的文件，保留下载缓存和其他插件。正在使用、已更改或无法识别的文件可能保留，请关闭管理窗口后重试。若遇到同名目录或本地插件冲突，请先核实文件来源，不要强行覆盖。
