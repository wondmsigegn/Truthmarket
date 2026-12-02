# API_DOCUMENTATION

_Generated from the source code on 2026-12-02. Contains no secret values._

Base path `/api`. Each route lists the guard/limiter names found on its line (e.g. requireAuth, requireAdmin). The server must re-check permissions; the frontend is never trusted.

## adminRoutes

Mounted at: `/api/admin`

Router-wide: `requireAuth, requireAdmin`

| Method | Path | Guards |
|---|---|---|
| GET | `/refunds` | - |
| POST | `/refunds/:id/returned` | - |
| GET | `/analytics` | - |
| GET | `/support/threads` | - |
| GET | `/support/threads/:userId` | - |
| POST | `/support/threads/:userId` | - |
| GET | `/revenue/summary` | - |
| GET | `/revenue/reports` | - |
| GET | `/revenue/transactions` | - |
| GET | `/revenue/export.csv` | - |
| GET | `/revenue/payables` | - |
| GET | `/revenue/owner` | requireAdmin, requireAuth |
| POST | `/revenue/owner` | - |
| POST | `/revenue/owner/:id/void` | - |
| GET | `/audit` | - |
| GET | `/receipts` | - |
| GET | `/reports` | - |
| POST | `/reports/:id/resolve` | - |
| POST | `/sellers/:id/suspend` | - |
| GET | `/users` | - |
| POST | `/users/:id/suspend` | - |
| POST | `/users/:id/activate` | - |
| GET | `/disputes` | - |
| POST | `/disputes/:id/resolve` | - |
| GET | `/settings/status` | - |
| GET | `/settings/commission` | - |
| PUT | `/settings/commission` | - |

## assistantRoutes

Mounted at: `/api/assistant`

| Method | Path | Guards |
|---|---|---|
| GET | `/status` | - |
| POST | `/` | - |

## authRoutes

Mounted at: `/api/auth`

| Method | Path | Guards |
|---|---|---|
| POST | `/register` | limiter |
| POST | `/login` | limiter |
| GET | `/me` | requireAuth |
| POST | `/forgot` | limiter |
| POST | `/reset` | limiter |
| POST | `/change-password` | limiter, requireAuth |
| GET | `/activity` | requireAuth |
| POST | `/signout-all` | limiter, requireAuth |
| POST | `/2fa/setup` | limiter, requireAuth |
| POST | `/2fa/enable` | limiter, requireAuth |
| POST | `/2fa/disable` | limiter, requireAuth |

## disputeRoutes

Mounted at: `/api/disputes`

Router-wide: `requireAuth`

| Method | Path | Guards |
|---|---|---|
| POST | `/` | - |
| GET | `/order/:orderId` | - |
| POST | `/:id/messages` | - |

## escrowRoutes

Mounted at: `/api/escrow`

Router-wide: `requireAuth`

| Method | Path | Guards |
|---|---|---|
| GET | `/` | - |
| POST | `/` | - |
| GET | `/verify/:txRef` | verifyReturn |
| GET | `/:id` | - |
| POST | `/:id/:action` | - |

## favoriteRoutes

Mounted at: `/api/favorites`

Router-wide: `requireAuth`

| Method | Path | Guards |
|---|---|---|
| GET | `/` | - |
| PUT | `/:id` | - |
| DELETE | `/:id` | - |

## kycRoutes

Mounted at: `/api/kyc`

Router-wide: `express.json({ limit: '9mb' })`

| Method | Path | Guards |
|---|---|---|
| GET | `/status` | requireAuth |
| POST | `/submit` | requireAuth |
| POST | `/otp/send` | requireAuth |
| POST | `/otp/verify` | requireAuth |
| GET | `/admin/queue` | requireAdmin, requireAuth |
| GET | `/admin/:userId` | requireAdmin, requireAuth |
| GET | `/admin/:userId/image` | requireAdmin, requireAuth |
| POST | `/admin/:userId/decision` | requireAdmin, requireAuth |

## listingRoutes

Mounted at: `/api/listings`

| Method | Path | Guards |
|---|---|---|
| GET | `/` | - |
| GET | `/stats` | requireAdmin, requireAuth |
| GET | `/:id` | - |
| GET | `/:id/proof` | requireAuth |
| GET | `/:id/avatar` | - |
| GET | `/:id/gallery/:n` | - |
| POST | `/:id/gallery` | requireAuth |
| DELETE | `/:id/gallery/:n` | requireAuth |
| POST | `/:id/proof-claimed` | requireAuth |
| POST | `/lookup` | requireAuth, requireKyc |
| POST | `/` | requireAuth, requireKyc |
| PATCH | `/:id/status` | requireAdmin, requireAuth |
| PATCH | `/:id/featured` | requireAdmin, requireAuth |
| PATCH | `/:id/details` | requireAdmin, requireAuth |
| PATCH | `/:id/price` | requireAuth |
| DELETE | `/:id` | requireAdmin, requireAuth |

## notificationRoutes

Mounted at: `/api/notifications`

Router-wide: `requireAuth`

| Method | Path | Guards |
|---|---|---|
| GET | `/` | - |
| POST | `/read` | - |

## orderChatRoutes

Mounted at: `/api/escrow`

| Method | Path | Guards |
|---|---|---|
| GET | `/:orderId/chat` | requireAuth |
| POST | `/:orderId/chat` | requireAuth |

## receiptRoutes

Mounted at: `/api/receipts`

Router-wide: `express.json({ limit: '6mb' })`

| Method | Path | Guards |
|---|---|---|
| POST | `/` | requireAuth, upload, uploadReceipt |
| GET | `/order/:orderId` | requireAuth |
| GET | `/:id/image` | requireAuth |

## reportRoutes

Mounted at: `/api/reports`

| Method | Path | Guards |
|---|---|---|
| POST | `/` | limiter, requireAuth |

## reviewRoutes

Mounted at: `/api/reviews`

| Method | Path | Guards |
|---|---|---|
| GET | `/seller/:id` | - |
| POST | `/` | requireAuth |
| GET | `/order/:orderId` | requireAuth |

## screenshotRoutes

Mounted at: `/api/listing-screenshots`

Router-wide: `express.json({ limit: '400kb' })`

| Method | Path | Guards |
|---|---|---|
| POST | `/:id` | requireAuth, upload |
| GET | `/:id` | requireAuth |

## supportRoutes

Mounted at: `/api/support`

| Method | Path | Guards |
|---|---|---|
| GET | `/chat` | requireAuth |
| GET | `/unread` | requireAuth |
| POST | `/chat` | requireAuth |

## telegramRoutes

Mounted at: `/api/telegram`

| Method | Path | Guards |
|---|---|---|
| POST | `/webhook` | - |
| GET | `/status` | requireAuth |
| POST | `/link-code` | requireAuth |
| DELETE | `/` | requireAuth |

## visitRoutes

Mounted at: `/api/visit`

| Method | Path | Guards |
|---|---|---|
| POST | `/` | - |

## walletRoutes

Mounted at: `/api/wallet`

Router-wide: `requireAuth`

| Method | Path | Guards |
|---|---|---|
| GET | `/` | - |
| GET | `/earnings` | - |
| POST | `/withdraw/code` | requireKyc |
| POST | `/withdraw` | requireKyc |
| GET | `/admin/withdrawals` | requireAdmin |
| POST | `/admin/withdrawals/:id/decision` | requireAdmin |

## webhookRoutes

Mounted at: `/api/webhook`

Router-wide: `rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: '`

| Method | Path | Guards |
|---|---|---|
| POST | `/chapa` | limit |
| POST | `/chapa-transfer-approval` | limit |
| GET | `/chapa/callback` | - |

