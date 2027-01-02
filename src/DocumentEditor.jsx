import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Canvas } from './components/Canvas';
import { ContextMenu } from './components/ContextMenu';
import { Inspector } from './shell/Inspector';
import { MODE_REGISTRY } from './modes/registry';
import { EditorContext } from './editor/EditorContext';
import { ExportDialog, ExportProgress, ShortcutsDialog } from './editor/Dialogs';
import { RecolourDialog } from './editor/RecolourDialog';
import { ShapeCanvas } from './components/ShapeCanvas';
import { PlacedBlocks } from './components/PlacedBlocks';
import { Overlays } from './components/Overlays';
import { GuideLines, Rulers } from './components/RulersGuides';
import { useGuideDrag } from './hooks/useGuideDrag';
import { PRESETS, computeGrid, getValidCols, snapCols } from './gridPresets';
import { extractPalette } from './utils/kmeans';
import { composeKnotworkLayers, meanderLayoutSig } from './utils/knotworkCompose';
import { buildMeanderBlocks, carryGeneratedEdits, isMeanderBlock, vectorTransform, vectorAt } from './utils/meanderBlocks';
import { meanderLayoutOf, meanderRebuildLayout, meanderPartners, meanderStrandAt, isMeanderStrand, growMeanderStrands, addMeanderStrands } from './utils/meanderHand';
import { composeMeanderPlates } from './utils/meanderPlates';
import { LAYOUTS, computeGridMask, computeLayoutRegions, buildWireframeBlocks, wireframeRects } from './utils/layouts';
import { colorizeSvg, colorizeSvgByImage, buildColourRemap, applyColorTemperatureShift, findLayer } from './utils/colorize';
import { save as tauriSaveDialog } from '@tauri-apps/plugin-dialog';
import { invoke } from '@tauri-apps/api/core';
import { writeTextFile, writeFile } from '@tauri-apps/plugin-fs';
import { sampledColours, blockImageColours } from './utils/imageColours';
import { dressBlocks, mergeInput, refitBlocks, withShape, withArt, sizeOfFit, suits } from './shapes/blocks';
import { pathData, transform as transformContours } from './shapes/curves';
import { fillsAt, kindOf } from './shapes/geometry';
import { neckLines, neckPath } from './shapes/merge';
import { mergeBlocks } from './workers/mergeClient';
import { useMergedShapes } from './hooks/useMergedShapes';
import { assetById, allAssets, useAllAssets } from './utils/assetRegistry';
import { useHistory } from './hooks/useHistory';
import { runFillInWorker } from './workers/fillClient';
import { fillGrid, hashCell } from './utils/binPack';
import { pickAsset, weighAssets } from './utils/mix';
import { FILLS, FILLS_BY_ID } from './modes/gridBuilder/fills';
import { pickSurprise } from './modes/gridBuilder/surprise';
import { useDocumentStore } from './store/documentStore';
import { useLibraryStore } from './store/libraryStore';
import { isTauri } from './shell/fileIO';
import { runCommand } from './shell/commands';
import { useDocField, useDocId } from './store/useDocField';
import { useAppStore, PASTEBOARDS, PRESENT_BACKGROUNDS } from './store/appStore';
import { buildSwatchMap, resolvePins, blockColourBreakdown, blockSlotColours, dominantColour } from './utils/blockColours';
import { shapeTransform, unTransformUV, rotateBlock } from './utils/blockTransform';
import { slotAt } from './utils/slotCoverage';
import { useColorPalette } from './hooks/useColorPalette';
import { useSelection } from './hooks/useSelection';
import { groupMembers, groupBlocksTogether, ungroupBlocks, regroupCopies, listGroups } from './utils/groups';
import { planMove, moveLimits } from './utils/moveBlocks';
import { symmetricPoints, symmetricPlacements, normaliseSymmetry } from './utils/symmetry';
import { brushCells, brushOrigin, clampBrush } from './utils/brush';
import { resolveShapeStroke, strokeAttributes } from './utils/shapeStroke';
import { mulberry32 } from './utils/rng';
import { computeColourRegions, regionCellLists, regionDefaults } from './utils/regionFill';
import { useShapeStore } from './store/shapeStore';
import { usePresetStore, presetFields } from './store/presetStore';
import { surpriseValues } from './panels/schemaUtils';
import { MEANDER_SCHEMA } from './modes/meander/schema';
import { LINEWORK_GRID_SCHEMA, LINEWORK_LINES_SCHEMA, LINEWORK_LAYER_SCHEMA } from './modes/linework/schema';
import { SymmetryAxes, MoveGhost, BrushOutline, LassoPath, PlateGhost, CellPicks, ShapeBox } from './components/ToolOverlays';
import { silhouetteCoverage, silhouetteCells, silhouetteRaster } from './utils/silhouetteMask';
import { traceRings, rasterWord, rasterSize } from './utils/linework/traceMask';
import { tidySvg } from './utils/svgExport';
import { separations as separateInks } from './utils/separations';
import { plotterSvg } from './utils/plotter';
import { svgLength, toArt } from './utils/units';
import { withDpi } from './utils/printSize';
import { radialOn, radialSvg, wedgePoints, pointsToPath } from './utils/kaleidoscope';
import { composeLinework, lineworkGridCells, baseFrame as lineworkBaseFrame, CELL as LINEWORK_CELL, plateBoxes, plateOffsetFor } from './utils/linework/compose';
import { hitPlate, handlesOf, snapMove, snappedOffset, resizeBox } from './utils/linework/plateDrag';
import { isShapePlate, shapeMaskSettings, GEOMETRIC_SHAPES } from './utils/linework/shapeClip';
import { colourItems as lineworkColours } from './utils/linework/colour';
import { pathD, contoursBounds } from './utils/linework/geometry';
import { computeLineworkMask, layerMaskSettings } from './modes/linework/masks';
import { LINEWORK_PRESETS, mergeLineworkSettings, newPlate, fitPlates, platesFromShapes, updateLayers, refreshShapePlates } from './modes/linework/settings';
import { effectsActive, keepsGlow, paintsPage } from './effects/effectDefs';
import { exportTreated, MAX_TREATED_SIDE } from './treatments/exportTreatment';
import { useLiveTreatment } from './hooks/useLiveTreatment';
import './App.css';
import styles from './DocumentEditor.module.css';


// Replace fill="#rrggbb" and fill:#rrggbb in style attrs using a colour remap map.
function applyFillRemap(svgStr, remap) {
  if (!remap) return svgStr;
  return svgStr
    .replace(/fill="(#[0-9a-fA-F]{3,8})"/g, (m, c) => {
      const mapped = remap[c.toLowerCase()];
      return mapped ? `fill="${mapped}"` : m;
    })
    .replace(/(fill\s*:\s*)(#[0-9a-fA-F]{3,8})/g, (m, prefix, c) => {
      const mapped = remap[c.toLowerCase()];
      return mapped ? `${prefix}${mapped}` : m;
    });
}

// Loads an image src (data URL or file URL) into a downsized pixel buffer,
// used for palette extraction from the background image layer.
function loadImagePixels(src, maxSample = 512) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const ratio = Math.min(1, maxSample / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      resolve({ data, width: w, height: h });
    };
    img.onerror = reject;
    img.src = src;
  });
}

const FLAT_SVG_NS = 'http://www.w3.org/2000/svg';
const FLAT_SVG_EXPORT_UNIT = 500;

// Builds the assembled flat SVG element from placed blocks. Returns { svgEl, exportW, exportH }.
// Called from both handleExport (download) and handleExportSeparated (send to worker).
// `layer` selects which part of the composition to build:
//  - 'all'        — background + backdrop + blocks, with mix-blend-mode applied (default, used for SVG export)
//  - 'background' — background + backdrop only, no blocks
//  - 'shapes'     — blocks only, no background/backdrop, no blend-mode styling
// Splitting into layers lets raster export composite them with canvas
// globalCompositeOperation instead of relying on in-SVG mix-blend-mode,
// which avoids antialiasing seam artefacts at shape boundaries.
// Outlines (5.9) on an exported shape's painted elements. An inside outline
// is a doubled stroke clipped to the element itself.
const OUTLINE_TAGS = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline']);
function addOutline(g, outline, scale, idBase) {
  let n = 0;
  for (const el of [...g.querySelectorAll('*')]) {
    if (!OUTLINE_TAGS.has(el.localName) || el.closest('defs, clipPath, mask')) continue;
    const fill = el.style?.fill || el.getAttribute('fill');
    if (fill === 'none' || fill === 'transparent') continue;
    // Inline styles win over attributes (and the tidy pass keeps them), so clear them.
    for (const k of ['fill', 'stroke', 'stroke-width']) el.style?.removeProperty(k);
    for (const [k, v] of Object.entries(strokeAttributes(outline, FLAT_SVG_EXPORT_UNIT, scale))) el.setAttribute(k, v);
    if (outline.align === 'inside') {
      const clip = document.createElementNS(FLAT_SVG_NS, 'clipPath');
      clip.setAttribute('id', `${idBase}-${n++}`);
      const shape = el.cloneNode(false);
      for (const a of ['transform', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-miterlimit', 'fill', 'opacity', 'fill-opacity']) shape.removeAttribute(a);
      clip.appendChild(shape);
      el.parentNode.insertBefore(clip, el);
      el.setAttribute('clip-path', `url(#${clip.getAttribute('id')})`);
    }
  }
}

// Outside outlines on shapes drawn one by one: as on the canvas, every cell
// goes under every line, and every line under the shapes, so a shape's line
// isn't cut off by the next cell or drawn over the next shape. Moves the first
// element and the second's line out of the exported shape `g` into `under`.
function moveUnder(g, under) {
  const [cell, shape] = [...g.querySelectorAll('[paint-order="stroke"]')];
  const flat = (el) => { for (let e = el?.parentNode; e && e !== g; e = e.parentNode) if (e.hasAttribute('transform')) return false; return !!el; };
  const place = (el, into) => {
    const at = document.createElementNS(FLAT_SVG_NS, 'g');
    at.setAttribute('transform', g.getAttribute('transform'));
    at.appendChild(el);
    into.appendChild(at);
  };
  const split = (el, into) => {
    const line = el.cloneNode(true);
    line.setAttribute('fill', 'none');
    line.removeAttribute('paint-order');
    place(line, into);
    for (const a of [...el.attributes]) if (a.name.startsWith('stroke') || a.name === 'paint-order') el.removeAttribute(a.name);
  };
  if (!flat(cell)) return;
  split(cell, under.cellLines);
  place(cell, under.cells);
  if (flat(shape)) split(shape, under.lines);
}

function buildFlatSvgElement({
  placedBlocks, workArea, gridComputed, colorMode, activePalette, activeBgColors,
  canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled, colourRemap,
  backdropSrc, backdropSettings, blendMode, layer = 'all', includeWireframes = false, swatchMap, shapeStroke,
  merged = null, seams = false, paletteMix = null, looks = null,
}) {
  // Hidden layers (Layers panel) are left out of every export.
  placedBlocks = placedBlocks.filter(b => !b.hidden);
  const { width, height } = workArea;
  const { cellSize, gridOriginX, gridOriginY } = gridComputed;
  const unitPerPx = FLAT_SVG_EXPORT_UNIT / cellSize;
  const exportW = Math.round(width  * unitPerPx);
  const exportH = Math.round(height * unitPerPx);
  const exportMX = Math.round(gridOriginX * unitPerPx);
  const exportMY = Math.round(gridOriginY * unitPerPx);
  const parser = new DOMParser();
  const palette = activePalette;

  const flattenStyles = (doc) => {
    const root = doc.documentElement;
    const map = {};
    root.querySelectorAll('style').forEach(s => {
      for (const [, cls, fill] of (s.textContent || '').matchAll(
        /\.([^{,\s]+)[^{]*\{[^}]*\bfill\s*:\s*([^;}\s]+)/gs
      )) map[cls] = fill.trim();
    });
    if (!Object.keys(map).length) return;
    root.querySelectorAll('rect,circle,ellipse,path,polygon,polyline,line').forEach(el => {
      const cls = (el.getAttribute('class') || '').trim().split(/\s+/);
      const cssFill = cls.map(c => map[c]).find(v => v !== undefined);
      if (cssFill === undefined) return;
      const style = el.getAttribute('style') || '';
      if (!/\bfill\s*:/.test(style))
        el.setAttribute('style', `${style}${style ? ';' : ''}fill:${cssFill}`);
    });
    root.querySelectorAll('style').forEach(s => s.remove());
  };

  const out = document.createElementNS(FLAT_SVG_NS, 'svg');
  out.setAttribute('xmlns', FLAT_SVG_NS);
  out.setAttribute('width', String(width));
  out.setAttribute('height', String(height));
  out.setAttribute('viewBox', `0 0 ${exportW} ${exportH}`);
  if (layer === 'all' && blendMode && blendMode !== 'normal') {
    out.style.isolation = 'isolate';
  }

  if (layer !== 'shapes') {
  const bgRect = document.createElementNS(FLAT_SVG_NS, 'rect');
  bgRect.setAttribute('width', String(exportW));
  bgRect.setAttribute('height', String(exportH));
  bgRect.setAttribute('fill', canvasBg);
  out.appendChild(bgRect);

  // Cutout shows the image through the shapes, so it's always exported then.
  if (backdropSrc && (backdropSettings?.mode === 'backdrop' || backdropSettings?.cutout)) {
    const bdImg = document.createElementNS(FLAT_SVG_NS, 'image');
    bdImg.setAttributeNS('http://www.w3.org/1999/xlink', 'href', backdropSrc);
    bdImg.setAttribute('href', backdropSrc);
    bdImg.setAttribute('x', '0');
    bdImg.setAttribute('y', '0');
    bdImg.setAttribute('width', String(exportW));
    bdImg.setAttribute('height', String(exportH));
    bdImg.setAttribute('preserveAspectRatio',
      backdropSettings.fit === 'cover' ? 'xMidYMid slice'
      : backdropSettings.fit === 'stretch' ? 'none'
      : 'xMidYMid meet');
    bdImg.setAttribute('opacity', String(backdropSettings.opacity));
    out.appendChild(bdImg);

    if (backdropSettings.tintOpacity > 0) {
      const tintRect = document.createElementNS(FLAT_SVG_NS, 'rect');
      tintRect.setAttribute('x', '0');
      tintRect.setAttribute('y', '0');
      tintRect.setAttribute('width', String(exportW));
      tintRect.setAttribute('height', String(exportH));
      tintRect.setAttribute('fill', backdropSettings.tintColour);
      tintRect.setAttribute('opacity', String(backdropSettings.tintOpacity));
      out.appendChild(tintRect);
    }
  }
  }

  if (layer === 'background') {
    return { svgEl: out, exportW, exportH };
  }

  const blocksGroup = document.createElementNS(FLAT_SVG_NS, 'g');
  blocksGroup.setAttribute('data-layer', 'shapes');
  if (layer === 'all' && blendMode && blendMode !== 'normal') {
    blocksGroup.style.mixBlendMode = blendMode;
    blocksGroup.style.isolation = 'isolate';
  }
  out.appendChild(blocksGroup);

  // Per-block opacity / blend mode, applied to whatever element a block exports as.
  // data-block (its index in placedBlocks) lets the SVG tidy pass name and group it.
  const withAppearance = (el, block, index) => {
    el.setAttribute('data-block', String(index));
    if (block.opacity != null && block.opacity < 1) el.setAttribute('opacity', String(block.opacity));
    if (block.blendMode && block.blendMode !== 'normal') el.style.mixBlendMode = block.blendMode;
    if (looks && block.chrome) el.setAttribute('data-look', JSON.stringify(block.chrome));
    return el;
  };
  // Chrome settings of a shape's own (Info panel), for treatments/outlines.js.
  // A joined shape has no element, so this notes where its parts are. looks:
  // the colours blocks are joined by (mergeCtx).
  const markLooks = () => {
    for (const block of placedBlocks) {
      if (!block.chrome || !merged.ids.has(block.id)) continue;
      const g = document.createElementNS(FLAT_SVG_NS, 'g');
      g.setAttribute('data-look', JSON.stringify(block.chrome));
      const [{ matrix, paints }] = mergeInput([block], looks);
      paints.forEach(({ colour, contours }, i) => {
        if (!colour || !contours.length) return;
        const path = document.createElementNS(FLAT_SVG_NS, 'path');
        path.setAttribute('data-mark', colour.toLowerCase());
        if (!i) path.setAttribute('data-back', '');
        path.setAttribute('d', pathData(transformContours(contours, matrix)));
        path.setAttribute('transform', `translate(${exportMX} ${exportMY})`);
        g.appendChild(path);
      });
      blocksGroup.appendChild(g);
    }
  };

  // Shapes joined by colour (workers/mergeClient.js): a group for each colour,
  // a path for each separate area. Areas share their edges, so an outline
  // beside one goes under its colour's areas, and later colours cover the other
  // half (see drawJoined in ShapeCanvas.jsx); `seams` draws each a hair over, for image exports.
  if (merged) {
    const outline = resolveShapeStroke({}, shapeStroke, swatchMap ?? {});
    const beside = outline && outline.align !== 'centre', inside = beside && outline.align === 'inside';
    const at = `translate(${exportMX} ${exportMY})`;
    const edge = () => {
      const path = document.createElementNS(FLAT_SVG_NS, 'path');
      path.setAttribute('d', merged.edge);
      path.setAttribute('transform', at);
      return path;
    };
    // Lines across the places where areas only just join (neckLines).
    const across = (i) => {
      const lines = neckLines(merged.groups, i, { align: outline.align, width: outline.width * FLAT_SVG_EXPORT_UNIT }, inside ? (k) => -k : undefined);
      if (!lines.length) return [];
      const path = document.createElementNS(FLAT_SVG_NS, 'path');
      path.setAttribute('d', neckPath(lines));
      path.setAttribute('transform', at);
      if (!beside) path.setAttribute('stroke-linecap', 'round');
      return [path];
    };
    (inside ? [...merged.groups].reverse() : merged.groups).forEach(({ colour, pieces }, n) => {
      const g = document.createElementNS(FLAT_SVG_NS, 'g');
      g.setAttribute('data-merged', colour);
      for (const d of pieces) {
        const path = document.createElementNS(FLAT_SVG_NS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', colour);
        path.setAttribute('fill-rule', 'evenodd');
        path.setAttribute('transform', at);
        if (seams && !outline) { path.setAttribute('stroke', colour); path.setAttribute('stroke-width', '1.5'); }
        g.appendChild(path);
      }
      if (beside) {
        const lines = document.createElementNS(FLAT_SVG_NS, 'g');
        lines.setAttribute('data-outline', '');
        lines.append(...g.cloneNode(true).childNodes);
        addOutline(lines, { ...outline, align: 'centre', width: outline.width * 2, fill: false }, 1, '');
        if (inside) {
          const clip = document.createElementNS(FLAT_SVG_NS, 'clipPath');
          clip.setAttribute('id', `outline-edge-${n}`);
          clip.appendChild(edge());
          lines.prepend(clip);
          lines.setAttribute('clip-path', `url(#outline-edge-${n})`);
        }
        g.prepend(lines);
        const necks = document.createElementNS(FLAT_SVG_NS, 'g');
        necks.setAttribute('data-necks', '');
        necks.append(...across(inside ? merged.groups.length - 1 - n : n));
        if (necks.children.length) {
          addOutline(necks, { ...outline, align: 'centre', width: outline.width * 2, fill: false }, 1, '');
          g.append(necks);
        }
      }
      blocksGroup.appendChild(g);
    });
    if (inside) {
      const lines = document.createElementNS(FLAT_SVG_NS, 'g');
      lines.setAttribute('data-merged-lines', '');
      lines.appendChild(edge());
      addOutline(lines, { ...outline, fill: false }, 1, 'outline-merged');
      blocksGroup.appendChild(lines);
    }
    // Centred outlines go over every area, or the next colour's fill would cover half.
    if (outline && !beside) {
      const lines = document.createElementNS(FLAT_SVG_NS, 'g');
      lines.setAttribute('data-merged-lines', '');
      for (const g of [...blocksGroup.children]) {
        lines.append(...(outline.fill ? g.cloneNode(true) : g).childNodes);
        if (!outline.fill) g.remove();
      }
      merged.groups.forEach((_, i) => lines.append(...across(i)));
      addOutline(lines, { ...outline, align: 'centre', fill: false }, 1, 'outline-merged');
      blocksGroup.appendChild(lines);
    }
  }

  const under = {};
  for (const [key, name] of [['cellLines', 'Cell outlines'], ['cells', 'Cells'], ['lines', 'Shape outlines']]) {
    under[key] = document.createElementNS(FLAT_SVG_NS, 'g');
    under[key].setAttribute('data-under', name);
    blocksGroup.appendChild(under[key]);
  }

  placedBlocks.forEach((block, index) => {
    if (merged?.ids.has(block.id)) return;
    const imgBx = gridOriginX + block.gridCol * cellSize;
    const imgBy = gridOriginY + block.gridRow * cellSize;
    const imgBw = block.cols * cellSize;
    const imgBh = block.rows * cellSize;
    const bx = exportMX + block.gridCol * FLAT_SVG_EXPORT_UNIT;
    const by = exportMY + block.gridRow * FLAT_SVG_EXPORT_UNIT;
    const bw = block.cols * FLAT_SVG_EXPORT_UNIT;
    const bh = block.rows * FLAT_SVG_EXPORT_UNIT;

    // Wireframe placeholders are a reference overlay — never part of the normal
    // export; handled separately below when includeWireframes is set.
    if (block.type === 'wireframe') return;

    // Image elements export as a native <image> (works in vector and raster).
    if (block.type === 'image') {
      if (!block.imageSrc) return;

      // If the "image" is actually inline SVG markup encoded as a data URI
      // (e.g. a generated vector design like a Knotwork fill, which reuses
      // this same generic block-placement pipeline), export it as genuine
      // inline SVG rather than a nested <image> reference. Browsers render
      // a nested image/svg+xml data URI fine, but many vector tools --
      // Illustrator in particular -- do not reliably rasterise it, and the
      // export comes out blank there even though it looks correct here.
      const isSvgDataUri = block.imageSrc.startsWith('data:image/svg+xml');
      const commaIdx = isSvgDataUri ? block.imageSrc.indexOf(',') : -1;
      if (commaIdx !== -1) {
        const svgText = decodeURIComponent(block.imageSrc.slice(commaIdx + 1));
        const blockDoc = parser.parseFromString(svgText, 'image/svg+xml');
        if (!blockDoc.querySelector('parsererror')) {
          const blockRoot = blockDoc.documentElement;
          let vbX = 0, vbY = 0, vbW, vbH;
          const vbStr = blockRoot.getAttribute('viewBox');
          if (vbStr) {
            const p = vbStr.trim().split(/[\s,]+/).map(Number);
            [vbX, vbY, vbW, vbH] = p;
          } else {
            vbW = parseFloat(blockRoot.getAttribute('width') || String(bw));
            vbH = parseFloat(blockRoot.getAttribute('height') || String(bh));
          }
          const scale = Math.min(bw / vbW, bh / vbH);
          const tx = bx + (bw - vbW * scale) / 2 - vbX * scale;
          const ty = by + (bh - vbH * scale) / 2 - vbY * scale;
          const g = document.createElementNS(FLAT_SVG_NS, 'g');
          g.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`);
          for (const child of [...blockRoot.childNodes]) g.appendChild(document.importNode(child, true));
          blocksGroup.appendChild(withAppearance(g, block, index));
          return;
        }
        // Fall through to <image> below as a safety net if parsing failed.
      }

      const imgEl = document.createElementNS(FLAT_SVG_NS, 'image');
      imgEl.setAttribute('href', block.imageSrc);
      imgEl.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', block.imageSrc);
      imgEl.setAttribute('x', String(bx));
      imgEl.setAttribute('y', String(by));
      imgEl.setAttribute('width', String(bw));
      imgEl.setAttribute('height', String(bh));
      imgEl.setAttribute('preserveAspectRatio',
        block.imageFit === 'cover' ? 'xMidYMid slice'
        : block.imageFit === 'stretch' ? 'none'
        : 'xMidYMid meet');
      blocksGroup.appendChild(withAppearance(imgEl, block, index));
      return;
    }

    // Generated strands / line groups: a plain filled path (blurred for a soft shadow).
    if (block.type === 'vector') {
      const path = document.createElementNS(FLAT_SVG_NS, 'path');
      path.setAttribute('d', block.d);
      path.setAttribute('fill', block.fill);
      path.setAttribute('transform', vectorTransform(block, { x: bx, y: by, w: bw, h: bh }));
      if (block.blur > 0) {
        let defs = out.querySelector('defs');
        if (!defs) { defs = document.createElementNS(FLAT_SVG_NS, 'defs'); out.insertBefore(defs, out.firstChild); }
        const filter = document.createElementNS(FLAT_SVG_NS, 'filter');
        filter.setAttribute('id', `blur-${index}`);
        for (const [k, v] of [['x', '-25%'], ['y', '-25%'], ['width', '150%'], ['height', '150%']]) filter.setAttribute(k, v);
        const blur = document.createElementNS(FLAT_SVG_NS, 'feGaussianBlur');
        blur.setAttribute('stdDeviation', String(block.blur));
        filter.appendChild(blur);
        defs.appendChild(filter);
        path.setAttribute('filter', `url(#blur-${index})`);
      }
      blocksGroup.appendChild(withAppearance(path, block, index));
      return;
    }

    // Text elements export as a foreignObject (vector SVG; may not rasterise).
    if (block.type === 'text') {
      const fo = document.createElementNS(FLAT_SVG_NS, 'foreignObject');
      fo.setAttribute('x', String(bx));
      fo.setAttribute('y', String(by));
      fo.setAttribute('width', String(bw));
      fo.setAttribute('height', String(bh));
      const div = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
      div.setAttribute('style', [
        'width:100%', 'height:100%', 'display:flex', 'flex-direction:column',
        `align-items:${block.textAlign === 'left' ? 'flex-start' : block.textAlign === 'right' ? 'flex-end' : 'center'}`,
        `justify-content:${block.textVAlign === 'flex-start' ? 'flex-start' : block.textVAlign === 'flex-end' ? 'flex-end' : 'center'}`,
        `font-family:${block.fontFamily ?? 'sans-serif'}`,
        `font-size:${block.fontSize === 'auto' || !block.fontSize ? Math.max(8, Math.min(bw, bh) * 0.35) : block.fontSize}px`,
        `font-weight:${block.fontWeight ?? 700}`,
        `font-style:${block.fontStyle ?? 'normal'}`,
        `color:${block.textColor ?? '#000000'}`,
        `text-align:${block.textAlign ?? 'center'}`,
        `line-height:${block.lineHeight ?? 1.15}`,
        `letter-spacing:${block.letterSpacing != null ? block.letterSpacing + 'em' : 'normal'}`,
        `text-transform:${block.textTransform ?? 'none'}`,
        'word-break:break-word', 'box-sizing:border-box', `padding:${bh * 0.06}px ${bw * 0.06}px`,
      ].join(';'));
      div.textContent = block.text ?? '';
      fo.appendChild(div);
      if (block.rotation) fo.setAttribute('transform', `rotate(${block.rotation} ${bx + bw / 2} ${by + bh / 2})`);
      blocksGroup.appendChild(withAppearance(fo, block, index));
      return;
    }

    const blockPalette = (randomReverseEnabled && block.reverseColor) ? [...palette].reverse() : palette;
    let svgText;
    if (colorMode === 'image') {
      svgText = colorizeSvgByImage(block.svgContent, imgBx, imgBy, imgBw, imgBh, imagePixels);
      if (colourRemap) svgText = applyFillRemap(svgText, colourRemap);
    } else if (colorMode !== 'none' || block.slotPins) {
      svgText = colorizeSvg(block.svgContent, colorMode, blockPalette, block.colorSeed ?? 0, block.colorOffset ?? 0, activeBgColors,
        colorMode === 'gradient' ? { gridCol: block.gridCol, gridRow: block.gridRow, gridCols: gridComputed.cols, gridRows: gridComputed.rows, ...activeGradientSettings } : null,
        colorMode === 'mesh' ? { gridCol: block.gridCol, gridRow: block.gridRow, gridCols: gridComputed.cols, gridRows: gridComputed.rows, ...meshSettings } : null,
        resolvePins(block, swatchMap ?? {}), paletteMix);
    } else {
      svgText = block.svgContent;
    }

    const blockDoc = parser.parseFromString(svgText, 'image/svg+xml');
    if (blockDoc.querySelector('parsererror')) return;
    flattenStyles(blockDoc);
    const blockRoot = blockDoc.documentElement;

    let vbX = 0, vbY = 0, vbW, vbH;
    const vbStr = blockRoot.getAttribute('viewBox');
    if (vbStr) {
      const p = vbStr.trim().split(/[\s,]+/).map(Number);
      [vbX, vbY, vbW, vbH] = p;
    } else {
      vbW = parseFloat(blockRoot.getAttribute('width')  || String(bw));
      vbH = parseFloat(blockRoot.getAttribute('height') || String(bh));
    }

    const scale = Math.min(bw / vbW, bh / vbH);
    const tx = bx + (bw - vbW * scale) / 2 - vbX * scale;
    const ty = by + (bh - vbH * scale) / 2 - vbY * scale;

    const g = document.createElementNS(FLAT_SVG_NS, 'g');
    // Rotate / Reflect tool transform (about the block centre) wraps the fit.
    const blockT = shapeTransform(block, bx, by, bw, bh);
    g.setAttribute('transform', `${blockT ? `${blockT} ` : ''}translate(${tx},${ty}) scale(${scale})`);
    for (const child of [...blockRoot.childNodes]) g.appendChild(document.importNode(child, true));
    const outline = resolveShapeStroke(block, shapeStroke, swatchMap ?? {});
    if (outline) addOutline(g, outline, scale, `outline-${index}`);
    const plain = (block.opacity ?? 1) >= 1 && (!block.blendMode || block.blendMode === 'normal');
    if (outline?.align === 'outside' && plain && !backdropSettings?.cutout) moveUnder(g, under);
    blocksGroup.appendChild(withAppearance(g, block, index));
  });
  for (const g of Object.values(under)) if (!g.children.length) g.remove();
  if (looks && merged) markLooks();

  // Cutout (7.3): the shapes become holes in a solid overlay. They move into
  // a mask (black = hole) and the shapes layer holds the masked overlay.
  if (backdropSettings?.cutout) {
    const colour = (backdropSettings.cutoutSwatch && swatchMap?.[backdropSettings.cutoutSwatch]) || backdropSettings.cutoutHex || '#111111';
    const full = (el) => { el.setAttribute('x', '0'); el.setAttribute('y', '0'); el.setAttribute('width', String(exportW)); el.setAttribute('height', String(exportH)); return el; };
    const defs = document.createElementNS(FLAT_SVG_NS, 'defs');
    const mask = full(document.createElementNS(FLAT_SVG_NS, 'mask'));
    mask.setAttribute('id', 'cutout-mask');
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    const white = full(document.createElementNS(FLAT_SVG_NS, 'rect'));
    white.setAttribute('fill', '#ffffff');
    mask.appendChild(white);
    const holes = blocksGroup.cloneNode(true);
    holes.removeAttribute('data-layer');
    holes.removeAttribute('style');
    // Only the shapes are holes, not the cells behind them.
    for (const g of holes.children) (findLayer(g, 'background') || findLayer(g, 'bg'))?.remove();
    for (const el of [holes, ...holes.querySelectorAll('*')]) {
      el.removeAttribute('data-block');
      el.style?.removeProperty('mix-blend-mode');
      for (const k of ['fill', 'stroke']) {
        const v = el.style?.getPropertyValue(k) || el.getAttribute(k);
        el.style?.removeProperty(k);
        if (v && v !== 'none' && v !== 'transparent') el.setAttribute(k, '#000000');
      }
    }
    mask.appendChild(holes);
    defs.appendChild(mask);
    out.insertBefore(defs, blocksGroup);
    const overlay = full(document.createElementNS(FLAT_SVG_NS, 'rect'));
    overlay.setAttribute('fill', colour);
    overlay.setAttribute('mask', 'url(#cutout-mask)');
    blocksGroup.replaceChildren(overlay);
  }

  // Optional reference layer: the wireframe placeholders, drawn on top of
  // everything else. Off by default so normal exports contain only artwork.
  if (includeWireframes) {
    const refGroup = document.createElementNS(FLAT_SVG_NS, 'g');
    refGroup.setAttribute('data-reference-layer', 'true');
    refGroup.setAttribute('id', 'layout-reference');
    for (const block of placedBlocks) {
      if (block.type !== 'wireframe') continue;
      const bx = exportMX + block.gridCol * FLAT_SVG_EXPORT_UNIT;
      const by = exportMY + block.gridRow * FLAT_SVG_EXPORT_UNIT;
      const bw = block.cols * FLAT_SVG_EXPORT_UNIT;
      const bh = block.rows * FLAT_SVG_EXPORT_UNIT;
      const blockG = document.createElementNS(FLAT_SVG_NS, 'g');
      if (block.rotation) blockG.setAttribute('transform', `rotate(${block.rotation} ${bx + bw / 2} ${by + bh / 2})`);
      const bg = document.createElementNS(FLAT_SVG_NS, 'rect');
      bg.setAttribute('x', String(bx)); bg.setAttribute('y', String(by));
      bg.setAttribute('width', String(bw)); bg.setAttribute('height', String(bh));
      bg.setAttribute('fill', 'rgba(0,0,0,0.04)');
      blockG.appendChild(bg);
      for (const r of wireframeRects(block.slotRole, block.align)) {
        const rect = document.createElementNS(FLAT_SVG_NS, 'rect');
        rect.setAttribute('x', String(bx + r.x * bw));
        rect.setAttribute('y', String(by + r.y * bh));
        rect.setAttribute('width', String(r.w * bw));
        rect.setAttribute('height', String(r.h * bh));
        rect.setAttribute('rx', String(Math.min(bw, bh) * 0.015));
        rect.setAttribute('fill', `rgba(0,0,0,${r.shade})`);
        blockG.appendChild(rect);
      }
      refGroup.appendChild(blockG);
    }
    out.appendChild(refGroup);
  }

  return { svgEl: out, exportW, exportH, blocks: placedBlocks };
}

// Rasterizes a serialized SVG string to a canvas at the given output pixel size.
// Renders at `supersample`x the output size first, then downscales with high-quality
// smoothing — this averages out the hairline antialiasing seams that appear between
// adjacent shapes when rasterizing directly at 1x.
function rasterizeSvgToCanvas(svgString, outWidth, outHeight, supersample = 1) {
  return new Promise((resolve, reject) => {
    const renderWidth = outWidth * supersample;
    const renderHeight = outHeight * supersample;
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const renderCanvas = document.createElement('canvas');
      renderCanvas.width = renderWidth;
      renderCanvas.height = renderHeight;
      const rctx = renderCanvas.getContext('2d');
      rctx.drawImage(img, 0, 0, renderWidth, renderHeight);
      URL.revokeObjectURL(url);

      if (renderWidth === outWidth && renderHeight === outHeight) {
        resolve(renderCanvas);
        return;
      }
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = outWidth;
      finalCanvas.height = outHeight;
      const fctx = finalCanvas.getContext('2d');
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(renderCanvas, 0, 0, outWidth, outHeight);
      resolve(finalCanvas);
    };
    img.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
    img.src = url;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Failed to encode image')), mimeType, quality);
  });
}

// Triggers a browser download for a blob (non-Tauri environments).
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const MAX_CANVAS_DIMENSION = 16384;

const DEFAULT_VIEW = { x: 0, y: 0, scale: 1 };

const isTypingTarget = (el) =>
  el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

// The editor for one open document. All document state lives in the
// document store (read via useDocField); the shell mounts one editor at a
// time, keyed by document id, so per-document effects start fresh on every
// tab switch instead of reacting to the previous document's values.
// Raise when the Linework generator draws the same settings differently, so
// saved designs are rebuilt on open (2: backing bands that merge, v1.7.2;
// 3: One circuit margins and circuits on hex/triangle/Voronoi cells, v1.9;
// 4: masks remove or invert, v1.13).
const LINEWORK_ENGINE = 7;

// Linework cell edits (v1.15.2): why one couldn't be made, and their undo names.
const CELL_REFUSED = {
  locked: 'That cell is locked: unlock it first',
  layer: 'That layer is locked (Layers panel)',
  whole: 'A single circuit filling every cell can’t be edited cell by cell',
  continuous: 'Continuous lines run through every cell: only Re-run works on them',
  axis: 'Tiles can’t merge across a symmetry axis',
  tiling: 'Shape Builder works on square tiles (angular layers)',
};
const CELL_LABELS = {
  rerun: 'Re-run Cells', fill: 'Fill Cells', delete: 'Delete Cells', flip: 'Swap Crossings', weave: 'Weave',
  lock: 'Lock Cells', unlock: 'Unlock Cells', rotate: 'Rotate Tiles', reflect: 'Reflect Tiles',
};
// The settings a design is drawn from: plateFit only records what the
// plates were last fitted to, so it's left out.
const lineworkDesign = (s) => ({ ...s, plateFit: undefined });

export function DocumentEditor({ mode: appMode }) {
  const docId = useDocId();
  const [storedView, setViewTransform] = useDocField('viewTransform');
  const viewTransform = storedView ?? DEFAULT_VIEW;
  const [viewportSize, setViewportSize] = useState(null);
  const activeTool = useAppStore(s => s.toolOverride ?? s.activeTool);
  const pasteboardColour = useAppStore(s => PASTEBOARDS[s.pasteboard] ?? PASTEBOARDS.dark);
  const [canvasBg, setCanvasBg] = useDocField('canvasBg');
  const [units = 'px'] = useDocField('units');
  const [radialRepeat] = useDocField('radialRepeat');
  const radial = radialOn(radialRepeat);
  const [maxScale] = useDocField('maxScale');
  const [scaleFreq] = useDocField('scaleFreq');

  // Work area
  const [presetKey] = useDocField('presetKey');
  const [customSize] = useDocField('customSize');

  const presetData = PRESETS.find(p => p.key === presetKey);
  // Memoized so callbacks depending on it (and the shell bridge built from
  // them) keep a stable identity between renders.
  const workArea = useMemo(
    () => (presetKey === 'custom' ? customSize : { width: presetData.width, height: presetData.height }),
    [presetKey, customSize, presetData]
  );

  // Grid settings
  const [gridSettings, setGridSettings] = useDocField('gridSettings');

  const validCols = useMemo(
    // Meander mode gets a higher column ceiling than Grid Builder mode --
    // fine-grained letter placement (knotworkTextMask.js) benefits from
    // more columns than the shape-grid side typically needs.
    () => getValidCols(workArea, gridSettings.borderPct, appMode === 'knotwork' ? 160 : 80),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workArea.width, workArea.height, gridSettings.borderPct, appMode]
  );

  // A change of artboard or border moves Columns to the nearest count that
  // fits. Not on opening a document, which keeps its own count (its grid
  // still fits inside the border: computeGrid).
  const validColsSeen = useRef(false);
  useEffect(() => {
    if (!validColsSeen.current) { validColsSeen.current = true; return; }
    if (!validCols) return;
    setGridSettings(prev => {
      const cols = snapCols(validCols, prev.cols);
      return cols === prev.cols ? prev : { ...prev, cols };
    });
  }, [validCols]);

  const gridComputed = useMemo(
    () => computeGrid(workArea, gridSettings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workArea.width, workArea.height, gridSettings.cols, gridSettings.borderPct]
  );
  // Dev builds: the active grid, for UI checks (see App.jsx's window.__mps).
  useEffect(() => {
    if (import.meta.env.DEV && window.__mps) window.__mps.gridComputed = () => gridComputed;
  }, [gridComputed]);

  // Visible canvas-space rectangle, derived from the on-screen viewport size
  // and current pan/zoom — lets PlacedBlocks render only blocks that are
  // actually on screen (plus a cell-sized overscan margin) instead of every
  // placed block regardless of whether it's visible. Quantized to whole grid
  // cells so the rect's edges land on cell boundaries — blocks don't pop in
  // mid-cell at the overscan edge, and the bounds stay stable across the
  // sub-cell pan deltas that dominate a smooth drag.
  const visibleRect = useMemo(() => {
    if (!viewportSize || !gridComputed) return null;
    const { x, y, scale } = viewTransform;
    const cellSize = gridComputed.cellSize || 1;
    const margin = cellSize * 2;
    return {
      left:   Math.floor((-x / scale - margin) / cellSize) * cellSize,
      top:    Math.floor((-y / scale - margin) / cellSize) * cellSize,
      right:  Math.ceil(((-x + viewportSize.width)  / scale + margin) / cellSize) * cellSize,
      bottom: Math.ceil(((-y + viewportSize.height) / scale + margin) / cellSize) * cellSize,
    };
  }, [viewTransform, viewportSize, gridComputed]);

  // Colour palette
  const {
    colorMode,
    paletteKey,
    shapeColors, setShapeColors,
    bgColors, setBgColors,
    effectivePalette, paletteMix,
    activeBgColors,
  } = useColorPalette();

  // Uniform reverse
  const [uniformReverse] = useDocField('uniformReverse');
  const [randomReverseEnabled] = useDocField('randomReverseEnabled');
  const [randomReversePct] = useDocField('randomReversePct');

  // Colour temperature shift: -100 (cool) .. 0 (off) .. 100 (warm)
  const [colorTempShift] = useDocField('colorTempShift');

  // Global block blend mode (CSS/SVG mix-blend-mode on the placed-blocks layer)
  const [blendMode] = useDocField('blendMode');

  const activePalette = useMemo(() => {
    const base = uniformReverse && colorMode === 'uniform' ? [...effectivePalette].reverse() : effectivePalette;
    return applyColorTemperatureShift(base, colorTempShift);
  }, [uniformReverse, colorMode, effectivePalette, colorTempShift]);

  // Document swatches by id — what block pins resolve against.
  const swatchMap = useMemo(() => buildSwatchMap(shapeColors, bgColors), [shapeColors, bgColors]);

  const handleRandomReverse = useCallback(() => {
    setPlacedBlocks(prev => prev.map(b => ({
      ...b,
      reverseColor: Math.random() * 100 < randomReversePct,
    })));
  }, [randomReversePct]);

  // Gradient
  const [gradientSettings] = useDocField('gradientSettings');

  const activeGradientSettings = useMemo(() => ({
    ...gradientSettings,
    gradBgColors: (gradientSettings.gradBgColors ?? []).filter(c => c.enabled).map(c => c.hex),
  }), [gradientSettings]);

  // Gradient mesh
  const [meshSettings] = useDocField('meshSettings');

  // Glitch fill
  const [glitchSettings] = useDocField('glitchSettings');

  // Strip fill
  const [stripSettings] = useDocField('stripSettings');

  // Multi-strip / slash fill
  const [multiStripSettings] = useDocField('multiStripSettings');

  // Edge Trace fill
  const [edgeSettings] = useDocField('edgeSettings');

  // Brightness fill
  const [brightnessSettings] = useDocField('brightnessSettings');

  // Noise Field fill
  const [noiseSettings] = useDocField('noiseSettings');

  // Geometric Pattern fill
  const [geometricSettings] = useDocField('geometricSettings');

  // Experimental fills
  const [halftoneSettings] = useDocField('halftoneSettings');

  const [voronoiSettings] = useDocField('voronoiSettings');

  const [spiralSettings] = useDocField('spiralSettings');

  const [flowFieldSettings] = useDocField('flowFieldSettings');

  const [fractalSettings] = useDocField('fractalSettings');

  const [knotworkSettings, setKnotworkSettings] = useDocField('knotworkSettings');

  // Single-motif seamless-tile preview toggle -- see tilePreviewDataUri
  // below and the 3x3 preview rendered into Canvas's overlay slot.
  const [showTilePreview] = useDocField('showTilePreview');

  const [mondrianSettings] = useDocField('mondrianSettings');

  const [goldenSettings] = useDocField('goldenSettings');

  const [organicSettings] = useDocField('organicSettings');

  const [silhouetteSettings] = useDocField('silhouetteSettings');
  const [regionSettings] = useDocField('regionSettings');

  // Predetermined wireframe layouts. The active layout's grid slot becomes a
  // fill mask for the main Fill button; its other slots render as wireframes.
  const [activeLayoutId, setActiveLayoutId] = useDocField('activeLayoutId');
  const activeLayout = useMemo(
    () => LAYOUTS.find(l => l.id === activeLayoutId) ?? null,
    [activeLayoutId]
  );
  const layoutGridMask = useMemo(
    () => (activeLayout && gridComputed) ? computeGridMask(activeLayout, gridComputed) : null,
    [activeLayout, gridComputed]
  );

  // Built-in asset enable/disable
  const [enabledAssetIds, setEnabledAssetIds] = useDocField('enabledAssetIds');


  const libraryAssets = useAllAssets();
  // The shapes fills pick from, weighted by the Assets panel's shares.
  const [shapeMix] = useDocField('shapeMix');
  const activeAssets = useMemo(
    () => weighAssets(libraryAssets.filter(a => enabledAssetIds.has(a.id)), shapeMix),
    [libraryAssets, enabledAssetIds, shapeMix]
  );

  const [placedBlocks, setPlacedBlocks] = useDocField('placedBlocks');
  const [autoFill] = useDocField('autoFill');
  const [activeFill] = useDocField('activeFill');
  const [guides, setGuides] = useDocField('guides');
  const [groupNames, setGroupNames] = useDocField('groupNames');
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Background image layer (reference / backdrop)
  const [backdropSrc] = useDocField('backdropSrc');
  const [backdropSettings] = useDocField('backdropSettings');

  // Pixel buffer for the backdrop image, used by the Palette Extractor.
  const [backdropPixels, setBackdropPixels] = useState(null);
  useEffect(() => {
    if (!backdropSrc) { setBackdropPixels(null); return; }
    let cancelled = false;
    loadImagePixels(backdropSrc).then(px => { if (!cancelled) setBackdropPixels(px); }).catch(() => {});
    return () => { cancelled = true; };
  }, [backdropSrc]);

  // Image colour mode
  const [imageSrc] = useDocField('imageSrc');
  const [imagePixels, setImagePixels] = useState(null);
  const [imageColourTolerance] = useDocField('imageColourTolerance');

  // Palette Extractor
  const [paletteExtractSettings] = useDocField('paletteExtractSettings');
  const extractedPalette = useMemo(() => {
    const px = paletteExtractSettings.extractFrom === 'backdrop' ? backdropPixels : imagePixels;
    if (!px) return [];
    return extractPalette(px, paletteExtractSettings.numColours);
  }, [paletteExtractSettings.extractFrom, paletteExtractSettings.numColours, backdropPixels, imagePixels]);
  const handleApplyExtractedToShapes = useCallback(() => {
    if (!extractedPalette.length) return;
    setShapeColors(extractedPalette.map((hex, i) => ({ id: `extract-${i}`, hex, enabled: true, source: 'custom' })));
  }, [extractedPalette, setShapeColors]);
  const handleApplyExtractedToBg = useCallback(() => {
    if (!extractedPalette.length) return;
    setBgColors(extractedPalette.map((hex, i) => ({ id: `extract-bg-${i}`, hex, enabled: true })));
  }, [extractedPalette, setBgColors]);

  // Treatments (Treatments panel)
  const [effects] = useDocField('effects');

  // Step 1: extract pixel buffer when image or work area changes. A Linework
  // layer can use Image colour mode on its own.
  const [lineworkLayersRaw] = useDocField('lineworkSettings');
  const imageColour = colorMode === 'image' || !!lineworkLayersRaw?.layers?.some(l => l?.colorMode === 'image');
  useEffect(() => {
    if (!imageColour || !imageSrc) {
      setImagePixels(null);
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      const cw = workArea.width;
      const ch = workArea.height;
      // Downsample to at most 512px on the longest side — colour sampling
      // needs only rough per-block colour; smaller buffer = much faster
      // getImageData and ready for per-frame video sampling later.
      const MAX_SAMPLE = 512;
      const ratio = Math.min(1, MAX_SAMPLE / Math.max(cw, ch));
      const sw = Math.round(cw * ratio);
      const sh = Math.round(ch * ratio);
      const cv = document.createElement('canvas');
      cv.width = sw; cv.height = sh;
      const ctx = cv.getContext('2d');
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const canvasAspect = sw / sh;
      let dw, dh, dx, dy;
      if (imgAspect > canvasAspect) {
        dh = sh; dw = dh * imgAspect; dx = (sw - dw) / 2; dy = 0;
      } else {
        dw = sw; dh = dw / imgAspect; dx = 0; dy = (sh - dh) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      const { data } = ctx.getImageData(0, 0, sw, sh);
      setImagePixels({ data, width: sw, height: sh, scaleX: ratio, scaleY: ratio });
    };
    img.src = imageSrc;
    return () => { img.onload = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageColour, imageSrc, workArea.width, workArea.height]);

  // Colour-tolerance remap for image mode — computed from the colours the image
  // gives each shape, so the slider live-updates the preview.
  const imageColourRemap = useMemo(() => {
    if (colorMode !== 'image' || !imagePixels || imageColourTolerance <= 0) return null;
    return buildColourRemap(sampledColours(placedBlocks, gridComputed, imagePixels), imageColourTolerance);
  }, [colorMode, imagePixels, placedBlocks, gridComputed, imageColourTolerance]);

  const colourCtx = useMemo(() => ({
    colorMode, palette: activePalette, bgOptions: activeBgColors, gridComputed,
    gradientSettings: activeGradientSettings, meshSettings, randomReverseEnabled, swatchMap, mix: paletteMix,
  }), [colorMode, activePalette, activeBgColors, gridComputed, activeGradientSettings, meshSettings, randomReverseEnabled, swatchMap, paletteMix]);

  // ── Shapes (shapes/blocks.js) ───────────────────────────────────────────────
  const [shapeFit] = useDocField('shapeFit');
  const [shapeColours] = useDocField('shapeColours');
  const [shapeTurns] = useDocField('shapeTurns');
  const [mergeShapes] = useDocField('mergeShapes');
  const shapeDoc = useMemo(() => ({ shapeFit, shapeColours, shapeTurns }), [shapeFit, shapeColours, shapeTurns]);
  const reshape = useCallback((block, asset) => withShape(block, asset, shapeDoc), [shapeDoc]);
  // Touching areas of one colour become single shapes, on the canvas and in
  // exports. Cutout uses the shapes without their backgrounds, so it doesn't.
  const merging = appMode === 'gridBuilder' && mergeShapes && !backdropSettings?.cutout && (colorMode !== 'image' || !!imagePixels);
  const mergeCtx = useMemo(() => (colorMode === 'image' && imagePixels && gridComputed
    ? { ...colourCtx, coloursOf: (b) => blockImageColours(b, gridComputed, imagePixels, imageColourRemap) }
    : colourCtx), [colourCtx, colorMode, imagePixels, gridComputed, imageColourRemap]);
  const merged = useMergedShapes(placedBlocks, mergeCtx, merging);

  // ── History ────────────────────────────────────────────────────────────────
  const {
    isRestoring,
    historyMark, historyRollback, putBack,
    pushHistory,
    relabelHistory,
    handleUndo: _handleUndo,
    handleRedo: _handleRedo,
    jumpTo: _jumpTo,
    historySize,
    syncHistorySize,
    clearHistory,
  } = useHistory(docId, setPlacedBlocks);

  // ── Selection ──────────────────────────────────────────────────────────────
  const {
    selectedIds, setSelectedIds,
    selectedBlocks,
    contextMenu, setContextMenu,
    handleSelectBlock, handleDeselectAll,
    handleOpenContextMenu,
    handleContextRefresh, handleContextRandomise, handleContextToggleLock, handleContextDelete,
    handleMarqueeSelect, handleLassoSelect, handleSelectInverse,
    handleDeleteSelected, handleRefreshSelected, handleRandomiseSelected,
    handleFlipH, handleFlipV,
    handleToggleLockSelected, handleSwapSelected,
  } = useSelection({
    placedBlocks, setPlacedBlocks,
    gridComputed, viewTransform,
    activeAssets, colorMode,
    pushHistory, syncHistorySize, reshape,
  });

  // Wrap undo/redo to also clear selection
  const handleUndo = useCallback(() => {
    _handleUndo();
    setSelectedIds(new Set());
  }, [_handleUndo, setSelectedIds]);

  const handleRedo = useCallback(() => {
    _handleRedo();
    setSelectedIds(new Set());
  }, [_handleRedo, setSelectedIds]);

  const jumpToHistory = useCallback((steps) => {
    _jumpTo(steps);
    setSelectedIds(new Set());
  }, [_jumpTo, setSelectedIds]);

  // Vector layers pinned to a swatch follow edits to that swatch.
  useEffect(() => {
    const stale = (b) => b.fillSwatch && swatchMap[b.fillSwatch] && swatchMap[b.fillSwatch] !== b.fill;
    if (!placedBlocksRef.current.some(stale)) return;
    setPlacedBlocks(prev => prev.map(b => (stale(b) ? { ...b, fill: swatchMap[b.fillSwatch] } : b)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swatchMap]);

  // When grid geometry changes: attempt proportional rescale, clear if incompatible
  const prevGridRef = useRef(null);
  const placedBlocksRef = useRef(placedBlocks);
  useEffect(() => { placedBlocksRef.current = placedBlocks; }, [placedBlocks]);

  useEffect(() => {
    const prev = prevGridRef.current;
    prevGridRef.current = gridComputed;

    if (!gridComputed) { setPlacedBlocks(p => (p.length ? [] : p)); return; }
    // Linework regenerates itself for the new grid (see the Linework section).
    if (appMode === 'linework') return;
    if (!prev || !placedBlocksRef.current.length) return;
    if (prev.cols === gridComputed.cols && prev.rows === gridComputed.rows) return;
    // Undo put back the blocks at their old size along with the grid.
    if (isRestoring()) return;

    const scaleC = gridComputed.cols / prev.cols;
    const scaleR = gridComputed.rows / prev.rows;

    const rescaled = placedBlocksRef.current.map(b => ({
      ...b,
      gridCol: Math.round(b.gridCol * scaleC),
      gridRow: Math.round(b.gridRow * scaleR),
    }));

    const fits = rescaled.every(b =>
      b.gridCol >= 0 && b.gridCol + b.cols <= gridComputed.cols &&
      b.gridRow >= 0 && b.gridRow + b.rows <= gridComputed.rows
    );

    const occupied = new Set();
    const noOverlap = fits && rescaled.every(b => {
      for (let r = 0; r < b.rows; r++)
        for (let c = 0; c < b.cols; c++) {
          const key = `${b.gridCol + c},${b.gridRow + r}`;
          if (occupied.has(key)) return false;
          occupied.add(key);
        }
      return true;
    });

    if (noOverlap) {
      setPlacedBlocks(rescaled);
    } else {
      setPlacedBlocks([]);
      clearHistory();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridComputed?.cols, gridComputed?.rows, gridComputed?.cellSize]);

  // Auto-fill when settings change — debounced 150ms so rapid slider drags don't spam binPack
  const autoFillRef = useRef(autoFill);
  useEffect(() => { autoFillRef.current = autoFill; }, [autoFill]);
  const activeAssetsRef = useRef(activeAssets);
  useEffect(() => { activeAssetsRef.current = activeAssets; }, [activeAssets]);
  const autoFillTimerRef = useRef(null);
  // Only re-fill when the settings actually change — not when the editor
  // mounts (e.g. switching to this document's tab).
  const autoFillKeyRef = useRef(null);

  useEffect(() => {
    const key = `${gridComputed?.cols},${gridComputed?.rows},${gridComputed?.cellSize},${maxScale},${scaleFreq}`;
    const isFirstRun = autoFillKeyRef.current === null;
    const changed = autoFillKeyRef.current !== key;
    autoFillKeyRef.current = key;
    if (isFirstRun || !changed) return;
    if (!autoFillRef.current || !gridComputed || !activeAssetsRef.current.length || isRestoring()) return;
    clearTimeout(autoFillTimerRef.current);
    autoFillTimerRef.current = setTimeout(() => {
      const locked = placedBlocksRef.current.filter(b => b.locked && b.type !== 'wireframe');
      const blocks = fillGrid(activeAssetsRef.current, gridComputed, maxScale, scaleFreq, locked).map(b => ({
        ...b,
        colorSeed: Math.floor(Math.random() * 0x80000000),
        colorOffset: 0,
      }));
      setPlacedBlocks([...locked, ...dressBlocks(blocks, { ...shapeDoc, around: locked, colourCtx, pool: activeAssetsRef.current })]);
    }, 150);
    return () => clearTimeout(autoFillTimerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridComputed?.cols, gridComputed?.rows, gridComputed?.cellSize, maxScale, scaleFreq]);

  // Keyboard shortcuts (undo/redo + arrow nudge)
  const gridComputedRef = useRef(gridComputed);
  useEffect(() => { gridComputedRef.current = gridComputed; }, [gridComputed]);

  const selectedIdsRef = useRef(selectedIds);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  const pushHistoryRef = useRef(pushHistory);
  const syncHistorySizeRef = useRef(syncHistorySize);
  useEffect(() => { pushHistoryRef.current = pushHistory; syncHistorySizeRef.current = syncHistorySize; }, [pushHistory, syncHistorySize]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (isTypingTarget(e.target)) return;

      // Undo, redo and the other command shortcuts are handled by the shell
      // (shell/commands.js); only nudging lives here.
      if (ctrl || e.altKey) return;
      const arrowKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      if (!arrowKeys.includes(e.key)) return;
      if (!selectedIdsRef.current.size || !gridComputedRef.current) return;

      e.preventDefault();
      const { cols, rows } = gridComputedRef.current;
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const dy = e.key === 'ArrowUp'   ? -1 : e.key === 'ArrowDown'  ? 1 : 0;

      setPlacedBlocks(prev => {
        const moving = prev.filter(b => selectedIdsRef.current.has(b.id));
        const still  = prev.filter(b => !selectedIdsRef.current.has(b.id));

        for (const b of moving) {
          if (b.gridCol + dx < 0 || b.gridCol + b.cols + dx > cols) return prev;
          if (b.gridRow + dy < 0 || b.gridRow + b.rows + dy > rows) return prev;
        }

        const occupiedByStill = new Set(
          still.flatMap(b =>
            Array.from({ length: b.rows }, (_, r) =>
              Array.from({ length: b.cols }, (_, c) => `${b.gridCol + c},${b.gridRow + r}`)
            ).flat()
          )
        );

        for (const b of moving)
          for (let r = 0; r < b.rows; r++)
            for (let c = 0; c < b.cols; c++)
              if (occupiedByStill.has(`${b.gridCol + c + dx},${b.gridRow + r + dy}`)) return prev;

        pushHistoryRef.current(prev, { label: 'Nudge', coalesce: true });
        queueMicrotask(syncHistorySizeRef.current);
        return prev.map(b =>
          selectedIdsRef.current.has(b.id)
            ? { ...b, gridCol: b.gridCol + dx, gridRow: b.gridRow + dy }
            : b
        );
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ── View controls ──────────────────────────────────────────────────────────
  const handleZoom = useCallback((direction) => {
    const factor = direction > 0 ? 1.2 : 1 / 1.2;
    setViewTransform(stored => {
      const prev = stored ?? DEFAULT_VIEW;
      const newScale = Math.min(Math.max(prev.scale * factor, 0.05), 20);
      const sf = newScale / prev.scale;
      const cx = prev.x + (workArea.width * prev.scale) / 2;
      const cy = prev.y + (workArea.height * prev.scale) / 2;
      return { scale: newScale, x: cx - (cx - prev.x) * sf, y: cy - (cy - prev.y) * sf };
    });
  }, [workArea, setViewTransform]);

  const handleSetZoom = useCallback((scale) => {
    setViewTransform(stored => {
      const prev = stored ?? DEFAULT_VIEW;
      const vw = viewportSize?.width ?? window.innerWidth;
      const vh = viewportSize?.height ?? window.innerHeight;
      // Keep the viewport centre fixed while changing scale.
      const sf = scale / prev.scale;
      const cx = vw / 2, cy = vh / 2;
      return { scale, x: cx - (cx - prev.x) * sf, y: cy - (cy - prev.y) * sf };
    });
  }, [viewportSize, setViewTransform]);

  const handleResetView = useCallback(() => {
    const vw = viewportSize?.width ?? window.innerWidth;
    const vh = viewportSize?.height ?? window.innerHeight;
    const padding = 60;
    const scale = Math.min((vw - padding * 2) / workArea.width, (vh - padding * 2) / workArea.height, 1);
    setViewTransform({
      x: (vw - workArea.width * scale) / 2,
      y: (vh - workArea.height * scale) / 2,
      scale,
    });
  }, [workArea, viewportSize, setViewTransform]);

  // ── Fill ───────────────────────────────────────────────────────────────────
  const showToast = useAppStore(s => s.showToast);
  const assetUsageCounts = useMemo(() => {
    const counts = {};
    for (const b of placedBlocks) counts[b.assetId] = (counts[b.assetId] ?? 0) + 1;
    return counts;
  }, [placedBlocks]);

  // Random opacity for newly filled shapes (Properties → Opacity).
  const [fillOpacity] = useDocField('fillOpacity');
  const [shapeStroke] = useDocField('shapeStroke');
  const randomOpacity = useCallback((rng = Math.random) => {
    if (!fillOpacity?.random) return {};
    const { min, max } = fillOpacity;
    return { opacity: Math.round((min + rng() * (max - min)) * 100) / 100 };
  }, [fillOpacity]);

  // Gives newly placed shapes their colour seeds (and random opacity, if
  // on), from `rng`: a seeded one makes a fill's colours repeatable.
  const decorateWith = useCallback((rng = Math.random) => (b) => ({
    ...b,
    colorSeed: Math.floor(rng() * 0x80000000),
    colorOffset: 0,
    ...randomOpacity(rng),
  }), [randomOpacity]);
  const decorate = useMemo(() => decorateWith(), [decorateWith]);

  // Fills run in a Web Worker (workers/fillWorker.js) so big grids and image
  // fills don't freeze the interface. Only the newest request applies; one
  // started while another is running supersedes it.
  const setBusy = useAppStore(s => s.setBusy);
  const fillSeq = useRef(0);
  const fillInWorker = useCallback(async (fillId, settings, extra = {}) => {
    if (!activeAssets.length || !gridComputed) return { error: 'Enable some shapes in the Assets panel first.' };
    const seq = ++fillSeq.current;
    setBusy('Filling…');
    try {
      const result = await runFillInWorker({
        fillId, settings, grid: gridComputed, assets: activeAssets, imagePixels,
        layoutMask: layoutGridMask, maxScale, scaleFreq, ...extra,
      });
      return seq === fillSeq.current ? result : { stale: true };
    } finally {
      if (seq === fillSeq.current) setBusy(null);
    }
  }, [activeAssets, gridComputed, imagePixels, layoutGridMask, maxScale, scaleFreq, setBusy]);

  const handleFillGaps = useCallback(async () => {
    const result = await fillInWorker('gaps', null, { existing: placedBlocksRef.current });
    if (result.stale) return;
    if (result.error) { showToast(result.error); return; }
    const current = placedBlocksRef.current;
    pushHistory(current, { label: 'Fill Gaps' });
    setPlacedBlocks([...current, ...dressBlocks(result.blocks.map(decorate), { ...shapeDoc, around: current, colourCtx, pool: activeAssets })]);
    syncHistorySize();
  }, [fillInWorker, pushHistory, setPlacedBlocks, syncHistorySize, decorate, showToast, shapeDoc, colourCtx, activeAssets]);

  // Current settings for each fill, by fill id.
  const fillSettingsById = useMemo(() => ({
    glitch: glitchSettings, strip: stripSettings, multiStrip: multiStripSettings, edge: edgeSettings,
    brightness: brightnessSettings, noise: noiseSettings, geometric: geometricSettings, halftone: halftoneSettings,
    voronoi: voronoiSettings, spiral: spiralSettings, flowField: flowFieldSettings, fractal: fractalSettings,
    mondrian: mondrianSettings, golden: goldenSettings, organic: organicSettings, silhouette: silhouetteSettings,
    regions: regionSettings,
  }), [regionSettings, glitchSettings, stripSettings, multiStripSettings, edgeSettings, brightnessSettings, noiseSettings, geometricSettings, halftoneSettings, voronoiSettings, spiralSettings, flowFieldSettings, fractalSettings, mondrianSettings, goldenSettings, organicSettings, silhouetteSettings]);

  // The blocks a fill produces, or { error } when it can't place anything
  // ({ stale } if a newer fill replaced it). `settings` defaults to the
  // fill's saved settings.
  // Locked shapes (Layers panel) survive every fill; the fill packs around them.
  // A packSeed makes the result repeatable: the same seed and settings give
  // the same layout and colours (live preview re-runs a fill this way).
  // `colours` stands in for the document's colours when they're about to change.
  const computeFill = useCallback(async (fillId, settings = fillSettingsById[fillId], { packSeed = null, colours = colourCtx } = {}) => {
    const locked = placedBlocksRef.current.filter(b => b.locked && b.type !== 'wireframe');
    // The silhouette is rasterised here (it needs the DOM); the worker packs its cells.
    let maskCells = null;
    if (fillId === 'silhouette') {
      if (!settings?.src) return { error: 'Load an SVG or PNG in the Silhouette settings first.' };
      try {
        const cov = await silhouetteCoverage(gridComputed.cols, gridComputed.rows, settings);
        maskCells = silhouetteCells(cov, gridComputed.cols, gridComputed.rows, settings);
      } catch (err) {
        return { error: err.message };
      }
    }
    // Colour Regions: the regions are found here, the worker packs each one.
    let regionPlan = null;
    if (fillId === 'regions') {
      if (!imagePixels) return { error: 'Colour Regions needs an image in Image colour mode.' };
      const regions = regionDefaults(settings.numRegions, settings.regions).slice(0, settings.numRegions);
      const found = computeColourRegions(gridComputed, imagePixels, settings);
      const lists = regionCellLists(found, gridComputed, regions, settings.seed);
      const packs = useShapeStore.getState().packs;
      regionPlan = regions.map((r, i) => ({
        cells: lists[i],
        assets: r.shapes === 'enabled' ? activeAssets
          : (packs.find(p => p.id === r.shapes)?.assetIds ?? []).map(assetById).filter(Boolean),
        maxScale: r.maxScale ?? 1, scaleFreq: r.scaleFreq ?? 60,
      }));
    }
    const result = await fillInWorker(fillId, settings, { existing: locked, maskCells, packSeed, regionPlan });
    if (result.error || result.stale) return result;
    const rng = packSeed == null ? Math.random : mulberry32(packSeed ^ 0x5bd1e995);
    const ownSeeds = fillId === 'mondrian' || fillId === 'golden'; // from their Seed setting
    const shapes = dressBlocks(result.blocks.map(ownSeeds ? b => ({ ...b, ...randomOpacity(rng) }) : decorateWith(rng)), {
      ...shapeDoc, around: locked, seed: ownSeeds ? settings.seed : packSeed, colourCtx: colours,
      // Colour Regions gives each region its own shapes, so they aren't swapped.
      pool: fillId === 'regions' ? null : activeAssets,
    });
    // The standard fill keeps the active layout's wireframe placeholders.
    const wireframes = fillId === 'standard' && layoutGridMask ? placedBlocksRef.current.filter(b => b.type === 'wireframe') : [];
    return { blocks: [...wireframes, ...locked, ...shapes] };
  }, [fillInWorker, fillSettingsById, decorateWith, randomOpacity, layoutGridMask, gridComputed, imagePixels, activeAssets, shapeDoc, colourCtx]);

  // The design the last fill made, while it's untouched: { fillId, packSeed,
  // blocks }. Live preview (below) re-runs that fill when its settings change.
  const liveFill = useRef(null);
  const fillsRunning = useRef(0);
  const newPackSeed = () => Math.floor(Math.random() * 0x80000000);
  const blocksNow = useCallback(() => useDocumentStore.getState().docs[docId]?.state.placedBlocks, [docId]);

  // Runs a fill as one undoable step. `fields` are document fields the
  // caller changed alongside it, so undo restores those too.
  // opts.packSeed repeats a layout (presets); opts.label names the step.
  const runFill = useCallback(async (fillId, settings, fields, opts = {}) => {
    const packSeed = opts.packSeed ?? newPackSeed();
    fillsRunning.current++;
    const result = await computeFill(fillId, settings, { packSeed }).finally(() => { fillsRunning.current--; });
    if (result.stale) return false;
    if (result.error) { showToast(result.error); return false; }
    pushHistory(placedBlocksRef.current, { label: opts.label ?? `Fill — ${FILLS_BY_ID[fillId]?.label ?? fillId}`, fields });
    setPlacedBlocks(result.blocks);
    liveFill.current = { fillId, packSeed, blocks: result.blocks, settings: settings ?? fillSettingsById[fillId] };
    syncHistorySize();
    return true;
  }, [computeFill, fillSettingsById, pushHistory, setPlacedBlocks, syncHistorySize, showToast]);

  // Live preview (4.13): while the design is the untouched result of the
  // fill shown in Generate, changing its settings re-runs it with the same seed, so only
  // what the setting controls changes. It isn't an undo step of its own:
  // the settings change is (see useHistory), and undo puts this design back.
  const liveFillSettings = fillSettingsById[activeFill] ?? null;
  const liveFillPrev = useRef(liveFillSettings);
  useEffect(() => {
    const prev = liveFillPrev.current;
    liveFillPrev.current = liveFillSettings;
    const live = liveFill.current;
    if (!live || live.fillId !== activeFill || !liveFillSettings || prev === liveFillSettings || prev == null || live.settings === liveFillSettings) return;
    if (appMode !== 'gridBuilder' || blocksNow() !== live.blocks || isRestoring()) return;
    const timer = setTimeout(async () => {
      const result = await computeFill(live.fillId, liveFillSettings, { packSeed: live.packSeed });
      if (result.stale || result.error || liveFill.current !== live || blocksNow() !== live.blocks) return;
      setPlacedBlocks(result.blocks);
      liveFill.current = { ...live, blocks: result.blocks, settings: liveFillSettings };
    }, 50);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveFillSettings]);

  // New random colours for the same shapes, still carried on from cell to cell.
  const handleRandomRerun = useCallback(() => {
    setPlacedBlocks(prev => dressBlocks(prev.map(b => ({ ...b, colorSeed: Math.floor(Math.random() * 0x80000000) })), { ...shapeDoc, colourCtx, coloursOnly: true }));
  }, [setPlacedBlocks, shapeDoc, colourCtx]);

  // Another colour mode, or more or fewer colours: an untouched fill keeps its
  // shapes and picks colours that suit the new ones, or shapes would get their
  // background's colour and stop lining up.
  const recolourKey = `${colorMode}|${activePalette.length}|${activeBgColors.length}|${colorMode === 'random' ? paletteMix ?? '' : ''}`;
  const recolourPrev = useRef(recolourKey);
  useEffect(() => {
    if (recolourPrev.current === recolourKey) return;
    recolourPrev.current = recolourKey;
    const live = liveFill.current;
    if (appMode !== 'gridBuilder' || isRestoring() || !live || fillsRunning.current || blocksNow() !== live.blocks) return;
    // Starting from the fill's seed, so sliding a share back brings back the same colours.
    const loose = live.blocks.filter(b => !b.locked && !b.colorLocked).map(b => ({ ...b, colorSeed: hashCell(live.packSeed, b.gridCol, b.gridRow) >>> 1 }));
    const done = new Map(dressBlocks(loose, {
      ...shapeDoc, colourCtx, coloursOnly: true, seed: live.packSeed, around: live.blocks.filter(b => b.locked || b.colorLocked),
    }).map(b => [b.id, b]));
    const next = live.blocks.map(b => done.get(b.id) ?? b);
    liveFill.current = { ...live, blocks: next };
    setPlacedBlocks(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recolourKey]);

  // Shape sizes and colour modes: placed shapes follow the sliders in place.
  const refitKey = `${shapeFit.contained},${shapeFit.crop}`;
  const refitPrev = useRef({ refitKey, shapeColours });
  useEffect(() => {
    const prev = refitPrev.current;
    if (prev.refitKey === refitKey && prev.shapeColours === shapeColours) return;
    refitPrev.current = { refitKey, shapeColours };
    if (appMode !== 'gridBuilder' || isRestoring()) return;
    const blocks = blocksNow();
    const next = blocks && refitBlocks(blocks, { shapeFit, shapeColours });
    if (!next || next === blocks) return;
    if (liveFill.current?.blocks === blocks) liveFill.current = { ...liveFill.current, blocks: next };
    setPlacedBlocks(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refitKey, shapeColours]);

  // Settings that change which size, turn or shape a cell gets re-run the
  // fill while its design is untouched, with the same seed. So does a size at
  // which another shape starts to fill its cell, when those are skipped.
  const rerunKey = useMemo(() => {
    const full = !shapeFit.skipFull ? [] : activeAssets.filter(a => a.shape && kindOf(a) === 'size'
      && ((shapeFit.modes.cropped && fillsAt(a) <= shapeFit.crop) || (shapeFit.modes.contained && fillsAt(a) <= shapeFit.contained))).map(a => a.id);
    return JSON.stringify([shapeFit.modes, shapeFit.ratios, shapeFit.skipFull, shapeFit.connect, shapeTurns, full, shapeMix]);
  }, [shapeFit, shapeTurns, activeAssets, shapeMix]);
  const rerunPrev = useRef(rerunKey);
  useEffect(() => {
    if (rerunPrev.current === rerunKey) return;
    rerunPrev.current = rerunKey;
    if (appMode !== 'gridBuilder' || isRestoring()) return;
    const timer = setTimeout(async () => {
      const live = liveFill.current;
      if (!live || fillsRunning.current || blocksNow() !== live.blocks) return;
      const result = await computeFill(live.fillId, live.settings, { packSeed: live.packSeed });
      if (result.stale || result.error || liveFill.current !== live || blocksNow() !== live.blocks) return;
      setPlacedBlocks(result.blocks);
      liveFill.current = { ...live, blocks: result.blocks };
    }, 60);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rerunKey]);

  // Surprise Me: a random fill with random settings, a random palette and a
  // fresh seed, as one undo step. Grid size and enabled shapes stay as they are.
  const surpriseMe = useCallback(async () => {
    if (!activeAssets.length || !gridComputed) return;
    // A few attempts, since some random settings leave nothing to fill.
    for (let attempt = 0; attempt < 6; attempt++) {
      const { fill, settings, palette } = pickSurprise({
        canUseImage: !!imagePixels, libraries: useLibraryStore.getState().libraries,
        settingsOf: key => useDocumentStore.getState().docs[docId]?.state[key],
      });
      const state = useDocumentStore.getState().docs[docId]?.state;
      if (!state) return;
      const merged = fill.settingsKey ? { ...state[fill.settingsKey], ...settings } : undefined;
      const packSeed = newPackSeed();
      // A palette only shows in a palette-based colour mode.
      const colorMode = state.colorMode === 'none' || (state.colorMode === 'image' && !imagePixels) ? 'random' : state.colorMode;
      const extra = state.shapeColors.filter(c => c.source === 'custom' && c.enabled).map(c => c.hex);
      const result = await computeFill(fill.id, merged, { packSeed, colours: { ...colourCtx, colorMode, palette: [...palette.colours, ...extra], mix: null } });
      if (result.stale) return;
      if (result.error) continue;

      // Read again: the document may have changed while the fill ran.
      const now = useDocumentStore.getState().docs[docId]?.state;
      if (!now) return;
      const pinned = new Set(now.placedBlocks.flatMap(b => Object.values(b.slotPins ?? {})));
      const tag = crypto.randomUUID().slice(0, 4);
      const next = {
        activeFill: fill.id,
        paletteKey: palette.name,
        // Keep user-added and pinned swatches, as applying a library does.
        shapeColors: [
          ...palette.colours.map((hex, i) => ({ id: `p-surprise-${tag}-${i}`, hex, enabled: true, source: 'palette' })),
          ...now.shapeColors.filter(c => c.source === 'custom' || pinned.has(c.id))
            .map(c => (c.source === 'custom' ? c : { ...c, enabled: false, source: 'custom' })),
        ],
        colorMode,
        colourMix: {},
        ...(fill.settingsKey ? { [fill.settingsKey]: merged } : {}),
      };
      const before = Object.fromEntries(Object.keys(next).map(k => [k, now[k]]));
      pushHistory(placedBlocksRef.current, { label: `Surprise Me — ${fill.label}`, fields: before });
      for (const [k, v] of Object.entries(next)) useDocumentStore.getState().setField(docId, k, v);
      setPlacedBlocks(result.blocks);
      liveFill.current = { fillId: fill.id, packSeed, blocks: result.blocks, settings: merged };
      syncHistorySize();
      showToast(`Surprise: ${fill.label} with ${palette.name}`);
      return;
    }
    showToast('Surprise Me couldn’t find a fill that works here — try again');
  }, [activeAssets, gridComputed, docId, imagePixels, computeFill, colourCtx, pushHistory, setPlacedBlocks, syncHistorySize, showToast]);

  // Sourced from the app's active theme rather than its own colour pickers
  // — changing the palette/background reshapes future knotwork fills too.
  const knotworkThemeColors = useMemo(() => ({
    fg: activePalette[0] ?? '#8a1f11',
    bg: canvasBg,
    palette: activePalette.length ? activePalette : ['#8a1f11'],
    // Only wired through when inkMode is 'image' -- composeKnotworkLayers
    // ignores these otherwise. backdropPixels is the same buffer the
    // Palette Extractor already samples from (loaded whenever backdropSrc
    // changes), reused here rather than re-downsampling the image again.
    imagePixels: knotworkSettings.inkMode === 'image' ? backdropPixels : null,
    imageFit: backdropSettings.fit,
  }), [activePalette, canvasBg, knotworkSettings.inkMode, backdropPixels, backdropSettings.fit]);

  // Builds the placed blocks for the given knotwork settings -- one vector
  // block per strand / dot, plus any centre-motif layers -- confined to the
  // grid's own inset footprint (same cols/rows/border the preview shows) so
  // the generated pattern lines up with what was previewed before hitting
  // Fill, rather than bleeding past the border to the page edges.
  // layoutOf(prefix, sig): a design's hand-built layout to draw instead of
  // walking one from the seed (prefix '' is the main design, 'p<id>:' a plate).
  const buildKnotworkBlocks = useCallback((fullSettings, layoutOf = () => null) => {
    if (!gridComputed) return null;
    const localGrid = { cols: gridComputed.cols, rows: gridComputed.rows, cellSize: 100, gridOriginX: 0, gridOriginY: 0 };
    // The main design, then any plates stacked over it.
    return [
      ...buildMeanderBlocks(composeKnotworkLayers(localGrid, fullSettings, layoutOf('', meanderLayoutSig(localGrid, fullSettings))), gridComputed),
      ...composeMeanderPlates(fullSettings, gridComputed, layoutOf),
    ];
  }, [gridComputed]);

  // Rebuilds the current design in place, carrying each strand's layer
  // edits across -- including its colour when keepFill, i.e. when only the
  // shape changed. The layout is the one on the canvas (its blocks' cells,
  // so hand edits stay) while its layout settings are unchanged, else laid
  // out from the seed; `fresh` always lays it out from the seed. Old
  // single-image designs (before v1.4.1) are simply replaced.
  const regenerateKnotwork = useCallback((fullSettings, label, { keepFill, fresh = false }) => {
    const prev = placedBlocksRef.current;
    if (!prev.length) return;
    const blocks = buildKnotworkBlocks(fullSettings, fresh ? undefined : (prefix, sig) => meanderRebuildLayout(prev, prefix, sig));
    if (!blocks) return;
    pushHistory(prev, { label });
    setPlacedBlocks(carryGeneratedEdits(blocks, prev, { keepFill, swatchMap }));
    syncHistorySize();
  }, [buildKnotworkBlocks, pushHistory, setPlacedBlocks, syncHistorySize, swatchMap]);

  // Hand edits (Build tool, Delete): strands taken out with their symmetric
  // partners, or grown into empty cells, each as one undo step. The design
  // is drawn again from the layout on the canvas -- adopted as current even
  // if a layout setting has changed since -- and every strand keeps its edits.
  // The blocks to edit: a design from before v1.11 carries no cells, so it's
  // rebuilt (same seed, same strands) to get them.
  const knotworkHandBase = useCallback(() => {
    const prev = placedBlocksRef.current;
    if (!prev.some(b => isMeanderStrand(b, /^(p[^:]+:)?/.exec(b.meanderKey ?? '')[0]) && !b.cells)) return prev;
    const fresh = buildKnotworkBlocks({ ...knotworkSettings, ...knotworkThemeColors });
    return fresh ? carryGeneratedEdits(fresh, prev, { keepFill: true, swatchMap }) : prev;
  }, [buildKnotworkBlocks, knotworkSettings, knotworkThemeColors, swatchMap]);
  // layoutOf(prefix): each design's new layout, or null to keep the one on the canvas.
  // dropKeys: other generated layers (a plate's background...) deleted with it.
  const commitKnotworkHand = useCallback((base, layoutOf, label, dropKeys = null) => {
    const prev = placedBlocksRef.current;
    const built = buildKnotworkBlocks({ ...knotworkSettings, ...knotworkThemeColors },
      (prefix, sig) => { const l = layoutOf(prefix) ?? meanderRebuildLayout(base, prefix, sig); return l && { ...l, sig }; });
    if (!built) return;
    const next = carryGeneratedEdits(built, base, { keepFill: true, swatchMap })
      .filter(b => !dropKeys?.has(b.meanderKey));
    pushHistory(prev, { label });
    placedBlocksRef.current = next;
    setPlacedBlocks(next);
    const ids = new Set(next.map(b => b.id));
    setSelectedIds(sel => new Set([...sel].filter(id => ids.has(id))));
    syncHistorySize();
  }, [buildKnotworkBlocks, knotworkSettings, knotworkThemeColors, swatchMap, pushHistory, setPlacedBlocks, setSelectedIds, syncHistorySize]);

  // Takes out the given layers: strands with their symmetric partners (the
  // main design's), anything else generated just as itself. False when
  // there's nothing to take out.
  const removeKnotworkByHand = useCallback((ids, label) => {
    const base = knotworkHandBase();
    const gone = new Set(), dropKeys = new Set();
    for (const b of base) {
      if (!ids.has(b.id) || b.locked || b.meanderKey == null) continue;
      if (isMeanderStrand(b)) {
        for (const id of meanderPartners(base, b, knotworkSettings, gridComputed)) {
          if (!base.find(x => x.id === id)?.locked) gone.add(id);
        }
      } else if (/^p[^:]+:[sd]\d+$/.test(b.meanderKey)) {
        gone.add(b.id);
      } else {
        dropKeys.add(b.meanderKey);
      }
    }
    if (!gone.size && !dropKeys.size) return false;
    const goneKeys = new Set(base.filter(b => gone.has(b.id)).map(b => b.meanderKey));
    const layoutOf = (prefix) => {
      const l = meanderLayoutOf(base, prefix);
      if (!l) return null;
      const keep = e => !goneKeys.has(prefix + e.key);
      return { ...l, strands: l.strands.filter(keep), dots: l.dots.filter(keep) };
    };
    commitKnotworkHand(base, layoutOf, label ?? (gone.size > 1 ? `Remove ${gone.size} Strands` : 'Remove Strand'), dropKeys);
    return true;
  }, [knotworkHandBase, knotworkSettings, gridComputed, commitKnotworkHand]);

  // Build tool, Meander: a strand under the pointer (or in the cell) comes
  // out; an empty cell of the main design grows a new strand.
  const knotworkBuildAt = useCallback((pt) => {
    if (!gridComputed) return;
    const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
    const base = knotworkHandBase();
    const top = vectorAt(pt, base, gridComputed);
    if (top?.meanderKey?.startsWith('p')) {
      if (top.locked) { showToast('That layer is locked (Layers panel)'); return; }
      if (/^p[^:]+:[sd]\d+$/.test(top.meanderKey)) removeKnotworkByHand(new Set([top.id]));
      else showToast('Build grows strands in the main design, not on a plate');
      return;
    }
    const col = Math.floor((pt.x - gridOriginX) / cellSize), row = Math.floor((pt.y - gridOriginY) / cellSize);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    const hit = meanderStrandAt(base, '', col, row);
    if (hit) {
      if (hit.locked) { showToast('That strand is locked (Layers panel)'); return; }
      removeKnotworkByHand(new Set([hit.id]));
      return;
    }
    const local = { cols, rows, cellSize: 100, gridOriginX: 0, gridOriginY: 0 };
    const layout = meanderLayoutOf(base, '') ?? { strands: [], dots: [] };
    const grown = growMeanderStrands(local, knotworkSettings, layout, { col, row }, Math.random);
    if (!grown.length) { showToast('No room to grow a strand here'); return; }
    const next = addMeanderStrands(layout, grown);
    const cells = grown.reduce((n, s) => n + s.length, 0);
    commitKnotworkHand(base, prefix => (prefix === '' ? next : null),
      grown.length > 1 ? `Grow ${grown.length} Strands` : cells > 1 ? 'Grow Strand' : 'Grow Dot');
  }, [gridComputed, knotworkHandBase, removeKnotworkByHand, knotworkSettings, commitKnotworkHand, showToast]);

  // Randomises the seed on every press rather than reusing whatever was
  // last set, so each click of Fill gives a fresh variation without
  // needing to separately manage the seed field first -- UNLESS a
  // seedWord is set, in which case the whole point is that the same word
  // always reproduces the same design, so the word-derived seed already in
  // knotworkSettings.seed is left alone.
  // A new seed (typed, the dice, or one picked from the seed history) lays
  // the design out again, like a seed change in the other modes. Generate
  // and Surprise Me build their own design and record their seed up front.
  // knotSeedRef: the seed the current design was laid out with.
  const knotSeedRef = useRef(null);
  useEffect(() => {
    // The live seed, not this render's: an effect re-run (React StrictMode)
    // mustn't record a seed that Generate has already replaced.
    const seed = useDocumentStore.getState().docs[docId]?.state.knotworkSettings?.seed ?? knotworkSettings.seed;
    if (knotSeedRef.current === null) { knotSeedRef.current = seed; return; }
    if (knotSeedRef.current === seed) return;
    if (appMode !== 'knotwork' || !placedBlocksRef.current.some(isMeanderBlock) || isRestoring()) { knotSeedRef.current = seed; return; }
    const timer = setTimeout(() => {
      knotSeedRef.current = seed;
      regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors }, 'New Seed', { keepFill: false, fresh: true });
    }, 60);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knotworkSettings.seed]);

  const handleKnotworkFill = useCallback(() => {
    if (!gridComputed) return;
    const seed = knotworkSettings.seedWord ? knotworkSettings.seed : Math.floor(Math.random() * 0x80000000);
    // Unlike seed, this always re-rolls on Fill even when a word is set --
    // the scatter layout is deliberately not reproduced from the word hash.
    const letterArrangementSeed = Math.floor(Math.random() * 0x80000000);
    const nextSettings = { ...knotworkSettings, seed, letterArrangementSeed };
    knotSeedRef.current = seed;
    setKnotworkSettings(nextSettings);
    const blocks = buildKnotworkBlocks({ ...nextSettings, ...knotworkThemeColors });
    if (!blocks) return;
    pushHistory(placedBlocks, { label: 'Generate' });
    setPlacedBlocks(blocks);
    setSelectedIds(new Set());
    syncHistorySize();
  }, [gridComputed, knotworkSettings, knotworkThemeColors, buildKnotworkBlocks, placedBlocks, pushHistory, syncHistorySize, setSelectedIds]);

  // Swatch edits (or a library applied from the Swatches panel) re-render the
  // current Meander design in place -- same seed, so the same layout with the
  // new colours. Debounced so dragging in the colour picker doesn't rebuild
  // the design every frame; skipped on mount (e.g. switching to this tab) and
  // when nothing has been generated yet.
  const knotPaletteSig = activePalette.join(',');
  const knotPaletteRef = useRef(null);
  const knotRegenTimer = useRef(null);
  useEffect(() => {
    const prev = knotPaletteRef.current;
    knotPaletteRef.current = knotPaletteSig;
    if (prev === null || prev === knotPaletteSig) return;
    if (appMode !== 'knotwork' || !placedBlocksRef.current.length || isRestoring()) return;
    clearTimeout(knotRegenTimer.current);
    knotRegenTimer.current = setTimeout(() => {
      regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors }, 'Swatch Change', { keepFill: false });
    }, 120);
    return () => clearTimeout(knotRegenTimer.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knotPaletteSig]);

  // Shape settings (strand width, corner radii, terminal dots...) reshape the
  // current design in place -- same seed, same layout, and every strand keeps
  // its colour, visibility and lock. Layout settings (density, walls,
  // symmetry, word...) still wait for the next Fill. Debounced like the
  // palette above so a slider drag rebuilds once it settles.
  const shapeSigOf = s => [
    s.strandWidthRatio, s.capRoundness, s.innerRadius, s.outerRadius, s.bendLinked, s.showTerminalDots,
    s.widthJitter, s.tension,
  ].join('|');
  const knotShapeSig = shapeSigOf(knotworkSettings);
  const knotShapeRef = useRef(null);
  const knotShapeTimer = useRef(null);
  useEffect(() => {
    const prev = knotShapeRef.current;
    knotShapeRef.current = knotShapeSig;
    if (prev === null || prev === knotShapeSig) return;
    if (appMode !== 'knotwork' || !placedBlocksRef.current.some(isMeanderBlock) || isRestoring()) return;
    clearTimeout(knotShapeTimer.current);
    knotShapeTimer.current = setTimeout(() => {
      regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors }, 'Reshape Strands', { keepFill: true });
    }, 60);
    return () => clearTimeout(knotShapeTimer.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knotShapeSig]);

  // Plate edits (Meander panel › Plates) rebuild the design in place, keeping
  // each strand's edits; each plate is a named group.
  const knotPlates = knotworkSettings.plates ?? [];
  const knotPlatesSig = JSON.stringify(knotPlates);
  const knotPlatesRef = useRef(null);
  useEffect(() => {
    const prev = knotPlatesRef.current;
    knotPlatesRef.current = knotPlatesSig;
    const names = Object.fromEntries(knotPlates.map(p => [`meander-plate-${p.id}`, p.name]));
    if (Object.entries(names).some(([id, name]) => groupNames[id] !== name)) setGroupNames(n => ({ ...n, ...names }));
    if (prev === null || prev === knotPlatesSig) return;
    if (appMode !== 'knotwork' || !placedBlocksRef.current.some(isMeanderBlock) || isRestoring()) return;
    const timer = setTimeout(() => {
      regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors }, 'Plates', { keepFill: true });
    }, 60);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knotPlatesSig]);

  // Surprise Me for Meander: every setting MEANDER_SCHEMA gives a `surprise`
  // (walker, symmetry, strand shape, a fresh seed) as one Generate. The
  // palette is left alone (Recolour or the Swatches panel change it). The
  // new shape signature is recorded up front so the reshape effect above
  // doesn't rebuild the design a second time.
  const handleKnotworkSurprise = useCallback(() => {
    if (!gridComputed) return;
    const r = Math.random;
    const nextSettings = {
      ...knotworkSettings,
      ...surpriseValues(MEANDER_SCHEMA, knotworkSettings, r),
      letterArrangementSeed: Math.floor(r() * 0x80000000), colorSeed: Math.floor(r() * 0x80000000) || 1,
    };
    knotShapeRef.current = shapeSigOf(nextSettings);
    knotSeedRef.current = nextSettings.seed;
    setKnotworkSettings(nextSettings);
    const blocks = buildKnotworkBlocks({ ...nextSettings, ...knotworkThemeColors });
    if (!blocks) return;
    pushHistory(placedBlocks, { label: 'Surprise Me' });
    setPlacedBlocks(blocks);
    setSelectedIds(new Set());
    syncHistorySize();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- shapeSigOf is a pure helper
  }, [gridComputed, knotworkSettings, knotworkThemeColors, buildKnotworkBlocks, placedBlocks, pushHistory, syncHistorySize, setSelectedIds]);

  // The paper colour shows through between strands by itself; only the
  // centre motif bakes it in (the gaps in its interlace), so that gets
  // rebuilt. Strand colours are left as they are. Takes the new colour as a
  // param rather than reading canvasBg from the closure, since
  // setCanvasBg's update isn't visible synchronously here.
  const handleKnotworkCanvasBgChange = useCallback((color) => {
    setCanvasBg(color);
    if (appMode !== 'knotwork' || !gridComputed || !placedBlocks.length) return;
    regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors, bg: color }, 'Paper Colour', { keepFill: true });
  }, [appMode, gridComputed, knotworkSettings, knotworkThemeColors, placedBlocks.length, regenerateKnotwork, setCanvasBg]);

  // Reassigns which strand gets which palette colour without touching the
  // knot layout itself -- a fresh colorSeed reshuffles the strand-to-colour
  // mapping (knotworkCompose.js), while knotworkSettings.seed (the actual
  // geometry) is left untouched, so the shapes on screen stay exactly where
  // they are and only their colours move.
  const handleKnotworkRecolour = useCallback(() => {
    if (!gridComputed || placedBlocks.length === 0) return;
    const colorSeed = Math.floor(Math.random() * 0x80000000) || 1;
    const nextSettings = { ...knotworkSettings, colorSeed };
    setKnotworkSettings(nextSettings);
    regenerateKnotwork({ ...nextSettings, ...knotworkThemeColors }, 'Recolour Strands', { keepFill: false });
  }, [gridComputed, knotworkSettings, knotworkThemeColors, placedBlocks.length, regenerateKnotwork, setKnotworkSettings]);

  // ── Linework ───────────────────────────────────────────────────────────────
  // The design is rebuilt whenever its settings, the grid or the colours
  // change, carrying each layer's edits (visibility, lock, pinned colour)
  // across. Every generated block carries a signature of what it was built
  // from, so undo — which restores blocks and settings together — doesn't
  // trigger a rebuild. Settings changes are undoable steps; colour and grid
  // changes just recolour / refit, as they do in the other modes.
  const [lineworkSettingsRaw, setLineworkSettings] = useDocField('lineworkSettings');
  const lineworkSettings = useMemo(() => mergeLineworkSettings(lineworkSettingsRaw), [lineworkSettingsRaw]);
  const isLinework = appMode === 'linework';
  const lineworkRoles = useMemo(() => {
    const hexOf = (id) => (id && swatchMap[id]) || null;
    return {
      ink: hexOf(lineworkSettings.inkSwatch) ?? activePalette[0] ?? '#111111',
      ground: hexOf(lineworkSettings.groundSwatch) ?? canvasBg,
      shadow: hexOf(lineworkSettings.shadowSwatch) ?? '#000000',
    };
  }, [lineworkSettings.inkSwatch, lineworkSettings.groundSwatch, lineworkSettings.shadowSwatch, swatchMap, activePalette, canvasBg]);

  // Silhouette masks are rasterised asynchronously; cached per grid size.
  // Each layer's mask uses that layer's own settings (layerMaskSettings).
  const [silhouetteTick, setSilhouetteTick] = useState(0);
  const silhouetteCache = useRef(new Map());
  const maskCache = useRef(new Map());
  const lineworkMaskFor = useCallback((settings) => (li, cols, rows) => {
    const cfg = settings.layers[li];
    // A shape plate in Mask mode: its shape, as a silhouette (compose.js asShapeMask).
    const shapeMask = li > 0 && isShapePlate(cfg) && cfg.shapeMode === 'mask';
    if (!shapeMask && (!cfg?.mask || cfg.mask === 'none')) return null;
    if (!gridComputed) return null;
    const own = shapeMask ? shapeMaskSettings(cfg.shapeClip)
      : layerMaskSettings(cfg, cfg.mask === 'word' ? settings.word : fillSettingsById[cfg.mask]);
    if (shapeMask || cfg.mask === 'silhouette') {
      const s = own;
      if (!s?.src) return null;
      const key = `${JSON.stringify(s)}|${cols}x${rows}`;
      const hit = silhouetteCache.current.get(key);
      if (hit && hit !== 'pending') return hit;
      if (!hit) {
        silhouetteCache.current.set(key, 'pending');
        silhouetteCoverage(cols, rows, s)
          // A Set of "col,row", as every other mask (silhouetteCells lists them).
          .then(cov => { silhouetteCache.current.set(key, new Set(silhouetteCells(cov, cols, rows, s))); setSilhouetteTick(t => t + 1); })
          .catch(() => silhouetteCache.current.delete(key));
      }
      return null;
    }
    const key = `${cfg.mask}|${cols}x${rows}|${cfg.seed}|${JSON.stringify(own)}|${!!imagePixels}`;
    if (maskCache.current.has(key)) return maskCache.current.get(key);
    const mask = computeLineworkMask(cfg.mask, {
      cols, rows, realGrid: gridComputed, settings: own, imagePixels, word: own, seed: cfg.seed,
    });
    if (maskCache.current.size > 40) maskCache.current.clear();
    maskCache.current.set(key, mask);
    return mask;
  }, [gridComputed, fillSettingsById, imagePixels]);

  // Exact mask edges (maskEdge 'exact'): the Silhouette or Word mask drawn
  // at high resolution over the layer's box and traced into its outline
  // (utils/linework/traceMask.js). Traced asynchronously and cached by the
  // mask's settings and the box's shape; until then the layer uses cells.
  const exactCache = useRef(new Map());
  const lineworkMaskShapeFor = useCallback((settings) => (li, lw, lh) => {
    const cfg = settings.layers[li];
    if (cfg?.maskEdge !== 'exact' || !['silhouette', 'word'].includes(cfg.mask)) return null;
    const own = layerMaskSettings(cfg, cfg.mask === 'word' ? settings.word : fillSettingsById[cfg.mask]);
    if (cfg.mask === 'word' && (!own?.text?.trim() || own.layout === 'scatter')) return null;
    if (cfg.mask === 'silhouette' && !own?.src) return null;
    const aspect = Math.round((lw / lh) * 100) / 100;
    const key = `${cfg.mask}|${JSON.stringify(own)}|${aspect}`;
    const hit = exactCache.current.get(key);
    if (hit && hit !== 'pending') return hit;
    if (!hit) {
      exactCache.current.set(key, 'pending');
      const [W, H] = rasterSize(aspect);
      const raster = cfg.mask === 'word'
        ? Promise.resolve(rasterWord(own.text, own.letterSize, W, H))
        : silhouetteRaster(own, W, H);
      raster.then(on => {
        if (exactCache.current.size > 30) exactCache.current.clear();
        exactCache.current.set(key, on ? traceRings(on, W, H) : []);
        setSilhouetteTick(t => t + 1);
      }).catch(() => exactCache.current.delete(key));
    }
    return null;
  }, [fillSettingsById]);

  // Everything a Linework design is built from, hashed. LINEWORK_ENGINE is
  // part of it, so a design saved by an older generator rebuilds on open.
  const lineworkSig = useMemo(() => {
    if (!isLinework || !gridComputed) return null;
    const masks = lineworkSettings.layers.map(l => (l.mask && l.mask !== 'none' && l.mask !== 'word'
      ? layerMaskSettings(l, fillSettingsById[l.mask]) : null));
    // The colour modes in use: the document's and any layer's own.
    const modes = new Set([colorMode, ...lineworkSettings.layers.map(l => l.colorMode)]);
    const str = JSON.stringify([
      LINEWORK_ENGINE, lineworkDesign(lineworkSettings), gridComputed.cols, gridComputed.rows, colorMode, activePalette, lineworkRoles, modes.has('random') ? paletteMix : null,
      modes.has('gradient') ? activeGradientSettings : null, modes.has('mesh') ? meshSettings : null,
      modes.has('image') ? imageSrc : null,
      lineworkSettings.inkFromImage ? [backdropSrc, backdropSettings.fit, !!backdropPixels] : null,
      masks, silhouetteTick, !!imagePixels, activeLayoutId,
      // The swatches plate outlines are painted with.
      lineworkSettings.layers.flatMap(l => (l.outlines ?? []).map(o => (o.colour?.startsWith('swatch:') ? swatchMap[o.colour.slice(7)] ?? null : null))),
    ]);
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
    return `${h.toString(36)}-${str.length.toString(36)}`;
  }, [isLinework, gridComputed, lineworkSettings, colorMode, activePalette, lineworkRoles, activeGradientSettings, meshSettings, imageSrc, backdropSrc, backdropSettings.fit, backdropPixels, fillSettingsById, silhouetteTick, imagePixels, activeLayoutId, swatchMap, paletteMix]);

  // With a page layout active, a Linework design fills the layout's grid areas.
  const lineworkAreas = useMemo(() => (activeLayout && gridComputed
    ? computeLayoutRegions(activeLayout, gridComputed).filter(r => r.role === 'grid').map(({ x, y, w, h }) => ({ x, y, w, h }))
    : null), [activeLayout, gridComputed]);

  // Plates are sized in cells: when the base layer has more or fewer cells
  // (artboard, columns, border, orientation), they scale with it so the
  // design keeps its proportions (fitPlates). Made during the user's grid
  // change, it folds into that undo step, and undo puts back the matching
  // plateFit, so the plates aren't scaled twice.
  useEffect(() => {
    if (!isLinework || !gridComputed) return;
    const area = lineworkAreas?.[0] ?? { w: gridComputed.cols, h: gridComputed.rows };
    const f = lineworkBaseFrame(lineworkSettings, { cols: area.w, rows: area.h });
    const next = fitPlates(lineworkSettings, [f.w / LINEWORK_CELL, f.h / LINEWORK_CELL]);
    if (next !== lineworkSettings) setLineworkSettings(next);
  }, [isLinework, gridComputed, lineworkAreas, lineworkSettings, setLineworkSettings]);

  // Hexagon, triangle or Voronoi cells for View › Grid (square cells use the plain grid).
  const lineworkCells = useMemo(() => {
    if (!isLinework || !gridComputed) return null;
    return lineworkGridCells(lineworkSettings, gridComputed, { areas: lineworkAreas });
  }, [isLinework, gridComputed, lineworkSettings, lineworkAreas]);

  const buildLineworkBlocks = useCallback((settings, sig) => {
    if (!gridComputed) return null;
    const { cols, rows, cellSize, gridOriginX, gridOriginY } = gridComputed;
    const areas = lineworkAreas;
    const { width, height, items } = composeLinework(settings, { cols, rows }, {
      maskFor: lineworkMaskFor(settings), maskShapeFor: lineworkMaskShapeFor(settings), baseGround: !!settings.groundSwatch, areas,
    });
    const fills = lineworkColours(items, {
      colorMode, palette: activePalette, mix: paletteMix, ...lineworkRoles,
      gradient: activeGradientSettings, mesh: meshSettings, imagePixels,
      toArtboard: (x, y) => [gridOriginX + (x / LINEWORK_CELL) * cellSize, gridOriginY + (y / LINEWORK_CELL) * cellSize],
      backdropPixels, backdropFit: backdropSettings.fit, inkFromImage: settings.inkFromImage,
      colourSeed: settings.colourSeed, width, height, layers: settings.layers, swatchHex: id => swatchMap[id],
    });
    const footprint = { gridCol: 0, gridRow: 0, cols, rows };
    return items.map((it, i) => ({
      id: crypto.randomUUID(), type: 'vector', ...footprint,
      d: pathD(it.contours), fill: fills[i], viewW: width, viewH: height,
      bounds: contoursBounds(it.contours) ?? undefined,
      name: it.name, genKey: it.key, genSig: sig, lwLayer: it.layerId, lwKind: it.kind,
      ...(it.blur ? { blur: it.blur } : {}),
      ...(it.opacity != null && it.opacity < 1 ? { opacity: it.opacity } : {}),
      ...(it.layer > 0 ? { groupId: `linework-plate-${it.layerId}` } : {}),
    }));
  }, [gridComputed, lineworkAreas, lineworkMaskFor, lineworkMaskShapeFor, colorMode, activePalette, lineworkRoles, activeGradientSettings, meshSettings, imagePixels, backdropPixels, backdropSettings.fit, swatchMap, paletteMix]);

  const lineworkLast = useRef(null);   // the settings the current blocks were built from
  const lineworkLabel = useRef(null);  // history label for the next settings change
  useEffect(() => {
    if (!lineworkSig) return;
    if (placedBlocksRef.current.find(b => b.genSig)?.genSig === lineworkSig) {
      lineworkLast.current = lineworkSettings;
      return;
    }
    const timer = setTimeout(() => {
      const next = buildLineworkBlocks(lineworkSettings, lineworkSig);
      if (!next) return;
      const prev = lineworkLast.current;
      const changed = prev && JSON.stringify(lineworkDesign(prev)) !== JSON.stringify(lineworkDesign(lineworkSettings));
      if (changed) {
        const label = lineworkLabel.current ?? 'Linework Settings';
        pushHistory(placedBlocksRef.current, { label, fields: { lineworkSettings: prev }, coalesce: !lineworkLabel.current });
      }
      lineworkLabel.current = null;
      // Layout wireframes stay; the generated layers are replaced.
      const wireframes = placedBlocksRef.current.filter(b => b.type === 'wireframe');
      // A new size (columns, rows, border) moves the tiles: edits follow them by place.
      const before = placedBlocksRef.current.find(b => b.lwLayer);
      const byPosition = !!before && !!next[0] && (before.viewW !== next[0].viewW || before.viewH !== next[0].viewH);
      const blocks = [...wireframes, ...carryGeneratedEdits(next, placedBlocksRef.current, { keepFill: false, swatchMap, byPosition })];
      placedBlocksRef.current = blocks;
      setPlacedBlocks(blocks);
      lineworkLast.current = lineworkSettings;
      if (changed) syncHistorySize();
      // Each plate is a named group (selects together, moves together).
      const plateNames = Object.fromEntries(lineworkSettings.layers.slice(1).map(l => [`linework-plate-${l.id}`, l.name]));
      if (Object.entries(plateNames).some(([id, name]) => groupNames[id] !== name)) {
        setGroupNames(names => ({ ...names, ...plateNames }));
      }
    }, 40);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineworkSig]);

  // Settings edits from the Linework panel; `label` names a one-off step
  // (a preset, a new seed) instead of the coalesced "Linework Settings".
  const updateLinework = useCallback((changes, label = null) => {
    lineworkLabel.current = label;
    setLineworkSettings(prev => {
      const base = mergeLineworkSettings(prev);
      return typeof changes === 'function' ? changes(base) : { ...base, ...changes };
    });
  }, [setLineworkSettings]);

  // The layer the Linework panel is editing; picked there or in Layers.
  const [lineworkEditLayer, setLineworkEditLayer] = useState('base');
  // More plates edited along with it (Ctrl/Shift+click in Layers). Plates only.
  const [lineworkAlsoEdit, setLineworkAlsoEdit] = useState([]);
  const lineworkEditLayers = useMemo(() => {
    const ids = new Set(lineworkSettings.layers.map(l => l.id));
    const primary = ids.has(lineworkEditLayer) ? lineworkEditLayer : 'base';
    return [primary, ...lineworkAlsoEdit.filter(id => id !== primary && ids.has(id) && primary !== 'base')];
  }, [lineworkSettings.layers, lineworkEditLayer, lineworkAlsoEdit]);
  // Pick the layer to edit; add: toggle a plate in or out of the plates
  // being edited together (the base is always edited on its own).
  const editLineworkLayer = useCallback((id, { add = false } = {}) => {
    const cur = lineworkEditLayers;
    if (!add || id === 'base' || cur[0] === 'base') {
      setLineworkEditLayer(id);
      setLineworkAlsoEdit([]);
      return;
    }
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    if (!next.length) return;
    setLineworkEditLayer(next[0]);
    setLineworkAlsoEdit(next.slice(1));
  }, [lineworkEditLayers]);

  // Plates: added on top, removed, reordered (bottom → top) and renamed.
  const lineworkPlates = useMemo(() => ({
    add: () => {
      const plate = newPlate(lineworkSettings.layers);
      updateLinework(s => ({ ...s, layers: [...s.layers, plate] }), 'Add Plate');
      setLineworkEditLayer(plate.id);
      setLineworkAlsoEdit([]);
    },
    remove: (id) => {
      updateLinework(s => ({ ...s, layers: s.layers.filter(l => l.id !== id) }), 'Delete Plate');
      setLineworkEditLayer(cur => (cur === id ? 'base' : cur));
      setLineworkAlsoEdit(cur => cur.filter(x => x !== id));
    },
    move: (id, dir) => {
      const layers = lineworkSettings.layers;
      const i = layers.findIndex(l => l.id === id), j = i + dir;
      if (i < 1 || j < 1 || j >= layers.length) return;
      updateLinework(s => {
        const next = [...s.layers];
        [next[i], next[j]] = [next[j], next[i]];
        return { ...s, layers: next };
      }, dir > 0 ? 'Bring Plate Forward' : 'Send Plate Backward');
    },
    rename: (id, name) => {
      if (!name || lineworkSettings.layers.find(l => l.id === id)?.name === name) return;
      updateLinework(s => ({ ...s, layers: s.layers.map(l => (l.id === id ? { ...l, name } : l)) }), 'Rename Plate');
    },
    // Plates from SVG: a shape plate for each part picked (svgShapes.js),
    // on top of the others or in place of them.
    fromShapes: (shapes, { replace = false, padding = 0.05, file = null, by = 'group' } = {}) => {
      if (!gridComputed || !shapes.parts.length) return;
      const area = lineworkAreas?.[0] ?? { w: gridComputed.cols, h: gridComputed.rows };
      updateLinework(s => {
        const kept = replace ? s.layers.slice(0, 1) : s.layers;
        const made = platesFromShapes(kept, shapes, area, { padding, file, by });
        return { ...s, layers: [...kept, ...made] };
      }, 'Plates from SVG');
    },
    // Refresh from SVG (settings.js planShapeRefresh / refreshShapePlates).
    refreshShapes: (shapes, plan, opts) => {
      if (!gridComputed) return;
      const area = lineworkAreas?.[0] ?? { w: gridComputed.cols, h: gridComputed.rows };
      updateLinework(s => refreshShapePlates(s, shapes, area, plan, opts), 'Refresh Plates from SVG');
      if (opts?.remove?.length) setLineworkAlsoEdit(cur => cur.filter(x => !opts.remove.includes(x)));
    },
  }), [lineworkSettings.layers, updateLinework, gridComputed, lineworkAreas]);

  // Linework layers (ids) locked in the Layers panel: every one of their
  // shapes is locked. Generate and Surprise Me leave these as they are.
  const lockedLineworkLayers = useCallback(() => {
    const all = new Map();
    for (const b of placedBlocksRef.current) {
      if (b.lwLayer) all.set(b.lwLayer, (all.get(b.lwLayer) ?? true) && !!b.locked);
    }
    return new Set([...all].filter(([, locked]) => locked).map(([id]) => id));
  }, []);

  // Hand edits (Build tool, Delete): the edit is made to the design as it's
  // drawn now, and each changed layer keeps its new layout in its settings
  // (cfg.hand, see compose.js), so it's one undoable settings change and
  // the rebuild that follows draws it. edit: { at } or { remove } as
  // composeLinework takes it. Returns the edits made, or null.
  const editLineworkByHand = useCallback((edit, label) => {
    if (!gridComputed) return null;
    const { cols, rows } = gridComputed;
    const { edits, refusals } = composeLinework(lineworkSettings, { cols, rows }, {
      maskFor: lineworkMaskFor(lineworkSettings), maskShapeFor: lineworkMaskShapeFor(lineworkSettings), baseGround: !!lineworkSettings.groundSwatch, areas: lineworkAreas,
      edit: { ...edit, rng: Math.random },
    });
    const locked = lockedLineworkLayers();
    const made = edits.filter(e => !locked.has(e.layerId));
    // (A locked cell, v1.15.2: its lines can't be taken out or grown into.)
    if (!made.length) return edits.length ? 'locked' : refusals.length ? 'lockedCell' : null;
    const names = { remove: made.some(e => e.hand.tiles) ? 'Remove Tile' : 'Remove Line', grow: made.some(e => e.hand.tiles) ? 'Fill Tile' : 'Grow Line', turn: 'Switch Turn' };
    updateLinework(s => ({
      ...s,
      layers: s.layers.map((l, li) => {
        const mine = made.filter(e => e.li === li);
        if (!mine.length) return l;
        const hand = { ...(l.hand ?? {}) };
        for (const e of mine) hand[e.tag] = e.hand;
        return { ...l, hand };
      }),
    }), label ?? names[made[0].op]);
    return made;
  }, [gridComputed, lineworkSettings, lineworkMaskFor, lineworkMaskShapeFor, lineworkAreas, lockedLineworkLayers, updateLinework]);

  // Build tool, Linework: what's under the pointer comes out -- a bundle
  // with its mirror images, or an angular tile -- or the empty space there
  // grows a new bundle, or fills the tile. On a continuous layer, a turn
  // cell switches between Diagonal and Corner.
  const lineworkBuildAt = useCallback((pt) => {
    if (!gridComputed) return;
    const { cellSize, gridOriginX, gridOriginY } = gridComputed;
    const top = vectorAt(pt, placedBlocksRef.current, gridComputed);
    if (top?.locked && top.lwKind === 'ink') { showToast('That layer is locked (Layers panel)'); return; }
    const at = [((pt.x - gridOriginX) / cellSize) * LINEWORK_CELL, ((pt.y - gridOriginY) / cellSize) * LINEWORK_CELL];
    const made = editLineworkByHand({ at });
    if (made === 'locked') showToast('That layer is locked (Layers panel)');
    else if (made === 'lockedCell') showToast(CELL_REFUSED.locked);
    else if (!made) showToast('No room to grow a line here');
  }, [gridComputed, editLineworkByHand, showToast]);

  // ── Linework cells (v1.15.2) ───────────────────────────────────────────────
  // Select's Cell mode, Rotate / Reflect, Weave and Shape Builder work on the
  // grid's cells (tiles, circuit cells) rather than whole lines. Picked cells
  // are kept as points in the design, one each; what's in them is probed
  // from the design as drawn, so it follows every change.
  const lwSelectMode = useAppStore(s => s.toolOptions.selectMode);
  const [cellPicks, setCellPicks] = useState([]); // [{ at: [x, y], id }]
  const toDesignPt = useCallback((pt) => {
    if (!gridComputed || !pt) return null;
    const { cellSize, gridOriginX, gridOriginY } = gridComputed;
    return [((pt.x - gridOriginX) / cellSize) * LINEWORK_CELL, ((pt.y - gridOriginY) / cellSize) * LINEWORK_CELL];
  }, [gridComputed]);
  const composeLineworkEdit = useCallback((edit) => {
    const { cols, rows } = gridComputed;
    return composeLinework(lineworkSettings, { cols, rows }, {
      maskFor: lineworkMaskFor(lineworkSettings), maskShapeFor: lineworkMaskShapeFor(lineworkSettings),
      baseGround: !!lineworkSettings.groundSwatch, areas: lineworkAreas, edit: { rng: Math.random, ...edit },
    });
  }, [gridComputed, lineworkSettings, lineworkMaskFor, lineworkMaskShapeFor, lineworkAreas]);
  const probeCells = useCallback((pts) => {
    if (!gridComputed || !pts.length) return [];
    const seen = new Set();
    return composeLineworkEdit({ cells: pts, op: 'probe' }).probes.filter(p => !seen.has(p.id) && seen.add(p.id));
  }, [gridComputed, composeLineworkEdit]);
  const pickedCells = useMemo(() => (isLinework && cellPicks.length ? probeCells(cellPicks.map(c => c.at)) : []), [isLinework, cellPicks, probeCells]);

  // A cell edit (see composeLinework): each changed layer keeps its new
  // layout (cfg.hand) and lock store (cfg.locks), as one undoable change.
  const editLineworkCells = useCallback((edit, label) => {
    if (!gridComputed) return null;
    const R = composeLineworkEdit(edit);
    const lockedLayers = lockedLineworkLayers();
    const made = R.edits.filter(e => !lockedLayers.has(e.layerId));
    const why = R.refusals[0]?.reason ?? (R.edits.length > made.length ? 'layer' : null);
    if (why) showToast(CELL_REFUSED[why] ?? 'That cell can’t be changed');
    if (!made.length) return null;
    updateLinework(s => ({
      ...s,
      layers: s.layers.map((l, li) => {
        const mine = made.filter(e => e.li === li);
        if (!mine.length) return l;
        const hand = { ...(l.hand ?? {}) };
        const locks = { ...(l.locks ?? {}) };
        for (const e of mine) {
          hand[e.tag] = e.hand;
          if (e.locks === null) delete locks[e.tag];
          else if (e.locks) locks[e.tag] = e.locks;
        }
        const next = { ...l, hand };
        if (Object.keys(locks).length) next.locks = locks; else delete next.locks;
        return next;
      }),
    }), label);
    return made;
  }, [gridComputed, composeLineworkEdit, lockedLineworkLayers, showToast, updateLinework]);

  const cellAction = useCallback((op, more = {}) => {
    if (!cellPicks.length) return;
    editLineworkCells({ cells: cellPicks.map(c => c.at), op, ...more }, CELL_LABELS[op]);
  }, [cellPicks, editLineworkCells]);
  const lineworkCellCommands = useMemo(() => ({
    rerun: () => cellAction('rerun'),
    fill: (kind) => cellAction('fill', { kind }),
    remove: () => cellAction('delete'),
    flip: () => cellAction('flip'),
    lock: () => cellAction('lock'),
    unlock: () => cellAction('unlock'),
    rotate: (dir = 1) => cellAction('rotate', { dir }),
    reflect: (vertical = false) => cellAction('reflect', { vertical }),
    clear: () => setCellPicks([]),
  }), [cellAction]);
  // What the control bar shows for the picked cells: how many, and which
  // actions any of them takes.
  const cellSummary = useMemo(() => {
    if (!pickedCells.length) return null;
    const any = k => pickedCells.some(c => c.can[k]);
    return {
      count: pickedCells.length,
      can: { rerun: any('rerun'), fill: any('fill'), delete: any('delete'), flip: any('flip'), lock: any('lock'), rotate: any('rotate'), reflect: any('reflect') },
      allLocked: pickedCells.every(c => c.locked), anyLocked: pickedCells.some(c => c.locked),
      kinds: [...new Set(pickedCells.map(c => c.kind).filter(Boolean))],
      styles: [...new Set(pickedCells.map(c => c.style))],
    };
  }, [pickedCells]);

  // Cell mode clicks: the cell under the point (Shift adds or takes it away).
  const pickCellAt = useCallback((pt, add) => {
    const at = toDesignPt(pt);
    const [hit] = at ? probeCells([at]) : [];
    if (!hit) { if (!add) setCellPicks([]); return; }
    setCellPicks(prev => {
      if (!add) return [{ at, id: hit.id }];
      return prev.some(c => c.id === hit.id) ? prev.filter(c => c.id !== hit.id) : [...prev, { at, id: hit.id }];
    });
  }, [toDesignPt, probeCells]);
  // A marquee in Cell mode (screen px): every cell it touches, sampled every half cell.
  const pickCellsIn = useCallback(({ x1, y1, x2, y2 }, add) => {
    if (!gridComputed) return;
    const { x: panX, y: panY, scale } = viewTransform;
    const a = toDesignPt({ x: (x1 - panX) / scale, y: (y1 - panY) / scale });
    const b = toDesignPt({ x: (x2 - panX) / scale, y: (y2 - panY) / scale });
    const step = LINEWORK_CELL / 2;
    const pts = [];
    for (let y = Math.max(0, a[1]); y <= b[1] && pts.length < 20000; y += step) {
      for (let x = Math.max(0, a[0]); x <= b[0]; x += step) pts.push([x, y]);
    }
    const hits = probeCells(pts).map(p => {
      const P = p.polys[0];
      return { at: P.reduce((s, v) => [s[0] + v[0] / P.length, s[1] + v[1] / P.length], [0, 0]), id: p.id };
    });
    setCellPicks(prev => (add ? [...prev, ...hits.filter(h => !prev.some(c => c.id === h.id))] : hits));
  }, [gridComputed, viewTransform, toDesignPt, probeCells]);
  const cellMode = isLinework && lwSelectMode === 'cell';
  // Lines and cells aren't picked together: switching drops the other kind.
  useEffect(() => {
    if (cellMode) setSelectedIds(prev => (prev.size ? new Set() : prev));
    else setCellPicks(prev => (prev.length ? [] : prev));
  }, [cellMode, setSelectedIds]);
  useEffect(() => {
    if (!cellPicks.length) return;
    const onKey = (e) => { if (e.key === 'Escape') setCellPicks([]); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cellPicks.length]);

  // Delete, in Meander and Linework, takes strands, bundles and tiles out
  // by hand, so they stay out when the design is rebuilt. False when the
  // blocks aren't any of those (they're deleted as usual).
  const deleteByHand = useCallback((ids) => {
    if (appMode === 'knotwork') return removeKnotworkByHand(ids);
    if (appMode !== 'linework') return false;
    const keys = new Set(placedBlocksRef.current
      .filter(b => ids.has(b.id) && !b.locked && b.lwKind === 'ink' && /^[^:]+:[abc]:/.test(b.genKey ?? ''))
      .map(b => b.genKey));
    if (!keys.size) return false;
    const made = editLineworkByHand({ remove: keys });
    if (made === 'lockedCell') showToast('Those lines run through a locked cell: unlock it first');
    return Array.isArray(made) || made === 'lockedCell';
  }, [appMode, removeKnotworkByHand, editLineworkByHand, showToast]);
  const deleteSelected = useCallback(() => {
    // Select's Cell mode: Delete empties the picked cells.
    if (cellMode && useAppStore.getState().activeTool === 'select' && cellPicks.length) { cellAction('delete'); return; }
    if (deleteByHand(selectedIdsRef.current)) { setSelectedIds(new Set()); return; }
    handleDeleteSelected();
  }, [cellMode, cellPicks.length, cellAction, deleteByHand, setSelectedIds, handleDeleteSelected]);
  const contextDelete = useCallback(() => {
    const id = contextMenu?.block?.id;
    if (id && deleteByHand(new Set([id]))) return;
    handleContextDelete();
  }, [contextMenu, deleteByHand, handleContextDelete]);

  const reseedLinework = useCallback(() => {
    const locked = lockedLineworkLayers();
    if (lineworkSettings.layers.every(l => locked.has(l.id))) { showToast('Every layer is locked: unlock one in Layers to generate it'); return; }
    updateLinework(s => ({ ...s, layers: s.layers.map(l => (locked.has(l.id) ? l : { ...l, seed: Math.floor(Math.random() * 0x80000000) })) }), 'New Seed');
  }, [updateLinework, lockedLineworkLayers, showToast, lineworkSettings.layers]);

  // Shuffle Colours: every layer, or with layerId just that one (it gets a
  // seed of its own).
  const recolourLinework = useCallback((layerId) => {
    const seed = () => Math.floor(Math.random() * 0x80000000) || 1;
    updateLinework(s => (typeof layerId === 'string'
      ? { ...s, layers: s.layers.map(l => (l.id === layerId ? { ...l, colourSeed: seed() } : l)) }
      : { ...s, colourSeed: seed(), layers: s.layers.map(l => (l.colourSeed != null ? { ...l, colourSeed: seed() } : l)) }), 'Shuffle Colours');
  }, [updateLinework]);

  // A preset sets the design, its colours (ink and shadow as the document
  // swatches, ground as the canvas) and the column count.
  const applyLineworkPreset = useCallback((name) => {
    const preset = LINEWORK_PRESETS.find(pr => pr.name === name);
    if (!preset) return;
    const [ink, ground, shadow] = preset.colours;
    const tag = crypto.randomUUID().slice(0, 4);
    const swatches = [ink, shadow].map((hex, i) => ({ id: `lw-${tag}-${i}`, hex, enabled: i === 0, source: 'palette' }));
    useDocumentStore.getState().setField(docId, 'paletteKey', preset.name);
    setShapeColors(swatches);
    setCanvasBg(ground);
    // The preset's column count, or the nearest one that fits this artboard.
    if (preset.cols) setGridSettings(g => ({ ...g, cols: snapCols(validCols, preset.cols) }));
    updateLinework(s => mergeLineworkSettings({
      ...s, ...preset.settings, inkSwatch: null, groundSwatch: null, shadowSwatch: swatches[1].id,
      layers: preset.settings.layers.map(l => ({ ...l })),
    }), `Preset — ${preset.name}`);
  }, [docId, setShapeColors, setCanvasBg, setGridSettings, updateLinework, validCols]);

  // Surprise Me: a random preset's colours with a random design and seeds.
  const surpriseLinework = useCallback(() => {
    const r = Math.random, pick = (a) => a[Math.floor(r() * a.length)];
    // With layers locked, only the unlocked ones are re-rolled; the preset,
    // colours, lines and plate count stay, since they'd redraw the locked ones.
    const locked = lockedLineworkLayers();
    if (lineworkSettings.layers.every(l => locked.has(l.id))) { showToast('Every layer is locked: unlock one in Layers to surprise it'); return; }
    if (!locked.size) applyLineworkPreset(pick(LINEWORK_PRESETS).name);
    updateLinework(s => {
      // Each layer's settings come from the schema's surprise picks; plates
      // keep the first re-rolled layer's style so the design hangs together.
      const tiling = s.tiling ?? 'square';
      let style;
      const roll = (l, plate) => {
        const out = { ...l, ...surpriseValues(LINEWORK_LAYER_SCHEMA, l, r, { plate, tiling, style }) };
        style ??= out.style;
        return out;
      };
      if (locked.size) return { ...s, layers: s.layers.map((l, i) => (locked.has(l.id) ? l : roll(l, i > 0))) };

      // The design's structure: how many plates, their size, shape and scale.
      const layers = [roll({ ...s.layers[0], frame: 0 }, false)];
      let size = (gridComputed?.cols ?? 12) * pick([0.55, 0.65, 0.7]);
      for (let i = 0, n = pick([0, 1, 1, 2, 2, 3]); i < n; i++) {
        layers.push(roll({
          ...newPlate(layers), size: Math.round(size * 2) / 2, shape: r() < 0.3 ? pick(GEOMETRIC_SHAPES) : pick(['square', 'square', 'diamond', 'circle', 'hexagon', 'octagon', 'triangle']), ox: 0, oy: 0,
          scale: pick([1, 1, 0.75, 0.5]), edgeExit: 0,
        }, true));
        size *= pick([0.5, 0.6]);
      }
      return {
        ...s, ...surpriseValues(LINEWORK_GRID_SCHEMA, s, r), ...surpriseValues(LINEWORK_LINES_SCHEMA, s, r), layers,
      };
    }, 'Surprise Me');
  }, [applyLineworkPreset, updateLinework, gridComputed, lockedLineworkLayers, showToast, lineworkSettings.layers]);

  // Apply a predetermined layout: drop its wireframe placeholders and arm the
  // grid-area mask (used by the main Fill button). Starts from a clean canvas.
  const handleApplyLayout = useCallback((layoutId) => {
    if (!gridComputed) return;
    const layout = LAYOUTS.find(l => l.id === layoutId);
    if (!layout) return;
    pushHistory(placedBlocks, { label: `Layout — ${layout.name}` });
    setActiveLayoutId(layoutId);
    setPlacedBlocks(buildWireframeBlocks(layout, gridComputed));
    syncHistorySize();
  }, [gridComputed, placedBlocks, pushHistory, syncHistorySize]);

  // Clear the active layout: remove wireframes and disarm the mask (shapes stay).
  const handleClearLayout = useCallback(() => {
    pushHistory(placedBlocks, { label: 'Clear Layout' });
    setActiveLayoutId(null);
    setPlacedBlocks(prev => prev.filter(b => b.type !== 'wireframe'));
    syncHistorySize();
  }, [placedBlocks, pushHistory, syncHistorySize]);

  // What the colour modes need to resolve any block's colours — the Layers
  // panel uses it to group blocks by what's actually on screen.
  // ── Export ─────────────────────────────────────────────────────────────────

  const [exportJob, setExportJob] = useState(null); // a treated export in progress
  const handleExport = useCallback(async (options = {}) => {
    const {
      format = 'svg',
      scale = 1,
      dpi, // print exports: saved in the file
      transparentBackground = false,
      jpegQuality = 0.92,
      photoComposite = false,
      includeWireframeLayer = false,
      svgLayers = 'colour',
      svgReuse = false,
      svgPrecision = 3,
      separate = 'off', regMarks = true, sepBlack = false,
      plotter = false, penWidth = 0.3,
    } = options;
    if (!placedBlocks.length || !gridComputed) return;

    const effectiveBackdropSettings = (photoComposite && backdropSrc)
      ? { ...backdropSettings, mode: 'backdrop' }
      : backdropSettings;

    const commonBuildArgs = {
      merged: merging ? await mergeBlocks(placedBlocks, mergeCtx) : null, seams: format !== 'svg',
      placedBlocks, workArea, gridComputed, colorMode, activePalette, activeBgColors, paletteMix,
      canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled,
      colourRemap: imageColourRemap, swatchMap, shapeStroke,
      backdropSrc, backdropSettings: effectiveBackdropSettings, blendMode,
      includeWireframes: includeWireframeLayer,
    };

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    if (format === 'svg') {
      const { svgEl, blocks } = buildFlatSvgElement(commonBuildArgs);
      const names = new Map([...shapeColors, ...bgColors].filter(c => c.name).map(c => [c.hex.toLowerCase(), c.name]));
      tidySvg(svgEl, blocks, {
        groupBy: svgLayers, reuse: svgReuse, precision: svgPrecision,
        title: useDocumentStore.getState().docs[docId]?.name,
        // Image mode colours come from the photo, so the tidy pass reads them from the SVG instead.
        colourOf: colorMode === 'image' ? null : (b) => (b.type ? null : dominantColour(blockColourBreakdown(b, colourCtx))),
        colourName: (hex) => names.get(hex) ?? null,
        groupNames,
      });
      // A real size in mm or inches (print and plotter software use it);
      // px documents stay plain numbers, as before.
      svgEl.setAttribute('width', svgLength(workArea.width, units));
      svgEl.setAttribute('height', svgLength(workArea.height, units));
      const vb = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);
      radialSvg(svgEl, radialRepeat, { w: vb[2], h: vb[3] });
      const title = useDocumentStore.getState().docs[docId]?.name;
      const colourName = (hex) => names.get(hex) ?? null;
      // viewBox units per pt, for sizes given in mm.
      const vbPerPt = (+svgEl.getAttribute('viewBox').split(/\s+/)[2] || workArea.width) / workArea.width;
      const mm = (v) => toArt(v, 'mm') * vbPerPt;

      // What to write: the artwork, or a sheet per ink / one file of inks.
      let outputs = [{ suffix: '', el: svgEl }];
      if (separate !== 'off') {
        const sep = separateInks(svgEl, {
          marks: regMarks, margin: mm(10), page: workArea, units, black: sepBlack, colourName, title,
        });
        if (!sep.inks.length) { showToast('No flat colours to separate'); return; }
        const slug = (t) => t.toLowerCase().replace(/#/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
        outputs = separate === 'files'
          ? sep.inks.map((ink) => ({ suffix: `-${slug(ink.name)}`, el: ink.svg }))
          : [{ suffix: '-separations', el: sep.combined }];
        if (sep.skipped) showToast(`${sep.skipped} ${sep.skipped === 1 ? 'shape' : 'shapes'} with a gradient or image left out of the separations`);
      }
      if (plotter) {
        let before = 0, after = 0, pens = 0, runs = 0;
        outputs = outputs.map((o) => {
          const { svg, stats } = plotterSvg(o.el, { penWidth: mm(penWidth), precision: Math.min(svgPrecision, 2), colourName, title });
          before += stats.before; after += stats.after; pens += stats.pens; runs += stats.runs;
          return { ...o, el: svg };
        });
        const saved = before > 0 ? Math.round((1 - after / before) * 100) : 0;
        showToast(`Plotter: ${pens} ${pens === 1 ? 'pen' : 'pens'}, ${runs.toLocaleString()} paths · pen-up travel ${saved > 0 ? `${saved}% shorter` : 'unchanged'}`);
      }

      const filename = `grid-layout-${timestamp}.svg`;
      const texts = outputs.map(o => ({ suffix: o.suffix, text: new XMLSerializer().serializeToString(o.el) }));
      if (isTauri) {
        try {
          const path = await tauriSaveDialog({
            title: texts.length > 1 ? `Export ${texts.length} SVGs (one per ink)` : 'Export SVG',
            defaultPath: filename,
            filters: [{ name: 'SVG Files', extensions: ['svg'] }],
          });
          if (!path) return;
          const base = path.replace(/\.svg$/i, '');
          for (const t of texts) await writeTextFile(texts.length > 1 || t.suffix ? `${base}${t.suffix}.svg` : path, t.text);
          if (texts.length > 1) showToast(`Exported ${texts.length} SVGs beside ${base.split(/[\\/]/).pop()}`);
        } catch (err) {
          alert('Export failed: ' + err.message);
        }
      } else {
        for (const t of texts) {
          downloadBlob(new Blob([t.text], { type: 'image/svg+xml' }), filename.replace(/\.svg$/, `${t.suffix}.svg`));
        }
      }
      return;
    }

    // Raster export (PNG / JPEG)
    const targetW = Math.round(workArea.width * scale);
    const targetH = Math.round(workArea.height * scale);
    const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const extension = format === 'jpeg' ? 'jpg' : 'png';
    const filename = `grid-layout-${timestamp}.${extension}`;
    const transparentBg = format === 'png' && transparentBackground;

    // With treatments on: drawn in a worker (treatments/exportTreatment.js),
    // with progress and a Cancel button.
    if (effectsActive(effects)) {
      if (Math.max(targetW, targetH) > MAX_TREATED_SIDE) {
        alert(`With treatments on, images are limited to ${MAX_TREATED_SIDE.toLocaleString()} px a side. Reduce the export scale.`);
        return;
      }
      let path = null;
      if (isTauri) {
        path = await tauriSaveDialog({
          title: 'Export Image',
          defaultPath: filename,
          filters: [{ name: format.toUpperCase(), extensions: [extension] }],
        });
        if (!path) return;
      }
      try {
        const { svgEl, exportW, exportH } = buildFlatSvgElement({ ...commonBuildArgs, seams: false, looks: mergeCtx });
        radialSvg(svgEl, radialRepeat, { w: exportW, h: exportH });
        const title = `Exporting ${targetW} × ${targetH} px`;
        const job = exportTreated({
          svgEl, width: targetW, height: targetH, background: canvasBg ?? '#ffffff', effects,
          transparent: transparentBg && !paintsPage(effects),
          onStep: (step, done) => setExportJob({ title, step, done, cancel: () => job.cancel() }),
        });
        const canvas = await job.promise;
        if (!canvas) { showToast('Export cancelled'); return; }
        const blob = await withDpi(await canvasToBlob(canvas, mimeType, format === 'jpeg' ? jpegQuality : undefined), dpi);
        if (path) await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
        else downloadBlob(blob, filename);
        showToast(`Exported ${path ? path.split(/[\\/]/).pop() : filename}`);
      } catch (err) {
        alert('Export failed: ' + (err.message ?? err));
      } finally {
        setExportJob(null);
      }
      return;
    }

    // Desktop: rendered in Rust (src-tauri/src/raster.rs) — no canvas size
    // cap, flat memory use, and the UI stays responsive while it renders.
    if (isTauri) {
      const path = await tauriSaveDialog({
        title: 'Export Image',
        defaultPath: filename,
        filters: [{ name: format.toUpperCase(), extensions: [extension] }],
      });
      if (!path) return;
      const { svgEl } = buildFlatSvgElement({ ...commonBuildArgs, layer: transparentBg ? 'shapes' : 'all' });
      { const vb = svgEl.getAttribute('viewBox').split(/\s+/).map(Number); radialSvg(svgEl, radialRepeat, { w: vb[2], h: vb[3] }); }
      useAppStore.getState().showToast(`Exporting ${targetW} × ${targetH} px…`);
      try {
        await invoke('render_raster', {
          svg: new XMLSerializer().serializeToString(svgEl),
          width: targetW, height: targetH, format, quality: Math.round(jpegQuality * 100), path, dpi,
        });
        useAppStore.getState().showToast(`Exported ${path.split(/[\\/]/).pop()}`);
      } catch (err) {
        alert('Export failed: ' + (err.message ?? err));
      }
      return;
    }

    if (targetW > MAX_CANVAS_DIMENSION || targetH > MAX_CANVAS_DIMENSION) {
      alert(`Export dimensions (${targetW}×${targetH}px) exceed the ${MAX_CANVAS_DIMENSION}px canvas limit. Reduce the export scale.`);
      return;
    }

    // Render at up to 3x the output resolution and downscale, to smooth away
    // hairline antialiasing seams between adjacent shapes/paths.
    const supersample = Math.max(1, Math.min(3, Math.floor(MAX_CANVAS_DIMENSION / Math.max(targetW, targetH))));

    try {
      const { svgEl } = buildFlatSvgElement({ ...commonBuildArgs, layer: transparentBg ? 'shapes' : 'all' });
      { const vb = svgEl.getAttribute('viewBox').split(/\s+/).map(Number); radialSvg(svgEl, radialRepeat, { w: vb[2], h: vb[3] }); }
      const svgString = new XMLSerializer().serializeToString(svgEl);
      const finalCanvas = await rasterizeSvgToCanvas(svgString, targetW, targetH, supersample);
      const blob = await withDpi(await canvasToBlob(finalCanvas, mimeType, format === 'jpeg' ? jpegQuality : undefined), dpi);
      if (isTauri) {
        const path = await tauriSaveDialog({
          title: 'Export Image',
          defaultPath: filename,
          filters: [{ name: format.toUpperCase(), extensions: [extension] }],
        });
        if (!path) return;
        await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
      } else {
        downloadBlob(blob, filename);
      }
    } catch (err) {
      alert('Export failed: ' + err.message);
    }
  }, [placedBlocks, gridComputed, workArea, colorMode, activePalette, activeBgColors, canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled, imageColourRemap, backdropSrc, backdropSettings, blendMode, swatchMap, shapeStroke, shapeColors, bgColors, docId, colourCtx, groupNames, effects, units, showToast, radialRepeat, merging, mergeCtx, paletteMix]);

  // Full-canvas data URI for the Meander single-motif tile preview --
  // same buildFlatSvgElement path handleExport uses, so the preview always
  // matches what Export actually produces (background + border margin +
  // the knot block). Only computed while the preview is actually shown.
  const tilePreviewDataUri = useMemo(() => {
    if (appMode !== 'knotwork' || !showTilePreview || !placedBlocks.length || !gridComputed) return null;
    const { svgEl } = buildFlatSvgElement({
      placedBlocks, workArea, gridComputed, colorMode, activePalette, activeBgColors, paletteMix,
      canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled,
      colourRemap: imageColourRemap, backdropSrc, backdropSettings, blendMode, swatchMap,
    });
    const svgString = new XMLSerializer().serializeToString(svgEl);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  }, [appMode, showTilePreview, placedBlocks, gridComputed, workArea, colorMode, activePalette, activeBgColors, canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled, imageColourRemap, backdropSrc, backdropSettings, blendMode, swatchMap, paletteMix]);

  // Small PNG preview of the current design, used for recent-file cards on
  // the home screen. Same build path as Export so it matches the output.
  const buildThumbnail = useCallback(async (maxSide = 240, mime = 'image/png') => {
    if (!gridComputed) return null;
    const { svgEl } = buildFlatSvgElement({
      placedBlocks, workArea, gridComputed, colorMode, activePalette, activeBgColors, paletteMix,
      canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled,
      colourRemap: imageColourRemap, backdropSrc, backdropSettings, blendMode, swatchMap, shapeStroke,
    });
    const ratio = maxSide / Math.max(workArea.width, workArea.height);
    const canvas = await rasterizeSvgToCanvas(
      new XMLSerializer().serializeToString(svgEl),
      Math.max(1, Math.round(workArea.width * ratio)),
      Math.max(1, Math.round(workArea.height * ratio)),
    );
    return canvas.toDataURL(mime, 0.82);
  }, [placedBlocks, gridComputed, workArea, colorMode, activePalette, activeBgColors, canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled, imageColourRemap, backdropSrc, backdropSettings, blendMode, swatchMap, shapeStroke, paletteMix]);

  // ── Presets (4.23) ─────────────────────────────────────────────────────────
  // Saves the design's settings and colours under a name, with a thumbnail.
  const savePreset = useCallback(async () => {
    const state = useDocumentStore.getState().docs[docId]?.state;
    if (!state) return;
    const name = prompt('Preset name', state.paletteKey ? `${state.paletteKey} design` : 'My design');
    if (!name?.trim()) return;
    const thumb = placedBlocks.length ? await buildThumbnail(160, 'image/jpeg').catch(() => null) : null;
    usePresetStore.getState().addPreset({
      mode: appMode, name: name.trim(), fields: presetFields(appMode, state), thumb,
      ...(appMode === 'gridBuilder' && liveFill.current ? { packSeed: liveFill.current.packSeed } : {}),
    });
    showToast(`Saved preset “${name.trim()}”`);
  }, [docId, appMode, placedBlocks.length, buildThumbnail, showToast]);

  // ── Panels ─────────────────────────────────────────────────────────────────
  const [showExport, setShowExport] = useState(false);
  // Edit › Recolour Artwork… (editor/RecolourDialog.jsx)
  const [showRecolour, setShowRecolour] = useState(false);
  const recolourHistory = useMemo(() => ({
    mark: historyMark, rollback: historyRollback, putBack,
    push: (blocks, opts) => { pushHistory(blocks, opts); syncHistorySize(); },
  }), [historyMark, historyRollback, putBack, pushHistory, syncHistorySize]);
  // How many shapes and layers pin each swatch.
  const swatchUsage = useCallback((id) => placedBlocksRef.current.reduce((n, b) =>
    n + (b.fillSwatch === id || Object.values(b.slotPins ?? {}).includes(id) ? 1 : 0), 0), []);
  const openExport = useCallback(() => setShowExport(true), []);

  // Fill id (modes/gridBuilder/fills.js) → its handler and availability.
  const canShapeFill = activeAssets.length > 0 && gridComputed !== null;
  const fillActions = useMemo(() => Object.fromEntries(FILLS.map(f => [f.id, {
    run: (settings) => runFill(f.id, settings),
    can: canShapeFill && (f.image !== 'required' || !!imagePixels),
  }])), [canShapeFill, imagePixels, runFill]);

  // Applies a preset: its fields now, then (next render, once the shapes and
  // settings are in) the design is rebuilt — as one undo step.
  const pendingPreset = useRef(null);
  const [presetTick, setPresetTick] = useState(0);
  const applyPreset = useCallback((preset) => {
    const store = useDocumentStore.getState();
    const state = store.docs[docId]?.state;
    if (!state) return;
    const before = {};
    for (const [k, v] of Object.entries(preset.fields)) {
      before[k] = state[k];
      store.setField(docId, k, k === 'enabledAssetIds' ? new Set(v.filter(id => assetById(id))) : v);
    }
    pendingPreset.current = { preset, before };
    setPresetTick(t => t + 1);
  }, [docId]);
  useEffect(() => {
    if (!pendingPreset.current) return;
    const { preset, before } = pendingPreset.current;
    pendingPreset.current = null;
    const label = `Preset — ${preset.name}`;
    if (appMode === 'gridBuilder') {
      const fillId = preset.fields.activeFill ?? 'standard';
      if (fillActions[fillId]?.can) runFill(fillId, undefined, before, { packSeed: preset.packSeed, label });
    } else if (appMode === 'knotwork') {
      // Rebuild with the preset's own seed (Generate would pick a new one).
      knotSeedRef.current = knotworkSettings.seed;
      if (placedBlocksRef.current.length) regenerateKnotwork({ ...knotworkSettings, ...knotworkThemeColors }, label, { keepFill: false, fresh: true });
      else handleKnotworkFill();
    }
    showToast(`Applied preset “${preset.name}”`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetTick]);

  // A new document opens with a design: Grid Pattern runs the Standard fill
  // (once the shapes have loaded), Meander generates, and Linework builds
  // its own as soon as it opens. That first design isn't an unsaved change.
  const fresh = useDocumentStore(s => !!s.docs[docId]?.fresh);
  const freshRan = useRef(false);
  useEffect(() => {
    if (!fresh || freshRan.current || !gridComputed) return;
    const settle = () => useDocumentStore.getState().settleFresh(docId);
    if (appMode === 'linework') {
      if (placedBlocks.some(b => b.genSig)) settle();
      return;
    }
    if (appMode === 'gridBuilder' && !fillActions.standard?.can) return;
    freshRan.current = true;
    if (appMode === 'gridBuilder') runFill('standard').then(settle);
    else { handleKnotworkFill(); setTimeout(settle, 0); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, gridComputed, fillActions, placedBlocks]);

  // ── Layers ─────────────────────────────────────────────────────────────────
  // Blocks to outline on the canvas while a Layers row is hovered.
  const [layerHighlight, setLayerHighlight] = useState(null);

  // Applies `fn` to the given blocks as one undoable step.
  // coalesce: merge into the previous step with this label (a slider drag).
  const updateBlocks = useCallback((ids, fn, label, { coalesce = false } = {}) => {
    const idSet = ids instanceof Set ? ids : new Set(ids);
    pushHistory(placedBlocks, { label, coalesce });
    setPlacedBlocks(prev => prev.map(b => (idSet.has(b.id) ? fn(b) : b)));
    syncHistorySize();
  }, [placedBlocks, pushHistory, setPlacedBlocks, syncHistorySize]);

  const deselect = useCallback((ids) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next.size === prev.size ? prev : next;
    });
  }, [setSelectedIds]);

  // A document swatch id for `hex`, creating one if needed. New swatches are
  // added outside the palette (enabled: false) so pinning a colour never
  // changes how the palette-based modes colour everything else.
  const ensureSwatch = useCallback((hex) => {
    const found = [...shapeColors, ...bgColors].find(c => c.hex.toLowerCase() === hex.toLowerCase());
    if (found) return found.id;
    const id = crypto.randomUUID();
    setShapeColors(prev => [...prev, { id, hex, enabled: false, source: 'custom' }]);
    return id;
  }, [shapeColors, bgColors, setShapeColors]);

  const layerActions = useMemo(() => ({
    highlight: setLayerHighlight,
    select: (ids) => setSelectedIds(new Set(placedBlocks.filter(b => ids.includes(b.id) && !b.hidden && !b.locked).map(b => b.id))),
    setHidden: (ids, hidden) => { updateBlocks(ids, b => ({ ...b, hidden }), hidden ? 'Hide' : 'Show'); if (hidden) deselect(ids); },
    setLocked: (ids, locked) => { updateBlocks(ids, b => ({ ...b, locked }), locked ? 'Lock' : 'Unlock'); if (locked) deselect(ids); },
    // Pin every visible part of these blocks that's currently `fromHex` to a
    // swatch (an id, or a hex to find/create one for).
    pinColour: (ids, fromHex, swatch) => {
      const swatchId = swatch.startsWith('#') ? ensureSwatch(swatch) : swatch;
      const from = fromHex.toLowerCase();
      updateBlocks(ids, b => {
        const entry = blockColourBreakdown(b, colourCtx).find(e => e.hex.toLowerCase() === from);
        if (!entry) return b;
        const slotPins = { ...(b.slotPins ?? {}) };
        for (const s of entry.slots) slotPins[s] = swatchId;
        return { ...b, slotPins };
      }, 'Recolour Layer');
    },
    clearPins: (ids) => updateBlocks(ids, b => {
      if (!b.slotPins) return b;
      const next = { ...b };
      delete next.slotPins;
      return next;
    }, 'Unpin Colours'),
    ungroup: (groupId) => {
      const ids = placedBlocks.filter(b => b.groupId === groupId).map(b => b.id);
      if (!ids.length) return;
      pushHistory(placedBlocks, { label: 'Ungroup' });
      setPlacedBlocks(ungroupBlocks(placedBlocks, ids));
      syncHistorySize();
    },
    renameGroup: (groupId, name) => setGroupNames(prev => ({ ...prev, [groupId]: name })),
    // Meander: replace one colour throughout the generated design -- every
    // strand/dot filled with it, and the centre motif's markup. Lasts until
    // the design is regenerated with new colours.
    replaceDesignColour: (fromHex, toHex) => {
      const from = fromHex.toLowerCase();
      const recolourSvg = (src) => {
        const comma = src.indexOf(',');
        const svg = decodeURIComponent(src.slice(comma + 1));
        return `${src.slice(0, comma + 1)}${encodeURIComponent(svg.replace(new RegExp(`="${fromHex}"`, 'gi'), `="${toHex}"`))}`;
      };
      const ids = placedBlocks.filter(b => (b.type === 'vector' && b.fill?.toLowerCase() === from)
        || (b.type === 'image' && b.imageSrc?.startsWith('data:image/svg+xml') && recolourSvg(b.imageSrc) !== b.imageSrc)).map(b => b.id);
      if (!ids.length) return;
      const fillSwatch = ensureSwatch(toHex);
      updateBlocks(ids, b => (b.type === 'vector' ? { ...b, fill: toHex, fillSwatch } : { ...b, imageSrc: recolourSvg(b.imageSrc) }), 'Replace Colour');
    },
    // Vector layers: recolour individual strands / line groups (skips locked
    // ones). The colour is pinned to a swatch, so it survives regenerating.
    setFill: (ids, hex) => {
      const targets = placedBlocks.filter(b => ids.includes(b.id) && b.type === 'vector' && !b.locked).map(b => b.id);
      if (!targets.length) return;
      const fillSwatch = ensureSwatch(hex);
      updateBlocks(targets, b => ({ ...b, fill: hex, fillSwatch }), 'Recolour');
    },
  }), [placedBlocks, setSelectedIds, updateBlocks, deselect, ensureSwatch, colourCtx, pushHistory, setPlacedBlocks, syncHistorySize, setGroupNames]);

  // ── Editing tools ──────────────────────────────────────────────────────────
  // Canvas reports clicks/drags for every non-navigation tool here, in
  // artboard coordinates (Canvas → onToolPointer).
  const toolOptions = useAppStore(s => s.toolOptions);
  const setToolOption = useAppStore(s => s.setToolOption);
  const toolDrag = useRef(null);
  // The Lasso's loop while it's being drawn (artboard px).
  const [lassoPath, setLassoPath] = useState(null);
  // Shape Builder's drag box (artboard px).
  const [shapeBox, setShapeBox] = useState(null);

  // Cell under an artboard point, and the visible block covering it with the
  // point's position (u, v) inside that block.
  const hitTest = useCallback((pt, blocks) => {
    if (!pt || !gridComputed) return null;
    const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
    const col = Math.floor((pt.x - gridOriginX) / cellSize);
    const row = Math.floor((pt.y - gridOriginY) / cellSize);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
    const block = blocks.find(b => !b.hidden && b.type !== 'wireframe'
      && col >= b.gridCol && col < b.gridCol + b.cols && row >= b.gridRow && row < b.gridRow + b.rows) ?? null;
    const u = block ? (pt.x - (gridOriginX + block.gridCol * cellSize)) / (block.cols * cellSize) : 0;
    const v = block ? (pt.y - (gridOriginY + block.gridRow * cellSize)) / (block.rows * cellSize) : 0;
    return { col, row, block, u, v };
  }, [gridComputed]);

  // The colour slot of `block` under (u, v), accounting for rotate/reflect.
  const slotUnder = useCallback(async (block, u, v) => {
    const [su, sv] = unTransformUV(block, u, v);
    return slotAt(block.svgContent, su, sv);
  }, []);

  // Places the Stamp tool's shape at the hit cell, at the brush size and
  // centred on it (or, replacing, swaps the shape under it for one of the
  // same footprint). Returns { next, block } — the new block list and the
  // placed block — or null when nothing fits.
  const stampAt = useCallback((blocks, hit, replace) => {
    if (!gridComputed) return null;
    const size = clampBrush(toolOptions.brushSize);
    const pool = toolOptions.stampAsset === 'random'
      ? activeAssets
      : [assetById(toolOptions.stampAsset)].filter(Boolean);
    if (!pool.length) return null;
    const target = replace && hit.block && !hit.block.locked && !hit.block.type ? hit.block : null;
    const { cols, rows } = gridComputed;
    // Where a shape of w×h cells goes: the target's place, or centred on the hit.
    const placeFor = (w, h) => (target ? { col: target.gridCol, row: target.gridRow } : brushOrigin(hit.col, hit.row, w, h, cols, rows));
    const covered = (p, c, r) => blocks.some(b => b.gridCol < p.col + c && b.gridCol + b.cols > p.col && b.gridRow < p.row + r && b.gridRow + b.rows > p.row);
    const fits = pool.filter(a => {
      const c = a.cols ?? 1, r = a.rows ?? 1;
      if (target) return (c * size === target.cols && r * size === target.rows) || (c === target.cols && r === target.rows);
      const p = placeFor(c * size, r * size);
      return c * size <= cols && r * size <= rows && !covered(p, c * size, r * size);
    });
    if (!fits.length) return null;
    const asset = pickAsset(fits, Math.random());
    const scale = target && (asset.cols ?? 1) === target.cols && (asset.rows ?? 1) === target.rows ? 1 : size;
    const w = (asset.cols ?? 1) * scale, h = (asset.rows ?? 1) * scale;
    const { col, row } = placeFor(w, h);
    const plain = {
      id: crypto.randomUUID(), assetId: asset.id, name: asset.name,
      cols: w, rows: h, gridCol: col, gridRow: row,
      colorSeed: Math.floor(Math.random() * 0x80000000), colorOffset: 0,
    };
    // A chosen shape is stamped the way up it's shown; a random one may be turned.
    const [block] = dressBlocks([plain], { ...shapeDoc, shapeFit: { ...shapeFit, connect: 0 }, colourCtx, turn: toolOptions.stampAsset === 'random' });
    return { next: target ? blocks.map(b => (b.id === target.id ? block : b)) : [...blocks, block], block };
  }, [gridComputed, toolOptions.stampAsset, toolOptions.brushSize, activeAssets, shapeDoc, shapeFit, colourCtx]);

  // Live symmetry (control bar): the grid positions mirroring an artboard
  // point, and the visible block (with u, v inside it) at each.
  const symmetricHits = useCallback((pt, blocks) => {
    const mode = useAppStore.getState().toolOptions.symmetry;
    if (!gridComputed || !pt || normaliseSymmetry(mode) === 'none') return [];
    const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
    return symmetricPoints(mode, (pt.x - gridOriginX) / cellSize, (pt.y - gridOriginY) / cellSize, cols, rows)
      .map(([x, y]) => hitTest({ x: gridOriginX + x * cellSize, y: gridOriginY + y * cellSize }, blocks))
      .filter(Boolean);
  }, [gridComputed, hitTest]);

  // Stamps at the hit cell and at every symmetric position. Copies use the
  // same shape and colour seed, mirrored or turned to match. Returns
  // { next, count } or null.
  const stampSymmetric = useCallback((blocks, hit, replace) => {
    const res = stampAt(blocks, hit, replace);
    if (!res) return null;
    let { next } = res;
    let count = 1;
    const mode = useAppStore.getState().toolOptions.symmetry;
    const overlaps = (a, b) => a.gridCol < b.gridCol + b.cols && a.gridCol + a.cols > b.gridCol && a.gridRow < b.gridRow + b.rows && a.gridRow + a.rows > b.gridRow;
    for (const place of symmetricPlacements(mode, res.block, gridComputed.cols, gridComputed.rows)) {
      const copy = { ...res.block, ...place, id: crypto.randomUUID() };
      if (replace) {
        const target = next.find(b => !b.locked && !b.type && b.gridCol === copy.gridCol && b.gridRow === copy.gridRow && b.cols === copy.cols && b.rows === copy.rows);
        if (target) { next = next.map(b => (b.id === target.id ? copy : b)); count++; }
      } else if (!next.some(b => overlaps(b, copy))) {
        next = [...next, copy];
        count++;
      }
    }
    return { next, count };
  }, [stampAt, gridComputed]);

  // ── Move tool ──────────────────────────────────────────────────────────────
  // Drag shapes to other cells. While dragging, the canvas shows the result
  // of dropping there (movePreview); Escape cancels.
  const moveDrag = useRef(null);
  const [movePreview, setMovePreview] = useState(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || !moveDrag.current) return;
      moveDrag.current = null;
      setMovePreview(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleMovePointer = useCallback((phase, pt) => {
    if (!gridComputed) return;
    const blocks = placedBlocksRef.current;
    const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
    const cellOf = (p) => ({ col: Math.floor((p.x - gridOriginX) / cellSize), row: Math.floor((p.y - gridOriginY) / cellSize) });

    if (phase === 'down') {
      const block = hitTest(pt, blocks)?.block;
      if (!block || block.type === 'wireframe') { if (!pt.shiftKey) setSelectedIds(new Set()); return; }
      if (block.locked) { showToast('That shape is locked (Layers panel)'); return; }
      // Drag the selection if the shape is in it, otherwise the shape (and its group).
      let ids;
      if (selectedIdsRef.current.has(block.id)) {
        ids = new Set(blocks.filter(b => selectedIdsRef.current.has(b.id) && !b.locked && b.type !== 'wireframe').map(b => b.id));
      } else {
        ids = new Set(groupMembers(block, blocks));
        setSelectedIds(ids);
      }
      moveDrag.current = { ids, start: cellOf(pt), dc: 0, dr: 0, copy: false, plan: null, limits: moveLimits(blocks, ids, cols, rows) };
      return;
    }

    const drag = moveDrag.current;
    if (!drag) return;
    if (phase === 'move') {
      const cell = cellOf(pt);
      let dc = cell.col - drag.start.col, dr = cell.row - drag.start.row;
      if (pt.shiftKey) { if (Math.abs(dc) >= Math.abs(dr)) dr = 0; else dc = 0; }
      const { minDc, maxDc, minDr, maxDr } = drag.limits;
      dc = Math.max(minDc, Math.min(maxDc, dc));
      dr = Math.max(minDr, Math.min(maxDr, dr));
      const copy = !!pt.altKey;
      if (dc === drag.dc && dr === drag.dr && copy === drag.copy) return;
      Object.assign(drag, { dc, dr, copy });
      drag.plan = dc || dr ? planMove(blocks, drag.ids, dc, dr, gridComputed, useAppStore.getState().toolOptions.moveDrop, copy) : null;
      setMovePreview(drag.plan);
      return;
    }

    // Up: drop (or, if the pointer left the canvas, cancel).
    moveDrag.current = null;
    setMovePreview(null);
    const plan = drag.plan;
    if (!pt || !plan) return;
    if (!plan.ok) {
      showToast(plan.reason === 'locked' ? 'Locked shapes are in the way — unlock them or drop somewhere else'
        : plan.reason === 'swap' ? 'Not enough room to swap here — drop somewhere else, or switch to Replace'
        : 'The shapes can’t go there');
      return;
    }
    pushHistory(blocks, { label: drag.copy ? 'Copy' : 'Move' });
    placedBlocksRef.current = plan.blocks;
    setPlacedBlocks(plan.blocks);
    syncHistorySize();
    setSelectedIds(new Set(plan.movedIds));
  }, [gridComputed, hitTest, setSelectedIds, showToast, pushHistory, setPlacedBlocks, syncHistorySize]);

  // ── Move tool on Linework plates ──────────────────────────────────────────
  // Drag a plate to move it, or the edited plate's handles to resize it
  // (utils/linework/plateDrag.js). The outline follows the pointer and the
  // plate's settings change once, on release: one undo step.
  const plateDrag = useRef(null);
  const [plateGhost, setPlateGhost] = useState(null);
  const lineworkPlateBoxes = useMemo(() => (isLinework && gridComputed
    ? plateBoxes(lineworkSettings, gridComputed, { areas: lineworkAreas }) : []), [isLinework, gridComputed, lineworkSettings, lineworkAreas]);
  const editPlateBox = lineworkPlateBoxes.find(b => b.id === lineworkEditLayers[0]) ?? null;
  // The plate being edited's radial repeat centre, in grid cells (v1.16), or null.
  const editPlateCfg = lineworkSettings.layers.find(l => l.id === lineworkEditLayers[0]);
  const radialCentre = useMemo(() => (editPlateBox && (editPlateCfg?.radial ?? 1) > 1
    ? [editPlateBox.area.x + editPlateBox.area.w / 2 + (editPlateCfg.radialX ?? 0), editPlateBox.area.y + editPlateBox.area.h / 2 + (editPlateCfg.radialY ?? 0)]
    : null), [editPlateBox, editPlateCfg]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || !plateDrag.current) return;
      plateDrag.current = null;
      setPlateGhost(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handlePlatePointer = useCallback((phase, pt) => {
    if (!gridComputed) return;
    const { cellSize, gridOriginX, gridOriginY } = gridComputed;
    const scale = useDocumentStore.getState().docs[docId]?.state.viewTransform?.scale ?? 1;
    const px = 1 / (cellSize * scale); // one screen pixel, in cells
    const cellsOf = (p) => [(p.x - gridOriginX) / cellSize, (p.y - gridOriginY) / cellSize];
    const boxes = lineworkPlateBoxes;

    if (phase === 'down') {
      const p = cellsOf(pt);
      // The radial repeat's ✛: drag it to move the centre.
      if (radialCentre && Math.hypot(radialCentre[0] - p[0], radialCentre[1] - p[1]) <= 9 * px) {
        plateDrag.current = { id: lineworkEditLayers[0], centre: radialCentre, start: p, result: null, box: editPlateBox };
        return;
      }
      const own = boxes.find(b => b.id === lineworkEditLayers[0]);
      const handle = own && handlesOf(own).find(h => Math.hypot(h.x - p[0], h.y - p[1]) <= 8 * px);
      const box = handle ? own : hitPlate(boxes, p);
      if (!box) return;
      if (lockedLineworkLayers().has(box.id)) { showToast('That plate is locked (Layers panel)'); return; }
      if (!handle && box.id !== lineworkEditLayers[0]) editLineworkLayer(box.id);
      plateDrag.current = { id: box.id, box, handle: handle?.key ?? null, start: p, result: null };
      return;
    }
    const drag = plateDrag.current;
    if (!drag) return;
    const others = boxes.filter(b => b.id !== drag.id);
    const opts = { others, threshold: 8 * px, free: !!pt?.altKey };
    if (phase === 'move' && pt) {
      const p = cellsOf(pt);
      let box, result;
      if (drag.centre) {
        // Snaps to the canvas centre, else to half cells (Alt: free).
        const { area } = drag.box;
        const mid = [area.x + area.w / 2, area.y + area.h / 2];
        let c = [drag.centre[0] + p[0] - drag.start[0], drag.centre[1] + p[1] - drag.start[1]];
        if (!pt.altKey) c = c.map((v, i) => (Math.abs(v - mid[i]) <= 8 * px ? mid[i] : Math.round(v * 2) / 2));
        drag.result = { centre: c, rx: Math.round((c[0] - mid[0]) * 1000) / 1000, ry: Math.round((c[1] - mid[1]) * 1000) / 1000 };
        setPlateGhost({ centre: c, guides: [] });
        return;
      }
      if (drag.handle) {
        const cfg = lineworkSettings.layers.find(l => l.id === drag.id);
        // Shape plates keep their proportions from a corner unless Shift is held; others the other way round.
        const keepRatio = isShapePlate(cfg) ? !pt.shiftKey : !!pt.shiftKey;
        result = resizeBox(drag.box, drag.handle, p, { ...opts, keepRatio });
        box = { ...drag.box, ...result };
      } else {
        result = snapMove(drag.box, p[0] - drag.start[0], p[1] - drag.start[1], { ...opts, straight: !!pt.shiftKey });
        box = { ...drag.box, cx: result.cx, cy: result.cy };
      }
      // A click that barely moves is just a click.
      if (!drag.result && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) < 3 * px) return;
      drag.result = result;
      setPlateGhost({ box, from: drag.box, guides: result.guides, gaps: result.gaps });
      return;
    }
    // Up: apply (or cancel, if the pointer left the canvas).
    plateDrag.current = null;
    setPlateGhost(null);
    const r = drag.result;
    if (!pt || !r) return;
    if (drag.centre) {
      updateLinework(prev => updateLayers(prev, [drag.id], { radialX: r.rx, radialY: r.ry }), 'Move Repeat Centre');
      return;
    }
    if (drag.handle) {
      const [ox, oy] = plateOffsetFor(drag.box, r.cx, r.cy).map(v => Math.round(v * 1000) / 1000);
      updateLinework(prev => updateLayers(prev, [drag.id], { sizing: 'cells', w: r.w, h: r.h, ox, oy }), 'Resize Plate');
    } else {
      const [ox, oy] = snappedOffset(plateOffsetFor(drag.box, r.cx, r.cy), r.grid);
      updateLinework(prev => updateLayers(prev, [drag.id], { ox, oy }), 'Move Plate');
    }
  }, [gridComputed, docId, lineworkPlateBoxes, lineworkEditLayers, lockedLineworkLayers, showToast, editLineworkLayer, lineworkSettings.layers, updateLinework, radialCentre, editPlateBox]);

  // Pins the main colour of each block to `hex` (Object › Paint, Eyedropper Alt+click).
  const addRecentColour = useAppStore(s => s.addRecentColour);
  const paintIds = useCallback((ids, hex) => {
    if (!ids.length) return;
    addRecentColour(hex);
    const swatchId = ensureSwatch(hex);
    updateBlocks(ids, b => {
      if (b.type === 'vector') return { ...b, fill: hex, fillSwatch: swatchId };
      if (b.type) return b;
      const breakdown = blockColourBreakdown(b, colourCtx);
      const main = breakdown.find(e => e.hex === dominantColour(breakdown));
      if (!main) return b;
      const slotPins = { ...(b.slotPins ?? {}) };
      for (const s of main.slots) slotPins[s] = swatchId;
      return { ...b, slotPins };
    }, 'Paint');
  }, [ensureSwatch, updateBlocks, colourCtx, addRecentColour]);

  const handleToolPointer = useCallback(async (phase, pt) => {
    const { toolOverride, activeTool: chosen } = useAppStore.getState();
    const tool = toolOverride ?? chosen;
    const blocks = placedBlocksRef.current;

    if (tool === 'move') { if (isLinework) handlePlatePointer(phase, pt); else handleMovePointer(phase, pt); return; }
    if (tool === 'lasso') {
      if (phase === 'down') {
        toolDrag.current = { points: [pt], op: pt.altKey ? 'subtract' : pt.shiftKey ? 'add' : 'replace' };
      } else if (phase === 'move' && toolDrag.current?.points && pt) {
        const pts = toolDrag.current.points;
        const last = pts[pts.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 2 / (useDocumentStore.getState().docs[docId]?.state.viewTransform?.scale ?? 1)) return;
        pts.push(pt);
      } else if (phase === 'up') {
        const drag = toolDrag.current;
        toolDrag.current = null;
        setLassoPath(null);
        if (pt && drag?.points) {
          if (drag.points.length < 3) { if (drag.op === 'replace') setSelectedIds(new Set()); }
          else handleLassoSelect(drag.points, drag.op);
        }
        return;
      }
      setLassoPath(toolDrag.current?.points ? [...toolDrag.current.points] : null);
      return;
    }
    // Linework cell tools (v1.15.2).
    if (isLinework && (tool === 'rotate' || tool === 'reflect')) {
      if (phase !== 'down') return;
      const at = toDesignPt(pt);
      if (!at) return;
      if (tool === 'rotate') editLineworkCells({ cells: [at], op: 'rotate', dir: pt.altKey ? -1 : 1 }, CELL_LABELS.rotate);
      else editLineworkCells({ cells: [at], op: 'reflect', vertical: !!pt.altKey }, CELL_LABELS.reflect);
      return;
    }
    // Weave: a click swaps the crossing there; a drag weaves the line it follows.
    if (isLinework && tool === 'weave') {
      if (phase === 'down') {
        toolDrag.current = { weave: [pt] };
      } else if (phase === 'move' && toolDrag.current?.weave && pt) {
        const pts = toolDrag.current.weave;
        const last = pts[pts.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < (gridComputed?.cellSize ?? 10) / 4) return;
        pts.push(pt);
      } else if (phase === 'up') {
        const pts = toolDrag.current?.weave;
        toolDrag.current = null;
        setLassoPath(null);
        if (pts?.length) {
          const cells = pts.map(toDesignPt).filter(Boolean);
          const made = editLineworkCells({ cells, op: pts.length > 1 ? 'weave' : 'flip' }, CELL_LABELS[pts.length > 1 ? 'weave' : 'flip']);
          if (!made && !composeLineworkEdit({ cells, op: 'probe' }).probes.some(p => p.crossing)) {
            showToast('No crossing here: turn on Weave (over / under) for the layer to get some');
          }
        }
        return;
      }
      setLassoPath(toolDrag.current?.weave?.length > 1 ? { points: [...toolDrag.current.weave], open: true } : null);
      return;
    }
    // Shape Builder: drag across tiles to merge them (Alt: split them apart).
    if (isLinework && tool === 'shapeBuilder') {
      if (phase === 'down') {
        toolDrag.current = { build: pt, to: pt, split: !!pt.altKey };
      } else if (phase === 'move' && toolDrag.current?.build && pt) {
        toolDrag.current.to = pt;
      } else if (phase === 'up') {
        const drag = toolDrag.current;
        toolDrag.current = null;
        setShapeBox(null);
        if (drag?.build) {
          const end = pt ?? drag.to;
          editLineworkCells({ merge: [toDesignPt(drag.build), toDesignPt(end)], split: drag.split || !!end.altKey },
            drag.split || end.altKey ? 'Split Tiles' : 'Merge Tiles');
        }
        return;
      }
      const d = toolDrag.current;
      setShapeBox(d?.build ? { x: Math.min(d.build.x, d.to.x), y: Math.min(d.build.y, d.to.y), w: Math.abs(d.to.x - d.build.x), h: Math.abs(d.to.y - d.build.y), split: d.split } : null);
      return;
    }
    if (phase === 'up') { toolDrag.current = null; return; }
    // Build (Meander, Linework): one click takes out a line or grows one.
    if (tool === 'build') {
      if (phase === 'down') (appMode === 'linework' ? lineworkBuildAt : knotworkBuildAt)(pt);
      return;
    }
    const hit = hitTest(pt, blocks);

    // Drag tools: Stamp and Eraser paint across cells, one undo step per
    // drag, repeated at the symmetric positions when symmetry is on.
    if (tool === 'stamp' || tool === 'eraser') {
      if (phase === 'down') toolDrag.current = { visited: new Set(), pushed: false, count: 0 };
      const drag = toolDrag.current;
      if (!drag || !hit) return;
      const key = `${hit.col},${hit.row}`;
      if (drag.visited.has(key)) return;
      drag.visited.add(key);
      let next = null, count = 0;
      if (tool === 'stamp') {
        const res = stampSymmetric(blocks, hit, pt.altKey);
        if (res) ({ next, count } = res);
      } else {
        // Every cell the brush covers, and each one's symmetric copies.
        const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
        const hits = brushCells(hit.col, hit.row, toolOptions.brushSize, toolOptions.brushShape, cols, rows).flatMap(c => {
          const at = { x: gridOriginX + (c.col + 0.5) * cellSize, y: gridOriginY + (c.row + 0.5) * cellSize };
          return [hitTest(at, blocks), ...symmetricHits(at, blocks)];
        });
        const gone = new Set([hit, ...hits]
          .map(h => h?.block).filter(b => b && !b.locked).map(b => b.id));
        if (gone.size) { next = blocks.filter(b => !gone.has(b.id)); count = gone.size; }
      }
      if (!next) return;
      const label = tool === 'stamp' ? 'Stamp' : 'Erase';
      if (!drag.pushed) { pushHistory(blocks, { label }); drag.pushed = true; }
      drag.count += count;
      if (drag.count > 1) relabelHistory(`${label} ×${drag.count}`);
      placedBlocksRef.current = next;
      setPlacedBlocks(next);
      syncHistorySize();
      return;
    }

    if (phase !== 'down') return;
    const block = hit?.block;

    // Vector layers (generated designs) overlap on the grid, so they're
    // found by their shape rather than the cell under the pointer.
    const vec = (tool === 'wand' || tool === 'eyedropper' || tool === 'bucket') ? vectorAt(pt, blocks, gridComputed) : null;
    if (vec) {
      if (tool === 'wand') {
        const target = vec.fill.toLowerCase();
        const ids = blocks.filter(b => b.type === 'vector' && !b.hidden && !b.locked && b.fill.toLowerCase() === target).map(b => b.id);
        setSelectedIds(prev => (pt.shiftKey || toolOptions.wandAdd ? new Set([...prev, ...ids]) : new Set(ids)));
        return;
      }
      if (tool === 'eyedropper') {
        const hex = vec.fill;
        setToolOption({ paintHex: hex });
        addRecentColour(hex);
        const targets = pt.altKey ? blocks.filter(b => selectedIdsRef.current.has(b.id) && !b.locked && (!b.type || b.type === 'vector')).map(b => b.id) : [];
        if (targets.length) {
          paintIds(targets, hex);
          showToast(`Painted ${targets.length} ${targets.length === 1 ? 'layer' : 'layers'} ${hex}`);
        } else {
          showToast(`Picked ${hex}`);
        }
        return;
      }
      if (vec.locked) { showToast('That layer is locked (Layers panel)'); return; }
      // Paint Bucket: the clicked layer and the layer at each symmetric
      // position -- or, for whole colour (Alt / Shift), every layer in that colour.
      let targets;
      if (pt.altKey || pt.shiftKey || toolOptions.bucketScope === 'colour') {
        const from = vec.fill.toLowerCase();
        targets = blocks.filter(b => b.type === 'vector' && !b.locked && !b.hidden && b.fill.toLowerCase() === from).map(b => b.id);
      } else {
        const ids = new Set([vec.id]);
        const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
        const mode = useAppStore.getState().toolOptions.symmetry;
        for (const [x, y] of symmetricPoints(mode, (pt.x - gridOriginX) / cellSize, (pt.y - gridOriginY) / cellSize, cols, rows)) {
          const b = vectorAt({ x: gridOriginX + x * cellSize, y: gridOriginY + y * cellSize }, blocks, gridComputed);
          if (b && !b.locked) ids.add(b.id);
        }
        targets = [...ids];
      }
      const hex = toolOptions.paintHex;
      addRecentColour(hex);
      const fillSwatch = ensureSwatch(hex);
      updateBlocks(targets, b => ({ ...b, fill: hex, fillSwatch }), 'Paint Bucket');
      return;
    }

    if (tool === 'wand') {
      if (!block) { if (!pt.shiftKey) setSelectedIds(new Set()); return; }
      const { wandMatch, wandAdd } = toolOptions;
      const keyOf = (b) => {
        if (wandMatch === 'shape') return b.assetId ?? b.type;
        if (wandMatch === 'size') return `${b.cols}x${b.rows}`;
        return b.type ? `type:${b.type}` : dominantColour(blockColourBreakdown(b, colourCtx));
      };
      const target = keyOf(block);
      const ids = blocks.filter(b => !b.hidden && !b.locked && keyOf(b) === target).map(b => b.id);
      setSelectedIds(prev => (pt.shiftKey || wandAdd ? new Set([...prev, ...ids]) : new Set(ids)));
      return;
    }

    if (!block || block.type) return;

    if (tool === 'eyedropper') {
      const slot = await slotUnder(block, hit.u, hit.v);
      const colours = blockSlotColours(block, colourCtx);
      const hex = (slot >= 0 && colours?.[slot]) || dominantColour(blockColourBreakdown(block, colourCtx));
      if (!hex) return;
      setToolOption({ paintHex: hex });
      addRecentColour(hex);
      // Alt+click: apply the picked colour to the selection, as in Illustrator.
      const targets = pt.altKey ? blocks.filter(b => selectedIdsRef.current.has(b.id) && !b.locked && !b.type).map(b => b.id) : [];
      if (targets.length) {
        paintIds(targets, hex);
        showToast(`Painted ${targets.length} ${targets.length === 1 ? 'shape' : 'shapes'} ${hex}`);
      } else {
        showToast(`Picked ${hex}`);
      }
      return;
    }

    if (block.locked) { showToast('That shape is locked (Layers panel)'); return; }

    if (tool === 'bucket') {
      // The clicked part, plus the matching part at each symmetric position.
      const parts = new Map(); // block id → { slot, from }
      for (const h of [hit, ...symmetricHits(pt, blocks)]) {
        const b = h.block;
        if (!b || b.locked || b.type || parts.has(b.id)) continue;
        const slot = await slotUnder(b, h.u, h.v);
        if (slot >= 0) parts.set(b.id, { slot, from: blockSlotColours(b, colourCtx)?.[slot]?.toLowerCase() });
      }
      const primary = parts.get(block.id);
      if (!primary) return;
      const swatchId = ensureSwatch(toolOptions.paintHex);
      addRecentColour(toolOptions.paintHex);
      const wholeColour = pt.altKey || toolOptions.bucketScope === 'colour';
      // Shift: paint that colour in every unlocked shape, like recolouring a Layers group.
      const targets = pt.shiftKey ? blocks.filter(b => !b.locked && !b.type).map(b => b.id) : [...parts.keys()];
      updateBlocks(targets, b => {
        const slotPins = { ...(b.slotPins ?? {}) };
        const part = parts.get(b.id);
        if (part && !wholeColour && !pt.shiftKey) {
          slotPins[part.slot] = swatchId;
        } else {
          const from = (!pt.shiftKey && part?.from) || primary.from;
          const entry = blockColourBreakdown(b, colourCtx).find(e => e.hex.toLowerCase() === from);
          if (!entry) return b;
          for (const s of entry.slots) slotPins[s] = swatchId;
        }
        return { ...b, slotPins };
      }, 'Paint Bucket');
      return;
    }

    if (tool === 'rotate') { updateBlocks([block.id], b => rotateBlock(b, !pt.altKey), 'Rotate'); return; }
    if (tool === 'reflect') {
      updateBlocks([block.id], b => (pt.altKey ? { ...b, flipY: !b.flipY } : { ...b, flipX: !b.flipX }), 'Reflect');
    }
  }, [docId, appMode, lineworkBuildAt, knotworkBuildAt, toDesignPt, editLineworkCells, composeLineworkEdit, hitTest, stampSymmetric, symmetricHits, handleMovePointer, handlePlatePointer, isLinework, handleLassoSelect, pushHistory, relabelHistory, setPlacedBlocks, syncHistorySize, toolOptions, colourCtx, setSelectedIds, slotUnder, setToolOption, showToast, ensureSwatch, updateBlocks, paintIds, addRecentColour, gridComputed]);

  // Actions on the current selection, shared by the task bar, the right-click
  // menu and the Object / Select menus. Locked shapes are never edited.
  const selectionActions = useMemo(() => {
    const editable = () => placedBlocks.filter(b => selectedIds.has(b.id) && !b.locked).map(b => b.id);
    const selectMatching = (keyOf) => {
      const keys = new Set(placedBlocks.filter(b => selectedIds.has(b.id)).map(keyOf));
      setSelectedIds(new Set(placedBlocks.filter(b => !b.hidden && !b.locked && keys.has(keyOf(b))).map(b => b.id)));
    };
    const colourKey = (b) => (b.type === 'vector' ? b.fill?.toLowerCase() : b.type ? `type:${b.type}` : dominantColour(blockColourBreakdown(b, colourCtx)));
    return {
      selectSameColour: () => selectMatching(colourKey),
      selectSameShape: () => selectMatching(b => b.assetId ?? b.type),
      shuffleColours: handleRefreshSelected,
      randomShape: handleRandomiseSelected,
      swapShape: handleSwapSelected,
      toggleFreeze: handleToggleLockSelected,
      paint: () => paintIds(editable(), toolOptions.paintHex),
      // Info panel edits: `changes` is merged into every editable selected block.
      setProps: (changes, opts) => updateBlocks(editable(), b => ({ ...b, ...changes }), 'Edit Properties', opts),
      // Chrome settings of their own; undefined goes back to the treatment's.
      // at: when, as the last one set wins where shapes are joined.
      setChrome: (changes, opts) => updateBlocks(editable(), b => {
        const next = { ...b }, chrome = { ...b.chrome, ...changes, at: Date.now() };
        for (const k of Object.keys(chrome)) if (chrome[k] === undefined) delete chrome[k];
        if (Object.keys(chrome).length > 1) next.chrome = chrome; else delete next.chrome;
        return next;
      }, 'Shape Chrome', opts),
      // Swap the shape, keeping position and appearance. Only blocks the
      // shape suits change; colour pins are dropped (slots differ per shape).
      setShape: (asset) => updateBlocks(editable(), b => {
        if (b.type || !suits(b, asset)) return b;
        return reshape(b, asset);
      }, 'Change Shape'),
      // A size of its own (1 = the cell; a split's ratio), or null to follow
      // the document's sizes again.
      setShapeSize: (size, opts) => updateBlocks(editable(), b => {
        const asset = b.type ? null : assetById(b.assetId);
        const kind = kindOf(asset);
        if (!asset || kind === 'fixed') return b;
        if (kind === 'split') return size == null ? b : withArt({ ...b, size });
        const fit = size == null ? (['contained', 'edge', 'cropped'].find(m => shapeFit.modes[m]) ?? 'edge') : 'own';
        return withArt({ ...b, fit, size: size ?? sizeOfFit(fit, shapeFit) });
      }, 'Shape Size', opts),
      randomOpacity: () => {
        const { min, max } = fillOpacity?.random ? fillOpacity : { min: 0.4, max: 1 };
        updateBlocks(editable(), b => ({ ...b, opacity: Math.round((min + Math.random() * (max - min)) * 100) / 100 }), 'Random Opacity');
      },
      resetAppearance: () => updateBlocks(editable(), b => {
        const next = { ...b };
        delete next.opacity;
        delete next.blendMode;
        return next;
      }, 'Reset Appearance'),
      rotate: (clockwise = true) => updateBlocks(editable(), b => (b.type ? b : rotateBlock(b, clockwise)), 'Rotate'),
      reflect: (vertical = false) => updateBlocks(editable(), b => (b.type ? b : vertical ? { ...b, flipY: !b.flipY } : { ...b, flipX: !b.flipX }), 'Reflect'),
      hide: () => layerActions.setHidden(editable(), true),
      lock: () => layerActions.setLocked(editable(), true),
      unpin: () => layerActions.clearPins(editable()),
      group: () => {
        const ids = editable().filter(id => placedBlocks.find(b => b.id === id)?.type !== 'wireframe');
        if (ids.length < 2) { showToast('Select two or more shapes to group'); return; }
        const { blocks, groupId } = groupBlocksTogether(placedBlocks, ids);
        pushHistory(placedBlocks, { label: 'Group' });
        setPlacedBlocks(blocks);
        syncHistorySize();
        const n = listGroups(blocks, groupNames).length;
        setGroupNames(prev => ({ ...prev, [groupId]: `Group ${n}` }));
      },
      ungroup: () => {
        const ids = [...selectedIds];
        if (!placedBlocks.some(b => selectedIds.has(b.id) && b.groupId)) { showToast('Nothing selected is grouped'); return; }
        pushHistory(placedBlocks, { label: 'Ungroup' });
        setPlacedBlocks(ungroupBlocks(placedBlocks, ids));
        syncHistorySize();
      },
    };
  }, [placedBlocks, selectedIds, setSelectedIds, colourCtx, toolOptions.paintHex, updateBlocks, layerActions, paintIds, fillOpacity, showToast, pushHistory, setPlacedBlocks, syncHistorySize, groupNames, setGroupNames, handleRefreshSelected, handleRandomiseSelected, handleSwapSelected, handleToggleLockSelected, reshape, shapeFit]);

  // ── Pointer ────────────────────────────────────────────────────────────────
  // Where the pointer is over the artboard. The last position is kept after
  // the pointer leaves (e.g. to use Edit › Paste) so pasting still lands
  // where the pointer was; the Info panel's read-out clears on leave.
  const lastPointerRef = useRef(null);
  const setCursor = useAppStore(s => s.setCursor);
  const cellAt = useCallback((pt) => {
    if (!pt || !gridComputed) return null;
    const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
    const col = Math.floor((pt.x - gridOriginX) / cellSize);
    const row = Math.floor((pt.y - gridOriginY) / cellSize);
    return col < 0 || row < 0 || col >= cols || row >= rows ? null : { col, row };
  }, [gridComputed]);
  const handlePointerMove = useCallback((pt) => {
    if (pt) lastPointerRef.current = pt;
    const cell = cellAt(pt);
    const prev = useAppStore.getState().cursor;
    if (cell?.col === prev?.col && cell?.row === prev?.row && !!pt === !!prev) return;
    const block = cell && placedBlocksRef.current.find(b => !b.hidden && b.type !== 'wireframe'
      && cell.col >= b.gridCol && cell.col < b.gridCol + b.cols && cell.row >= b.gridRow && cell.row < b.gridRow + b.rows);
    setCursor(pt ? { x: Math.round(pt.x), y: Math.round(pt.y), col: cell?.col ?? null, row: cell?.row ?? null, shape: block?.name ?? null } : null);
  }, [cellAt, setCursor]);
  useEffect(() => () => setCursor(null), [setCursor]);

  // Selection tool clicks and right-clicks on the canvas. Shapes are drawn on
  // a canvas, so the shape is found from the grid cell under the pointer.
  // A grouped shape selects (or, with Shift, toggles) its whole group.
  const selectWithGroup = useCallback((block, addToSelection) => {
    const members = groupMembers(block, placedBlocksRef.current);
    setSelectedIds(prev => {
      if (!addToSelection) return new Set(members);
      const next = new Set(prev);
      const on = prev.has(block.id);
      for (const id of members) on ? next.delete(id) : next.add(id);
      return next;
    });
  }, [setSelectedIds]);
  const handleSelectAt = useCallback((pt, addToSelection) => {
    if (cellMode) { pickCellAt(pt, addToSelection); return; }
    const block = hitTest(pt, placedBlocksRef.current)?.block;
    if (block && !block.locked && !block.type) selectWithGroup(block, addToSelection);
    else if (!addToSelection) handleDeselectAll();
  }, [cellMode, pickCellAt, hitTest, selectWithGroup, handleDeselectAll]);
  const marqueeSelect = useCallback((rect) => {
    if (cellMode) { pickCellsIn(rect, false); return; }
    handleMarqueeSelect(rect);
  }, [cellMode, pickCellsIn, handleMarqueeSelect]);
  const handleContextMenuAt = useCallback((pt, x, y) => {
    const block = hitTest(pt, placedBlocksRef.current)?.block;
    if (!block || block.locked || block.type) return false;
    if (!selectedIdsRef.current.has(block.id)) selectWithGroup(block, false);
    handleOpenContextMenu(block, x, y);
    return true;
  }, [hitTest, handleOpenContextMenu, selectWithGroup]);

  // ── Clipboard ──────────────────────────────────────────────────────────────
  // Copied shapes live in the app store so they can be pasted into another
  // tab. Paste goes under the pointer; if shapes are in the way the user can
  // replace them or cancel and move the pointer.
  const setClipboard = useAppStore(s => s.setClipboard);
  const ask = useAppStore(s => s.ask);

  const clipFrom = useCallback((ids) => {
    const blocks = placedBlocks.filter(b => ids.has(b.id) && b.type !== 'wireframe');
    if (!blocks.length) return null;
    const minC = Math.min(...blocks.map(b => b.gridCol));
    const minR = Math.min(...blocks.map(b => b.gridRow));
    const w = Math.max(...blocks.map(b => b.gridCol + b.cols)) - minC;
    const h = Math.max(...blocks.map(b => b.gridRow + b.rows)) - minR;
    const names = Object.fromEntries(blocks.filter(b => b.groupId && groupNames[b.groupId]).map(b => [b.groupId, groupNames[b.groupId]]));
    return {
      w, h, origin: { col: minC, row: minR }, groupNames: names,
      blocks: blocks.map(b => {
        const copy = { ...b, relCol: b.gridCol - minC, relRow: b.gridRow - minR };
        delete copy.id; delete copy.locked; delete copy.hidden;
        return copy;
      }),
    };
  }, [placedBlocks, groupNames]);

  // Places a clip with its top-left at (col, row), clamped onto the grid.
  const placeClip = useCallback(async (clip, col, row, label = 'Paste') => {
    if (!gridComputed) return;
    const { cols, rows } = gridComputed;
    if (clip.w > cols || clip.h > rows) { showToast('Those shapes are bigger than this grid'); return; }
    col = Math.max(0, Math.min(cols - clip.w, col));
    row = Math.max(0, Math.min(rows - clip.h, row));
    const { blocks: copies, renamed } = regroupCopies(clip.blocks);
    const added = copies.map(({ relCol, relRow, ...b }) => ({ ...b, id: crypto.randomUUID(), gridCol: col + relCol, gridRow: row + relRow }));
    const blockers = (blocks) => blocks.filter(b => b.type !== 'wireframe' && added.some(n =>
      b.gridCol < n.gridCol + n.cols && b.gridCol + b.cols > n.gridCol && b.gridRow < n.gridRow + n.rows && b.gridRow + b.rows > n.gridRow));

    let inWay = blockers(placedBlocksRef.current);
    if (inWay.some(b => b.locked)) { showToast('Locked shapes are in the way — move the pointer or unlock them'); return; }
    if (inWay.length) {
      const choice = await ask('pasteOccupied', { count: inWay.length });
      if (choice !== 'replace') return;
      inWay = blockers(placedBlocksRef.current); // the document may have changed while asking
      if (inWay.some(b => b.locked)) { showToast('Locked shapes are in the way — move the pointer or unlock them'); return; }
    }
    const current = placedBlocksRef.current;
    const remove = new Set(inWay.map(b => b.id));
    pushHistory(current, { label });
    const next = [...current.filter(b => !remove.has(b.id)), ...added];
    placedBlocksRef.current = next;
    setPlacedBlocks(next);
    syncHistorySize();
    setSelectedIds(new Set(added.map(b => b.id)));
    if (renamed.size) {
      setGroupNames(prev => {
        const out = { ...prev };
        for (const [from, to] of renamed) if (clip.groupNames?.[from]) out[to] = `${clip.groupNames[from]} copy`;
        return out;
      });
    }
  }, [gridComputed, showToast, ask, pushHistory, setPlacedBlocks, syncHistorySize, setSelectedIds, setGroupNames]);

  const clipboardActions = useMemo(() => ({
    copy: () => {
      const clip = clipFrom(selectedIds);
      if (!clip) return;
      setClipboard(clip);
      showToast(`Copied ${clip.blocks.length} ${clip.blocks.length === 1 ? 'shape' : 'shapes'}`);
    },
    cut: () => {
      const clip = clipFrom(new Set(placedBlocks.filter(b => selectedIds.has(b.id) && !b.locked).map(b => b.id)));
      if (!clip) return;
      setClipboard(clip);
      deleteSelected();
      showToast(`Cut ${clip.blocks.length} ${clip.blocks.length === 1 ? 'shape' : 'shapes'}`);
    },
    // Centred on the cell under the pointer; the middle of the view if the
    // pointer hasn't been over the artboard yet.
    paste: () => {
      const clip = useAppStore.getState().clipboard;
      if (!clip || !gridComputed) return;
      let cell = cellAt(lastPointerRef.current);
      if (!cell && viewportSize) {
        const { x, y, scale } = viewTransform;
        cell = cellAt({ x: (viewportSize.width / 2 - x) / scale, y: (viewportSize.height / 2 - y) / scale });
      }
      cell ??= { col: clip.origin.col + Math.floor(clip.w / 2), row: clip.origin.row + Math.floor(clip.h / 2) };
      placeClip(clip, cell.col - Math.floor(clip.w / 2), cell.row - Math.floor(clip.h / 2));
    },
    // Copies the selection beside itself (right, else below), without
    // touching the clipboard.
    duplicate: () => {
      const clip = clipFrom(selectedIds);
      if (!clip || !gridComputed) return;
      const { col, row } = clip.origin;
      if (col + clip.w * 2 <= gridComputed.cols) placeClip(clip, col + clip.w, row, 'Duplicate');
      else if (row + clip.h * 2 <= gridComputed.rows) placeClip(clip, col, row + clip.h, 'Duplicate');
      else placeClip(clip, col + clip.w, row, 'Duplicate');
    },
  }), [clipFrom, placeClip, selectedIds, placedBlocks, setClipboard, showToast, deleteSelected, gridComputed, cellAt, viewportSize, viewTransform]);

  // ── Overlays, rulers & guides (View menu) ──────────────────────────────────
  const overlayIds = useAppStore(s => s.overlays);
  const showRulers = useAppStore(s => s.showRulers);
  const showGuides = useAppStore(s => s.showGuides);
  const showGrid = useAppStore(s => s.showGrid);
  const outlineView = useAppStore(s => s.outlineView);
  // Presentation Mode: the artboard fitted to the screen on a plain
  // background, with nothing else drawn. Its view isn't saved, so the
  // document comes back to where it was.
  const presenting = useAppStore(s => s.presenting);
  const presentBg = useAppStore(s => PRESENT_BACKGROUNDS[s.presentBg] ?? PRESENT_BACKGROUNDS[0]);
  const presentView = useMemo(() => {
    if (!presenting || !viewportSize) return null;
    const pad = 32;
    const scale = Math.min((viewportSize.width - pad * 2) / workArea.width, (viewportSize.height - pad * 2) / workArea.height);
    return { x: (viewportSize.width - workArea.width * scale) / 2, y: (viewportSize.height - workArea.height * scale) / 2, scale };
  }, [presenting, viewportSize, workArea]);
  const shownView = presentView ?? viewTransform;
  const noViewChange = useCallback(() => {}, []);
  useEffect(() => {
    if (presenting) showToast('Presentation Mode · B or ← → changes the background · F or Esc to leave');
  }, [presenting, showToast]);
  // Guides snap to the artboard edges and centre, and to grid cell lines.
  const snapLines = useMemo(() => {
    const v = [0, workArea.width / 2, workArea.width];
    const h = [0, workArea.height / 2, workArea.height];
    if (gridComputed) {
      const { cellSize, gridOriginX, gridOriginY, cols, rows } = gridComputed;
      for (let c = 0; c <= cols; c++) v.push(gridOriginX + c * cellSize);
      for (let r = 0; r <= rows; r++) h.push(gridOriginY + r * cellSize);
    }
    return { v, h };
  }, [workArea, gridComputed]);
  const guideDrag = useGuideDrag({ viewTransform, guides, setGuides, snapLines });
  // Dragging a new guide out of a ruler shows it even while guides are hidden.
  const startGuideDrag = useCallback((...args) => {
    if (!useAppStore.getState().showGuides) useAppStore.getState().setShowGuides(true);
    guideDrag.start(...args);
  }, [guideDrag]);

  // Hold Space for the Hand tool, whatever tool is active (as in Illustrator).
  useEffect(() => {
    const { setToolOverride } = useAppStore.getState();
    const down = (e) => {
      if (e.code !== 'Space' || e.repeat || isTypingTarget(e.target)) return;
      e.preventDefault();
      setToolOverride('hand');
    };
    const up = (e) => { if (e.code === 'Space') setToolOverride(null); };
    const blur = () => setToolOverride(null);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      setToolOverride(null);
    };
  }, []);

  // ── Treatments ──────────────────────────────────────────────────────────────
  // The artwork as its export SVG, for the part map. Changes with anything
  // that changes the artwork, which is what makes the canvas redraw.
  const artBlocks = movePreview?.ok ? movePreview.blocks : placedBlocks;
  const treatmentSource = useCallback(async () => {
    const { svgEl, exportW, exportH } = buildFlatSvgElement({
      merged: merging ? await mergeBlocks(artBlocks, mergeCtx) : null,
      placedBlocks: artBlocks, workArea, gridComputed, colorMode, activePalette, activeBgColors, paletteMix,
      canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled,
      colourRemap: imageColourRemap, swatchMap, shapeStroke, backdropSrc, backdropSettings, blendMode, looks: mergeCtx,
    });
    return radialSvg(svgEl, radialRepeat, { w: exportW, h: exportH });
  }, [artBlocks, merging, mergeCtx, workArea, gridComputed, colorMode, activePalette, activeBgColors, paletteMix, canvasBg, imagePixels, activeGradientSettings, meshSettings, randomReverseEnabled, imageColourRemap, swatchMap, shapeStroke, backdropSrc, backdropSettings, blendMode, radialRepeat]);
  const treatment = useLiveTreatment({
    docId, effects, source: treatmentSource, workArea, scale: viewTransform.scale, background: canvasBg ?? '#ffffff',
    enabled: !!gridComputed && artBlocks.length > 0 && (!outlineView || presenting),
  });
  // A document opened with treatments on waits for the first picture rather
  // than showing the artwork untreated.
  const [openedTreated] = useState(() => effectsActive(effects));
  const awaitTreated = openedTreated && treatment.on && !treatment.image && !treatment.error;

  const editorContext = useMemo(() => ({
    mode: appMode,
    gridComputed, validCols, workArea, assetUsageCounts, imagePixels,
    knotworkThemeColors,
    linework: {
      settings: lineworkSettings, update: updateLinework, roles: lineworkRoles,
      editLayer: lineworkEditLayers[0], editLayers: lineworkEditLayers, setEditLayer: editLineworkLayer, plates: lineworkPlates,
      diamondCells: gridComputed && lineworkSettings.orientation === 'diamond'
        ? lineworkBaseFrame(lineworkSettings, gridComputed).cells : null,
    },
    fillActions,
    colourCtx, layerActions, selectedIds, selectionActions, treatment,
    history: { ...historySize, jumpTo: jumpToHistory },
    actions: {
      surpriseMe,
      fillGaps: handleFillGaps,
      flipH: handleFlipH,
      flipV: handleFlipV,
      openExport,
      randomReverse: handleRandomReverse,
      randomRerun: handleRandomRerun,
      applyExtractedToShapes: handleApplyExtractedToShapes,
      applyExtractedToBg: handleApplyExtractedToBg,
      applyLayout: handleApplyLayout,
      clearLayout: handleClearLayout,
      knotworkFill: handleKnotworkFill,
      knotworkRecolour: handleKnotworkRecolour,
      knotworkSurprise: handleKnotworkSurprise,
      knotworkCanvasBgChange: handleKnotworkCanvasBgChange,
      lineworkReseed: reseedLinework,
      lineworkRecolour: recolourLinework,
      lineworkPreset: applyLineworkPreset,
      lineworkSurprise: surpriseLinework,
      savePreset,
      applyPreset,
    },
    extracted: {
      palette: extractedPalette,
      canFromImage: !!imagePixels,
      canFromBackdrop: !!backdropPixels,
    },
    status: {
      hasBlocks: placedBlocks.length > 0,
      canFillGaps: canShapeFill && placedBlocks.length > 0,
      hasImage: !!imagePixels,
      imageProgress: null,
      canKnotworkFill: gridComputed !== null,
    },
  }), [treatment, appMode, savePreset, applyPreset, gridComputed, validCols, workArea, assetUsageCounts, knotworkThemeColors, lineworkSettings, updateLinework, lineworkRoles, lineworkEditLayers, editLineworkLayer, lineworkPlates, reseedLinework, recolourLinework, applyLineworkPreset, surpriseLinework, fillActions, colourCtx, layerActions, selectedIds, selectionActions, historySize, jumpToHistory, surpriseMe, handleFillGaps, handleFlipH, handleFlipV, openExport, handleRandomReverse, handleRandomRerun, handleApplyExtractedToShapes, handleApplyExtractedToBg, handleApplyLayout, handleClearLayout, handleKnotworkFill, handleKnotworkRecolour, handleKnotworkSurprise, handleKnotworkCanvasBgChange, extractedPalette, imagePixels, backdropPixels, placedBlocks.length, canShapeFill]);

  // The selection's colour for the control bar's Fill chip: one colour,
  // 'mixed', or null with nothing colourable selected.
  const selectionFill = useMemo(() => {
    const fills = new Set();
    for (const b of placedBlocks) {
      if (!selectedIds.has(b.id)) continue;
      if (b.type === 'vector') fills.add(b.fill?.toLowerCase());
      else if (!b.type) fills.add(dominantColour(blockColourBreakdown(b, colourCtx))?.toLowerCase());
    }
    fills.delete(undefined);
    return fills.size === 1 ? [...fills][0] : fills.size ? 'mixed' : null;
  }, [placedBlocks, selectedIds, colourCtx]);

  // Fills every editable selected layer / shape: a swatch pins it to that
  // swatch; any other colour is kept as picked.
  const fillSelection = useCallback((hex, swatchId = null) => {
    const ids = placedBlocks.filter(b => selectedIds.has(b.id) && !b.locked && (b.type === 'vector' || !b.type)).map(b => b.id);
    if (!ids.length) return;
    addRecentColour(hex);
    const shapeSwatch = placedBlocks.some(b => ids.includes(b.id) && !b.type) ? (swatchId ?? ensureSwatch(hex)) : null;
    updateBlocks(ids, b => {
      if (b.type === 'vector') {
        const next = { ...b, fill: hex };
        if (swatchId) { next.fillSwatch = swatchId; delete next.fillFixed; } else { next.fillFixed = true; delete next.fillSwatch; }
        return next;
      }
      const breakdown = blockColourBreakdown(b, colourCtx);
      const main = breakdown.find(e => e.hex === dominantColour(breakdown));
      if (!main) return b;
      const slotPins = { ...(b.slotPins ?? {}) };
      for (const sl of main.slots) slotPins[sl] = shapeSwatch;
      return { ...b, slotPins };
    }, 'Fill');
  }, [placedBlocks, selectedIds, addRecentColour, ensureSwatch, updateBlocks, colourCtx]);

  // ── Shell bridge ───────────────────────────────────────────────────────────
  // Menu bar, status bar and app-level shortcuts reach this editor through
  // the app store rather than props, since they live outside the editor.
  const setEditorBridge = useAppStore(s => s.setEditorBridge);
  const editorCommands = useMemo(() => ({
    openExport,
    selection: selectionActions,
    fillSelection,
    showAll: () => layerActions.setHidden(placedBlocks.filter(b => b.hidden).map(b => b.id), false),
    unlockAll: () => layerActions.setLocked(placedBlocks.filter(b => b.locked).map(b => b.id), false),
    undo: handleUndo,
    redo: handleRedo,
    zoomIn: () => handleZoom(1),
    zoomOut: () => handleZoom(-1),
    setZoom: handleSetZoom,
    fitView: handleResetView,
    selectAll: () => setSelectedIds(new Set(placedBlocks.map(b => b.id))),
    selectInverse: handleSelectInverse,
    deselectAll: handleDeselectAll,
    deleteSelection: deleteSelected,
    exportSvg: () => handleExport({ format: 'svg' }),
    toggleShortcuts: () => setShowShortcuts(s => !s),
    buildThumbnail,
    clipboard: clipboardActions,
    // Generate
    canFill: !!fillActions[activeFill]?.can,
    runActiveFill: () => fillActions[activeFill]?.run(),
    canFillGaps: canShapeFill && placedBlocks.length > 0,
    fillGaps: handleFillGaps,
    surpriseMe,
    clearCanvas: () => {
      pushHistory(placedBlocks, { label: 'Clear Canvas' });
      // Locked shapes stay, as they do through fills.
      setPlacedBlocks(placedBlocks.filter(b => b.type === 'wireframe' || b.locked));
      setSelectedIds(new Set());
      syncHistorySize();
    },
    flipLayout: (vertical) => (vertical ? handleFlipV() : handleFlipH()),
    hasLayout: !!activeLayoutId,
    clearLayout: handleClearLayout,
    // Colour
    shuffleColours: handleRandomRerun,
    saveSwatchesAsLibrary: () => {
      const name = prompt('Library name', paletteKey || 'My swatches');
      if (!name) return;
      useLibraryStore.getState().addLibrary(name, shapeColors.map(c => ({ hex: c.hex, ...(c.name ? { name: c.name } : {}) })));
      showToast(`Saved library “${name}”`);
    },
    // Assets
    setAllAssets: (on) => setEnabledAssetIds(new Set(on ? allAssets().map(a => a.id) : [])),
    enableUsedAssets: () => setEnabledAssetIds(new Set(placedBlocks.map(b => b.assetId).filter(Boolean))),
    // Meander
    knotworkFill: handleKnotworkFill,
    knotworkRecolour: handleKnotworkRecolour,
    knotworkSurprise: handleKnotworkSurprise,
    // Linework
    lineworkReseed: reseedLinework,
    lineworkRecolour: recolourLinework,
    lineworkSurprise: surpriseLinework,
    lineworkPreset: applyLineworkPreset,
    savePreset,
    recolourArtwork: () => setShowRecolour(true),
    updateLinework,
    setLineworkEditLayer: editLineworkLayer,
    lineworkCells: lineworkCellCommands,
    // Guides
    hasGuides: guides.v.length + guides.h.length > 0,
    clearGuides: () => setGuides({ v: [], h: [] }),
  }), [openExport, savePreset, setShowRecolour, selectionActions, fillSelection, layerActions, handleSelectInverse, handleUndo, handleRedo, handleZoom, handleSetZoom, handleResetView, setSelectedIds, placedBlocks, handleDeselectAll, deleteSelected, handleExport, buildThumbnail, clipboardActions, fillActions, activeFill, canShapeFill, handleFillGaps, surpriseMe, pushHistory, setPlacedBlocks, syncHistorySize, handleFlipH, handleFlipV, activeLayoutId, handleClearLayout, handleRandomRerun, paletteKey, shapeColors, showToast, setEnabledAssetIds, handleKnotworkFill, handleKnotworkRecolour, handleKnotworkSurprise, reseedLinework, recolourLinework, surpriseLinework, applyLineworkPreset, updateLinework, editLineworkLayer, lineworkCellCommands, guides, setGuides]);
  const editorStatus = useMemo(() => ({
    zoom: viewTransform.scale,
    cols: gridComputed?.cols ?? 0,
    rows: gridComputed?.rows ?? 0,
    width: workArea.width,
    height: workArea.height,
    units,
    blockCount: placedBlocks.length,
    selectedCount: selectedIds.size,
    selectionFill,
    canUndo: historySize.undo > 0,
    canRedo: historySize.redo > 0,
    canExport: placedBlocks.length > 0,
    lineworkEditLayer,
    lineworkEditLayers,
    colorMode,
    selectionFrozen: selectedBlocks.length > 0 && selectedBlocks.every(b => b.colorLocked),
    selectionPinned: selectedBlocks.some(b => b.slotPins),
    lineworkCells: cellSummary,
  }), [units, cellSummary, viewTransform.scale, gridComputed, workArea.width, workArea.height, placedBlocks.length, selectedIds.size, selectionFill, historySize, lineworkEditLayer, lineworkEditLayers, colorMode, selectedBlocks]);
  useEffect(() => { setEditorBridge(editorCommands, editorStatus); }, [setEditorBridge, editorCommands, editorStatus]);
  useEffect(() => () => setEditorBridge(null, null), [setEditorBridge]);

  return (
    <EditorContext.Provider value={editorContext}>
    <div className={styles.editor}>
      <div className={styles.canvasArea}>
        <Canvas
          viewTransform={shownView}
          needsFit={storedView == null}
          setViewTransform={presenting ? noViewChange : setViewTransform}
          activeTool={presenting ? 'hand' : activeTool}
          bgColor={presenting ? presentBg : pasteboardColour}
          canvasBg={canvasBg}
          workArea={workArea}
          onDeselectAll={handleDeselectAll}
          onMarqueeSelect={marqueeSelect}
          onToolPointer={handleToolPointer}
          onPointerMove={handlePointerMove}
          onSelectAt={handleSelectAt}
          onContextMenuAt={handleContextMenuAt}
          onViewportResize={setViewportSize}
          underlay={
            <ShapeCanvas
              viewTransform={shownView}
              viewportSize={viewportSize}
              visibleRect={presenting ? null : visibleRect}
              workArea={workArea}
              canvasBg={canvasBg}
              backdropSrc={backdropSrc}
              backdropSettings={backdropSettings}
              gridComputed={gridComputed}
              gridSettings={gridSettings}
              showGrid={showGrid && !presenting && !outlineView}
              outline={outlineView && !presenting}
              radialRepeat={radialRepeat}
              gridCells={lineworkCells}
              blocks={movePreview?.ok ? movePreview.blocks : placedBlocks}
              merged={merged}
              holdMerged={!!shapeStroke?.enabled && !movePreview?.ok}
              colourCtx={colourCtx}
              mergeCtx={mergeCtx}
              shapeStroke={appMode === 'gridBuilder' ? shapeStroke : null}
              swatchMap={swatchMap}
              imagePixels={imagePixels}
              colourRemap={imageColourRemap}
              blendMode={blendMode}
              treated={treatment.image}
              awaitTreated={awaitTreated}
            />
          }
          overlay={
            <>
              {showRulers && !presenting && <Rulers viewTransform={viewTransform} viewportSize={viewportSize} onStartDrag={startGuideDrag} units={units} />}
              {tilePreviewDataUri && !presenting && (
                <div className={styles.tilePreview}>
                  <div className={styles.tilePreviewGrid}>
                    {Array.from({ length: 9 }).map((_, i) => (
                      <img key={i} src={tilePreviewDataUri} alt="" draggable={false} />
                    ))}
                  </div>
                  {gridSettings.borderPct === 0 && (
                    <div className={styles.tilePreviewHint}>
                      Increase Border % so the pattern doesn't touch the tile edge
                    </div>
                  )}
                </div>
              )}
            </>
          }
        >
          {/* Shapes, the artboard, background image and grid lines are drawn by
              ShapeCanvas (the underlay). This SVG layer holds image blocks,
              selection outlines and overlays. */}
          <PlacedBlocks
            placedBlocks={movePreview?.ok ? movePreview.blocks : placedBlocks}
            visibleRect={presenting ? null : visibleRect}
            gridComputed={gridComputed}
            activeTool={presenting ? 'hand' : cellMode && activeTool === 'select' ? 'selectCells' : activeTool}
            selectedIds={presenting ? null : selectedIds}
            outline={outlineView && !presenting}
            onSelect={handleSelectBlock}
            onContextMenu={handleOpenContextMenu}
            blendMode={blendMode}
            highlightIds={presenting ? null : layerHighlight}
            hideImages={!(outlineView && !presenting) && (!!treatment.image || awaitTreated || radial || !!backdropSettings.cutout)}
          />
          {!presenting && radial && !outlineView && (
            // The wedge the copies come from: edit inside it.
            <path d={pointsToPath(wedgePoints(workArea.width / 2, workArea.height / 2, Math.max(workArea.width, workArea.height) * 0.75, Math.round(radialRepeat.count)))}
              fill="none" stroke="#ff3d9a" strokeOpacity={0.7} strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" data-noexport="true" />
          )}
          {!presenting && (<>
          <Overlays ids={overlayIds} width={workArea.width} height={workArea.height} scale={viewTransform.scale} />
          {(activeTool === 'stamp' || activeTool === 'eraser' || activeTool === 'bucket') && (
            <SymmetryAxes mode={toolOptions.symmetry} gridComputed={gridComputed} />
          )}
          {(activeTool === 'stamp' || activeTool === 'eraser') && <BrushOutline tool={activeTool} gridComputed={gridComputed} />}
          <MoveGhost plan={movePreview} gridComputed={gridComputed} />
          {isLinework && activeTool === 'move' && (
            <PlateGhost ghost={plateGhost} editBox={editPlateBox} handles={editPlateBox ? handlesOf(editPlateBox) : null}
              gridComputed={gridComputed} workArea={workArea} scale={viewTransform.scale} units={units}
              radialCentre={plateGhost?.centre ?? radialCentre} />
          )}
          <LassoPath points={lassoPath?.points ?? lassoPath} open={!!lassoPath?.open} />
          {cellMode && activeTool === 'select' && <CellPicks cells={pickedCells} gridComputed={gridComputed} />}
          {isLinework && activeTool === 'shapeBuilder' && <ShapeBox box={shapeBox} />}
          {(showGuides || guideDrag.drag) && (
            <GuideLines guides={guides} drag={guideDrag.drag} onStartDrag={startGuideDrag}
              interactive={activeTool === 'select'} scale={viewTransform.scale} />
          )}
          </>)}
        </Canvas>

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            onClose={() => setContextMenu(null)}
            items={[
              { label: 'Cut', shortcut: 'Ctrl+X', action: () => runCommand('edit.cut') },
              { label: 'Copy', shortcut: 'Ctrl+C', action: () => runCommand('edit.copy') },
              { label: 'Duplicate', shortcut: 'Ctrl+D', action: () => runCommand('edit.duplicate') },
              null,
              { label: 'Group', shortcut: 'Ctrl+G', action: selectionActions.group },
              placedBlocks.some(b => selectedIds.has(b.id) && b.groupId) && { label: 'Ungroup', shortcut: 'Ctrl+Shift+G', action: selectionActions.ungroup },
              null,
              { label: 'Select Same Colour', action: selectionActions.selectSameColour },
              { label: 'Select Same Shape', action: selectionActions.selectSameShape },
              null,
              { label: `Paint with ${toolOptions.paintHex}`, shortcut: 'K', action: selectionActions.paint },
              colorMode !== 'none' && { label: 'Shuffle Colours', action: handleContextRefresh },
              { label: contextMenu.block.colorLocked ? 'Unfreeze Colours' : 'Freeze Colours', action: handleContextToggleLock },
              contextMenu.block.slotPins && { label: 'Unpin Colours', action: selectionActions.unpin },
              null,
              { label: 'Rotate 90° Clockwise', shortcut: 'R', action: () => selectionActions.rotate(true) },
              { label: 'Rotate 90° Anticlockwise', action: () => selectionActions.rotate(false) },
              { label: 'Reflect Horizontal', shortcut: 'O', action: () => selectionActions.reflect(false) },
              { label: 'Reflect Vertical', action: () => selectionActions.reflect(true) },
              { label: 'Random Shape', action: handleContextRandomise },
              { label: 'Random Opacity', action: selectionActions.randomOpacity },
              null,
              { label: 'Hide', action: selectionActions.hide },
              { label: 'Lock', action: selectionActions.lock },
              null,
              { label: 'Delete', shortcut: 'Del', action: contextDelete, danger: true },
            ].filter(item => item !== false && item !== undefined)}
          />
        )}

      </div>

      {!presenting && <Inspector mode={appMode} groups={MODE_REGISTRY[appMode].dock} />}

      {exportJob && <ExportProgress job={exportJob} />}
      {showExport && (
        <ExportDialog
          onClose={() => setShowExport(false)}
          onExport={handleExport}
          workArea={workArea}
          hasBackdrop={!!backdropSrc}
          hasLayout={!!activeLayoutId}
          hasEffects={effectsActive(effects)}
          fullPage={paintsPage(effects)}
          keepsGlow={keepsGlow(effects)}
          units={units}
          defaultScale={appMode === 'knotwork' ? 2 : 1}
        />
      )}
      {showShortcuts && <ShortcutsDialog onClose={() => setShowShortcuts(false)} />}
      {showRecolour && (
        <RecolourDialog docId={docId} mode={appMode} usage={swatchUsage} history={recolourHistory}
          onClose={() => setShowRecolour(false)} />
      )}
    </div>
    </EditorContext.Provider>
  );
}

