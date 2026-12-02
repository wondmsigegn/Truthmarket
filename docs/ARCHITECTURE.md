# ARCHITECTURE

_Generated from the source code on 2026-12-02. Contains no secret values._

```
Browser / Telegram Mini App
   |  (React 19 + Vite + Tailwind)  hosted on Vercel
   v
Express API (Node 20, TypeScript)  hosted on Render
   |-- MongoDB Atlas (Mongoose)
   |-- Chapa (payments)      |-- AfroMessage (SMS)
   |-- Telegram bots (@Truthmarketapp_bot, admin bot)
```

## Server layout
- **routes** (19): adminRoutes, assistantRoutes, authRoutes, disputeRoutes, escrowRoutes, favoriteRoutes, kycRoutes, listingRoutes, notificationRoutes, orderChatRoutes, receiptRoutes, reportRoutes, reviewRoutes, screenshotRoutes, supportRoutes, telegramRoutes, visitRoutes, walletRoutes, webhookRoutes
- **controllers** (25): adminRevenueController, adminSettingsController, assistantController, auditController, authController, disputeController, escrowController, favoriteController, galleryController, kycController, listingController, notificationController, orderChatController, ownerEarningsController, passwordController, receiptController, refundAdminController, reportController, reviewController, sellerAdminController, sessionController, supportController, userAdminController, walletController, webhookController
- **services** (27): adminAnalytics, atomic, audit, chapa, disputeService, earningsService, email, escrowService, kycCrypto, kycService, ledger, loginActivity, money, monitor, notify, orderView, payoutService, photo, platformLookup, pricing, repricing, revenueService, secondFactor, settings, sms, telegramBot, totp
- **middleware** (4): auth, errorHandler, kycMiddleware, sanitize
- **models** (18): AuditLog, Dispute, EscrowOrder, LedgerEntry, Listing, LoginEvent, Notification, OrderMessage, OwnerWithdrawal, PaymentReceipt, PayoutEntry, PlatformSettings, Report, Review, SiteVisit, SupportMessage, User, Withdrawal

## Client layout
- files: 82
- **components** (59): AccountPage, AdminAnalytics, AdminAuditPage, AdminDashboard, AdminDisputesPage, AdminNav, AdminPayoutsPage, AdminReceiptsPage, AdminRefundsPage, AdminReportsPage, AdminRevenuePage, AdminSettingsPage, AdminSupportPage, AdminUsersPage, AssistantWidget, BalancePill, BottomNav, ChatThread, CheckoutReturnPage, DashboardPage, DisputePanel, ErrorBoundary, EscrowCheckoutModal, Header, InstallButton, KycPage, KycReviewPanel, LanguageToggle, ListingCard, ListingDetailPage, ListingGallery, Logo, Marketplace, MyListingsPage, NotFoundPage, NotificationBell, OrderChat, OrderProgress, OrdersPage, OwnerEarnings, OwnerPriceEdit, PlatformIcon, PriceBadge, PrivacyPolicy, QuickActions, ReceiptUpload, ReportModal, RevenueChart, ReviewBox, SecurityPage, SellListingPage, SellerEarnings, SellerProfilePage, SupportCard, SupportPage, TelegramConnect, TermsOfService, VisitTracker, WalletPage

## Principles
- Frontend is never trusted for permissions or payment status.
- Feature flags (AUTO_PAYOUTS, AUTO_REFUNDS, AUTO_RELEASE, KYC_AUTO_APPROVE, LISTING_AUTO_APPROVE, NOTIFY_SMS) are read from the environment.
- Admin actions are written to the audit log.
