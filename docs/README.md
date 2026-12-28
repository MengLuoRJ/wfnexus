# 文档

公开文档位于本目录，若与源码注释或 `app-web/README.md`、`app-desktop/README.md` 不一致，请以实际代码为准并欢迎提交 PR 修正。

- [仓库说明](../README.md)：项目定位、目录结构与常用命令
- [English README](../README.english.md)：English project overview, setup and contribution links
- [Web 端开发说明](../app-web/README.md)：环境变量、开发代理与构建
- [桌面端说明](../app-desktop/README.md)：桌面端功能与使用
- [桌面端架构](../app-desktop/docs/architecture.md) / [构建与发布](../app-desktop/docs/building.md)：Electron 架构、打包与本地联调
- [公共 API 契约](../packages/api-schema/README.md)：类型包来源与使用方式
- [Nginx 站点配置](../deploy/nginx/wfnexus-web.conf)：Web 静态站点配置模板
- [贡献指南](../CONTRIBUTING.md)、[行为准则](../CODE_OF_CONDUCT.md)、[安全政策](../SECURITY.md)

## 架构概览

- `app-web` 是 Vue 3 + Vite + Pinia + Vue Router + Tailwind CSS 4 + Nuxt UI 4 构建的单页应用，构建产物为纯静态文件（`app-web/dist`），由 Nginx 直接托管，不使用容器。
- 所有业务数据通过 axios 请求 `VITE_API_URL` 指向的 WFNexus API；`packages/api-schema` 仅提供请求/响应的公共 TypeScript 类型。
- 账号、认证、安全与管理员 API 封装保留在 `app-web/src/api/` 本地；其余公共模块的类型从 `@wfnexus/api-schema/<module>` 引入并重新导出，保持历史引用兼容。
- 公开只读内容（世界状态、裂隙、圣装、法典、资料库、紫卡、铸造、共建 Wiki 阅读）不要求登录；市场、社区发布、经验/签到、个人空间写入以及共建资料编辑需要登录。
- 本地模式与登录后数据按服务器资料空间（`global` / `cn`）隔离存储与同步。
- 官方 Warframe 素材位于 `app-web/public/`，不纳入 BSD-3-Clause 许可，详见 `app-web/public/NOTICE.md`。

## 不在本仓库的范围

WFNexus API 服务端、移动端及服务端部署配置为私有项目，不在此仓库维护；`deploy/` 仅包含公开的 Nginx 静态站点配置模板。
