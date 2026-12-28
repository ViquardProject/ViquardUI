# GitHub 协作与合并

[仓库](https://github.com/ViquardProject/ViquardUI) · [检查记录](https://github.com/ViquardProject/ViquardUI/actions/workflows/verify.yml) · [工程规范](standards.md) · [复测压力耗时](pressure.md) · [验证方法](../verification.md)

## 从任务到 PR

从最新的 `main` 建短分支。新克隆可执行一次 `git config --local core.hooksPath .githooks` 提前检查推送目标。远端规则始终生效。

```sh
git switch main
git pull --ff-only
git switch -c fix/slider-focus
# 完成改动，用 pnpm build 重建画廊，按需暂存文件
git add -p
git commit -m "fix(slider): restore focus after cancellation"
node .github/ci/plan.mjs origin/main
git push -u origin HEAD
```

分支使用 `类型/英文任务名`。类型可选 `feat`、`fix`、`docs`、`refactor`、`perf`、`test`、`build`、`ci`、`chore`、`release`、`revert`。任务名限小写字母和数字，单词用单个连字符分隔。依赖机器人有独立的命名空间。不要按工具或作者命名。

将相关改动集中在一个 PR，开发中保留草稿。转为可审查状态后检查合并候选。普通分支推送、草稿和合入后不重复执行完整矩阵。同一 PR 更新会取消旧的 Actions 运行。计划预览比较两个已提交的树，未提交内容不计入。预览前先同步主线，最终以运行摘要里的基线和合并提交为准。

## 两项必需检查

- **ViquardUI gate** 由 GitHub Actions 执行。检查范围以 `prepare` 摘要为准。需要浏览器时，在 Ubuntu 上构建一次，同批任务共享产物。每个浏览器单独执行，失败不会取消其他浏览器。无障碍扫描只运行一次。
- **ViquardUI rendering** 负责依赖图形环境的回放和压力诊断。若摘要中 `local` 为空，Actions 自动完成此项，无需本地操作。否则在已审阅的 PR 分支上执行下面的命令，可和云端任务同时开始。

```sh
# 首次在验证机上使用，或 Playwright 版本有变动时
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec playwright install chromium firefox webkit

# 已推送、主线已同步、PR 已就绪
pnpm verify:pr
```

本地验证机需要 Git、已登录且有本仓库提交状态写权限的 GitHub CLI、Node 24.18.0、pnpm 10.34.5 和支持 WebGL2 的图形环境。先审阅要执行的源码与测试，尤其是外来变更。临时目录用于隔离文件，不能用于安全执行不可信代码。

在 GitHub 托管的 macOS 虚拟机上，Chromium 的默认图层合成曾在静止画廊上测得约 452 毫秒的平均帧间隔。[同机比较](https://github.com/ViquardProject/ViquardUI/actions/runs/51940881180)中，CPU 合成约为 17.7 毫秒。浏览器回放仅在此类托管机上使用 `--disable-gpu-compositing`，启动时打印记录。WebGL2、真实时钟、光学像素断言和降档历史检查仍然生效。普通 Mac 上的启动选项不变。单独的无 GPU 压力脚本仍按原配置执行。

Firefox 回放使用 Ubuntu 24.04 的 Xvfb 显示和常规 PR 的 WebGL2 选项。保留系统的 WebRender 后端和浏览器时钟。[同版本 Firefox 对照](https://github.com/ViquardProject/ViquardUI/actions/runs/51992838351)中，macOS 15 大型机的前三轮里有两轮在 C03 拖动时触发简化，Ubuntu 的两种架构均连续通过三轮。完整回放在同一台机器上完成全部 Firefox 页面，保留 DPR 2、真实指针输入、光学像素和档位断言。失败后独立诊断页只记录时间，不能覆盖失败结果。

命令核对 PR 头提交与主线，按提交内容解包、冻结安装、重建并核对画廊，执行分配到本机的用例。压力诊断单独运行。成功前再次核对 PR 和基线，向 GitHub 写入当前提交的状态。通过记录保存在 `artifacts/review/<提交>/`。本地状态由有权限的验证人提交，属于作者自验。没有常驻的自托管执行器。新提交需要本次选测的新结果。若中断，原状态不能用于放行。在 Mac 上可用 `caffeinate -i pnpm verify:pr` 避免验证期间因空闲而休眠。

### 完整回放使用多台托管机

只有主线选测包含三种引擎和压力诊断时才使用这个入口。它使用四台 macOS 和两台 Linux 标准托管机，普通 PR 推送不会触发。公开仓库使用标准托管机通常免费，具体见 [GitHub Actions 计费说明](https://docs.github.com/en/billing/concepts/product-billing/github-actions)。审阅候选提交、确认 PR 已就绪并核对运行条件后，在同仓库 PR 分支上执行以下命令。

```sh
git fetch origin main
pr=$(gh pr view --json number --jq .number)
ref=ci/render-reviewed-$pr-$(git rev-parse origin/main)
git push origin "HEAD:refs/heads/$ref"
gh run list --branch "$ref"
# 查看本次运行，完成后使用实际运行编号
pnpm verify:pr --run=123456789
git push origin --delete "$ref"
```

若组织已开通大型执行机并同意计费，审阅者可在候选提交消息中注明 `[render-xlarge]`。在创建上面的回放分支前核对该标记。它会将 Chromium 和 WebKit 分配到 `macos-26-xlarge`，并保留浏览器的托管机合成设置。Chromium 使用 CPU 合成，WebKit 使用系统默认配置。三种浏览器均要求 WebGL2。Firefox、普通 PR 检查和独立压力诊断不受影响。大型执行机即使在公开仓库也可能收费，未开通时任务可能一直排队。

临时分支必须直接指向 PR 头提交。每台执行机核对 PR 和主线，用锁文件重新构建并检查画廊和消费端。macOS 临时账户采用常规透明度。回放先检查系统偏好和 WebGL2。Chromium 和 WebKit 各用两台独立的执行机，按主线清单的奇偶顺序分配用例。视口检查只在首组执行。Firefox 使用一台独立的 Linux 执行机。首轮通过后再分别冷启动两次浏览器，复测清单中的 `platform`、`timing` 和 `collection-variants`。每轮检查完整的档位历史，任一轮失败即阻止合并。五组浏览器从最早的回放步骤开始到最晚的回放步骤结束共用 660 秒，错峰启动也计时。压力诊断在 Linux 上独立运行 220 秒以内。原生、基础版及两种材质滑块在同一进程依次测试，随后保留最后一页，可见静置 60 秒。桌面和三倍像素密度的窄屏各占一个独立浏览器进程，组内保留操作次序，每个用例加载全新文档。三组并行，均关闭 WebGL、使用四倍 CPU 限速。总耗时包含浏览器启动与关闭。

托管工作流只有读取权限。验证人本地的命令先将当前提交的渲染状态设为等待，再通过 GitHub API 核对工作流路径、提交、基线、每个任务和步骤的结论、轮次以及耗时。时间戳只有整秒时，按该秒最后一毫秒计算结束上界。托管和本地流程都检查压力报告的画廊摘要、四次滑动和六组交互的样本数、60 秒静置记录。缺项、跨轮复用、超时或校验失败均不能提交通过状态。

只有新建临时分支才会启动回放。同一提交需要重跑时，在 Actions 中重跑整组。更换提交前，确认旧回放已结束且临时分支仍指向自己创建的旧提交，再删除旧临时分支并按上面的命令重建。压力报告保留七天。压力任务还把同一份报告压缩编码后分段写入这次检查的通知，每段最多 3600 个字符。验证命令核对归档所属的提交、轮次、摘要和有效期，再按序号还原报告并校验文件的 SHA-256。缺段、重复、截断和混用其他报告都会导致验证失败。普通单机回放命令和时限不变。

## 怎样选测试

工作流从主线读取选测规则，核对合并提交的两个父提交，再比较完整树。重命名按删除和新增两端计算，多个范围取并集。缺基线、空差异、必要任务跳过、失败或取消都会阻止放行。具体分组见 `.github/ci/plan.mjs` 与 `.github/ci/distribute.mjs`。

| 改动 | 执行范围 |
| --- | --- |
| README、手册 Markdown、PR 模板 | 手册链接、画廊锚点、预算与覆盖关系及拒绝样例，无需安装依赖 |
| 仅单元测试 | 边界、预算、类型、重建画廊、手册与单元测试 |
| 独立浏览器用例 | 在上述基础上离线安装消费包，运行变动用例及对应引擎的布局检查 |
| 已登记的场景和独立组件实现 | 运行对应交互和组合场景、移动端、无障碍与布局检查。音乐播放改动包括滚动玻璃和文稿切换，步进器改动包括文稿和尺寸示例 |
| 共享入口、样式、构建、锁、检查策略或未知输入 | 完整浏览器矩阵、离线消费验证及独立无 GPU 压力诊断 |

首版有 151 项浏览器检查。单独改动日历网格时，计划选中 31 项。只改音乐播放场景实现时选中 34 项。修改锁文件时全部运行，并单独检查压力与静置行为。以后新增用例时以实际计划为准。

每个引擎的四个视口只检查一次。用例归属有回归测试，确保本地与云端的并集恰好覆盖计划。依赖缓存只加快安装。完整本地检查可用 `pnpm verify`。独立复现可用 `node tools/browser.mjs chromium --case=volume`。

## 怎样审查和合入

采用 `type(scope): description` 写 PR 标题和提交摘要。说明用户操作与编号、验证结果及缺口、回退办法。作者可以兼任验证人，无需第二人批准。公开合同、预算及运行时依赖的变动按工程规范补充决策依据。涉及工作流、选测代码和规则本身时，人工核对差异和拒绝样例。

解决所有讨论、保持分支最新并通过两项检查后可合入。主线前进时先更新分支并验证新候选。可按 PR 开启自动合并。仅允许 Squash，合并后自动清理远端任务分支。禁止直推、强推或删除主线。已创建的 `v*` 发布标签禁止移动或删除。

检查失败先查看首个失败步骤。确认属于临时基础设施故障且候选未变时，只重跑失败任务。断言失败要保留日志并修复原因。记录不同平台出现的实际差异，自动降档与固定档位的视觉检查分别核验。首次在 [Linux 虚拟机回放全套用例](https://github.com/ViquardProject/ViquardUI/actions/runs/50969532623) 时出现过自动降至 L0、触摸、局部像素和计时断言失败。图形主机通过的用例不能据此认定在 Linux 上也已通过。服务器诊断不能证明真实旧机或手机的操作延迟。合并不会发布包、部署页面或更新消费项目。
