# 部署说明

本仓库的 Web 端以 monorepo 根目录作为构建上下文，容器构建文件位于 [apps/web/Dockerfile](../apps/web/Dockerfile)，发布脚本位于 [apps/web/deploy/deploy.sh](../apps/web/deploy/deploy.sh)。

## 构建镜像

在仓库根目录执行：

```bash
docker build \
  --build-arg VITE_API_URL=https://api.wfnexus.net \
  --build-arg VITE_SENTRY_DSN= \
  -f apps/web/Dockerfile -t wfnexus-web-build:local .
```

构建产物位于镜像内 `/app/apps/web/dist`。

## 发布静态文件

`apps/web/deploy/deploy.sh` 会从仓库根目录拉取最新代码，在根上下文构建镜像，然后将静态文件发布到宿主机 Nginx 目录：

```bash
cd apps/web
./deploy/deploy.sh
```

可用环境变量：

- `WEB_STATIC_DIR`：发布目标目录，默认 `/var/www/wfnexus-web`
- `VITE_API_URL`：构建时写入的前端 API 地址，默认 `https://api.wfnexus.net`
- `VITE_SENTRY_DSN`：构建时写入的 Sentry DSN，留空则关闭前端上报

注意：

- 不要在本仓库提交生产环境的 `.env`、密钥、证书、服务器地址或备份文件。
- 生产构建只需要公开的 `VITE_API_URL` 与可选的 `VITE_SENTRY_DSN`；其余服务端配置不在此仓库管理。
- Nginx 站点配置模板位于 `apps/web/deploy/`，部署前请按实际域名与路径调整。
