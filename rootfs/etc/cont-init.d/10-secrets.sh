#!/command/with-contenv sh
# 首次启动生成持久化密钥，存放到 /data/secret
set -e

SECRET_DIR="/data/secret"
mkdir -p "$SECRET_DIR"
chmod 700 "$SECRET_DIR"

rand_hex() {
  head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'
}

# CONFIG_ENCRYPTION_KEY（32 字节 hex）
if [ ! -s "$SECRET_DIR/config-encryption-key" ]; then
  rand_hex 32 > "$SECRET_DIR/config-encryption-key"
  chmod 600 "$SECRET_DIR/config-encryption-key"
fi

# PostgreSQL 密码
if [ ! -s "$SECRET_DIR/pg-password" ]; then
  rand_hex 16 > "$SECRET_DIR/pg-password"
  chmod 600 "$SECRET_DIR/pg-password"
fi

# MinIO root 密码（至少 8 位）
if [ ! -s "$SECRET_DIR/minio-root-password" ]; then
  rand_hex 16 > "$SECRET_DIR/minio-root-password"
  chmod 600 "$SECRET_DIR/minio-root-password"
fi

# Better Auth 会话签名密钥（缺失会导致 better-auth 拒绝认证、管理员账号创建失败）
if [ ! -s "$SECRET_DIR/better-auth-secret" ]; then
  rand_hex 32 > "$SECRET_DIR/better-auth-secret"
  chmod 600 "$SECRET_DIR/better-auth-secret"
fi

# 汇总环境文件，供 minio / core 服务读取
cat > "$SECRET_DIR/env" <<EOF
export CONFIG_ENCRYPTION_KEY="$(cat "$SECRET_DIR/config-encryption-key")"
export PG_PASSWORD="$(cat "$SECRET_DIR/pg-password")"
export MINIO_ROOT_USER="minioadmin"
export MINIO_ROOT_PASSWORD="$(cat "$SECRET_DIR/minio-root-password")"
export BETTER_AUTH_SECRET="$(cat "$SECRET_DIR/better-auth-secret")"
EOF
chmod 600 "$SECRET_DIR/env"
