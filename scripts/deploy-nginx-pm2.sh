
sudo nano /etc/nginx/sites-available/somiverse-prod-app

server {
    listen 80;
    server_name app.somiverse.xyz;

    client_max_body_size 20m;

    # Frontend (SPA) -> PM2 serve (3020)
    location / {
        proxy_pass http://127.0.0.1:3020;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;

        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Backend API -> PM2 node app (3030)
    location /api/ {
        proxy_pass http://127.0.0.1:3030/api/;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;

        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

sudo ln -s /etc/nginx/sites-available/somiverse-prod-app /etc/nginx/sites-enabled/somiverse-prod-app
sudo nginx -t
sudo systemctl restart nginx

sudo certbot --nginx -d app.somiverse.xyz

--

sudo mkdir -p /var/www/somiverse-app-prod
sudo chown -R $USER:$USER /var/www/somiverse-app-prod

sudo mkdir -p /var/www/somiverse-api-prod
sudo chown -R $USER:$USER /var/www/somiverse-api-prod

