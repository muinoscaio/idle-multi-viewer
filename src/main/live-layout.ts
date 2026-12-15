import type { LiveLayoutMode, LivePanelRect } from '../shared/lives';

export const LIVES_TOOLBAR_HEIGHT = 44;

interface LiveLayoutParams {
  width: number;
  height: number;
  topOffset: number;
  panelHeaderHeight: number;
  channelIds: string[];
  layoutMode: LiveLayoutMode;
  focusedChannelId: string | null;
}

export function computeLivePanelRects(params: LiveLayoutParams): LivePanelRect[] {
  const { channelIds, layoutMode, focusedChannelId } = params;
  const width = Math.max(0, Math.floor(params.width));
  const top = Math.max(0, Math.floor(params.topOffset));
  const height = Math.max(0, Math.floor(params.height - top));
  const headerHeight = Math.max(0, Math.floor(params.panelHeaderHeight));

  if (channelIds.length === 0 || width === 0 || height === 0) return [];

  const rect = (
    channelId: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): LivePanelRect => ({
    channelId,
    x,
    y: top + y,
    width: Math.max(0, w),
    height: Math.max(0, h),
    headerHeight,
  });

  if (focusedChannelId !== null && channelIds.includes(focusedChannelId)) {
    return [rect(focusedChannelId, 0, 0, width, height)];
  }

  const visible = channelIds.slice(0, 6);
  const count = visible.length;
  const gap = Math.min(4, width, height);

  if (layoutMode === 'pocket') {
    // Pocket mode keeps compact tiles (smaller footprint even with 1–2 streams open)
    // so users can keep multiple muted streams running lightly and still click chat or expand.
    const cols = count <= 2 ? Math.max(2, count) : count <= 4 ? 2 : 3;
    const rows = count <= 2 ? 2 : 2;
    const tileW = Math.floor((width - gap * (cols - 1)) / cols);
    const tileH = Math.floor((height - gap * (rows - 1)) / rows);

    if (count === 1) {
      const pocketW = Math.min(width, Math.max(420, Math.min(620, tileW)));
      const pocketH = Math.min(height, Math.max(300, Math.min(400, tileH)));
      const x = Math.floor((width - pocketW) / 2);
      const y = Math.floor(Math.min(24, Math.max(0, (height - pocketH) / 4)));
      return [rect(visible[0], x, y, pocketW, pocketH)];
    }

    if (count === 2) {
      const pocketH = Math.min(height, Math.max(320, Math.min(440, tileH)));
      const y = Math.floor(Math.min(20, Math.max(0, (height - pocketH) / 4)));
      return [
        rect(visible[0], 0, y, tileW, pocketH),
        rect(visible[1], tileW + gap, y, width - (tileW + gap), pocketH),
      ];
    }

    const rects: LivePanelRect[] = [];
    for (let index = 0; index < count; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = col * (tileW + gap);
      const y = row * (tileH + gap);
      const w = col === cols - 1 ? width - x : tileW;
      const h = row === rows - 1 ? height - y : tileH;
      rects.push(rect(visible[index], x, y, w, h));
    }
    return rects;
  }

  // Full Grid mode fills all available area cleanly
  if (count === 1) {
    return [rect(visible[0], 0, 0, width, height)];
  }
  if (count === 2) {
    const halfW = Math.floor((width - gap) / 2);
    return [
      rect(visible[0], 0, 0, halfW, height),
      rect(visible[1], halfW + gap, 0, width - (halfW + gap), height),
    ];
  }

  const cols = count <= 4 ? 2 : 3;
  const rows = 2;
  const colW = Math.floor((width - gap * (cols - 1)) / cols);
  const rowH = Math.floor((height - gap * (rows - 1)) / rows);

  const rects: LivePanelRect[] = [];
  for (let index = 0; index < count; index += 1) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = col * (colW + gap);
    const y = row * (rowH + gap);
    const w = col === cols - 1 ? width - x : colW;
    const h = row === rows - 1 ? height - y : rowH;
    rects.push(rect(visible[index], x, y, w, h));
  }
  return rects;
}
