# 余额徽章 / Account balance badge

在消息输入框下方的辅助行中常驻显示 DeepSeek 账户余额。

Keeps the DeepSeek account balance visible in the ambient row below the message composer.

## 行为 / Behavior

- 显示账户的充值余额（支持人民币与美元，多币种以 `·` 分隔），并按平台的两小数规则排版：不足 0.01 显示 `<¥0.01`，千分位分组。
- 存在赠金余额时，鼠标悬停徽章可在提示中看到赠金余额。
- 刷新时机：打开页面后立即读取，此后每 60 秒、窗口重新获得焦点、账户登录状态变化、以及连接重置时各刷新一次。
- 读取失败时保留上一次的金额，并在右侧显示一个警示点，15 秒后自动重试；只有从未成功读取过时才显示「—」。
- 数据来自内置的 DeepSeek 账户余额接口（`account/getBalance`）：插件只读取余额，不写入账户、不发起支付、不保存凭据。

## 要求 / Requirements

- 需要已登录 DeepSeek 账户；未登录时徽章隐藏。
- 依赖内置账户功能（设置 → 账户）。当当前客户端没有账户读取权限时，徽章不会出现。
- 关闭插件即恢复原界面，不残留 DOM 或定时器。

## 位置 / Where it appears

消息输入框下方的辅助行（`conversation.composer.dock`），与上下文用量读数并排；新建会话页面同样可见。

## 兼容性 / Compatibility

- 针对 DSH 0.3.0-rc.2 构建并验证；`package.json` 声明 `engines.dsh: ^0.3.0-rc.2`，后续 0.4 版本会拒绝加载而不是在未经验证的情况下继续运行。
- Built and verified against DSH 0.3.0-rc.2; `package.json` declares `engines.dsh: ^0.3.0-rc.2`, so a later 0.4 release refuses the bundle instead of loading it untested.
