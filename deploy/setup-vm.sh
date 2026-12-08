#!/usr/bin/env bash
set -euo pipefail

# 1. Create 2GB swapfile for 1GB RAM Always Free VM
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

# 2. Install Java 17, Maven, Nginx, Git, Unzip
sudo apt-get update
sudo apt-get install -y openjdk-17-jdk maven nginx git unzip

# 3. Clone or pull repo
sudo mkdir -p /opt/kpmtourism/wallet
sudo chown -R "$USER":"$USER" /opt/kpmtourism
if [ ! -d /opt/kpmtourism/app ]; then
  git clone https://github.com/Gowtham-gv447/KpmTourism.git /opt/kpmtourism/app
else
  cd /opt/kpmtourism/app && git pull origin main
fi

# 4. Build Spring Boot JAR
cd /opt/kpmtourism/app/backend
mvn -DskipTests package

# 5. Open Ubuntu firewall port 80 (before Oracle's default REJECT rule at line 5)
sudo iptables -I INPUT 5 -m state --state NEW -p tcp --dport 80 -j ACCEPT || true
sudo netfilter-persistent save 2>/dev/null || true

# 6. Configure Nginx to serve frontend + proxy /api to Spring Boot (8080)
sudo tee /etc/nginx/sites-available/kpmtourism >/dev/null <<'EOF'
server {
    listen 80 default_server;
    server_name _;

    client_max_body_size 35M;
    root /opt/kpmtourism/app;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8080/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location = /admin {
        try_files /admin.html =404;
    }

    location / {
        try_files $uri $uri.html $uri/ =404;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/kpmtourism /etc/nginx/sites-enabled/kpmtourism
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx

echo "Setup complete! Next: unzip Wallet_kpmtourismdb.zip into /opt/kpmtourism/wallet, create /opt/kpmtourism/.env, and start systemd service."
