# @wfnexus/api-schema

WFNexus Web 客户端使用的公共 API 契约类型包。本包**仅包含 TypeScript 类型**，不包含运行时实现，也不包含服务端内部权限、限流或敏感字段。

## 来源与维护

- 权威定义位于私有服务端仓库 `wfnexus-server/src/public-api/`。
- `src/` 下的文件由服务端脚本生成，请不要在本仓库手动编辑：
  ```bash
  # 在 wfnexus-server 中
  pnpm api-schema:export
  pnpm api-schema:check
  ```
- 导出脚本只允许白名单内的公共模块，并对 `password`、`twoFactorSecret`、`backupCodes`、`sessionToken`、`rateLimit`、`permissions` 等内部字段做拦截检查。
- 账号、认证、安全、管理员等能力由 Web 端自行维护，不包含在该包中。

## 使用方式

```ts
import type { FissuresDto } from '@wfnexus/api-schema/fissures'
```

可用的子路径对应 `src/` 下的模块文件，例如 `worldstate`、`fissures`、`relics`、`codex`、`database`、`riven`、`crafting`、`planning`、`todos`、`library`、`community`、`market`、`messages`、`wiki`、`experience` 以及 `common`。

## 许可

BSD-3-Clause，详见仓库根目录 `LICENSE`。
