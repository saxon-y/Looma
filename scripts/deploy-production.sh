#!/bin/sh
set -eu

cd /opt/looma

if [ ! -f .env ]; then
  echo "缺少 /opt/looma/.env"
  exit 1
fi

if [ -z "${VERSION:-}" ]; then
  echo "缺少 VERSION"
  exit 1
fi

if [ -n "${GHCR_TOKEN:-}" ]; then
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "${GHCR_USER:-github-actions}" --password-stdin
fi

export LOOMA_IMAGE="ghcr.io/saxon-y/looma:${VERSION}"
docker compose pull app
docker compose up -d
docker logout ghcr.io >/dev/null 2>&1 || true

attempt=1
max_attempts=30
until docker compose exec -T app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>{const j=await r.json();process.exit(j.ok&&j.db==='connected'&&j.redis==='connected'?0:1)}).catch(()=>process.exit(1))"; do
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "部署后健康检查失败"
    docker compose ps
    docker compose logs --tail=80 app
    exit 1
  fi
  echo "等待应用就绪 (${attempt}/${max_attempts})"
  attempt=$((attempt + 1))
  sleep 3
done

echo "已部署 ${LOOMA_IMAGE}"
