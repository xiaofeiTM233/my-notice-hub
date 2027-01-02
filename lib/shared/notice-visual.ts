// lib/shared/notice-visual.ts

const TONE_COUNT = 6

// 频道没有配置图标时取首字符作为封面与头像的字形。
export function channelGlyph(channel: string): string {
  const trimmed = channel.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '·'
}

// 按频道名做稳定散列，同一频道始终落到同一组渐变，避免刷新后配色跳变。
export function channelTone(channel: string): number {
  let hash = 0
  for (let index = 0; index < channel.length; index += 1) {
    hash = (hash * 31 + channel.charCodeAt(index)) >>> 0
  }
  return (hash % TONE_COUNT) + 1
}
