# Instagram Post Generator

## Features

✅ Automatic text alignment and font sizing
✅ **Multi-color text support** - color individual words/characters
✅ **Rich text formatting** - double-click to edit with color, size, bold, italic
✅ Batch processing with Excel imports
✅ Template customization

## Quick Start

1. Open `index.html` in your browser
2. Upload images (logo, speaker photo)
3. Enter name and position (or double-click to use rich text editor)
4. Click "Merge" or "Stack Merge"

## 🎨 Rich Text Editor

**Double-click the Name or Position field** to open an advanced text editor where you can:
- Highlight text and apply color, font size, bold, or italic formatting
- Only the selected/highlighted text is affected
- Mix different styles in one field

## 📝 Text Formatting Syntax

Use `|` to assign colors, sizes, and styles to words:

```
Word|color|size|bold|italic
```

### Format Examples:

**Color only:**
```
Andrea|red Orcel|blue
```

**Color + Font Size:**
```
Andrea|#ff0000|20px Orcel|#0000ff|18px
Miguel|red|large Angel|blue|small
```

**Color + Style:**
```
Andrea|red|bold Orcel|blue|italic
```

**All properties:**
```
First|#ff0000|20px|bold Last|#0000ff|18px|italic
```

**Supported color formats:**
- Named colors: `red`, `blue`, `green`, `gold`, `silver`, etc.
- Hex colors: `#ff0000`, `#00ff00`, `#0000ff`

**Supported sizes:**
- Presets: `small`, `normal`, `large`
- Pixels: `14px`, `16px`, `18px`, `20px`, `24px`, `28px`, `32px`

**Supported styles:**
- `bold` - Make text bold
- `italic` - Make text italic

### Examples:

```
Andrea|red|20px Orcel|#0000ff|18px
Business|#ff6b35|bold Forum|#004e89|18px
Premium|gold|bold Member|white|italic
Dr.|#ffd700|16px Smith|white|20px
```

## Files

- `index.html` - Main application
- `main.js` - Core functionality
- `name_layout.js` - Automatic text alignment system
- `rich_text_renderer.js` - Multi-color text rendering
- `text_editor_modal.js` - Rich text editor with formatting
- `style.css` - Styling
- `fonts.css` - Font definitions
- `fonts/` - Font files
- `img/` - Assets

## Usage

### Individual Post
1. Set canvas size, colors, and upload images
2. Enter speaker name (use formatting syntax OR double-click for editor)
3. Click "Merge"

### Batch Processing
1. Prepare Excel file with columns: Name, Position, Image
2. Use formatting syntax in Name column: `Andrea|red|20px Orcel|blue|18px`
3. Upload images to the dropzone
4. Click "Stack Merge"
5. Download individual images or as ZIP

## Tips

- Short names scale larger automatically
- Long names scale smaller or split into 2 balanced lines
- Double-click textboxes for advanced formatting without typing syntax
- Mix plain text with formatted text: `Plain Andrea|red|20px Orcel|blue`
- Position text always anchored correctly below name
- Use 2-3 colors max per name for best readability
- High contrast colors work best

