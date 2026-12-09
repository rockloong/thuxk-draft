# 更新已有安装

## 从 Greasy Fork 安装的版本

油猴使用脚本的更新地址检查新版。在油猴管理面板中执行“检查更新”，完成后刷新选课页面。

定期更新需要启用脚本的“检查更新”，以及油猴全局设置中的检查间隔。提供“自动安装 / Automatic installation”选项的油猴版本还需开启该选项。

| 配置 | 地址 |
| --- | --- |
| 更新检查 | `https://update.greasyfork.org/scripts/609501/THUxk%20Draft.meta.js` |
| 脚本下载 | `https://update.greasyfork.org/scripts/609501/THUxk%20Draft.user.js` |

## 早期“清华拟排课”版本

早期本地安装使用“清华拟排课”这个名称，其更新来源可能仍是本机地址。它与“THUxk Draft”使用相同的数据格式，心愿单保存在各自的油猴脚本存储中。

手动更新旧安装：

1. 打开油猴的“实用工具 / Utilities”，勾选“包含脚本存储 / Include script storage”，导出备份。
2. 打开原“清华拟排课”的编辑器。
3. 将 [`dist/thu-course-planner.user.js`](../dist/thu-course-planner.user.js) 的全部内容粘贴到原编辑器，保存。
4. 刷新选课页面，按学期核对心愿课程、班次和偏好。

此方式保留原脚本记录，后续继续手动更新。从公开安装链接另装“THUxk Draft”会创建另一份脚本记录，原心愿单需要一并迁移。备份中包含个人课程偏好，应保存在自己的设备中。

官方说明：[油猴备份](https://www.tampermonkey.net/documentation.php?q=deploying)、[自动更新设置变化](https://www.tampermonkey.net/changelog.php)。
