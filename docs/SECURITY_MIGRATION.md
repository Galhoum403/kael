# Security Hardening & Serverless Migration Guide (Kael Store)

This repository keeps checkout working with Firebase Realtime Database while applying immediate zero-downtime protections:
- Stopped bulk `onValue` listeners for `gift_cards` and `gift_card_redemptions` on the public storefront (`assets/js/kael-store.js`) so unredeemed gift card codes are no longer downloaded automatically to every visitor's browser.
- Re-computes checkout discount/total from the live Firebase gift card record returned by `resolveCodeLive()` before saving an order.
- Added `Content-Security-Policy-Report-Only` in `vercel.json` so you can monitor any unexpected script/network origins in DevTools without risking breaking live scripts.

## Recommended Next Steps (Requires Firebase Console / Vercel Env Vars)

### 1. Lock Down Firebase Realtime Database Rules
Review your Firebase Console → Realtime Database → Rules to ensure:
- `orders`: allow **write** only for new orders (`"!data.exists()"`) or via authenticated admin/server; allow **read** only for authenticated admin users (`"auth != null && auth.token.admin === true"` or your specific admin UID/email).
- `custom_packaging`: restrict **read** to admin users only.
- `gift_cards`: disable bulk list reads on the root node (`".read": false` on `/gift_cards`, allowing only single-code lookup `/gift_cards/$code` until migrated to a serverless endpoint).
- `gift_card_redemptions`: disable bulk list reads (`".read": false` on `/gift_card_redemptions`, allowing single-code lookup or server-only writes).
- `products`, `offers_slider`, `store_settings`, `promo_codes`, `lucky_wheel`: keep public `.read: true` only for non-sensitive catalog/display data, and restrict `.write` strictly to your authenticated admin account.

Example starting point (replace `<ADMIN_EMAIL>` and test in Firebase Rules Playground before publishing):
```json
{
  "rules": {
    "products": { ".read": true, ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'" },
    "offers_slider": { ".read": true, ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'" },
    "store_settings": { ".read": true, ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'" },
    "promo_codes": { ".read": true, ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'" },
    "lucky_wheel": { ".read": true, ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'" },
    "gift_cards": {
      ".read": "auth != null && auth.token.email == '<ADMIN_EMAIL>'",
      ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>'",
      "$code": { ".read": true }
    },
    "gift_card_redemptions": {
      ".read": "auth != null && auth.token.email == '<ADMIN_EMAIL>'",
      "$code": {
        ".read": true,
        ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>' || !data.exists()"
      }
    },
    "orders": {
      ".read": "auth != null && auth.token.email == '<ADMIN_EMAIL>'",
      "$orderId": {
        ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>' || !data.exists()"
      }
    },
    "custom_packaging": {
      ".read": "auth != null && auth.token.email == '<ADMIN_EMAIL>'",
      "$code": {
        ".write": "auth != null && auth.token.email == '<ADMIN_EMAIL>' || !data.exists()"
      }
    }
  }
}
```

### 2. Optional: Move Order Creation & Gift Card Redemption to Vercel Serverless (`/api/order`)
To prevent client-side price tampering and make gift card redemption truly atomic:
1. Add a Firebase Service Account JSON as a Vercel Environment Variable (`FIREBASE_SERVICE_ACCOUNT_JSON`).
2. Create `api/order.js` that:
   - Fetches product prices, shipping config, and promo/gift card values server-side.
   - Re-computes `subtotal`, `packaging`, `discountAmount`, `shippingFee`, and `total`.
   - Uses a single atomic multi-path RTDB update (or transaction) to write both `/orders/<orderId>` and `/gift_card_redemptions/<code>`.
3. Once `/api/order` is tested on a Vercel Preview deployment, remove public `.write` rules from `orders` and `gift_card_redemptions`.

### 3. Enforce Full CSP After Monitoring
After checking the live site in Chrome DevTools Console for any `Content-Security-Policy-Report-Only` warnings across all pages (storefront, cart, checkout, admin portals), promote the verified policy into `Content-Security-Policy` in `vercel.json`.
