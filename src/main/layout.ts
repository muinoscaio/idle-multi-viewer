import type { LayoutMode, PanelRect } from '../shared/types';

export const TOP_BAR_HEIGHT = 44;
export const BOTTOM_BAR_HEIGHT = 36;
export const PANEL_HEADER_HEIGHT = 32;

interface LayoutParams {
  width: number;
  height: number;
  topBarHeight: number;
  bottomBarHeight?: number;
  panelHeaderHeight: number;
  profileIds: string[];
  layoutMode: LayoutMode;
  focusedProfileId: string | null;
}

export function computePanelRects(params: LayoutParams): PanelRect[] {
  const { profileIds, layoutMode, focusedProfileId } = params;
  const width = Math.max(0, Math.floor(params.width));
  const top = Math.floor(params.topBarHeight);
  const bottom = Math.max(0, Math.floor(params.bottomBarHeight ?? 0));
  const height = Math.max(0, Math.floor(params.height - top - bottom));
  const headerHeight = Math.max(0, Math.floor(params.panelHeaderHeight));
  const panel = (profileId: string, x: number, y: number, w: number, h: number): PanelRect =>
    ({ profileId, x, y: top + y, width: w, height: h, headerHeight });

  if (profileIds.length === 0) return [];
  if (focusedProfileId !== null && profileIds.includes(focusedProfileId)) {
    return [panel(focusedProfileId, 0, 0, width, height)];
  }
  if (layoutMode === 'single-full') {
    return [panel(profileIds[0], 0, 0, width, height)];
  }
  if (layoutMode === 'single-quadrant') {
    const w = Math.floor(width / 2);
    const h = Math.floor(height / 2);
    return [panel(profileIds[0], Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h)];
  }

  const columnGap = Math.min(2, width);
  const rowGap = Math.min(2, height);
  const leftWidth = Math.floor((width - columnGap) / 2);
  const rightX = leftWidth + columnGap;
  const topHeight = Math.floor((height - rowGap) / 2);
  const bottomY = topHeight + rowGap;
  const bottomHeight = height - bottomY;
  const grid = [
    [0, 0, leftWidth, topHeight],
    [rightX, 0, width - rightX, topHeight],
    [0, bottomY, leftWidth, bottomHeight],
    [rightX, bottomY, width - rightX, bottomHeight],
  ] as const;

  if (profileIds.length === 3 && (layoutMode === 'three-wide' || layoutMode === 'three-centered')) {
    const bottomWidth = layoutMode === 'three-wide' ? width : Math.floor(width / 2);
    return [
      panel(profileIds[0], ...grid[0]),
      panel(profileIds[1], ...grid[1]),
      panel(profileIds[2], Math.floor((width - bottomWidth) / 2), bottomY, bottomWidth, bottomHeight),
    ];
  }

  if (profileIds.length > 4) {
    const capped = profileIds.slice(0, 8);
    const cols = capped.length <= 6 ? 3 : 4;
    const rows = 2;
    const colGap = Math.min(2, width);
    const rowGap = Math.min(2, height);
    const totalColGap = colGap * (cols - 1);
    const totalRowGap = rowGap * (rows - 1);
    const cellW = Math.floor((width - totalColGap) / cols);
    const cellH = Math.floor((height - totalRowGap) / rows);
    return capped.map((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * (cellW + colGap);
      const y = row * (cellH + rowGap);
      const w = col === cols - 1 ? width - x : cellW;
      const h = row === rows - 1 ? height - y : cellH;
      return panel(id, x, y, w, h);
    });
  }

  return profileIds.slice(0, grid.length).map((id, index) => {
    const [x, y, w, h] = grid[index];
    return panel(id, x, y, w, h);
  });
}
