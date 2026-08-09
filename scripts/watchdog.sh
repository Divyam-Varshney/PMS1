#!/bin/bash
cd /home/z/my-project
LOG="/home/z/my-project/dev.log"

CORRECT_DB_URL="postgresql://postgres.zdorfwdodujapdqklcnz:Divyam%40745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
CORRECT_DIRECT_URL="postgresql://postgres.zdorfwdodujapdqklcnz:Divyam%40745302PMS@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"

restore_env() {
  if ! grep -q "aws-1-ap-south-1" /home/z/my-project/.env 2>/dev/null; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] .env corrupted — restoring Mumbai DB..." >> "$LOG"
    cat > /home/z/my-project/.env << ENVEOF
DATABASE_URL="$CORRECT_DB_URL"
DIRECT_URL="$CORRECT_DIRECT_URL"
AUTH_SECRET="pms-dev-secret-change-in-production"
COOKIE_SECURE="false"
ENVEOF
    return 0
  fi
  return 1
}

while true; do
  restore_env
  HTTP_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://localhost:3000/ 2>/dev/null)
  if [ "$HTTP_CODE" != "200" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Server down (HTTP $HTTP_CODE). Restarting..." >> "$LOG"
    pkill -f "next dev" 2>/dev/null
    sleep 2
    setsid bun run dev >> "$LOG" 2>&1 &
    disown 2>/dev/null || true
    for i in $(seq 1 30); do
      CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://localhost:3000/ 2>/dev/null)
      [ "$CODE" = "200" ] && break
      sleep 2
    done
  fi
  sleep 30
done
