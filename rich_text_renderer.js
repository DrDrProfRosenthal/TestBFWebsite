/**
 * rich_text_renderer.js
 * 
 * Rich text rendering system for canvas that supports per-character/word styling.
 * Each character, word, or text segment can have its own color, font, size, etc.
 * 
 * Features:
 * - Character-level styling (each letter can be different color)
 * - Word-level styling (each word can be different color)
 * - Segment-based styling (custom spans with individual styles)
 * - Maintains layout from typography alignment system
 * - Works with fitNameToBox() for automatic sizing
 * 
 * Usage:
 *   const styledText = [
 *     { text: 'Andrea', color: '#ff0000' },
 *     { text: ' ' },
 *     { text: 'Orcel', color: '#0000ff' }
 *   ];
 *   renderRichText(ctx, styledText, x, y, fontSize, fontFamily);
 */

'use strict';

/**
 * Text segment structure:
 * {
 *   text: string,           // The text content
 *   color: string,          // Optional: CSS color (default: inherit)
 *   fontSize: number,       // Optional: font size (default: inherit)
 *   fontFamily: string,     // Optional: font family (default: inherit)
 *   fontWeight: string,     // Optional: 'normal', 'bold', etc. (default: inherit)
 *   fontStyle: string,      // Optional: 'normal', 'italic' (default: inherit)
 *   opacity: number,        // Optional: 0-1 (default: 1)
 *   letterSpacing: number   // Optional: extra spacing in px (default: 0)
 * }
 */

/**
 * Parse text with markup into styled segments
 * 
 * Syntax: {color:red}Andrea{/color} {color:#0000ff}Orcel{/color}
 * Or simple: Andrea|#ff0000 Orcel|#0000ff
 * Extended: Andrea|#ff0000|20px|bold|italic Orcel|#0000ff|18px|italic
 * 
 * Format parts (after text): color|fontSize|bold|italic|...
 * Examples:
 *   "Andrea|red" - color only
 *   "Andrea|#ff0000|20px" - color and font size
 *   "Andrea|red|large|bold" - color, size preset, and bold
 *   "Orcel|blue|italic" - color and italic
 * 
 * @param {string} text - Text with markup
 * @param {string} defaultColor - Default color for unstyled text
 * @returns {Array} Array of segment objects
 */
function parseStyledText(text, defaultColor = '#ffffff') {
  const segments = [];
  
  // Simple syntax: word|color|fontSize|bold|italic word|color|fontSize...
  // Example: "Andrea|#ff0000|20px|bold Orcel|#0000ff|italic"
  if (text.includes('|')) {
    const parts = text.split(/\s+/);
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) segments.push({ text: ' ', color: defaultColor });
      
      if (parts[i].includes('|')) {
        const segments_split = parts[i].split('|');
        const word = segments_split[0];
        
        // Parse formatting properties
        const segment = { text: word, color: defaultColor };
        
        for (let j = 1; j < segments_split.length; j++) {
          const prop = segments_split[j].toLowerCase();
          
          // Check for color (hex or named color)
          if (prop.startsWith('#') || isNamedColor(prop)) {
            segment.color = prop;
          }
          // Check for font size (contains 'px' or is a preset like 'small', 'large')
          else if (prop.includes('px') || ['small', 'normal', 'large'].includes(prop)) {
            segment.fontSize = parseFontSize(prop);
          }
          // Check for bold
          else if (prop === 'bold') {
            segment.fontWeight = 'bold';
          }
          // Check for italic
          else if (prop === 'italic') {
            segment.fontStyle = 'italic';
          }
        }
        
        segments.push(segment);
      } else {
        segments.push({ text: parts[i], color: defaultColor });
      }
    }
    return segments;
  }
  
  // Curly brace syntax: {color:red}text{/color}
  const regex = /\{color:([^}]+)\}([^{]+)\{\/color\}/g;
  let lastIndex = 0;
  let match;
  
  while ((match = regex.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      const beforeText = text.substring(lastIndex, match.index);
      if (beforeText) segments.push({ text: beforeText, color: defaultColor });
    }
    
    // Add the styled segment
    segments.push({ text: match[2], color: match[1] });
    lastIndex = regex.lastIndex;
  }
  
  // Add remaining text
  if (lastIndex < text.length) {
    segments.push({ text: text.substring(lastIndex), color: defaultColor });
  }
  
  // If no markup found, return whole text as single segment
  if (segments.length === 0) {
    segments.push({ text, color: defaultColor });
  }
  
  return segments;
}

/**
 * Check if a string is a named CSS color
 */
function isNamedColor(colorStr) {
  const ctx = document.createElement('canvas').getContext('2d');
  const originalStyle = ctx.fillStyle;
  ctx.fillStyle = colorStr;
  return ctx.fillStyle !== originalStyle || colorStr === originalStyle;
}

/**
 * Parse font size (handles px values and presets)
 */
function parseFontSize(sizeStr) {
  const lower = sizeStr.toLowerCase();
  
  if (lower === 'small') return 'small';
  if (lower === 'normal') return 'normal';
  if (lower === 'large') return 'large';
  if (lower.includes('px')) return sizeStr;
  
  return sizeStr;
}

/**
 * Split text into character segments (for per-character styling)
 * 
 * @param {string} text - Text to split
 * @param {Function} colorFunction - Function that takes (char, index) and returns color
 * @param {string} defaultColor - Default color
 * @returns {Array} Array of character segments
 */
function textToCharacterSegments(text, colorFunction, defaultColor = '#ffffff') {
  return Array.from(text).map((char, index) => ({
    text: char,
    color: colorFunction ? colorFunction(char, index) : defaultColor
  }));
}

/**
 * Split text into word segments (for per-word styling)
 * 
 * @param {string} text - Text to split
 * @param {Array|Function} colors - Array of colors or function(word, index) => color
 * @param {string} defaultColor - Default color
 * @returns {Array} Array of word segments with spaces
 */
function textToWordSegments(text, colors, defaultColor = '#ffffff') {
  const words = text.split(/(\s+)/); // Keep spaces
  const segments = [];
  let wordIndex = 0;
  
  for (const part of words) {
    if (/\s+/.test(part)) {
      // It's whitespace
      segments.push({ text: part, color: defaultColor });
    } else {
      // It's a word
      const color = Array.isArray(colors)
        ? colors[wordIndex % colors.length]
        : (typeof colors === 'function' ? colors(part, wordIndex) : defaultColor);
      segments.push({ text: part, color });
      wordIndex++;
    }
  }
  
  return segments;
}

/**
 * Measure the total width of styled text segments
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {Array} segments - Array of segment objects
 * @param {number} baseFontSize - Base font size in px
 * @param {string} baseFontFamily - Base font family
 * @returns {number} Total width in pixels
 */
function measureStyledText(ctx, segments, baseFontSize, baseFontFamily = 'Arial') {
  let totalWidth = 0;
  
  for (const segment of segments) {
    const fontSize = segment.fontSize || baseFontSize;
    const fontFamily = segment.fontFamily || baseFontFamily;
    const fontWeight = segment.fontWeight || 'normal';
    const fontStyle = segment.fontStyle || 'normal';
    const letterSpacing = segment.letterSpacing || 0;
    
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    const metrics = ctx.measureText(segment.text);
    totalWidth += metrics.width + letterSpacing;
  }
  
  return totalWidth;
}

/**
 * Render styled text segments on canvas
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {Array} segments - Array of segment objects
 * @param {number} x - Starting x position
 * @param {number} y - Baseline y position
 * @param {number} baseFontSize - Base font size in px
 * @param {string} baseFontFamily - Base font family
 * @param {string} baseColor - Base color (default for segments without color)
 * @param {string} textAlign - Text alignment: 'left', 'center', 'right'
 * @returns {number} Final x position after rendering
 */
function renderStyledText(ctx, segments, x, y, baseFontSize, baseFontFamily = 'Arial', baseColor = '#ffffff', textAlign = 'left') {
  ctx.save();
  
  // Handle text alignment
  let startX = x;
  if (textAlign === 'center') {
    const totalWidth = measureStyledText(ctx, segments, baseFontSize, baseFontFamily);
    startX = x - totalWidth / 2;
  } else if (textAlign === 'right') {
    const totalWidth = measureStyledText(ctx, segments, baseFontSize, baseFontFamily);
    startX = x - totalWidth;
  }
  
  let currentX = startX;
  ctx.textBaseline = 'alphabetic';
  
  for (const segment of segments) {
    const fontSize = segment.fontSize || baseFontSize;
    const fontFamily = segment.fontFamily || baseFontFamily;
    const fontWeight = segment.fontWeight || 'normal';
    const fontStyle = segment.fontStyle || 'normal';
    const color = segment.color || baseColor;
    const opacity = segment.opacity !== undefined ? segment.opacity : 1;
    const letterSpacing = segment.letterSpacing || 0;
    
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.textAlign = 'left';
    
    ctx.fillText(segment.text, currentX, y);
    
    const metrics = ctx.measureText(segment.text);
    currentX += metrics.width + letterSpacing;
  }
  
  ctx.restore();
  return currentX;
}

/**
 * Render multi-line styled text with line wrapping
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {Array} segments - Array of segment objects
 * @param {number} x - Starting x position
 * @param {number} y - Starting y position (top)
 * @param {number} maxWidth - Maximum line width
 * @param {number} baseFontSize - Base font size in px
 * @param {number} lineHeight - Line height multiplier (e.g., 1.2)
 * @param {string} baseFontFamily - Base font family
 * @param {string} baseColor - Base color
 * @param {string} textAlign - Text alignment
 * @returns {number} Final y position after rendering all lines
 */
function renderStyledTextMultiline(ctx, segments, x, y, maxWidth, baseFontSize, lineHeight = 1.2, baseFontFamily = 'Arial', baseColor = '#ffffff', textAlign = 'left') {
  const lines = [];
  let currentLine = [];
  let currentWidth = 0;
  
  // Word-wrap styled segments
  for (const segment of segments) {
    const segmentWidth = measureStyledText(ctx, [segment], baseFontSize, baseFontFamily);
    
    if (currentWidth + segmentWidth > maxWidth && currentLine.length > 0) {
      // Start new line
      lines.push(currentLine);
      currentLine = [segment];
      currentWidth = segmentWidth;
    } else {
      currentLine.push(segment);
      currentWidth += segmentWidth;
    }
  }
  
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  
  // Render each line
  const lineHeightPx = baseFontSize * lineHeight;
  let currentY = y + baseFontSize; // Add font size to start at baseline
  
  for (const line of lines) {
    renderStyledText(ctx, line, x, currentY, baseFontSize, baseFontFamily, baseColor, textAlign);
    currentY += lineHeightPx;
  }
  
  return currentY;
}

/**
 * Integration with fitNameToBox: render name with styled segments
 * 
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {Object} layout - Layout object from fitNameToBox()
 * @param {Array|string} styledSegments - Array of segments or text with markup
 * @param {number} offsetX - X offset for positioning
 * @param {number} offsetY - Y offset for positioning
 * @param {string} baseColor - Base text color
 */
function renderLayoutWithStyledText(ctx, layout, styledSegments, offsetX = 0, offsetY = 0, baseColor = '#ffffff') {
  // Parse if it's a string with markup
  const segments = typeof styledSegments === 'string'
    ? parseStyledText(styledSegments, baseColor)
    : styledSegments;
  
  // Extract font info from layout
  const fontSizeMatch = layout.fontSpec.match(/(\d+)px/);
  const fontSize = fontSizeMatch ? parseInt(fontSizeMatch[1]) : layout.fontSize;
  const fontFamily = layout.fontSpec.replace(/^\d+px\s+/, '') || 'Arial';
  
  // Render each line with styled segments
  for (let i = 0; i < layout.lines.length; i++) {
    const lineText = layout.lines[i];
    const lineY = offsetY + layout.nameY + (i > 0 ? layout.lineHeights.slice(0, i).reduce((a, b) => a + b, 0) : 0);
    
    // Filter segments that belong to this line
    // For now, assume segments are distributed across lines in order
    const segmentsPerLine = Math.ceil(segments.length / layout.lines.length);
    const lineSegments = segments.slice(i * segmentsPerLine, (i + 1) * segmentsPerLine);
    
    renderStyledText(
      ctx,
      lineSegments,
      offsetX + layout.nameX,
      lineY,
      fontSize,
      fontFamily,
      baseColor,
      'left'
    );
  }
}

/**
 * Preset color schemes for quick styling
 */
const ColorSchemes = {
  // Gradient rainbow
  rainbow: (char, index, totalChars) => {
    const hue = (index / (totalChars || 1)) * 360;
    return `hsl(${hue}, 80%, 60%)`;
  },
  
  // Alternating colors
  alternating: (colors) => (char, index) => colors[index % colors.length],
  
  // First/last name different colors
  firstLastName: (firstName, lastName, color1 = '#ff6b6b', color2 = '#4ecdc4') => {
    return (word, index) => index === 0 ? color1 : color2;
  },
  
  // Fade effect
  fade: (startColor, endColor) => (char, index, totalChars) => {
    const ratio = index / (totalChars || 1);
    // Simple linear interpolation for RGB colors
    // (For production, use a proper color interpolation library)
    return startColor; // Simplified for now
  }
};

/**
 * Helper: Apply color scheme to text
 */
function applyColorScheme(text, scheme, defaultColor = '#ffffff') {
  if (typeof scheme === 'function') {
    return textToCharacterSegments(text, (char, index) => scheme(char, index, text.length), defaultColor);
  } else if (Array.isArray(scheme)) {
    return textToWordSegments(text, scheme, defaultColor);
  } else {
    return [{ text, color: scheme || defaultColor }];
  }
}

// ========== Browser/Node Export ==========
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseStyledText,
    textToCharacterSegments,
    textToWordSegments,
    measureStyledText,
    renderStyledText,
    renderStyledTextMultiline,
    renderLayoutWithStyledText,
    ColorSchemes,
    applyColorScheme
  };
} else if (typeof window !== 'undefined') {
  window.parseStyledText = parseStyledText;
  window.textToCharacterSegments = textToCharacterSegments;
  window.textToWordSegments = textToWordSegments;
  window.measureStyledText = measureStyledText;
  window.renderStyledText = renderStyledText;
  window.renderStyledTextMultiline = renderStyledTextMultiline;
  window.renderLayoutWithStyledText = renderLayoutWithStyledText;
  window.ColorSchemes = ColorSchemes;
  window.applyColorScheme = applyColorScheme;
}
