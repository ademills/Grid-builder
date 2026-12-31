import { useState, useMemo, useCallback } from 'react';
import { expandToGroups } from '../utils/groups';
import { vectorBounds } from '../utils/meanderBlocks';
import { pickAsset } from '../utils/mix';
import { suits } from '../shapes/blocks';

// Another shape for a block, at the size it is now; null if there's none.
function otherShape(block, assets) {
  const fit = assets.filter(a => suits(block, a));
  const others = fit.filter(a => a.id !== block.assetId);
  const from = others.length ? others : fit;
  return from.length ? pickAsset(from, Math.random()) : null;
}

// Even-odd ray test against a polygon of { x, y } points.
export function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function useSelection({
  placedBlocks, setPlacedBlocks,
  gridComputed, viewTransform,
  activeAssets, colorMode,
  pushHistory, syncHistorySize,
  reshape, // (block, asset) → the block showing that shape
}) {
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [contextMenu, setContextMenu] = useState(null);

  const selectedBlocks = useMemo(
    () => placedBlocks.filter(b => selectedIds.has(b.id)),
    [placedBlocks, selectedIds]
  );

  const handleSelectBlock = useCallback((id, addToSelection) => {
    setSelectedIds(prev => {
      if (addToSelection) {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
      }
      return new Set([id]);
    });
  }, []);

  const handleDeselectAll = useCallback(() => setSelectedIds(new Set()), []);

  const handleOpenContextMenu = useCallback((block, x, y) => {
    setSelectedIds(prev => prev.has(block.id) ? prev : new Set([block.id]));
    setContextMenu({ block, x, y });
  }, []);

  const handleContextRefresh = useCallback(() => {
    if (!contextMenu) return;
    const id = contextMenu.block.id;
    pushHistory(placedBlocks, { label: 'Shuffle Colours' });
    setPlacedBlocks(prev => prev.map(b => {
      if (b.id !== id || b.colorLocked) return b;
      if (colorMode === 'random') return { ...b, colorSeed: Math.floor(Math.random() * 0x80000000) };
      return { ...b, colorOffset: (b.colorOffset ?? 0) + 1 };
    }));
    syncHistorySize();
  }, [contextMenu, colorMode, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleContextRandomise = useCallback(() => {
    if (!contextMenu || !activeAssets.length) return;
    const id = contextMenu.block.id;
    const pick = otherShape(contextMenu.block, activeAssets);
    if (!pick) return;
    pushHistory(placedBlocks, { label: 'Random Shape' });
    setPlacedBlocks(prev => prev.map(b =>
      b.id === id ? {
        ...reshape(b, pick),
        colorSeed: Math.floor(Math.random() * 0x80000000),
        colorOffset: 0,
      } : b
    ));
    syncHistorySize();
  }, [contextMenu, activeAssets, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize, reshape]);

  const handleContextToggleLock = useCallback(() => {
    if (!contextMenu) return;
    const id = contextMenu.block.id;
    pushHistory(placedBlocks, { label: 'Lock Colours' });
    setPlacedBlocks(prev => prev.map(b =>
      b.id === id ? { ...b, colorLocked: !b.colorLocked } : b
    ));
    syncHistorySize();
  }, [contextMenu, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleContextDelete = useCallback(() => {
    if (!contextMenu) return;
    const id = contextMenu.block.id;
    pushHistory(placedBlocks, { label: 'Delete' });
    setPlacedBlocks(prev => prev.filter(b => b.id !== id));
    setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
    syncHistorySize();
  }, [contextMenu, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleMarqueeSelect = useCallback(({ x1, y1, x2, y2 }) => {
    if (!gridComputed) return;
    const { cellSize, gridOriginX, gridOriginY } = gridComputed;
    const { x: panX, y: panY, scale } = viewTransform;
    const svgX1 = (x1 - panX) / scale;
    const svgY1 = (y1 - panY) / scale;
    const svgX2 = (x2 - panX) / scale;
    const svgY2 = (y2 - panY) / scale;
    const hits = placedBlocks.filter(b => {
      if (b.hidden || b.locked) return false; // see Layers panel
      const box = { x: gridOriginX + b.gridCol * cellSize, y: gridOriginY + b.gridRow * cellSize, w: b.cols * cellSize, h: b.rows * cellSize };
      // Vector blocks (Meander strands) span the whole grid; use the strand's own bounds.
      const { x: bx, y: by, w: bw, h: bh } = b.type === 'vector' ? vectorBounds(b, box) : box;
      return bx < svgX2 && bx + bw > svgX1 && by < svgY2 && by + bh > svgY1;
    });
    setSelectedIds(expandToGroups(hits.map(b => b.id), placedBlocks));
  }, [gridComputed, viewTransform, placedBlocks]);

  // Lasso (Q): shapes whose centre is inside the drawn loop (artboard px).
  // op: 'replace' | 'add' | 'subtract'.
  const handleLassoSelect = useCallback((points, op = 'replace') => {
    if (!gridComputed || points.length < 3) return;
    const { cellSize, gridOriginX, gridOriginY } = gridComputed;
    const hits = placedBlocks.filter(b => {
      if (b.hidden || b.locked || b.type === 'wireframe') return false;
      const box = { x: gridOriginX + b.gridCol * cellSize, y: gridOriginY + b.gridRow * cellSize, w: b.cols * cellSize, h: b.rows * cellSize };
      const { x, y, w, h } = b.type === 'vector' ? vectorBounds(b, box) : box;
      return pointInPolygon(x + w / 2, y + h / 2, points);
    });
    const ids = expandToGroups(hits.map(b => b.id), placedBlocks);
    setSelectedIds(prev => {
      if (op === 'add') return new Set([...prev, ...ids]);
      if (op === 'subtract') return new Set([...prev].filter(id => !ids.has(id)));
      return ids;
    });
  }, [gridComputed, placedBlocks]);

  // Select › Inverse: every visible, unlocked shape not selected now.
  const handleSelectInverse = useCallback(() => {
    setSelectedIds(prev => new Set(placedBlocks
      .filter(b => !prev.has(b.id) && !b.hidden && !b.locked && b.type !== 'wireframe')
      .map(b => b.id)));
  }, [placedBlocks]);

  const handleDeleteSelected = useCallback(() => {
    pushHistory(placedBlocks, { label: 'Delete' });
    setPlacedBlocks(prev => prev.filter(b => !selectedIds.has(b.id) || b.locked));
    setSelectedIds(new Set());
    syncHistorySize();
  }, [selectedIds, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleRefreshSelected = useCallback(() => {
    pushHistory(placedBlocks, { label: 'Shuffle Colours' });
    setPlacedBlocks(prev => prev.map(b => {
      if (!selectedIds.has(b.id) || b.colorLocked) return b;
      if (colorMode === 'random') return { ...b, colorSeed: Math.floor(Math.random() * 0x80000000) };
      return { ...b, colorOffset: (b.colorOffset ?? 0) + 1 };
    }));
    syncHistorySize();
  }, [selectedIds, colorMode, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleRandomiseSelected = useCallback(() => {
    if (!activeAssets.length) return;
    pushHistory(placedBlocks, { label: 'Random Shape' });
    setPlacedBlocks(prev => prev.map(b => {
      if (!selectedIds.has(b.id) || b.colorLocked) return b;
      const pick = otherShape(b, activeAssets);
      if (!pick) return b;
      return {
        ...reshape(b, pick),
        colorSeed: Math.floor(Math.random() * 0x80000000),
        colorOffset: 0,
      };
    }));
    syncHistorySize();
  }, [selectedIds, activeAssets, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize, reshape]);

  const handleFlipH = useCallback(() => {
    if (!gridComputed) return;
    pushHistory(placedBlocks, { label: 'Flip Layout Horizontally' });
    setPlacedBlocks(prev => prev.map(b => ({
      ...b,
      gridCol: gridComputed.cols - b.gridCol - b.cols,
    })));
    syncHistorySize();
  }, [gridComputed, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleFlipV = useCallback(() => {
    if (!gridComputed) return;
    pushHistory(placedBlocks, { label: 'Flip Layout Vertically' });
    setPlacedBlocks(prev => prev.map(b => ({
      ...b,
      gridRow: gridComputed.rows - b.gridRow - b.rows,
    })));
    syncHistorySize();
  }, [gridComputed, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleToggleLockSelected = useCallback(() => {
    const allLocked = [...selectedIds].every(id => {
      const b = placedBlocks.find(bl => bl.id === id);
      return b?.colorLocked;
    });
    pushHistory(placedBlocks, { label: 'Lock Colours' });
    setPlacedBlocks(prev => prev.map(b =>
      selectedIds.has(b.id) ? { ...b, colorLocked: !allLocked } : b
    ));
    syncHistorySize();
  }, [selectedIds, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const handleSwapSelected = useCallback((asset) => {
    pushHistory(placedBlocks, { label: 'Swap Shape' });
    setPlacedBlocks(prev => {
      let result = prev;
      for (const id of selectedIds) {
        const block = result.find(b => b.id === id);
        if (!block) continue;
        // A scaled shape stays that size, if the new one can fill it.
        const keep = suits(block, asset);
        const newCols = keep ? block.cols : asset.cols ?? block.cols;
        const newRows = keep ? block.rows : asset.rows ?? block.rows;
        const overlapIds = new Set(
          result
            .filter(b =>
              b.id !== id &&
              b.gridCol < block.gridCol + newCols && b.gridCol + b.cols > block.gridCol &&
              b.gridRow < block.gridRow + newRows && b.gridRow + b.rows > block.gridRow
            )
            .map(b => b.id)
        );
        result = result
          .filter(b => !overlapIds.has(b.id))
          .map(b => b.id === id ? {
            ...reshape({ ...b, cols: newCols, rows: newRows }, asset),
            colorSeed: Math.floor(Math.random() * 0x80000000),
            colorOffset: 0,
          } : b);
      }
      return result;
    });
    syncHistorySize();
  }, [selectedIds, placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize, reshape]);

  return {
    selectedIds, setSelectedIds,
    selectedBlocks,
    contextMenu, setContextMenu,
    handleSelectBlock,
    handleDeselectAll,
    handleOpenContextMenu,
    handleContextRefresh,
    handleContextRandomise,
    handleContextToggleLock,
    handleContextDelete,
    handleMarqueeSelect,
    handleLassoSelect,
    handleSelectInverse,
    handleDeleteSelected,
    handleRefreshSelected,
    handleRandomiseSelected,
    handleFlipH,
    handleFlipV,
    handleToggleLockSelected,
    handleSwapSelected,
  };
}
