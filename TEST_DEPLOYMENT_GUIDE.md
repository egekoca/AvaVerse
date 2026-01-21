## Test ortamı deploy rehberi (GitHub Actions + PM2 + Nginx)

Hedef:

- `test-app.somiverse.xyz` (frontend: 3021, backend: 3031)

---

## 1) Sunucu ön koşulları

Sunucuda kurulu olmalı: **Node.js 20+**, **PM2**, **Nginx**, **Certbot**.

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
sudo npm i -g pm2
```

---

## 2) Sunucuda klasörleri oluştur

```bash
sudo mkdir -p /var/www/somiverse-app-test
sudo chown -R $USER:$USER /var/www/somiverse-app-test
sudo mkdir -p /var/www/somiverse-api-test
sudo chown -R $USER:$USER /var/www/somiverse-api-test
```

---

## 3) PM2 ecosystem dosyaları

### Backend

```bash
nano /var/www/somiverse-api-test/ecosystem.config.js
```

İçerik: `backend/pm2/somiverse-api-test.ecosystem.template.js` dosyasını kopyalayıp `REPLACE_ME` alanlarını doldur.

### Frontend

```bash
nano /var/www/somiverse-app-test/ecosystem.config.js
```

İçerik: `frontend/pm2/somiverse-app-test.ecosystem.template.js` dosyasını kopyalayıp doldur.

---

## 4) Nginx yapılandırması (tek config)

Sunucuda şu dosyayı oluştur ve içine `frontend/nginx/somiverse-test-app.conf` içeriğini yapıştır:

```bash
sudo nano /etc/nginx/sites-available/somiverse-test-app
```

```bash
sudo ln -s /etc/nginx/sites-available/somiverse-test-app /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

```bash
sudo certbot --nginx -d test-app.somiverse.xyz
```

---

## 5) GitHub Actions için gerekli Secrets/Vars

### Secrets

- **HOST**: Sunucu IP / hostname
- **USERNAME**: SSH user
- **SSH_KEY**: Private key (deploy key)

### Vars

#### Backend workflow için

- **APIFOLDER**: `/var/www/somiverse-api-test`

#### Frontend workflow için

- **FRONTENDFOLDER**: `/var/www/somiverse-app-test`
- **VITE_API_URL**: `https://test-app.somiverse.xyz/api`

---

## 6) Workflow’ları çalıştırma sırası

GitHub → Actions:

1. **Deploy test (backend)** workflow’unu `workflow_dispatch` ile çalıştır.
2. **Deploy test (frontend)** workflow’unu `workflow_dispatch` ile çalıştır.

---

## 7) Sunucuda doğrulama

```bash
pm2 ls
curl -i http://127.0.0.1:3031/api/health
curl -i https://test-app.somiverse.xyz/api/health
```

