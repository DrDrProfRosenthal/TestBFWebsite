/**
 * name_layout.js
 * 
 * Automated Typography Layout System for Variable Text
 * Solves alignment problems when $name and $position variables have different lengths/heights
 * 
 * Features:
 * - Fixed-size hitbox with anchor point system
 * - Automatic font-size fitting (fit-to-box algorithm)
 * - Intelligent line-wrapping with balanced split (one-line → two-line fallback)
 * - Baseline anchoring to prevent vertical shifts
 * - Graceful fallbacks: condensed fonts, smaller sizes, second template
 * - Pixel-perfect positioning output for renderer
 * 
 * Usage:
 *   const layout = await fitNameToBox({
 *     name: 'John Doe',
 *     boxW: 520, boxH: 140,
 *     fontFamily: 'Inter, system-ui',
 *     positionText: 'CEO',
 *     positionFontSize: 18
 *   });
 *   // Then: set fontSize to layout.fontSize, place text at (layout.nameX, layout.nameY), etc.
 */

'use strict';

/**
 * Helper: create a measuring canvas context for browser or Node.
 * If you already have a 2D context in your environment, pass it as `ctx`.
 */
async function makeMeasureContext(ctx = null) {
  if (ctx) return ctx;

  // Browser environment: create in-memory canvas
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    return canvas.getContext('2d');
  } else {
    // Node environment: use node-canvas if available
    try {
      const { createCanvas } = require('canvas');
      const canvas = createCanvas(800, 200);
      return canvas.getContext('2d');
    } catch (err) {
      throw new Error(
        'No canvas context supplied and node-canvas not available. ' +
        'Pass ctx parameter or install "npm install canvas".'
      );
    }
  }
}

/**
 * measureTextDimensions(ctx, text, fontSpec)
 * 
 * Measures text bounding box using canvas API.
 * Returns { width, ascent, descent, height }
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
 * @param {string} text - Text to measure
 * @param {string} fontSpec - Font specification (e.g., "48px Inter")
 * @returns {Object} Dimensions object
 */
function measureTextDimensions(ctx, text, fontSpec) {
  ctx.font = fontSpec;
  const metrics = ctx.measureText(text);
  const width = metrics.width;
  const ascent = metrics.actualBoundingBoxAscent || 0;
  const descent = metrics.actualBoundingBoxDescent || 0;
  const height = ascent + descent || parseInt(fontSpec, 10) * 1.2;
  return { width, ascent, descent, height };
}

/**
 * splitNameBestTwoLines(ctx, name, fontSpec, boxWidth)
 * 
 * Finds the most balanced two-line split by breaking at word boundaries.
 * Minimizes the absolute difference in line widths.
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
 * @param {string} name - Full name to split
 * @param {string} fontSpec - Font specification
 * @param {number} boxWidth - Maximum allowed width per line
 * @returns {Object|null} { left, right, w1, w2 } or null if no valid split
 */
function splitNameBestTwoLines(ctx, name, fontSpec, boxWidth) {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return null; // Single word, can't split

  let best = null;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(' ');
    const right = words.slice(i).join(' ');
    const m1 = measureTextDimensions(ctx, left, fontSpec);
    const m2 = measureTextDimensions(ctx, right, fontSpec);
    const w1 = m1.width;
    const w2 = m2.width;
    
    // Skip splits that would require extreme overflow
    if (w1 > boxWidth * 1.1 || w2 > boxWidth * 1.1) continue;
    
    // Score: prefer balanced widths
    const score = Math.abs(w1 - w2);
    if (!best || score < best.score) {
      best = { left, right, w1, w2, score };
    }
  }
  return best;
}

/**
 * fitNameToBox(options)
 * 
 * Main function: computes optimal layout for variable-length name and position text.
 * 
 * Input options:
 * {
 *   ctx: CanvasRenderingContext2D (optional – auto-creates if not provided),
 *   name: string (required),
 *   boxW: number (required, width in px),
 *   boxH: number (required, height in px),
 *   paddingX: number (default 20, horizontal padding),
 *   paddingY: number (default 10, vertical padding),
 *   fontFamily: string (default 'Inter, system-ui, sans-serif'),
 *   condensedFontFamily: string (fallback for long names),
 *   maxFS: number (default 72, max font size),
 *   minFS: number (default 28, min font size),
 *   maxLines: number (default 2),
 *   anchor: string ('left-center' | 'center-center'), affects x positioning,
 *   positionText: string (optional, for $position variable),
 *   positionFontSize: number (default 18),
 *   positionOffset: number (default 12, vertical gap),
 *   lineHeightFactor: number (default 1.05, line height multiplier for multi-line)
 * }
 * 
 * Output: layout object with:
 *   {
 *     fontSize: final font size,
 *     fontSpec: CSS font specification,
 *     lines: array of rendered lines,
 *     lineWidths: array of line widths,
 *     lineHeights: array of line heights,
 *     nameX, nameY: anchor position for first line,
 *     lineSpacing: height of single line,
 *     position: { fontSize, fontSpec, x, y, text, width },
 *     usedFallbackCondensed: boolean (true if fell back to condensed font),
 *     usedMinFont: boolean (true if hit minimum font size)
 *   }
 */
async function fitNameToBox(options) {
  const ctx = await makeMeasureContext(options.ctx);
  const {
    name,
    boxW,
    boxH,
    paddingX = 20,
    paddingY = 10,
    fontFamily = 'Inter, system-ui, sans-serif',
    condensedFontFamily = 'Inter-Condensed, system-ui, sans-serif',
    maxFS = 72,
    minFS = 28,
    maxLines = 2,
    anchor = 'left-center',
    positionText = '',
    positionFontSize = 18,
    positionOffset = 12,
    lineHeightFactor = 1.05
  } = options;

  if (!name) throw new Error('name is required');

  const innerW = Math.max(1, boxW - paddingX * 2);
  const innerH = Math.max(1, boxH - paddingY * 2);
  const fontSpec = (size, fam) => `${Math.round(size)}px ${fam}`;

  let layout = {
    usedFallbackCondensed: false,
    usedMinFont: false
  };

  // ========== STRATEGY 1: Try one-line at descending font sizes ==========
  let fitsOneLine = false;
  let measured;
  let fs = maxFS;

  while (fs >= minFS) {
    const spec = fontSpec(fs, fontFamily);
    measured = measureTextDimensions(ctx, name, spec);
    const totalHeight = measured.height * lineHeightFactor;
    
    if (measured.width <= innerW && totalHeight <= innerH) {
      fitsOneLine = true;
      break;
    }
    fs -= 1;
  }

  if (fitsOneLine && fs >= minFS) {
    // ===== SUCCESS: Single-line layout =====
    const spec = fontSpec(fs, fontFamily);
    const metrics = measureTextDimensions(ctx, name, spec);
    const lineHeight = metrics.height * lineHeightFactor;

    // Compute anchor-based x position
    let nameX;
    if (anchor.startsWith('left')) {
      nameX = paddingX;
    } else { // 'center'
      nameX = boxW / 2;
    }

    // Vertically center single line inside box
    const nameY = (boxH / 2) + (metrics.ascent - metrics.descent) / 2;

    layout.fontSize = fs;
    layout.fontSpec = spec;
    layout.lines = [name];
    layout.lineWidths = [metrics.width];
    layout.lineHeights = [lineHeight];
    layout.nameX = nameX;
    layout.nameY = nameY;
    layout.lineSpacing = lineHeight;
  } else {
    // ========== STRATEGY 2: Try two-line with smart balancing ==========
    let useCondensed = false;
    let splitResult = null;
    let fs2 = maxFS;

    // Option A: Attempt balanced split with primary font family
    while (fs2 >= minFS) {
      const spec = fontSpec(fs2, fontFamily);
      splitResult = splitNameBestTwoLines(ctx, name, spec, innerW);
      if (!splitResult) {
        fs2 -= 1;
        continue;
      }
      const m1 = measureTextDimensions(ctx, splitResult.left, spec);
      const m2 = measureTextDimensions(ctx, splitResult.right, spec);
      const totalHeight = (m1.height + m2.height) * lineHeightFactor;
      if (totalHeight <= innerH) break;
      fs2 -= 1;
    }

    // Option B: If primary font didn't work, try condensed fallback
    if (!splitResult || fs2 < minFS) {
      fs2 = maxFS;
      while (fs2 >= minFS) {
        const spec = fontSpec(fs2, condensedFontFamily);
        splitResult = splitNameBestTwoLines(ctx, name, spec, innerW);
        if (!splitResult) {
          fs2 -= 1;
          continue;
        }
        const m1 = measureTextDimensions(ctx, splitResult.left, spec);
        const m2 = measureTextDimensions(ctx, splitResult.right, spec);
        const totalHeight = (m1.height + m2.height) * lineHeightFactor;
        if (totalHeight <= innerH) break;
        fs2 -= 1;
      }
      if (splitResult && fs2 >= minFS) useCondensed = true;
    }

    // Option C: Last resort – force character-count midpoint split
    if (!splitResult) {
      const words = name.trim().split(/\s+/);
      const mid = Math.ceil(words.length / 2);
      splitResult = {
        left: words.slice(0, mid).join(' '),
        right: words.slice(mid).join(' ')
      };
      fs2 = Math.max(minFS, Math.floor(maxFS * 0.85));
      const tryFam = useCondensed ? condensedFontFamily : fontFamily;
      while (fs2 >= minFS) {
        const spec = fontSpec(fs2, tryFam);
        const m1 = measureTextDimensions(ctx, splitResult.left, spec);
        const m2 = measureTextDimensions(ctx, splitResult.right, spec);
        const totalHeight = (m1.height + m2.height) * lineHeightFactor;
        if (Math.max(m1.width, m2.width) <= innerW && totalHeight <= innerH) break;
        fs2 -= 1;
      }
    }

    // ===== Prepare two-line layout =====
    const finalFam = useCondensed ? condensedFontFamily : fontFamily;
    const finalSpec = fontSpec(fs2, finalFam);
    const m1 = measureTextDimensions(ctx, splitResult.left, finalSpec);
    const m2 = measureTextDimensions(ctx, splitResult.right, finalSpec);
    const lh1 = m1.height * lineHeightFactor;
    const lh2 = m2.height * lineHeightFactor;
    const totalH = lh1 + lh2;

    // Anchor x
    let nameX;
    if (anchor.startsWith('left')) nameX = paddingX;
    else nameX = boxW / 2;

    // Vertically center both lines inside the box
    const centerY = boxH / 2;
    const firstBaselineY = centerY - (totalH / 2) + (m1.ascent || (fs2 * 0.72));
    const secondBaselineY = firstBaselineY + lh1;

    layout.fontSize = fs2;
    layout.fontSpec = finalSpec;
    layout.lines = [splitResult.left, splitResult.right];
    layout.lineWidths = [m1.width, m2.width];
    layout.lineHeights = [lh1, lh2];
    layout.nameX = nameX;
    layout.nameY = firstBaselineY;
    layout.lineSpacing = lh1;
    layout.usedFallbackCondensed = useCondensed;
    layout.usedMinFont = fs2 < minFS;
  }

  // ========== Compute $position placement ==========
  if (positionText) {
    const pfs = positionFontSize;
    const pSpec = fontSpec(pfs, fontFamily);
    
    let posX;
    if (anchor.startsWith('left')) {
      posX = paddingX;
    } else {
      posX = boxW / 2;
    }

    // Position y: below the name block
    // Calculate where the name block ends
    const nameBlockBottom = layout.nameY + layout.lineHeights.reduce((a, b) => a + b, 0);
    const pm = measureTextDimensions(ctx, positionText, pSpec);
    const posY = Math.min(
      boxH - paddingY - pm.descent,
      nameBlockBottom + positionOffset + (pm.ascent || (pfs * 0.72))
    );

    layout.position = {
      fontSize: pfs,
      fontSpec: pSpec,
      x: posX,
      y: posY,
      text: positionText,
      width: pm.width
    };
  }

  return layout;
}

/**
 * renderLayoutToCanvas(ctx, layout, boxX, boxY, boxW, boxH, opts)
 * 
 * Renders the computed layout to a canvas for preview/testing.
 * Useful for visual QA before integrating into your design tool.
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
 * @param {Object} layout - Layout object from fitNameToBox()
 * @param {number} boxX - Box left edge
 * @param {number} boxY - Box top edge
 * @param {number} boxW - Box width
 * @param {number} boxH - Box height
 * @param {Object} opts - Rendering options { anchor, nameColor, positionColor, debug }
 */
function renderLayoutToCanvas(ctx, layout, boxX, boxY, boxW, boxH, opts = {}) {
  const {
    anchor = 'left-center',
    nameColor = '#ffffff',
    positionColor = '#ffffff',
    paddingX = 20,
    debug = true
  } = opts;

  // Draw debug box border
  if (debug) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    ctx.restore();
  }

  // Draw name lines
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  if (layout.lines) {
    for (let i = 0; i < layout.lines.length; i++) {
      const line = layout.lines[i];
      ctx.font = layout.fontSpec;
      ctx.fillStyle = nameColor;
      
      let drawX = anchor.startsWith('left') 
        ? (boxX + paddingX)
        : (boxX + boxW / 2);
      
      ctx.textAlign = anchor.startsWith('left') ? 'left' : 'center';
      
      const lineOffset = i > 0 ? layout.lineHeights.slice(0, i).reduce((a, b) => a + b, 0) : 0;
      const baselineY = boxY + layout.nameY + lineOffset;
      
      ctx.fillText(line, drawX, baselineY);
    }
  }

  // Draw position text
  if (layout.position) {
    ctx.font = layout.position.fontSpec;
    ctx.fillStyle = positionColor;
    ctx.textAlign = anchor.startsWith('left') ? 'left' : 'center';
    const drawX = anchor.startsWith('left')
      ? (boxX + layout.position.x)
      : (boxX + boxW / 2);
    ctx.fillText(layout.position.text, drawX, boxY + layout.position.y);
  }

  ctx.restore();
}

/**
 * Utility: format layout data for logging/debugging
 */
function logLayout(layout) {
  console.log('=== Layout Output ===');
  console.log(`Font Size: ${layout.fontSize}px`);
  console.log(`Font Spec: ${layout.fontSpec}`);
  console.log(`Lines: ${layout.lines.join(' / ')}`);
  console.log(`Position: (${Math.round(layout.nameX)}, ${Math.round(layout.nameY)})`);
  if (layout.position) {
    console.log(`Position Text: "${layout.position.text}" at (${Math.round(layout.position.x)}, ${Math.round(layout.position.y)})`);
  }
  console.log(`Used Condensed Font: ${layout.usedFallbackCondensed}`);
  console.log(`Used Minimum Font Size: ${layout.usedMinFont}`);
  console.log('====================');
}

// ========== Node/Browser Export ==========
if (typeof module !== 'undefined' && module.exports) {
  // Node.js export
  module.exports = {
    fitNameToBox,
    renderLayoutToCanvas,
    makeMeasureContext,
    measureTextDimensions,
    splitNameBestTwoLines,
    logLayout
  };
} else if (typeof window !== 'undefined') {
  // Browser global export
  window.fitNameToBox = fitNameToBox;
  window.renderLayoutToCanvas = renderLayoutToCanvas;
  window.makeMeasureContext = makeMeasureContext;
  window.measureTextDimensions = measureTextDimensions;
  window.splitNameBestTwoLines = splitNameBestTwoLines;
  window.logLayout = logLayout;
}
