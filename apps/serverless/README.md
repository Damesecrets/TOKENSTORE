# Serverless API（Bitrefill 代理层）

## 目标
- 保护 `BITREFILL_API_KEY`，避免前端泄露。
- 提供统一接口给 `apps/web` 调用。
- 集成 Bitrefill、Puffer、Uniswap 报价能力。

## 已实现接口
- `GET /api/catalog`
- `POST /api/checkout/invoice`
- `GET /api/checkout/invoice/:id`
- `POST /api/checkout/invoice/:id`（balance pay）
- `POST /api/checkout/webhook`
- `GET /api/orders/:id`
- `GET /api/puffer/overview`
- `POST /api/swap/quote`

## 环境变量
参考 `.env.example`：
- `BITREFILL_API_KEY`
- `BITREFILL_WEBHOOK_SECRET`
- `PUFFER_BASE_URL`
- `UNISWAP_QUOTE_URL`
- `UNISWAP_API_KEY`

## 部署建议
- Vercel：使用 `api/proxy.ts` + `vercel.json`。
- Cloudflare Workers：复用 `src/index.ts` 的 `handleRequest`。
