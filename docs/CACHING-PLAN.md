# 缓存优化方案

> 状态：第一阶段（外部图片反代）已实现；其余阶段待实施。

## 0. 结论

首页不会一次性拉取全部帖子：默认 `pageSize=12`，上限 60，列表接口只返回摘要字段。线上实测的慢主要来自跨境网络、客户端 hydration 后的三次 API 往返，以及外链图片每次回源，不是列表数据量。

本方案保持现有约束不变：

- 页面仍是纯客户端取数，不直接引用 `lib/server/**`。
- 不把外部图片转存到 R2、Vercel Blob 或其他对象存储。
- `type=url` 媒体继续使用原始外链；通过 Cloudflare Worker 反代在边缘缓存。
- 后台设置默认关闭反代，按站点逐个启用，可随时回滚。

## 1. 线上基线

以下数据来自 `https://notice.02000721.xyz` 与本地生产构建的实测，用于判断优化收益：

| 项目 | 实测 |
| :--- | :--- |
| 首页 HTML | 约 206 KB，其中内联 antd CSS 约 163 KB；Vercel Edge 缓存命中 |
| 首页 TTFB | 多次采样 0.77–4.34 s |
| 静态 JS/CSS | 单个 13–38 KB 文件 TTFB 0.8–2.8 s |
| 首屏数据 | hydration 后约 2.06 s 才发三个 API，数据约 2.9 s 才出现 |
| `/api/notices` | 服务端 `tookMs` 约 210 ms，浏览器/curl 总耗时约 0.8–2.0 s |
| 函数区域 | 响应头 `X-Vercel-Id: sin1::iad1`，边缘在新加坡、函数在美东 |
| 外部图片 | 首屏 9 张不同封面约 1 MB，单张回源 1–2.3 s，浏览器缓存 1 小时 |

## 2. 第一阶段：外部图片反代

### 2.1 配置

后台「设置 → 媒体存储 → 外部图片反代」新增：

- `media.proxy.enabled`：是否启用，默认 `false`。
- `media.proxy.baseUrl`：Worker 地址，例如 `https://cacher.example.workers.dev`。
- `media.proxy.pathPrefix`：命中路径，默认 `/cache/`，需与 Worker 的 `CACHE_PATH_PREFIX` 一致。

配置保存在 `Setting` 单例文档，`GET /api/admin/settings` 直接回显地址，不做掩码；它不是密钥。

### 2.2 请求流程

`GET /api/media/{id}` 命中以下条件时返回 `302`：

- 媒体 `type === 'url'`。
- 不是 `?download=1` 下载请求。
- 媒体没有 `referer`。
- 反代已启用且地址合法。

`Location` 为 `baseUrl + pathPrefix + media.src`，例如：

```text
https://cacher.example.workers.dev/cache/https://upstream.example/cover.webp
```

浏览器随后直接向 Cloudflare Worker 请求，缓存命中时不再经过 Vercel 函数。302 本身只缓存 5 分钟（浏览器）/10 分钟（边缘），方便改配置后快速回滚。

### 2.3 为什么跳过带 `referer` 的媒体

`my-cf-cacher` 的 Worker 只做 `fetch(imageUrl)`，不会转发我们媒体记录里的 `referer`。带防盗链校验的图床（例如 GameKee）经过 Worker 会 403，因此这类媒体继续走 `/api/media/{id}` 的原代理路径，避免破图。后续如果 Worker 支持自定义请求头，再放开该限制。

### 2.4 影响面

- 不需要改动 `NoticeSummaryDto`、`NoticeDetailDto`、正文 HTML 或前端 `MediaImage`。
- 下载链接、非 `url` 媒体、未启用反代的站点完全沿用原逻辑。
- Worker 默认 `CACHE_TTL` 为 10 年；上游图片如果原地换图，反代可能长期返回旧图。需要按图片来源选择合适的 TTL，或清理 Cloudflare 缓存。
- 302 的 `Location` 会暴露原始外链地址；这些媒体本来就是公开图片，不涉及鉴权信息。

## 3. 第二阶段：公开 API 缓存

当前公开 API 的响应是 `Cache-Control: max-age=0, must-revalidate`，Vercel Edge 每次 MISS，三个请求都会进入函数并访问 MongoDB。计划：

1. 对 `listNotices`、`getChannelStats`、`getTagStats` 增加 `use cache` 包装，参数进入缓存键，`cacheLife` 建议 30–60 秒。
2. 在公告写入、批量删除、导入提交后调用 `revalidateTag`，避免后台改完前台长时间不更新。
3. 公开 GET 响应补 `Cache-Control: public, max-age=0, s-maxage=60, stale-while-revalidate=300`，让 Vercel Edge 在短窗口内直接返回。
4. 管理接口不参与缓存。
5. 配合 `Link rel="preload" as="fetch"` 提前发起首屏三个请求，让 HTML 解析阶段就开始等待数据，而不是等 hydration。

预期：重复访问不再触发函数与数据库；首屏数据等待时间主要取决于边缘网络，而不是三次函数执行。

## 4. 第三阶段：部署区域与链路

代码优化不能消除跨境延迟。需要单独确认：

- MongoDB 的实际区域，尽量让 Vercel 函数与数据库同区域。
- 当前函数在 `iad1`，用户和边缘在 `sin1`；若数据库允许，优先把函数迁到 `sin1` 或香港节点。
- 中国大陆用户如果仍是 2–4 秒 TTFB，考虑 Cloudflare 代理、香港节点或国内主机；这属于部署层决策，不在本仓库代码内自动完成。

## 5. 第四阶段：低风险细节

- `SessionProvider` 只在后台布局挂载，公开页不再请求 `/api/auth/session`。
- 筛选和分页的 URL 更新改用 `window.history.replaceState`，避免每次点击都触发一次 RSC 导航。
- 评估内联 antd CSS 的体积；如果首帧仍被 163 KB 内联样式拖慢，再单独做样式抽取。

## 6. 验证清单

- 后台设置页能保存并回显反代配置。
- `GET /api/media/{url-id}` 在反代开启时返回 302，`Location` 指向 Worker。
- `GET /api/media/{url-id}?download=1` 仍返回文件字节。
- 带 `referer` 的媒体仍走原代理且图片可正常显示。
- 关闭反代后立即恢复原有 200 字节流响应。
- 运行 `npm run typecheck`、`npm run lint`，并用真实浏览器检查图片网络请求落在 Worker 域名。