import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // 允许局域网与 127.0.0.1 访问开发服务器，避免 hydration 资源被跨域拦截。
  allowedDevOrigins: ['127.0.0.1', '192.168.2.2'],
  cacheComponents: true,
  partialPrefetching: true,
  // 媒体统一经 /api/media/{id} 暴露，对 next/image 属于本地路径，不需要 remotePatterns。
  images: {
    formats: ['image/webp'],
    qualities: [75],
    // 上游图片的 Cache-Control 只有 1 小时，这里提高优化结果的复用时间。
    minimumCacheTTL: 86400,
    localPatterns: [{ pathname: '/api/media/**' }],
    // SVG 不做位图转换，但允许封面直出；附件化并禁用脚本降低风险。
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
