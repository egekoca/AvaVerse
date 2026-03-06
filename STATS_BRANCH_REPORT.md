# Stats Branch — Güvenlik Migrasyon Raporu

## Problem

Frontend'den DevTools Network tab'ında `ProfileService.addXP()` ve `ProfileService.updateStats()` çağrıları görünüyordu. Herhangi bir kullanıcı browser console'dan bu fonksiyonları çağırarak sınırsız XP ve stat kasabiliyordu. Ayrıca quest endpoint'i (`POST /api/quest/activity`) tamamen authentication'sız çalışıyordu.

---

## Yapılan Değişiklikler

### 1. Yeni Backend Endpoint: `POST /api/profile/me/claim-reward`

**Dosyalar:** [`ProfileController.js`](backend/src/controllers/ProfileController.js), [`profile.js`](backend/src/routes/profile.js)

Tüm XP ve stat güncellemelerini tek bir güvenli endpoint üzerinden yönetir. Akış:

1. JWT token'dan kullanıcı wallet'ını alır (URL'den değil)
2. Gönderilen tx hash'ini Somnia RPC üzerinden on-chain doğrular (`receipt.status === 1`)
3. `receipt.from` adresinin JWT'deki wallet ile eşleştiğini kontrol eder
4. Dedup tablosundan aynı hash'in daha önce kullanılmadığını doğrular
5. XP ve stat'ı verir, quest activity loglar, tx'i dedup tablosuna yazar

**Desteklenen action type'lar ve ödüller:**

| Action | XP | Stat |
|---|---|---|
| swap | 50 | swapsCompleted |
| wrap | 50 | swapsCompleted |
| unwrap | 50 | swapsCompleted |
| lending_deposit | 75 | lendingActions |
| lending_withdraw | 50 | lendingActions |
| nft_mint | 0 | nftsMinted |

---

### 2. Transaction Doğrulama Utility'si

**Dosya:** [`txVerifier.js`](backend/src/utils/txVerifier.js)

- `verifyTransaction(txHash, expectedFrom)` — Somnia RPC'den tx receipt çeker, status ve sender kontrolü yapar
- `recordVerifiedTransaction(...)` — Doğrulanmış tx'i Supabase'e kaydeder (double-claim engeli)

---

### 3. Dedup Tablosu (Migration)

**Dosya:** [`create_verified_transactions_table.sql`](backend/migrations/create_verified_transactions_table.sql)

`verified_transactions` tablosu — her tx hash sadece bir kez kullanılabilir. RLS aktif, sadece service_role erişebilir.

---

### 4. Oyun XP/Stat'ları Backend'e Taşındı

**Dosyalar:** [`CoinflipController.js`](backend/src/controllers/CoinflipController.js), [`VoidRunController.js`](backend/src/controllers/VoidRunController.js)

- **Coinflip:** Win → 30 XP + gamesPlayed, Loss → 10 XP + gamesPlayed (resolve endpoint'inde)
- **VoidRun:** Cashout → 30 XP + gamesPlayed, Lose → 10 XP + gamesPlayed (cashout/lose endpoint'lerinde)
- Tx hash doğrulaması gerekmez — bu endpoint'ler zaten server-side game logic içinde çalışır

---

### 5. Eski Endpoint'ler Kapatıldı

**Dosya:** [`profile.js`](backend/src/routes/profile.js)

- `POST /:address/xp` → **410 Gone**
- `POST /:address/stats` → **410 Gone**

---

### 6. Quest Endpoint'ine Authentication Eklendi

**Dosyalar:** [`quest.js`](backend/src/routes/quest.js), [`QuestService.js`](frontend/src/services/QuestService.js)

- `POST /api/quest/activity` artık `authenticateToken` middleware'i gerektirir
- Frontend QuestService tüm request'lere JWT Authorization header ekler

---

### 7. Frontend Temizliği

**Değişen dosyalar:**

- [`SwapService.js`](frontend/src/services/SwapService.js) — 4x addXP+updateStats → claimReward + BigInt fee fix
- [`GearboxService.js`](frontend/src/services/GearboxService.js) — 2x → claimReward (lending_deposit, lending_withdraw)
- [`BridgeService.js`](frontend/src/services/BridgeService.js) — 1x → claimReward
- [`NFTHandler.js`](frontend/src/components/modal/handlers/NFTHandler.js) — updateStats+QuestService → claimReward
- [`GameHandler.js`](frontend/src/components/modal/handlers/GameHandler.js) — coinflip/dice addXP+updateStats kaldırıldı
- [`VoidRunHandler.js`](frontend/src/components/modal/handlers/VoidRunHandler.js) — addXP çağrıları kaldırıldı
- [`ProfileService.js`](frontend/src/services/ProfileService.js) — yeni `claimReward()` metodu eklendi
- [`Modal.js`](frontend/src/components/Modal.js) — `window.profile.addXP()` kaldırıldı
- [`main.js`](frontend/src/main.js) — `window.profile = ProfileService` kaldırıldı (DevTools erişimi kapatıldı)

---

### 8. Swap Quote Bug Fix

**Dosyalar:** [`SwapService.js`](frontend/src/services/SwapService.js), [`SwapHandler.js`](frontend/src/components/modal/handlers/SwapHandler.js)

- Platform fee hesaplamasında float aritmetik → BigInt aritmetik (USDC gibi 6 decimal token'larda virgülden sonra 3+ basamak girildiğinde `parseUnits` patıyordu, fallback rate 1:1'e düşüyordu)
- TO alanında floating-point artifact düzeltildi (`2.26040000000000187` → `2.2604`)

---

## Güvenlik Testleri

> **Not:** Aşağıdaki curl komutlarında `<JWT_TOKEN>` yerine geçerli bir JWT token ve `<VALID_TX_HASH>` yerine gerçek bir tx hash koyulmalıdır.

### Test 1: Eski XP endpoint'i kapalı mı? (410 Gone)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  -X POST 'http://localhost:4000/api/profile/0xcf87bf72d82a60a6b700130ca05188bdd89da501/xp' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"xp": 9999}'
```

**Beklenen:** `410 Gone`

---

### Test 2: Eski stats endpoint'i kapalı mı? (410 Gone)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  -X POST 'http://localhost:4000/api/profile/0xcf87bf72d82a60a6b700130ca05188bdd89da501/stats' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"stat": "gamesPlayed", "value": 100}'
```

**Beklenen:** `410 Gone`

---

### Test 3: Sahte tx hash ile ödül talebi (Transaction not found)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  'http://localhost:4000/api/profile/me/claim-reward' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"txHash":"0x0000000000000000000000000000000000000000000000000000000000000000","actionType":"swap","metadata":{"amount":"1","fromToken":"SOMI","toToken":"USDC"}}'
```

**Beklenen:** `400` — `{"error":"Transaction not found on-chain"}`

---

### Test 4: Geçerli tx hash ile ilk ödül talebi (Başarılı)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  'http://localhost:4000/api/profile/me/claim-reward' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"txHash":"<VALID_TX_HASH>","actionType":"wrap","metadata":{"amount":"1","fromToken":"SOMI","toToken":"WSOMI"}}'
```

**Beklenen:** `200` — `{"xp":..., "level":..., "added":50, "stat":"swapsCompleted", ...}`

---

### Test 5: Aynı tx hash ile tekrar ödül talebi — Dedup (409 Conflict)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  'http://localhost:4000/api/profile/me/claim-reward' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"txHash":"<VALID_TX_HASH>","actionType":"wrap","metadata":{"amount":"1","fromToken":"SOMI","toToken":"WSOMI"}}'
```

**Beklenen:** `409` — `{"error":"Transaction already claimed"}`

---

### Test 6: Auth olmadan quest activity (401 Unauthorized)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  -X POST 'http://localhost:4000/api/quest/activity' \
  -H 'Content-Type: application/json' \
  --data-raw '{"activityType":"swap_somi_usdc","metadata":{"fake":true}}'
```

**Beklenen:** `401 Unauthorized`

---

### Test 7: Geçersiz action type (400 Bad Request)

```bash
curl -s -w "\nHTTP_STATUS: %{http_code}\n" \
  'http://localhost:4000/api/profile/me/claim-reward' \
  -H 'Authorization: Bearer <JWT_TOKEN>' \
  -H 'Content-Type: application/json' \
  --data-raw '{"txHash":"<VALID_TX_HASH>","actionType":"fake_action","metadata":{}}'
```

**Beklenen:** `400` — `{"error":"Invalid actionType: fake_action"}`

---

## Güvenlik Özeti

| Saldırı Vektörü | Test | Sonuç |
|---|---|---|
| DevTools'tan `addXP(address, 9999)` | Test 1 | **410 Gone** — XP eklenmez |
| DevTools'tan `updateStats(address, 'gamesPlayed', 100)` | Test 2 | **410 Gone** |
| Sahte tx hash ile `claimReward` | Test 3 | **400** — "Transaction not found on-chain" |
| Aynı hash'i tekrar kullanma | Test 5 | **409** — "Transaction already claimed" |
| Auth'suz quest activity log | Test 6 | **401 Unauthorized** |
| Geçersiz action type | Test 7 | **400** — "Invalid actionType" |

---

## Deploy Checklist

- [ ] Supabase SQL Editor'den [`create_verified_transactions_table.sql`](backend/migrations/create_verified_transactions_table.sql) çalıştır
- [ ] Backend deploy
- [ ] Frontend deploy
