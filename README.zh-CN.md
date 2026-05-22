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
