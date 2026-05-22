# 钱包电商助手（Token UI + Token Core + Bitrefill + Puffer）

## 项目概览
本项目是一个可在浏览器运行并可托管到 GitHub Pages 的钱包电商助手，核心特性：

- 首页直接浏览 Bitrefill 商品目录，支持加购物车与合并结算。
- 右上角钱包使用 Token Core（tcx-wasm 适配层）管理本地 keystore、创建/导入钱包和签名。
- 支持发票创建、状态轮询、订单查询。
- 商品页内集成 Puffer 质押面板与 Uniswap 兑换路径。
- 后端采用 `apps/serverless` 代理 Bitrefill API，避免前端暴露密钥。

## 目录结构
```text
.
├── apps/
│   ├── web/                 # 前端：Vite + React + TypeScript
│   └── serverless/          # 服务端代理：Bitrefill / Puffer / Uniswap
├── packages/
│   └── ui/                  # imToken Design System UI Kit
└── security/                # 官方安全资料
```

## 快速开始
### 1. 安装依赖
```bash
pnpm install
```

### 2. 配置环境变量
- 前端：复制 `apps/web/.env.example` 为 `apps/web/.env`
- Serverless：复制 `apps/serverless/.env.example` 为 `apps/serverless/.env`

关键变量：
- `BITREFILL_API_KEY`
- `BITREFILL_WEBHOOK_SECRET`
- `VITE_SERVERLESS_BASE_URL`

### 3. 启动开发
```bash
pnpm dev
```

### 4. 验证
```bash
pnpm --filter @repo/web test
pnpm build
```

## 安全说明（遵循 token-ui/security）
- 助记词/私钥仅在浏览器端处理，不上传服务端。
- 高风险签名走四级风险提示（Info / Warning / Danger / Block）并二次确认。
- 不在前端存放 Bitrefill API Key。
- 签名输入框关闭自动填充，敏感信息不写日志。

## 版本记录
### v0.1.12（2026-05-22）
#### 修复问题
- 修复了测试模式下无法完整演练“质押 -> 兑换 -> Bitrefill 支付”的闭环问题。  
  实现方式：在结算流程中新增测试资产扣减与状态流转逻辑，签名后按 UI 模拟推进 `payment_detected -> payment_confirmed -> complete`。

#### 新增功能
- 新增默认测试资产：钱包页面默认展示 `20 ETH`，并支持测试资产重置。  
  实现方式：在前端本地存储模拟资产池（ETH / pufETH / USDC / USDT），并新增“测试流程记录”面板。
- 新增“支付资金来源”选择，支持使用 `pufETH` 作为 Bitrefill 支付前置资金。  
  实现方式：结算区增加资金来源下拉框，当选择 pufETH 时自动执行 Uniswap 模拟兑换再支付。
- 新增 Puffer 面板测试模式交互。  
  实现方式：Puffer 质押与 Uniswap 兑换均可在测试模式触发本地模拟回调，实时更新测试资产余额。

#### 优化改进
- 优化 Puffer 兑换路径与 Bitrefill 结算的联动可读性。  
  实现方式：Puffer 组件跟随当前支付币种（ETH / USDC / USDT）生成兑换目标，并在页面日志中显示每一步的数量变化。

### v0.1.11（2026-05-22）
#### 修复问题
- 修复了 `/api/checkout/invoice` 在生产环境可能未命中函数路由而返回 404 的问题。  
  实现方式：新增显式 Vercel 路由文件 `api/checkout/invoice.ts`，确保该路径稳定映射到统一请求处理器。

#### 新增功能
- 新增结算发票显式入口路由。  
  实现方式：`invoice.ts` 复用 `handleRequest`，并保持 `edge` 运行时一致。

#### 优化改进
- 优化多级 API 路由可预测性。  
  实现方式：对关键业务接口使用“显式文件路由 + 统一处理器”组合，降低平台路由差异风险。

### v0.1.10（2026-05-22）
#### 修复问题
- 修复了直接在浏览器打开 `/api/checkout/invoice` 时仅返回 `404`、不利于定位“请求方法错误”的问题。  
  实现方式：为该接口增加显式方法判断，非 `POST` 请求返回 `405` 和可读提示。

#### 新增功能
- 新增结算发票接口的方法约束提示。  
  实现方式：在服务端路由中统一输出“请使用 POST /api/checkout/invoice 创建发票”。

#### 优化改进
- 优化 API 调试体验。  
  实现方式：将“路由不存在”与“方法不正确”区分处理，减少联调歧义。

### v0.1.9（2026-05-22）
#### 修复问题
- 修复了已配置 `BITREFILL_API_KEY` 但商品目录接口仍返回 401 的鉴权失败问题。  
  实现方式：根据 Bitrefill 官方 quickstart，将请求头从 `x-api-key` 改为 `Authorization: Bearer <API_KEY>`。

#### 新增功能
- 新增标准 Bearer 鉴权链路。  
  实现方式：统一由 `bitrefillFetch` 注入 `Authorization` 头，覆盖商品、发票、订单等全部 Bitrefill 请求。

#### 优化改进
- 优化第三方接口兼容性与可维护性。  
  实现方式：按官方文档对齐认证方式，减少后续 API 变更带来的不确定性。

### v0.1.8（2026-05-22）
#### 修复问题
- 修复了 `nodejs` 运行时下 `request.url` 为相对路径导致 `Invalid URL` 的调用崩溃。  
  实现方式：将 API 入口运行时切回 `edge`，与 `Request` 处理模型保持一致。

#### 新增功能
- 新增运行时模型一致性约束。  
  实现方式：统一 API 入口使用 Edge 函数模式，避免 Node/Edge handler 形态混用。

#### 优化改进
- 优化发布稳定性。  
  实现方式：在保留 ESM `.js` 导入规范前提下，收敛为单一运行时路径，减少环境分叉。

### v0.1.7（2026-05-22）
#### 修复问题
- 修复了 Serverless 在 Node ESM 运行时因扩展名解析导致的 `ERR_MODULE_NOT_FOUND` 连续报错。  
  实现方式：将服务端模块导入统一改为显式 `.js` 后缀（TypeScript ESM 推荐方式），覆盖 `api` 入口与 `src` 内部依赖。

#### 新增功能
- 新增统一 ESM 导入规范。  
  实现方式：`api/*.ts` 与 `src/*.ts` 统一使用 `.js` 目标扩展导入，保证本地与 Vercel 行为一致。

#### 优化改进
- 优化线上可维护性。  
  实现方式：避免依赖平台的隐式模块解析策略，降低跨环境兼容性风险。

### v0.1.6（2026-05-22）
#### 修复问题
- 修复了 Vercel Node Function 加载 `src/index` 时出现 `ERR_MODULE_NOT_FOUND` 的模块解析异常。  
  实现方式：将 API 入口对服务端主处理器的导入改为显式 `../src/index.ts` 路径，避免 ESM 解析歧义。

#### 新增功能
- 新增 API 入口显式模块路径策略。  
  实现方式：在 `proxy.ts` 与 `[...path].ts` 双入口统一使用 `.ts` 扩展导入。

#### 优化改进
- 优化 Serverless 在 Vercel Node Runtime 下的兼容性。  
  实现方式：通过最小改动保留原有目录结构，减少大规模迁移带来的发布风险。

### v0.1.5（2026-05-22）
#### 修复问题
- 修复了 API 已命中但返回 500 的运行时不兼容问题。  
  实现方式：将 `apps/serverless/api/proxy.ts` 与 `apps/serverless/api/[...path].ts` 的运行时从 `edge` 切换为 `nodejs`，兼容 Node `crypto` 等依赖。

#### 新增功能
- 新增 Node Runtime 明确声明，避免平台默认推断差异。  
  实现方式：在两个 API 入口文件的 `config` 中显式指定 `runtime: 'nodejs'`。

#### 优化改进
- 优化线上排障闭环。  
  实现方式：通过部署后接口探测与日志检查分离“路由问题”和“运行时问题”，缩短故障定位路径。

### v0.1.4（2026-05-22）
#### 修复问题
- 修复了 `/api/catalog` 经 rewrite 后路径丢失，导致服务端路由总是返回 404 的问题。  
  实现方式：取消 `/api/* -> /api/proxy` 重写，改为 Vercel 原生 catch-all 函数路由。

#### 新增功能
- 新增 `apps/serverless/api/[...path].ts` 统一 API 入口。  
  实现方式：所有 `/api/*` 请求直接命中 Edge 函数并透传给 `handleRequest`，保留原始路径用于业务路由分发。

#### 优化改进
- 优化 Serverless 路由配置简洁度。  
  实现方式：`apps/serverless/vercel.json` 仅保留 `installCommand`，减少重写链路和潜在歧义。

### v0.1.3（2026-05-22）
#### 修复问题
- 修复了 Serverless 发布时 `Function Runtimes must have a valid version` 的构建报错。  
  实现方式：移除 `vercel.json` 中不兼容的新式 runtime 声明，保留 API 入口文件内的 Edge 运行时声明。

#### 新增功能
- 新增 Vercel 函数自动发现兼容路径。  
  实现方式：保持 `apps/serverless/api/proxy.ts` 作为标准函数入口，并继续通过 `rewrites` 统一 `/api/*` 访问。

#### 优化改进
- 优化补丁发布节奏。  
  实现方式：同步更新 `apps/web` 与 `apps/serverless` 版本号至 `0.1.3`，并补充对应变更日志。

### v0.1.2（2026-05-22）
#### 修复问题
- 修复了 API 项目发布后 `/api/catalog` 返回 `NOT_FOUND` 的路由失效问题。  
  实现方式：调整 `apps/serverless/vercel.json` 为纯函数部署模式，显式声明 `functions.api/proxy.ts`，移除静态 `outputDirectory` 误判。

#### 新增功能
- 新增 Serverless 路由声明，确保 `/api/*` 统一进入代理处理。  
  实现方式：通过 `rewrites` 将 `/api/(.*)` 指向 `/api/proxy`，并由 `proxy.ts` 转发到统一 `handleRequest`。

#### 优化改进
- 优化版本管理一致性。  
  实现方式：同步提升 `apps/web` 与 `apps/serverless` 包版本到 `0.1.2`，并补充本次变更记录。

### v0.1.1（2026-05-22）
#### 修复问题
- 修复了 Vercel API 项目在安装依赖时 `pnpm` 拉取元数据失败导致发布中断的问题。  
  实现方式：在 `apps/serverless/vercel.json` 显式设置 `installCommand: npm install`，让 Serverless 子项目走稳定安装链路。

#### 新增功能
- 新增 Token Core 真接入可验证路径。  
  实现方式：钱包模块统一调用 `@consenlabs/tcx-wasm` 的 `create_keystore / derive_accounts / export_mnemonic / sign_message / sign_tx`，并在构建产物中打包 `tcx_wasm_bg.wasm` 以支持浏览器端真实签名。

#### 优化改进
- 优化前端 Vercel 构建兼容性，降低 pnpm 版本不一致导致的构建失败概率。  
  实现方式：将根目录 `vercel.json` 的安装命令固定为 `corepack + pnpm@9.15.9`，与 lockfile v9 对齐。

### v0.1.0（2026-05-22）
#### 修复问题
- 修复了“前端直连第三方支付 API 会暴露密钥”的安全问题。  
  实现方式：新增 `apps/serverless`，所有 Bitrefill 发票与订单请求改为后端代理；前端仅访问 `/api/*`。

#### 新增功能
- 新增钱包中心：创建/导入钱包、本地 keystore 管理、消息签名、交易签名。  
  实现方式：新增 `token-core-adapter.ts`、`wallet-store.ts`、`wallet-panel.tsx`，并在首页右上角集成钱包抽屉。
- 新增商品浏览与购物车结算闭环。  
  实现方式：新增 `commerce-assistant-page.tsx` 与 `commerce-api.ts`，支持商品检索、加购、发票创建、状态轮询、订单查询。
- 新增 Puffer 质押与 Uniswap 兑换入口。  
  实现方式：新增 `puffer-panel.tsx`，对接 Puffer API，并通过 `/api/swap/quote` 提供站内兑换路径。
- 新增 Serverless API 接口。  
  实现方式：实现 `GET /api/catalog`、`POST /api/checkout/invoice`、`GET /api/checkout/invoice/:id`、`POST /api/checkout/invoice/:id`、`POST /api/checkout/webhook`、`GET /api/orders/:id`、`GET /api/puffer/overview`、`POST /api/swap/quote`。

#### 优化改进
- 优化前端构建与部署兼容性（GitHub Pages base path、Serverless 分离部署）。  
  实现方式：更新 `vite.config.ts`，新增 `.env.example` 与 `apps/serverless/vercel.json`。
- 优化风控可测性。  
  实现方式：新增 `risk.ts` 与 `risk.test.ts`，将风险决策抽象为可测试函数。
