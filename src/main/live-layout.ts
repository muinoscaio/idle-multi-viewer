import type { LiveLayoutMode, LivePanelRect } from '../shared/lives';

export const LIVES_TOOLBAR_HEIGHT = 44;

interface LiveLayoutParams {
  width: number;
  height: number;
  topOffset: number;
  bottomOffset?: number;
  panelHeaderHeight: number;
  channelIds: string[];
  layoutMode: LiveLayoutMode;
  focusedChannelId: string | null;
}

export function computeLivePanelRects(params: LiveLayoutParams): LivePanelRect[] {
  const { channelIds, layoutMode, focusedChannelId } = params;
  const width = Math.max(0, Math.floor(params.width));
  const top = Math.max(0, Math.floor(params.topOffset));
  const bottom = Math.max(0, Math.floor(params.bottomOffset ?? 0));
  const height = Math.max(0, Math.floor(params.height - top - bottom));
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

  // Hidden (background-only) mode: no video views drawn on screen;
  // streams continue running silently in the background with status cards in the UI.
  if (layoutMode === 'hidden') {
    return [];
  }

  const gap = Math.min(6, width, height);

  if (layoutMode === 'mini') {
    // Mini Cantinho: ultra-compact tiles tucked neatly into the bottom-right corner
    // (show up to 6 mini previews while any additional streams keep running in background).
    const visible = channelIds.slice(0, 6);
    const count = visible.length;
    const margin = Math.min(12, Math.floor(width / 20), Math.floor(height / 20));
    const usableW = Math.max(0, width - margin * 2);
    const usableH = Math.max(0, height - margin * 2);

    const maxCols = count <= 2 ? count : count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / maxCols);
    const tileW = Math.min(340, Math.max(240, Math.floor((usableW - gap * (maxCols - 1)) / maxCols)));
    const tileH = Math.min(220, Math.max(170, Math.floor((usableH - gap * (rows - 1)) / rows)));
    const finalW = Math.min(tileW, Math.floor((usableW - gap * (maxCols - 1)) / maxCols));
    const finalH = Math.min(tileH, Math.floor((usableH - gap * (rows - 1)) / rows));

    const totalGridW = maxCols * finalW + gap * (maxCols - 1);
    const totalGridH = rows * finalH + gap * (rows - 1);
    const startX = Math.max(margin, width - margin - totalGridW);
    const startY = Math.max(margin, height - margin - totalGridH);

    const rects: LivePanelRect[] = [];
    for (let index = 0; index < count; index += 1) {
      const col = index % maxCols;
      const row = Math.floor(index / maxCols);
      const x = startX + col * (finalW + gap);
      const y = startY + row * (finalH + gap);
      rects.push(rect(visible[index], x, y, finalW, finalH));
    }
    return rects;
  }

  // Full Grid mode fills all available area cleanly for any number of open streams
  const visible = channelIds;
  const count = visible.length;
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

  const cols = count <= 4 ? 2 : count <= 6 ? 3 : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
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
