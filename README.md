# THUxk Draft

清华本科生选课系统的拟排课油猴脚本。选课开放前，只要能查看“一级课开课信息”，就能添加心愿课程、比较教学班，并在“课表查询 → 一级课表”中查看排课方案。

当前版本：**0.4.3** · [安装脚本](https://update.greasyfork.org/scripts/609501/THUxk%20Draft.user.js) · [Greasy Fork](https://greasyfork.org/en/scripts/609501-thuxk-draft) · [更新记录](CHANGELOG.md)

## 安装

1. 在 Edge 中安装并启用 [Tampermonkey](https://www.tampermonkey.net/)。
2. 打开 [Greasy Fork 发布页](https://greasyfork.org/en/scripts/609501-thuxk-draft)，点击“安装此脚本”。
3. 按油猴提示启用用户脚本权限，参见[官方说明](https://www.tampermonkey.net/faq.php?locale=zh&q=Q209)。
4. 登录清华信息门户，进入本科生选课系统，刷新“一级课开课信息”。课程表右侧会出现“加入心愿”。

日常使用只需油猴。通过 Greasy Fork 安装后，油猴按更新设置获取新版。

早期安装使用“清华拟排课”这个名称，更新步骤见[已有安装更新说明](docs/updating.md)。

## 使用

1. 在学校系统选择学期，按课程名或教师查询开课信息。
2. 在可接受的教学班旁点击“加入心愿”。按钮变为“取消心愿”，再次点击即可取消该班次。
3. 打开“课表查询 → 一级课表”。脚本读取学校课程记录和其他候选班次，生成拟排方案。
4. 在左侧展开课程，再按教师展开班次。勾选可接受的时间后，点击“生成全部方案”。
5. 在“方案列表”中滚动查看全部方案。也可以输入方案编号，或使用前后按钮切换。
6. 点击课表中的课程块，回到开课信息查看教学班限制。点击冲突提示可查看重叠时段和规则来源。
7. 展开左侧课程，点击“隐藏课程”；也可以使用课表卡片上的“×”。在课程展开区或“课程显示”菜单中恢复显示。隐藏设置按学期保存，隐藏课程仍参与排课和冲突判断。
8. 取消勾选“显示周末”，隐藏周六、周日两列。周末课程仍参与计算，开关状态按学期保存。

学校课程记录沿用登记的教学班，排在心愿课程前面。心愿和偏好按学期保存，重新打开页面后会读取学校的最新课程信息。预选记录表示已报名，抽签、候补和最终选课结果以学校系统为准。

## 功能

- 同一课程的不同教学班分别参与组合，保留全部排课方案。
- 按星期、节次和教学周判断冲突，区分单双周、前后八周及指定周次。
- 无冲突的方案优先展示；冲突方案保留，供核对特殊原因选课和自修条件。
- 支持早八优先、课量集中或均衡排序，以及保持生成顺序。
- 课程收起时只显示名称，展开后显示教师、班次、状态和隐藏按钮。候选教学班按教师分组。
- 学校列表显示“选课志愿”时，标为“已预选”并保留原始志愿；显示“选课状态”时，采用学校提供的状态，空结果显示“结果待核对”。没有学校记录的课程标为“仅心愿”。
- 界面采用暖白背景、浅灰侧栏和陶土色按钮。杏色课块表示学校系统中的记录，浅灰课块表示仅加入本机心愿。
- 悬停课程时，同一门课的所有时段保持原色，其他课程淡化。重叠课程以叠层卡片呈现，移入或键盘聚焦后向侧面展开，移开后收回。
- 课表按窗口大小显示完整一周，支持 70%–160% 缩放和按教学周查看。
- 使用独立线程计算方案，支持中途停止。

完整规则、排序指标和资料来源见[排课规则与兼容范围](docs/scheduling.md)。规则提醒用于辅助核对，实际选课、退课和审批通过学校系统完成。

## 适用范围与数据

目前面向 **Edge + Tampermonkey + 校园网直连**，支持 `zhjwxk.cic.tsinghua.edu.cn` 下的本科生一级开课信息与一级课表。WebVPN 域名、研究生系统和其他浏览器尚未验证。

心愿课程、候选班次和偏好由油猴保存在浏览器本地。脚本从学校系统读取课程信息，通过带 SHA-256 校验的固定版本地址加载 Preact。GitHub 和 Greasy Fork 用于分发代码，心愿单保留在本机。

## 本地开发

开发验收使用 Node.js 24。

```sh
git clone git@github.com:rockloong/thuxk-draft.git
cd thuxk-draft
npm ci
npm run check
npm test
npm run build
npm run verify:release
npm run preview
```

预览地址为 `http://127.0.0.1:4173/`，使用课程样例和保存的表格结构。30 方案滚动验收可以单独运行：

```sh
node scripts/preview-solutions.mjs
```

该页面位于 `http://127.0.0.1:4174/`，用两个模拟课程的 5 × 6 个班次组合生成 30 个方案。
附加 `?scenario=enrolled` 可验收已选状态、隐藏、恢复及刷新后的设置保留；`?scenario=fixed-only` 和 `?scenario=error` 分别验收只有已选课和读取失败的情况。各场景使用独立的本地模拟数据。
附加 `?scenario=appearance` 可查看三门示例课程的整页外观，预选状态为模拟数据。
附加 `?scenario=interactions` 可验收预选排序、课程隐藏、周末开关、悬停聚焦和左右方向的叠层展开。

| 路径 | 用途 |
| --- | --- |
| `src/catalog.ts`、`src/page.ts` | 识别学校页面、读取开课信息、预选志愿和选课状态 |
| `src/catalog-actions.ts`、`src/storage.ts` | 加入、取消心愿，按学期存储和跨页同步 |
| `src/time.ts`、`src/policy.ts` | 周次解析、冲突判断及规则提示 |
| `src/solver.ts`、`src/worker.ts` | 枚举全部方案、计算排序指标 |
| `src/ui.tsx`、`src/style.css` | 心愿列表、课表和方案切换 |
| `tests/` | 排课、页面解析、存储与兼容性测试及验收样例 |
| `scripts/` | 构建、验证和本地预览 |

`npm run build` 生成两份安装包：

| 文件 | 用途 |
| --- | --- |
| `dist/thuxk-draft.user.js` | THUxk Draft 公开发布包，通过 `@require` 加载固定版本的 Preact |
| `dist/thu-course-planner.user.js` | 早期“清华拟排课”安装的手动更新包，保留原名称并包含可读的 Preact 源码 |

发布新版时，更新 `package.json` 和 `package-lock.json` 中的项目版本，运行检查、测试和构建，再将 `dist/thuxk-draft.user.js` 提交至 Greasy Fork 的 Update 页面。GitHub 推送与 Greasy Fork 发布分别进行。

## 许可与参考

项目采用 [MIT 许可](LICENSE)。Preact 的许可随安装包和 [THIRD_PARTY_NOTICES.txt](dist/THIRD_PARTY_NOTICES.txt) 一并分发。

- [THU Info](https://github.com/thu-info-community/thu-info-app)：学校接口参数与课表布局的参考。此项目使用 Preact 和 CSS Grid 实现界面。
- [THU Services](https://thu.services/utils/)：选课辅助工具与兼容范围的参考。

问题和改进建议可以提交到 [Issues](https://github.com/rockloong/thuxk-draft/issues)。
