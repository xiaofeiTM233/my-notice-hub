# 数据模型

所有集合由 Mongoose 定义，位于 `lib/server/models/`。对外 JSON 一律 `id`（字符串），内部 `_id`（ObjectId）；时间统一 Unix 秒整数。

## 集合一览

| 集合 | 模型文件 | 用途 |
| :--- | :--- | :--- |
| `notices` | `notice.ts` | 文章/通知 |
| `media` | `media.ts` | 媒体（图片、附件） |
| `settings` | `setting.ts` | 单例配置（管理员密码、存储配置） |
| `import_jobs` | `import-job.ts` | 导入暂存（过程数据，2 小时 TTL） |
| `api_keys` | `api-key.ts` | API 密钥（只存摘要，明文只在创建时返回） |
| `channel_policies` | `channel-policy.ts` | 频道可见性覆盖策略 |

## notices

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `meta.type` | string | ✔ | 固定 `article` |
| `meta.channel` | string | ✔ | 频道名，字符串，不做集合引用 |
| `meta.priority` | enum | ✔ | `urgent / high / normal / low`，默认 `normal` |
| `meta.timestamp` | number | ✔ | 发布时间（秒），列表排序与时间筛选依据 |
| `content.title` | string | ✔ | ≤ 200 字 |
| `content.summary` | string | ✘ | 空则保存时自动取正文前 120 字 |
| `content.body` | string | ✘ | Markdown 或 HTML，原样存储 |
| `content.author` | object | ✘ | `{ name?, avatar? }`，`avatar` 为媒体 id |
| `content.cover` | string | ✘ | 媒体 id |
| `content.tags` | string[] | ✘ | 去重，最多 8 个 |
| `content.entities` | string[] | ✘ | 媒体 id 列表，即附件 |
| `interaction` | object | ✔ | `{ views: [], likes: [], comments: [] }`，接口不读写，默认空数组 |
| `extra` | Mixed | ✘ | 业务自定义 JSON，管理端可编辑 |

索引：`meta.timestamp`、`meta.channel + meta.timestamp`、`meta.priority + meta.timestamp`、`content.tags + meta.timestamp`。

不落库：`meta.status`、`meta.expirein`（本项目不处理），也不加 `createdAt/updatedAt`。

搜索：中文全文索引不可用，改为 `title/summary` 正则（转义后大小写不敏感）。数据量超过 10 万建议换 Atlas Search。

## media

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `type` | enum | ✔ | `base64 / url / r2 / vercel / webdav / edgeone` |
| `src` | string | ✔ | 适配器内部标识；仅 `url` 类型在媒体信息接口中返回原始外链地址，其余类型不下发 |
| `format` | string | ✔ | 小写扩展名，白名单见设置 |
| `name` | string | ✘ | 展示名 |
| `author` | object | ✘ | `{ name?, avatar? }` |
| `referer` | string | ✘ | 外链媒体经 `/api/media/{id}` 代理时附带的来源页，供校验 referer 的图床使用 |
| `hash` | string | ✘ | 内容指纹（SHA-256）：上传按字节、导入按图片字节计算，同一内容不同地址也复用同一条 |

索引：`type + _id`，`hash`（sparse）。

- 排序用 `_id` 倒序（ObjectId 含时间），不加 `createdAt`。
- 文件大小只在**上传响应**中返回，不落库。
- 删除前用 `content.cover / content.entities / content.author.avatar / content.body` 反查引用，命中返回 409 与引用列表，`?force=1` 可强制删除。

## settings

`_id` 固定为字符串 `singleton`。

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `admin.username` | string | 默认 `admin` |
| `admin.passwordHash` / `admin.passwordSalt` | string | scrypt（N=16384, r=8, p=1），16 字节盐 |
| `admin.passwordUpdatedAt` | number | 秒 |
| `admin.sessionVersion` | number | 改密后 +1，旧 JWT 立即失效 |
| `media.type` | enum | 默认 `base64` |
| `media.maxUploadSize` | number | 默认 4 MiB（Vercel 请求体上限） |
| `media.allowedFormats` | string[] | 默认 png/jpg/jpeg/webp/gif/svg/pdf/zip/docx/xlsx/mp4 |
| `media.proxy.enabled` | boolean | 外部图片反代开关，默认 `false` |
| `media.proxy.baseUrl` | string | Worker 地址，例如 `https://cacher.example.workers.dev` |
| `media.proxy.pathPrefix` | string | 反代路径前缀，默认 `/cache/` |
| `media.vercelToken` 等凭证字段 | string | 按类型取用；接口只回 `set + 末四位掩码` |
| `autoImport.enabled` | boolean | 是否参与每日定时导入，默认 `false` |
| `autoImport.adapters` | string[] | 参与的远程适配器 id，默认空 |
| `autoImport.limit` | number | 单次每来源最多处理条数，默认 30，上限 200 |
| `autoImport.duplicate` | enum | `skip / overwrite`，默认 `skip` |
| `autoImport.lockAt` | number | 运行锁时间戳，5 分钟 TTL，仅用于防止定时与手动并发 |
| `access.defaultChannelVisibility` | enum | 未单独配置频道的默认可见性，`public / restricted`，默认 `public` |

初始化：首次登录请求发现文档缺失时由 `lib/server/bootstrap.ts` 的 `ensureSetting()` 写入该文档。默认密码在 `lib/shared/constants.ts` 的 `DEFAULT_ADMIN_PASSWORD`，可用环境变量 `ADMIN_INIT_PASSWORD` 覆盖；已有文档时不会覆盖密码。**首次登录后请立即在「设置 → 账号」修改。**

## api_keys

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `name` | string | 展示名，≤ 60 字 |
| `prefix` | string | 密钥前 12 位，仅用于列表展示 |
| `hash` | string | 明文密钥的 SHA-256 摘要，唯一索引 |
| `permission` | enum | `read / write`，只读密钥不能调用写工具 |
| `channelMode` | enum | `all / public / custom` |
| `channels` | string[] | `custom` 模式下的频道白名单 |
| `enabled` | boolean | 停用后立即失效，默认 `true` |
| `expiresAt` | number | 秒；缺省表示永不过期 |
| `lastUsedAt` | number | 最近使用时间，写入有 60 秒节流 |
| `createdAt` / `updatedAt` | number | 秒 |

明文密钥格式 `nhk_<base64url>`，不落库；原始密钥只在创建响应里返回一次。

## channel_policies

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `channel` | string | 频道名，唯一索引 |
| `visibility` | enum | `public / restricted` |

未命中策略的频道回落到 `settings.access.defaultChannelVisibility`。

## import_jobs

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `adapter` | string | 适配器 id |
| `filename` / `mime` / `size` | string / string / number | 上传文件信息 |
| `status` | enum | `parsed / committed` |
| `total` / `validCount` / `invalidCount` | number | 统计 |
| `invalid` | array | `{ index, path, message }`，最多 200 条 |
| `payload` | Mixed[] | 已通过 Zod 的待写入数据 |
| `createdAt` / `expiresAt` | Date | TTL 索引 `expireAfterSeconds: 0`，2 小时过期 |

暂存落库而非内存：Vercel 无实例亲和，预览与确认可能落在不同实例。

## 字段映射与裁剪

- `toId(doc)` = `String(_id)`；入口先用 `^[0-9a-fA-F]{24}$` 校验，非法直接 400。
- 列表 DTO 不含 `body / extra / interaction`；详情 DTO 含 `body / entities / attachments`，不含 `interaction`。
- 公开详情：`bodyFormat` 为 `html` 时，正文经 `sanitize-html` 白名单净化后返回；管理端返回原始正文供编辑器使用。
- 媒体 DTO 给 `{ id, type, format, name, author, url, src? }`，`url` 恒为 `/api/media/{id}`；`src` 仅在 `type=url` 时返回。
