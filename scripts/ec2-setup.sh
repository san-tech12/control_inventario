#!/usr/bin/env bash
# Genera .env (front) y backend/.env con la IP pública de la EC2.
# Uso: ./scripts/ec2-setup.sh 54.123.45.67
#      ./scripts/ec2-setup.sh $(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IP="${1:-}"

if [[ -z "$IP" ]]; then
  echo "Uso: $0 <IP_PUBLICA_EC2>" >&2
  echo "Ejemplo: $0 54.123.45.67" >&2
  exit 1
fi

# Quitar http:// si lo pegaron con protocolo
IP="${IP#http://}"
IP="${IP#https://}"
IP="${IP%%/*}"
IP="${IP%%:*}"

if [[ ! "$IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Error: '$IP' no parece una IPv4 válida." >&2
  exit 1
fi

cat > "$ROOT/.env" <<EOF
# Generado por scripts/ec2-setup.sh — IP: $IP
VITE_USE_API=true
VITE_API_URL=http://${IP}:3001
EOF

cat > "$ROOT/backend/.env" <<EOF
# Generado por scripts/ec2-setup.sh — IP: $IP
PORT=3001
HOST=0.0.0.0
DATABASE_URL=postgresql://ci:ci@127.0.0.1:5432/control_inventario
JWT_SECRET=cambia-este-secreto-en-produccion
JWT_EXPIRES_IN=8h
CORS_ORIGIN=http://${IP}:5173,http://localhost:5173,http://127.0.0.1:5173
DEMO_PASSWORD=demo
EOF

echo "✓ .env creado (front → VITE_API_URL=http://${IP}:3001)"
echo "✓ backend/.env creado (CORS → http://${IP}:5173)"
echo ""
echo "Siguiente:"
echo "  docker compose up -d"
echo "  cd backend && npm install && npm run seed && npm run dev"
echo "  cd .. && npm install && npm run dev:host"
