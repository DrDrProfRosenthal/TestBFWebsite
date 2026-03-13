// utility to load an image from a File object
function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
        if (!file) {
            resolve(null);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// utility to load an image from a URL/path
function loadImageFromPath(path) {
    // try to load an image, but if it fails just return null
    return new Promise((resolve) => {
        if (!path) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
            console.warn('Could not load image at', path);
            resolve(null);
        };
        img.src = path;
    });
}
// render a single post on the hidden canvas and return dataURL
async function renderPost({w,h,bgColor,bgImg,logoImg,speakerImg,nameText,positionText}){
    const canvas = document.getElementById('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // background color base
    ctx.fillStyle = bgColor || '#ffffff';
    ctx.fillRect(0,0,w,h);

    if (bgImg) {
        let scale = Math.max(w / bgImg.width, h / bgImg.height);
        const bw = bgImg.width * scale;
        const bh = bgImg.height * scale;
        ctx.drawImage(bgImg, (w - bw) / 2, (h - bh) / 2, bw, bh);
    }

    // compute text padding 10% bigger
    const basePadding = 20;
    const padding = Math.round(basePadding * 1.1);

    let logoBottom = padding;
    if (logoImg) {
        // shrink logo 20% smaller
        let maxWidth = w / 2 - padding * 2;
        let scale = Math.min(maxWidth / logoImg.width, (h / 2) / logoImg.height, 1);
        scale *= 0.8; // 20% smaller
        const lw = logoImg.width * scale;
        const lh = logoImg.height * scale;
        ctx.drawImage(logoImg, w - lw - padding, padding, lw, lh);
        logoBottom = padding + lh;
    }

    if (speakerImg) {
        const maxHeight = h / 2; // scale to half height
        let scale = Math.min(maxHeight / speakerImg.height, (w * 0.8) / speakerImg.width, 1);
        const sw = speakerImg.width * scale;
        const sh = speakerImg.height * scale;
        ctx.drawImage(speakerImg, (w - sw) / 2, h - sh, sw, sh);
    }

    // ========== AUTOMATIC TEXT LAYOUT WITH RICH TEXT SUPPORT ==========
    if (nameText && typeof fitNameToBox === 'function') {
        // Define text box area (left side, below logo)
        const textBoxX = padding;
        const textBoxY = logoBottom + padding;
        const textBoxW = Math.floor(w / 2 - padding * 2);
        const textBoxH = Math.floor(h / 2 - logoBottom - padding * 2);

        try {
            // Parse nameText for styled segments if it contains markup
            // Supports: "Andrea|#ff0000 Orcel|#0000ff" or "{color:red}Andrea{/color}"
            const hasStyledMarkup = typeof parseStyledText !== 'undefined' && 
                                   (nameText.includes('|') || nameText.includes('{color:'));
            
            // Get plain text for layout calculation
            const plainNameText = hasStyledMarkup 
                ? nameText.replace(/\|#?[a-fA-F0-9]{6}/g, '').replace(/\{color:[^}]+\}|\{\/color\}/g, '')
                : nameText;
            
            // Compute optimal layout automatically
            const layout = await fitNameToBox({
                ctx: ctx,
                name: plainNameText,
                position: positionText || '',
                boxW: textBoxW,
                boxH: textBoxH,
                paddingX: 0, // Already accounted for in textBoxX
                paddingY: 0,
                fontFamily: 'Arial, sans-serif',
                condensedFontFamily: 'Arial, sans-serif',
                maxFS: 72,
                minFS: 24,
                anchor: 'left-center',
                positionText: positionText || '',
                positionFontSize: 18,
                positionOffset: 12,
                lineHeightFactor: 1.05
            });

            // Extract font info from layout
            const fontSizeMatch = layout.fontSpec.match(/(\d+)px/);
            const fontSize = fontSizeMatch ? parseInt(fontSizeMatch[1]) : layout.fontSize;
            const fontFamily = layout.fontSpec.replace(/^\d+px\s+/, '') || 'Arial, sans-serif';

            // Draw the name with styled segments if available
            if (hasStyledMarkup && typeof renderStyledText !== 'undefined') {
                const segments = parseStyledText(nameText, '#ffffff');
                
                for (let i = 0; i < layout.lines.length; i++) {
                    const lineY = textBoxY + layout.nameY + (i > 0 ? layout.lineHeights.slice(0, i).reduce((a,b) => a + b, 0) : 0);
                    
                    // For multi-line: distribute segments across lines
                    // Simple approach: try to match segments to line text
                    const lineText = layout.lines[i];
                    const lineSegments = segments.filter(seg => lineText.includes(seg.text));
                    
                    if (lineSegments.length > 0) {
                        renderStyledText(ctx, lineSegments, textBoxX + layout.nameX, lineY, fontSize, fontFamily, '#ffffff', 'left');
                    } else {
                        // Fallback: render plain text
                        ctx.fillStyle = '#ffffff';
                        ctx.textBaseline = 'alphabetic';
                        ctx.font = layout.fontSpec;
                        ctx.textAlign = 'left';
                        ctx.fillText(lineText, textBoxX + layout.nameX, lineY);
                    }
                }
            } else {
                // Standard rendering (no styled segments)
                ctx.fillStyle = '#ffffff';
                ctx.textBaseline = 'alphabetic';
                ctx.font = layout.fontSpec;
                ctx.textAlign = 'left';

                for (let i = 0; i < layout.lines.length; i++) {
                    const line = layout.lines[i];
                    const lineY = textBoxY + layout.nameY + (i > 0 ? layout.lineHeights.slice(0, i).reduce((a,b) => a + b, 0) : 0);
                    ctx.fillText(line, textBoxX + layout.nameX, lineY);
                }
            }

            // Draw the position text
            if (layout.position) {
                ctx.font = layout.position.fontSpec;
                ctx.fillStyle = '#ffffff';
                ctx.fillText(layout.position.text, textBoxX + layout.position.x, textBoxY + layout.position.y);
            }

            // Log fallback warnings (optional, for debugging)
            if (layout.usedFallbackCondensed) {
                console.warn(`"${nameText}": Using condensed font fallback`);
            }
            if (layout.usedMinFont) {
                console.warn(`"${nameText}": Text at minimum font size`);
            }

        } catch (err) {
            console.error('Layout computation failed, falling back to basic text:', err);
            // Fallback to original simple text rendering
            ctx.fillStyle = '#ffffff';
            ctx.textBaseline = 'top';
            ctx.font = 'bold 36px Arial';
            const textX = padding;
            const textY = logoBottom;
            if (nameText) ctx.fillText(nameText, textX, textY);
            ctx.font = '24px Arial';
            const yPos = textY + 36 + 5;
            if (positionText) wrapText(ctx, positionText, textX, yPos, w / 2 - padding * 2, 28);
        }
    } else {
        // Fallback if fitNameToBox not available: use original simple rendering
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'top';
        ctx.font = 'bold 36px Arial';
        const textX = padding;
        const textY = logoBottom;
        if (nameText) ctx.fillText(nameText, textX, textY);
        ctx.font = '24px Arial';
        const yPos = textY + 36 + 5;
        if (positionText) wrapText(ctx, positionText, textX, yPos, w / 2 - padding * 2, 28);
    }

    return canvas.toDataURL('image/png');
}

// helper to wrap an image+download link in a styled container
function createResultNode(dataURL, filename) {
    const wrapper = document.createElement('div');
    wrapper.className = 'result-item';
    const img = document.createElement('img');
    img.src = dataURL;
    img.alt = filename || 'post';
    wrapper.appendChild(img);
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = filename || 'post.png';
    link.textContent = 'Download';
    wrapper.appendChild(link);
    return wrapper;
}

// utility to show skeletons in a container
function showSkeleton(container){
    container.innerHTML = '';
    // create 9 placeholder boxes as per design requirement
    for(let i=0;i<9;i++){
        const box = document.createElement('div');
        box.className = 'skeleton';
        container.appendChild(box);
    }
}

// Individual merge wrapper using renderPost
function merge(){
    const w = parseInt(document.getElementById('width').value,10);
    const h = parseInt(document.getElementById('height').value,10);
    const bgColor = document.getElementById('bg-color').value;
    const bgFile = document.getElementById('bg-upload').files[0];
    const defaultBgPath = 'background.png';
    const logoFile = document.getElementById('logo-upload').files[0];
    const logoOn = document.getElementById('logo-toggle').checked;
    const speakerFile = document.getElementById('speaker-upload').files[0];
    const defaultLogoPath = 'img/frankfurt_logo.png';
    const defaultSpeakerPath = 'Andrea_Orcel.png';
    const nameText = document.getElementById('speaker-name').value || '';
    const positionText = document.getElementById('speaker-position').value || '';

    const container = document.getElementById('individual-results-container');
    showSkeleton(container);

    const bgPromise = (document.getElementById('ind-bg-file-radio').checked && bgFile) ? loadImageFromFile(bgFile) : (document.getElementById('ind-bg-file-radio').checked ? loadImageFromPath(defaultBgPath) : Promise.resolve(null));
    const logoPromise = logoOn ? (logoFile ? loadImageFromFile(logoFile) : loadImageFromPath(defaultLogoPath)) : Promise.resolve(null);
    const speakerPromise = speakerFile ? loadImageFromFile(speakerFile) : loadImageFromPath(defaultSpeakerPath);

    Promise.all([bgPromise, logoPromise, speakerPromise]).then(([bgImg,logoImg,speakerImg])=>{
        renderPost({w,h,bgColor: document.getElementById('ind-bg-color-radio').checked?document.getElementById('bg-color').value:bgColor,bgImg,logoImg,speakerImg,nameText,positionText}).then((dataURL)=>{
            container.innerHTML = '';
            const node = createResultNode(dataURL, 'post.png');
            container.appendChild(node);
        });
    }).catch(err=>alert('Error: '+err));
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        const testWidth = metrics.width;
        if (testWidth > maxWidth && n > 0) {
            ctx.fillText(line, x, y);
            line = words[n] + ' ';
            y += lineHeight;
        } else {
            line = testLine;
        }
    }
    ctx.fillText(line, x, y);
}

const mergeBtn = document.getElementById('merge-btn');
if (mergeBtn) mergeBtn.addEventListener('click', merge);

// ------------ Stack module: drag & drop, previews, excel parsing, batch merge ------------
const stackFiles = []; // array of File
const stackFilesMap = {}; // name -> File
let defaultExcelRows = null;

function addStackFiles(fileList){
    Array.from(fileList).forEach(file=>{
        if (!file.type.startsWith('image/')) return;
        const key = file.name.toLowerCase();
        if (stackFilesMap[key]) return; // skip duplicates
        stackFiles.push(file);
        stackFilesMap[key]=file;
        createThumb(file);
    });
}

function createThumb(file){
    const reader = new FileReader();
    reader.onload = ()=>{
        const wrap = document.createElement('div'); wrap.className='thumb';
        const img = document.createElement('img'); img.src = reader.result; wrap.appendChild(img);
        const rem = document.createElement('div'); rem.className='remove'; rem.textContent='✕'; wrap.appendChild(rem);
        rem.addEventListener('click', ()=>{
            const key = file.name.toLowerCase(); delete stackFilesMap[key];
            const idx = stackFiles.indexOf(file); if (idx>-1) stackFiles.splice(idx,1);
            wrap.remove();
        });
        const previews = document.getElementById('stack-previews');
        if (previews) previews.appendChild(wrap);
    };
    reader.readAsDataURL(file);
}

// dropzone wiring
const drop = document.getElementById('stack-drop');
const stackInput = document.getElementById('stack-files-input');
if (drop && stackInput) {
    drop.addEventListener('dragover', e=>{ e.preventDefault(); drop.classList.add('dragover'); });
    drop.addEventListener('dragleave', e=>{ drop.classList.remove('dragover'); });
    drop.addEventListener('drop', e=>{ e.preventDefault(); drop.classList.remove('dragover'); addStackFiles(e.dataTransfer.files); });
    drop.addEventListener('click', ()=> stackInput.click());
    stackInput.addEventListener('change', e=> addStackFiles(e.target.files));
}

// stack background radio behavior and click-to-check for both modules
function wireBgRadios(){
    // stack
    const sColor = document.getElementById('stack-bg-color');
    const sFile = document.getElementById('stack-bg-upload');
    if (sColor) sColor.addEventListener('input', ()=> document.getElementById('stack-bg-color-radio').checked = true);
    if (sFile) sFile.addEventListener('change', ()=> document.getElementById('stack-bg-file-radio').checked = true);
    // individual
    const iColor = document.getElementById('bg-color');
    const iFile = document.getElementById('bg-upload');
    if (iColor) iColor.addEventListener('input', ()=> document.getElementById('ind-bg-color-radio').checked = true);
    if (iFile) iFile.addEventListener('change', ()=> document.getElementById('ind-bg-file-radio').checked = true);
}
wireBgRadios();
// preload placeholders: default excel and a debug image
async function preloadPlaceholders(){
    // show skeletons initially
    const scont = document.getElementById('stack-results-container');
    const icont = document.getElementById('individual-results-container');
    if(scont) showSkeleton(scont);
    if(icont) showSkeleton(icont);
    // try to fetch list.xlsx (CSV format placeholder) and parse simple CSV
    try{
        const resp = await fetch('list.xlsx');
        if (resp.ok){
            const text = await resp.text();
            const lines = text.trim().split(/\r?\n/).filter(Boolean);
            if (lines.length>1){
                const headers = lines[0].split(',').map(h=>h.trim());
                defaultExcelRows = lines.slice(1).map(line=>{
                    const cols = line.split(',');
                    const obj = {};
                    headers.forEach((h,i)=> obj[h.toLowerCase()] = cols[i]?cols[i].trim(): '');
                    return obj;
                });
            }
        }
    }catch(e){ console.warn('No default excel loaded', e); }

    // preload Marenschmitz.png into stackFiles for easier debugging
    try{
        const r = await fetch('Marenschmitz.png');
        if (r.ok){
            const blob = await r.blob();
            const f = new File([blob], 'Marenschmitz.png', {type: blob.type});
            addStackFiles([f]);
        }
    }catch(e){ console.warn('No Marenschmitz image preloaded', e); }
}

// stack merge: parse excel and generate posts (supports preloaded default Excel)
async function stackMerge(){
    if (!window.XLSX){ alert('Excel parser not loaded.'); return; }
    const excFile = document.getElementById('stack-excel').files[0];


    const processRows = async (rows)=>{
        // prepare shared assets
        const w = parseInt(document.getElementById('stack-width').value,10);
        const h = parseInt(document.getElementById('stack-height').value,10);
        const bgColor = document.getElementById('stack-bg-color').value;
        const bgImg = document.getElementById('stack-bg-file-radio').checked ? (document.getElementById('stack-bg-upload').files[0] ? await loadImageFromFile(document.getElementById('stack-bg-upload').files[0]) : await loadImageFromPath('background.png')) : null;
        const logoOn = document.getElementById('stack-logo-toggle').checked;
        const logoImg = logoOn ? (document.getElementById('stack-logo-upload').files[0] ? await loadImageFromFile(document.getElementById('stack-logo-upload').files[0]) : await loadImageFromPath('img/frankfurt_logo.png')) : null;

        // output into the right-hand grid container
        const out = document.getElementById('stack-results-container');
        showSkeleton(out);
        const zip = new JSZip();
        const zipButton = document.getElementById('stack-zip-btn');
        zipButton.style.display = 'none';

        let first = true;
        for (const row of rows){
            if(first){
                // remove skeletons once we start adding real results
                out.innerHTML = '';
                first = false;
            }
            // find keys case-insensitive
            const rowKeys = {}; for (const k of Object.keys(row)) rowKeys[k.toLowerCase()]=k;
            const name = row[rowKeys['name'] || 'name'] || '';
            const position = row[rowKeys['position'] || 'position'] || '';
            const imageRef = row[rowKeys['image'] || 'image']
                || row[rowKeys['speakerimage'] || 'speakerimage']
                || row[rowKeys['filename'] || 'filename']
                || '';

            let speakerImg = null;
            if (imageRef){
                const lookup = imageRef.toString().trim().toLowerCase();
                // allow matching with/without extension
                let file = stackFilesMap[lookup] || stackFilesMap[lookup + '.png'] || stackFilesMap[lookup + '.jpg'] || stackFilesMap[lookup + '.jpeg'];
                if (!file){
                    // try to find by startsWith
                    for (const k in stackFilesMap){ if (k.startsWith(lookup)) { file = stackFilesMap[k]; break; } }
                }
                if (file) speakerImg = await loadImageFromFile(file);
            }

            const dataURL = await renderPost({w,h,bgColor,bgImg,logoImg,speakerImg,nameText:name,positionText:position});
            const filename = (name?name.replace(/\s+/g,'_'):'post') + '.png';
            const node = createResultNode(dataURL, filename);
            out.appendChild(node);

            // add to zip
            const base64 = dataURL.split(',')[1];
            zip.file(filename, base64, {base64: true});
        }

        // after loop create zip download link
        zip.generateAsync({type:'blob'}).then(blob=>{
            const zipButton = document.getElementById('stack-zip-btn');
            zipButton.href = URL.createObjectURL(blob);
            zipButton.download = 'stack_posts.zip';
            zipButton.style.display = 'inline-block';
            zipButton.textContent = 'Download all as ZIP';
        });
    };

    if (!excFile){
        if (defaultExcelRows && defaultExcelRows.length>0){
            await processRows(defaultExcelRows);
            return;
        } else {
            alert('Please upload the Excel file.');
            return;
        }
    }

    const reader = new FileReader();
    reader.onload = async (ev)=>{
        try{
            const data = new Uint8Array(ev.target.result);
            const workbook = XLSX.read(data, {type:'array'});
            const sheetName = workbook.SheetNames[0];
            const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {defval:''});
            console.log(rows)
            await processRows(rows);
        }catch(e){ alert('Error reading excel: '+e); }
    };
    reader.readAsArrayBuffer(excFile);
}

const stackMergeBtn = document.getElementById('stack-merge-btn');
if (stackMergeBtn) stackMergeBtn.addEventListener('click', stackMerge);

preloadPlaceholders();

// ========== POST EDITOR MODULE ==========

const PostEditor = {
    canvas: document.getElementById('editor-canvas'),
    layersList: document.getElementById('layers-list'),
    elements: [], // array of {id, type, element, data}
    selectedElement: null,
    layers: [], // array of {id, label, element, type}
    nextId: 0,
    canvasWidth: 1200,
    canvasHeight: 1200,
    userZoom: 1,
    panX: 0,
    panY: 0,
    isPanning: false,
    panStartX: 0,
    panStartY: 0,
    panStartOffsetX: 0,
    panStartOffsetY: 0,
    editorStackFiles: [],
    editorStackFilesMap: {},
    canvasBackgroundLayer: null,
    currentPaletteMode: null, // 'text' or 'shape'
    
    // Undo/Redo History
    history: [],
    historyIndex: -1,
    maxHistorySteps: 10,
    isRestoringState: false,
    
    // Slideshow State
    previewSlides: [],
    currentSlide: 0,
    
    // Variable Hitbox Visibility
    showVariableHitboxes: true,
    
    // Longest values mode for preview/alignment testing
    showingLongestValues: false,
    
    colorPalettes: [
        { name: 'Midnight Executive', colors: ['#0A1F44', '#123A7A', '#FFFFFF'] },
        { name: 'Frankfurt Skyline', colors: ['#0E2A5A', '#1F4E9E', '#DCE6F7'] },
        { name: 'Corporate Ice', colors: ['#102B4E', '#2E5FA7', '#F4F8FF'] },
        { name: 'Capital Pulse', colors: ['#081A3A', '#153E8A', '#3F8CFF'] },
        { name: 'Blue Horizon', colors: ['#0C2340', '#174EA6', '#FFFFFF'] },
        { name: 'Executive Steel', colors: ['#1A2E4F', '#2B4C7E', '#EAF1FF'] },
        { name: 'Atlantic Depth', colors: ['#050F2C', '#0B3D91', '#1C77FF'] },
        { name: 'White Authority', colors: ['#0F2C59', '#2453A6', '#FFFFFF'] },
        { name: 'Business Aurora', colors: ['#091B3D', '#1E4D9A', '#AFCBFF'] },
        { name: 'Strategic Edge', colors: ['#0A1F44', '#5F6F86', '#FFFFFF'] },
        { name: 'Executive Clarity', colors: ['#0E2A5A', '#AEB8C6', '#FFFFFF'] },
        { name: 'Continental Innovation', colors: ['#081A3A', '#2F6F7E', '#F4F8FF'] }
    ],
    
    initColorPalettes() {
        const grid = document.getElementById('color-palettes-grid');
        if (!grid) return;
        
        grid.innerHTML = '';
        this.colorPalettes.forEach((palette, index) => {
            const paletteItem = document.createElement('div');
            paletteItem.className = 'color-palette-item';
            
            const nameLabel = document.createElement('div');
            nameLabel.className = 'palette-name';
            nameLabel.textContent = palette.name;
            paletteItem.appendChild(nameLabel);
            
            const colorsContainer = document.createElement('div');
            colorsContainer.className = 'palette-colors';
            palette.colors.forEach(color => {
                const colorDiv = document.createElement('div');
                colorDiv.className = 'palette-color';
                colorDiv.style.backgroundColor = color;
                colorDiv.title = color;
                colorsContainer.appendChild(colorDiv);
            });
            paletteItem.appendChild(colorsContainer);
            
            paletteItem.addEventListener('click', () => this.applyColorPalette(index));
            grid.appendChild(paletteItem);
        });
    },
    
    openColorPaletteSelector(mode) {
        this.currentPaletteMode = mode; // 'text' or 'shape'
        this.initColorPalettes();
        document.getElementById('color-palette-modal').style.display = 'flex';
    },
    
    closeColorPaletteSelector() {
        document.getElementById('color-palette-modal').style.display = 'none';
        this.currentPaletteMode = null;
    },
    
    applyColorPalette(index) {
        const palette = this.colorPalettes[index];
        if (!palette || !this.selectedElement) return;
        
        if (this.currentPaletteMode === 'text') {
            // For text: apply the first color to text color
            document.getElementById('taskbar-text-color').value = palette.colors[0];
            this.updateSelectedTextProperty('color', palette.colors[0]);
        } else if (this.currentPaletteMode === 'shape') {
            // For shapes: apply first color as border, second as fill, third as accent
            const elemData = this.elements.find(el => el.element === this.selectedElement);
            if (!elemData) return;
            
            // Apply colors
            document.getElementById('taskbar-shape-border-color').value = palette.colors[0];
            document.getElementById('taskbar-shape-fill-color').value = palette.colors[1];
            
            this.updateShapeProperty('borderColor', palette.colors[0]);
            this.updateShapeProperty('fillColor', palette.colors[1]);
        }
        
        this.closeColorPaletteSelector();
    },
    
    // Undo/Redo System
    saveState() {
        if (this.isRestoringState) return; // Don't save during undo/redo
        
        // Create a snapshot of the current state
        const state = {
            elements: JSON.parse(JSON.stringify(this.elements.map(elem => ({
                id: elem.id,
                type: elem.type,
                data: elem.data,
                position: {
                    left: elem.element.style.left,
                    top: elem.element.style.top,
                    width: elem.element.style.width,
                    height: elem.element.style.height,
                    transform: elem.element.style.transform
                }
            })))),
            layers: JSON.parse(JSON.stringify(this.layers.map(layer => ({
                id: layer.id,
                label: layer.label,
                type: layer.type
            })))),
            nextId: this.nextId,
            canvasWidth: this.canvasWidth,
            canvasHeight: this.canvasHeight,
            backgroundColor: document.getElementById('editor-stack-bg-color')?.value
        };
        
        // Remove any states after current index (when user makes new action after undo)
        this.history = this.history.slice(0, this.historyIndex + 1);
        
        // Add new state
        this.history.push(state);
        
        // Limit to maxHistorySteps
        if (this.history.length > this.maxHistorySteps) {
            this.history.shift();
        } else {
            this.historyIndex++;
        }
        
        // Update UI
        this.updateHistoryUI();
    },
    
    undo() {
        if (this.historyIndex <= 0) return; // Nothing to undo
        
        this.historyIndex--;
        this.restoreState(this.history[this.historyIndex]);
        this.updateHistoryUI();
    },
    
    redo() {
        if (this.historyIndex >= this.history.length - 1) return; // Nothing to redo
        
        this.historyIndex++;
        this.restoreState(this.history[this.historyIndex]);
        this.updateHistoryUI();
    },
    
    restoreState(state) {
        this.isRestoringState = true;
        
        // Clear current elements
        this.elements.forEach(elem => {
            if (elem.element && elem.element.parentNode) {
                elem.element.remove();
            }
        });
        this.elements = [];
        
        // Clear layers
        this.layers = [];
        this.layersList.innerHTML = '';
        
        // Restore canvas size
        this.canvasWidth = state.canvasWidth;
        this.canvasHeight = state.canvasHeight;
        document.getElementById('canvas-width').value = state.canvasWidth;
        document.getElementById('canvas-height').value = state.canvasHeight;
        this.updateCanvasSize();
        
        // Restore background color
        if (state.backgroundColor) {
            const bgColorInput = document.getElementById('editor-stack-bg-color');
            if (bgColorInput) {
                bgColorInput.value = state.backgroundColor;
                this.applyCanvasBackgroundColor();
            }
        }
        
        // Restore elements
        state.elements.forEach(elemState => {
            if (elemState.type === 'text' || elemState.type === 'variable-text') {
                this.restoreTextElement(elemState);
            } else if (elemState.type === 'image' || elemState.type === 'variable-image') {
                this.restoreImageElement(elemState);
            } else if (elemState.type === 'shape') {
                this.restoreShapeElement(elemState);
            }
        });
        
        // Restore nextId
        this.nextId = state.nextId;
        
        // Clear selection
        this.selectedElement = null;
        this.updateTaskbarState();
        
        this.isRestoringState = false;
    },
    
    restoreTextElement(elemState) {
        const textBox = document.createElement('div');
        textBox.className = elemState.type === 'text' ? 'text-box' : 'variable-text-box';
        textBox.id = elemState.id;
        
        // Check if text contains HTML tags (inline styles)
        const hasHTMLTags = /<[^>]+>/.test(elemState.data.text);
        if (hasHTMLTags) {
            textBox.innerHTML = elemState.data.text;
        } else {
            textBox.textContent = elemState.data.text;
        }
        
        textBox.style.left = elemState.position.left;
        textBox.style.top = elemState.position.top;
        textBox.style.fontSize = elemState.data.fontSize + 'px';
        textBox.style.fontFamily = elemState.data.fontFamily;
        textBox.style.color = elemState.data.color;
        textBox.style.fontWeight = elemState.data.fontWeight || (elemState.data.bold ? '700' : '400');
        textBox.style.fontStyle = elemState.data.italic ? 'italic' : 'normal';
        textBox.style.textDecoration = elemState.data.underline ? 'underline' : 'none';
        textBox.style.textAlign = elemState.data.align || 'left';
        textBox.style.opacity = (elemState.data.opacity !== undefined ? elemState.data.opacity : 100) / 100;
        textBox.style.letterSpacing = (elemState.data.letterSpacing || 0) + 'px';
        textBox.style.width = elemState.position.width || 'auto';
        textBox.style.height = elemState.position.height || 'auto';
        textBox.style.display = 'inline-block';
        textBox.style.minWidth = '1px';
        textBox.style.minHeight = '1px';
        if (elemState.position.transform) {
            textBox.style.transform = elemState.position.transform;
        }
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        textBox.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(textBox);
        
        this.canvas.appendChild(textBox);
        
        this.elements.push({
            id: elemState.id,
            type: elemState.type,
            element: textBox,
            data: { ...elemState.data }
        });
        
        this.applyShadow(textBox, elemState.data, elemState.type);
        
        // Apply variable element styling
        if (elemState.type === 'variable-text') {
            textBox.style.borderStyle = this.showVariableHitboxes ? 'dashed' : 'none';
            textBox.style.backgroundColor = this.showVariableHitboxes ? 'rgba(255, 107, 53, 0.1)' : 'transparent';
            textBox.style.fontStyle = 'normal';
        }
        
        const numericId = elemState.id.replace('text-', '').replace('variable-text-', '');
        this.addDragListeners(textBox, numericId);
        
        if (elemState.type === 'text') {
            textBox.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this.enableInlineEditing(textBox);
            });
        }
        
        this.addLayer(elemState.id, elemState.data.text.substring(0, 20) || 'Text', textBox, elemState.type);
    },
    
    restoreImageElement(elemState) {
        const imgContainer = document.createElement('div');
        imgContainer.className = elemState.type === 'image' ? 'editor-image' : 'variable-image';
        imgContainer.id = elemState.id;
        imgContainer.style.position = 'absolute';
        imgContainer.style.left = elemState.position.left;
        imgContainer.style.top = elemState.position.top;
        imgContainer.style.width = elemState.position.width;
        imgContainer.style.height = elemState.position.height;
        imgContainer.style.opacity = (elemState.data.opacity !== undefined ? elemState.data.opacity : 100) / 100;
        if (elemState.position.transform) {
            imgContainer.style.transform = elemState.position.transform;
        }
        
        const imgEl = document.createElement('img');
        imgEl.src = elemState.data.src;
        imgEl.style.width = '100%';
        imgEl.style.height = '100%';
        imgEl.style.display = 'block';
        imgEl.style.pointerEvents = 'none';
        imgEl.style.objectFit = 'contain';
        imgContainer.appendChild(imgEl);
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        imgContainer.appendChild(rotateHandle);
        
        const resizeHandles = this.addResizeHandles(imgContainer);
        
        this.canvas.appendChild(imgContainer);
        
        this.elements.push({
            id: elemState.id,
            type: elemState.type,
            element: imgContainer,
            imgElement: imgEl,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: { ...elemState.data }
        });
        
        this.applyShadow(imgContainer, elemState.data, elemState.type);
        
        // Apply variable element styling
        if (elemState.type === 'variable-image') {
            imgContainer.style.borderStyle = this.showVariableHitboxes ? 'dashed' : 'none';
            imgContainer.style.background = this.showVariableHitboxes ? '#e0e0e0' : 'transparent';
            imgContainer.style.color = this.showVariableHitboxes ? '#ff6b35' : 'inherit';
            imgContainer.style.fontWeight = this.showVariableHitboxes ? 'bold' : 'normal';
            imgContainer.style.fontSize = `${parseFloat(elemState.data?.fontSize) || 32}px`;
        }
        
        const numericId = elemState.id.replace('image-', '').replace('variable-image-', '');
        this.addDragListeners(imgContainer, numericId);
        this.addLayer(elemState.id, elemState.type === 'image' ? 'Image' : elemState.data.variableName, imgContainer, elemState.type);
    },
    
    restoreShapeElement(elemState) {
        const shapeType = elemState.data.shapeType || 'square';

        if (shapeType === 'line') {
            const shapeContainer = document.createElement('div');
            shapeContainer.className = 'shape-element editor-shape';
            shapeContainer.id = elemState.id;
            shapeContainer.dataset.shapeType = 'line';
            shapeContainer.style.position = 'absolute';
            shapeContainer.style.left = elemState.position.left;
            shapeContainer.style.top = elemState.position.top;
            shapeContainer.style.width = elemState.position.width || '220px';
            shapeContainer.style.height = elemState.position.height || '12px';

            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('width', '100%');
            svg.setAttribute('height', '100%');
            svg.setAttribute('viewBox', '-2 -2 104 104');
            svg.setAttribute('preserveAspectRatio', 'none');
            svg.style.overflow = 'visible';

            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', '0');
            line.setAttribute('y1', '50');
            line.setAttribute('x2', '100');
            line.setAttribute('y2', '50');
            line.setAttribute('stroke', elemState.data.borderColor || '#000000');
            line.setAttribute('stroke-width', elemState.data.borderSize || 4);
            line.setAttribute('stroke-linecap', 'round');
            line.setAttribute('fill', 'none');
            line.style.strokeOpacity = (elemState.data.borderOpacity !== undefined ? elemState.data.borderOpacity : 100) / 100;
            line.classList.add('shape-svg-element');
            svg.appendChild(line);
            shapeContainer.appendChild(svg);

            if (elemState.position.transform) {
                shapeContainer.style.transform = elemState.position.transform;
            }

            const rotateHandle = document.createElement('div');
            rotateHandle.className = 'rotation-handle';
            shapeContainer.appendChild(rotateHandle);

            const resizeHandles = this.addResizeHandles(shapeContainer);
            this.canvas.appendChild(shapeContainer);

            const restoredLine = {
                id: elemState.id,
                type: 'shape',
                shapeType: 'line',
                element: shapeContainer,
                svgElement: line,
                rotateHandle: rotateHandle,
                resizeHandles: resizeHandles,
                data: { ...elemState.data, shapeType: 'line' }
            };

            this.elements.push(restoredLine);
            this.applyShapeShadow(restoredLine);

            const numericId = elemState.id.replace('shape-', '').replace('elem-', '');
            this.addDragListeners(shapeContainer, numericId);
            this.addLayer(elemState.id, 'Line', shapeContainer, 'shape');
            return;
        }

        const shape = document.createElement('div');
        shape.className = 'editor-shape';
        shape.id = elemState.id;
        shape.dataset.shapeType = shapeType;
        shape.style.position = 'absolute';
        shape.style.left = elemState.position.left;
        shape.style.top = elemState.position.top;
        shape.style.width = elemState.position.width;
        shape.style.height = elemState.position.height;
        
        const borderSize = elemState.data.borderSize || 2;
        const borderColor = elemState.data.borderColor || '#000000';
        const borderOpacity = (elemState.data.borderOpacity !== undefined ? elemState.data.borderOpacity : 100) / 100;
        const fillColor = elemState.data.fillColor || '#FFFFFF';
        const fillOpacity = (elemState.data.fillOpacity !== undefined ? elemState.data.fillOpacity : 100) / 100;
        const cornerRadius = elemState.data.cornerRadius || 0;
        
        const borderRgba = this.hexToRgba(borderColor, borderOpacity);
        const fillRgba = this.hexToRgba(fillColor, fillOpacity);
        
        shape.style.border = `${borderSize}px solid ${borderRgba}`;
        shape.style.backgroundColor = fillRgba;
        shape.style.borderRadius = cornerRadius + 'px';
        
        if (shapeType === 'circle') {
            shape.style.borderRadius = '50%';
        } else if (shapeType === 'semicircle') {
            shape.style.borderRadius = '50% 50% 0 0';
        }
        
        if (elemState.position.transform) {
            shape.style.transform = elemState.position.transform;
        }
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shape.appendChild(rotateHandle);
        
        const resizeHandles = this.addResizeHandles(shape);
        
        this.canvas.appendChild(shape);
        
        this.elements.push({
            id: elemState.id,
            type: 'shape',
            element: shape,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: { ...elemState.data }
        });
        
        this.applyShadow(shape, elemState.data, 'shape');
        
        const numericId = elemState.id.replace('shape-', '').replace('elem-', '');
        this.addDragListeners(shape, numericId);
        this.addLayer(elemState.id, shapeType.charAt(0).toUpperCase() + shapeType.slice(1), shape, 'shape');
    },
    
    // Universal Color Picker
    currentColorInput: null,
    
    toggleDropdown(dropdownId) {
        const dropdown = document.getElementById(dropdownId);
        const allDropdowns = document.querySelectorAll('.toolbar-dropdown');
        
        // Close all other dropdowns
        allDropdowns.forEach(dd => {
            if (dd.id !== dropdownId) {
                dd.classList.remove('active');
            }
        });
        
        // Toggle current dropdown
        dropdown.classList.toggle('active');
    },

    closeShapeDropdown() {
        const shapeDropdown = document.getElementById('shape-dropdown');
        if (shapeDropdown) {
            shapeDropdown.classList.remove('active');
        }
    },

    closePresetsDropdown() {
        const presetsDropdown = document.getElementById('presets-dropdown');
        if (presetsDropdown) {
            presetsDropdown.classList.remove('active');
        }
    },

    closeElementDropdown() {
        const elementDropdown = document.getElementById('element-dropdown');
        if (elementDropdown) {
            elementDropdown.classList.remove('active');
        }
    },
    
    hexToRgba(hex, alpha = 1) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    },
    
    // History UI Management
    updateHistoryUI() {
        // Update button states
        const undoBtn = document.getElementById('undo-btn');
        const redoBtn = document.getElementById('redo-btn');
        
        if (undoBtn) {
            undoBtn.disabled = this.historyIndex <= 0;
        }
        if (redoBtn) {
            redoBtn.disabled = this.historyIndex >= this.history.length - 1;
        }
        
        // Update history dropdown
        this.updateHistoryDropdown();
    },
    
    updateHistoryDropdown() {
        const historyList = document.getElementById('history-list');
        if (!historyList) return;
        
        historyList.innerHTML = '';
        
        if (this.history.length === 0) {
            historyList.innerHTML = '<div style="padding: 12px; text-align: center; color: #666; font-size: 12px;">No history yet</div>';
            return;
        }
        
        this.history.forEach((state, index) => {
            const item = document.createElement('div');
            item.className = 'history-item';
            
            // Add state classes
            if (index === this.historyIndex) {
                item.classList.add('current');
            } else if (index > this.historyIndex) {
                item.classList.add('future');
            }
            
            // Determine action description
            let description = 'Initial State';
            let icon = 'fa-circle';
            
            if (index > 0) {
                const prevState = this.history[index - 1];
                const currentState = state;
                
                // Compare states to determine what changed
                if (currentState.elements.length > prevState.elements.length) {
                    const newElem = currentState.elements[currentState.elements.length - 1];
                    if (newElem.type === 'text') {
                        description = 'Add Text';
                        icon = 'fa-font';
                    } else if (newElem.type === 'image') {
                        description = 'Add Image';
                        icon = 'fa-image';
                    } else if (newElem.type === 'shape') {
                        description = 'Add Shape';
                        icon = 'fa-shapes';
                    } else if (newElem.type === 'variable-text') {
                        description = 'Add Variable Text';
                        icon = 'fa-dollar-sign';
                    } else if (newElem.type === 'variable-image') {
                        description = 'Add Variable Image';
                        icon = 'fa-image';
                    }
                } else if (currentState.elements.length < prevState.elements.length) {
                    description = 'Delete Element';
                    icon = 'fa-trash';
                } else if (currentState.canvasWidth !== prevState.canvasWidth || 
                           currentState.canvasHeight !== prevState.canvasHeight) {
                    description = 'Resize Canvas';
                    icon = 'fa-expand';
                } else if (currentState.layers.length !== prevState.layers.length) {
                    description = 'Reorder Layers';
                    icon = 'fa-layer-group';
                } else {
                    description = 'Edit Element';
                    icon = 'fa-edit';
                }
            }
            
            item.innerHTML = `
                <i class="fas ${icon} history-item-icon"></i>
                <span>${description}</span>
            `;
            
            item.addEventListener('click', () => {
                this.jumpToHistoryState(index);
            });
            
            historyList.appendChild(item);
        });
        
        // Scroll current item into view
        const currentItem = historyList.querySelector('.history-item.current');
        if (currentItem) {
            currentItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    },
    
    jumpToHistoryState(index) {
        if (index < 0 || index >= this.history.length) return;
        
        this.historyIndex = index;
        this.restoreState(this.history[index]);
        this.updateHistoryUI();
    },
    
    toggleHistoryDropdown() {
        const dropdown = document.getElementById('history-dropdown');
        if (!dropdown) return;
        
        if (dropdown.style.display === 'none' || dropdown.style.display === '') {
            dropdown.style.display = 'block';
            this.updateHistoryDropdown();
        } else {
            dropdown.style.display = 'none';
        }
    },
    
    initUniversalColorPicker() {
        const createSwatch = (color, parent) => {
            const swatch = document.createElement('div');
            swatch.className = 'color-swatch';
            swatch.style.backgroundColor = color;
            swatch.dataset.color = color;
            swatch.title = color;
            swatch.addEventListener('click', () => this.selectColorFromPicker(color));
            parent.appendChild(swatch);
        };

        // Document colors (recent/common)
        const documentColors = ['#000000', '#44546A', '#243B4A', '#ECE39A', '#F8F9FA'];
        const documentColorsRow = document.getElementById('document-colors-row');
        if (documentColorsRow) {
            documentColorsRow.innerHTML = '';
            documentColors.forEach(color => createSwatch(color, documentColorsRow));
        }

        // Brand kit colors (from first palette)
        const brandColorsRow = document.getElementById('brand-colors-row');
        if (brandColorsRow) {
            brandColorsRow.innerHTML = '';
            const brandColors = (this.colorPalettes?.[0]?.colors || ['#0A1F44', '#123A7A', '#FFFFFF']);
            brandColors.forEach(color => createSwatch(color, brandColorsRow));
        }

        // Theme colors
        const themeColors = ['#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47', '#264478', '#9E480E', '#636363'];
        const themeColorsRow = document.getElementById('theme-colors-row');
        themeColorsRow.innerHTML = '';
        themeColors.forEach(color => {
            createSwatch(color, themeColorsRow);
        });
        
        // Generate shades grid (6 rows of 10 shades each)
        const shadesGrid = document.getElementById('color-shades-grid');
        shadesGrid.innerHTML = '';
        themeColors.forEach(baseColor => {
            // Create 6 shades per color
            const shades = this.generateColorShades(baseColor, 6);
            shades.forEach(shade => {
                createSwatch(shade, shadesGrid);
            });
        });
        
        // Standard colors
        const standardColors = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
        const standardColorsRow = document.getElementById('standard-colors-row');
        standardColorsRow.innerHTML = '';
        standardColors.forEach(color => {
            createSwatch(color, standardColorsRow);
        });
        
        // More colors button - opens native color picker
        document.getElementById('more-colors-btn').addEventListener('click', () => {
            if (this.currentColorInput) {
                this.currentColorInput.click();
                this.closeUniversalColorPicker();
            }
        });
        
        // Eyedropper button
        document.getElementById('eyedropper-btn').addEventListener('click', () => {
            if ('EyeDropper' in window) {
                const eyeDropper = new EyeDropper();
                eyeDropper.open().then(result => {
                    this.selectColorFromPicker(result.sRGBHex);
                }).catch(() => {
                    alert('Eyedropper cancelled or not supported');
                });
            } else {
                alert('Eyedropper is not supported in this browser. Try Chrome or Edge.');
            }
        });
        
        // Close button
        document.getElementById('close-color-picker-btn').addEventListener('click', () => {
            this.closeUniversalColorPicker();
        });
        
        // Close when clicking outside the modal content
        document.getElementById('universal-color-picker-modal').addEventListener('click', (e) => {
            if (e.target.id === 'universal-color-picker-modal') {
                this.closeUniversalColorPicker();
            }
        });
        
        // Automatic color
        document.getElementById('automatic-color-btn').addEventListener('click', () => {
            this.selectColorFromPicker('#000000'); // Default to black for automatic
        });
    },

    updateTaskbarTextColorIndicator(color) {
        const indicator = document.getElementById('taskbar-text-color-indicator');
        if (indicator && color) {
            indicator.style.backgroundColor = color;
        }
    },
    
    generateColorShades(baseColor, count) {
        // Convert hex to RGB
        const hex = baseColor.replace('#', '');
        let r = parseInt(hex.substr(0, 2), 16);
        let g = parseInt(hex.substr(2, 2), 16);
        let b = parseInt(hex.substr(4, 2), 16);
        
        const shades = [];
        
        // Generate lighter shades
        for (let i = 0; i < count - 1; i++) {
            const factor = 1 - (i / (count + 2));
            const newR = Math.min(255, Math.round(r + (255 - r) * (1 - factor)));
            const newG = Math.min(255, Math.round(g + (255 - g) * (1 - factor)));
            const newB = Math.min(255, Math.round(b + (255 - b) * (1 - factor)));
            shades.push(`#${((1 << 24) + (newR << 16) + (newG << 8) + newB).toString(16).slice(1)}`);
        }
        
        // Add darker shade
        const darkR = Math.round(r * 0.6);
        const darkG = Math.round(g * 0.6);
        const darkB = Math.round(b * 0.6);
        shades.push(`#${((1 << 24) + (darkR << 16) + (darkG << 8) + darkB).toString(16).slice(1)}`);
        
        return shades;
    },
    
    openUniversalColorPicker(inputElement) {
        this.currentColorInput = inputElement;
        this.isColorPickerOpen = true;
        document.getElementById('universal-color-picker-modal').style.display = 'flex';
    },
    
    closeUniversalColorPicker() {
        document.getElementById('universal-color-picker-modal').style.display = 'none';
        this.currentColorInput = null;
        this.isColorPickerOpen = false;
    },
    
    selectColorFromPicker(color) {
        if (this.currentColorInput) {
            this.currentColorInput.value = color;
            // Trigger both input and change events to update the element
            const inputEvent = new Event('input', { bubbles: true });
            const changeEvent = new Event('change', { bubbles: true });
            this.currentColorInput.dispatchEvent(inputEvent);
            this.currentColorInput.dispatchEvent(changeEvent);

            if (this.currentColorInput.id === 'taskbar-text-color') {
                this.updateTaskbarTextColorIndicator(color);
            }
        }
        this.closeUniversalColorPicker();
        
        // Refocus and restore editing mode for the textbox if it was in editing mode
        if (this.selectedElement && this.selectedElement.contentEditable === 'true') {
            setTimeout(() => {
                this.selectedElement.focus();
                // Ensure isEditing stays true
                this.selectedElement.isEditing = true;
            }, 0);
        }
    },
    
    setupColorInputListeners() {
        // Find all color inputs and make them open the universal picker
        const colorInputs = document.querySelectorAll('input[type="color"]');
        colorInputs.forEach(input => {
            // Prevent default color picker
            input.addEventListener('click', (e) => {
                e.preventDefault();
                this.openUniversalColorPicker(input);
            });
            
            // Also intercept focus
            input.addEventListener('focus', (e) => {
                e.preventDefault();
                input.blur();
                this.openUniversalColorPicker(input);
            });
        });
    },
    
    init() {
        document.getElementById('add-text-btn').addEventListener('click', () => {
            this.addTextBox();
            this.closeElementDropdown();
        });
        document.getElementById('add-image-btn').addEventListener('click', () => {
            this.triggerImageUpload();
            this.closeElementDropdown();
        });
        document.getElementById('add-variable-text-btn').addEventListener('click', () => {
            this.openVariableTextSelector();
            this.closeElementDropdown();
        });
        document.getElementById('add-variable-image-btn').addEventListener('click', () => {
            this.openVariableImageSelector();
            this.closeElementDropdown();
        });
        document.getElementById('add-circle-btn').addEventListener('click', () => this.addCircle());
        document.getElementById('add-square-btn').addEventListener('click', () => this.addSquare());
        document.getElementById('add-triangle-btn').addEventListener('click', () => this.addTriangle());
        document.getElementById('add-semicircle-btn').addEventListener('click', () => this.addSemiCircle());
        document.getElementById('add-line-btn').addEventListener('click', () => this.addLine());
        document.getElementById('image-input').addEventListener('change', (e) => this.handleImageUpload(e));
        document.getElementById('save-text-btn').addEventListener('click', () => this.saveTextEdit());
        document.getElementById('cancel-text-btn').addEventListener('click', () => this.closeTextModal());
        document.getElementById('cancel-variable-btn').addEventListener('click', () => this.closeVariableModal());
        document.getElementById('cancel-variable-image-btn').addEventListener('click', () => this.closeVariableImageModal());
        
        // Variable button listeners
        document.querySelectorAll('.variable-btn').forEach(btn => {
            if (btn.dataset.variable === 'custom') {
                btn.addEventListener('click', () => this.openCustomVariableInput());
            } else {
                btn.addEventListener('click', () => this.addVariableText(btn.dataset.variable));
            }
        });
        document.getElementById('confirm-custom-variable-btn').addEventListener('click', () => this.confirmCustomVariable());
        document.getElementById('cancel-custom-variable-btn').addEventListener('click', () => this.closeCustomVariableInput());
        document.querySelectorAll('.variable-image-btn').forEach(btn => {
            if (btn.dataset.variable === 'custom') {
                btn.addEventListener('click', () => this.openCustomImageVariableInput());
            } else {
                btn.addEventListener('click', () => this.addVariableImage(btn.dataset.variable));
            }
        });
        document.getElementById('confirm-custom-image-variable-btn').addEventListener('click', () => this.confirmCustomImageVariable());
        document.getElementById('cancel-custom-image-variable-btn').addEventListener('click', () => this.closeCustomImageVariableInput());
        document.getElementById('save-shadow-btn').addEventListener('click', () => this.saveShadowEdit());
        document.getElementById('cancel-shadow-btn').addEventListener('click', () => this.closeShadowModal());
        
        // Color palette selectors
        const colorPaletteBtn = document.getElementById('taskbar-shape-color-palette-btn');
        if (colorPaletteBtn) {
            colorPaletteBtn.addEventListener('click', () => this.openColorPaletteSelector('shape'));
        }
        const closePaletteBtn = document.getElementById('close-palette-btn');
        if (closePaletteBtn) {
            closePaletteBtn.addEventListener('click', () => this.closeColorPaletteSelector());
        }
        
        document.getElementById('preview-btn').addEventListener('click', () => this.showPreview());
        document.getElementById('close-preview-btn').addEventListener('click', () => this.closePreview());
        document.getElementById('preview-prev-btn').addEventListener('click', () => this.prevSlide());
        document.getElementById('preview-next-btn').addEventListener('click', () => this.nextSlide());
        
        // Variable hitbox toggle
        document.getElementById('variable-hitbox-toggle-checkbox').addEventListener('change', (e) => this.toggleVariableHitboxes(e.target.checked));
        
        // History (Undo/Redo) button listeners
        const undoBtn = document.getElementById('undo-btn');
        const redoBtn = document.getElementById('redo-btn');
        const historyDropdownBtn = document.getElementById('history-dropdown-btn');
        
        if (undoBtn) {
            undoBtn.addEventListener('click', () => this.undo());
        }
        if (redoBtn) {
            redoBtn.addEventListener('click', () => this.redo());
        }
        if (historyDropdownBtn) {
            historyDropdownBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleHistoryDropdown();
            });
        }
        
        document.getElementById('canvas-width').addEventListener('change', (e) => this.changeCanvasSize(parseInt(e.target.value), this.canvasHeight));
        document.getElementById('canvas-height').addEventListener('change', (e) => this.changeCanvasSize(this.canvasWidth, parseInt(e.target.value)));
        document.getElementById('canvas-zoom').addEventListener('input', (e) => this.setZoom(parseInt(e.target.value, 10)));
        const wrapper = document.getElementById('canvas-wrapper');
        if (wrapper) {
            wrapper.addEventListener('wheel', (e) => this.handleCanvasWheelZoom(e), { passive: false });
            wrapper.addEventListener('mousedown', (e) => this.startCanvasPan(e));
            wrapper.addEventListener('dragstart', (e) => {
                if (this.isPanning) e.preventDefault();
            });
        }
        document.addEventListener('mousemove', (e) => this.handleCanvasPanMove(e));
        document.addEventListener('mouseup', () => this.endCanvasPan());
        this.canvas.addEventListener('click', (e) => this.selectElement(e));
        this.canvas.addEventListener('mousemove', (e) => this.showAlignmentGuides(e));
        this.canvas.addEventListener('mouseleave', () => this.clearAlignmentGuides());
        window.addEventListener('resize', () => this.updateCanvasSize());
        window.addEventListener('load', () => this.updateCanvasSize());
        
        // Keyboard shortcuts for alignment
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));

        const editorStackDrop = document.getElementById('editor-stack-drop');
        const editorStackInput = document.getElementById('editor-stack-files-input');
        if (editorStackDrop && editorStackInput) {
            this.wireEditorStackDropzone(editorStackDrop, editorStackInput);
        }

        const mergeButton = document.getElementById('editor-stack-merge-btn');
        if (mergeButton) {
            mergeButton.addEventListener('click', () => this.mergeEditorStack());
        }

        const logoButton = document.getElementById('insert-frankfurt-logo-btn');
        if (logoButton) {
            logoButton.addEventListener('click', () => this.insertFrankfurtLogo());
        }

        const bgColorInput = document.getElementById('editor-stack-bg-color');
        const bgFileInput = document.getElementById('editor-stack-bg-upload');
        const bgColorRadio = document.getElementById('editor-stack-bg-color-radio');
        const bgFileRadio = document.getElementById('editor-stack-bg-file-radio');
        if (bgColorInput) {
            bgColorInput.addEventListener('input', () => {
                const radio = document.getElementById('editor-stack-bg-color-radio');
                if (radio) radio.checked = true;
                this.applyCanvasBackgroundSelection();
            });
        }
        if (bgFileInput) {
            bgFileInput.addEventListener('change', () => {
                const radio = document.getElementById('editor-stack-bg-file-radio');
                if (radio) radio.checked = true;
                this.applyCanvasBackgroundSelection();
            });
        }
        if (bgColorRadio) {
            bgColorRadio.addEventListener('change', () => this.applyCanvasBackgroundSelection());
        }
        if (bgFileRadio) {
            bgFileRadio.addEventListener('change', () => this.applyCanvasBackgroundSelection());
        }
        
        // Excel file input listener - keep upload passive (do not auto-replace canvas text)
        const excelInput = document.getElementById('editor-stack-excel');
        if (excelInput) {
            excelInput.addEventListener('change', () => {
                // If longest-value preview mode was active from earlier tests,
                // restore placeholders/templates and keep canvas text untouched on upload.
                if (this.showingLongestValues) {
                    this.restoreVariableElementsPlaceholders();
                }
            });
        }
        
        // Taskbar event listeners
        this.initTaskbar();
        
        // Initialize universal color picker
        this.initUniversalColorPicker();
        this.setupColorInputListeners();
        
        // Close dropdowns when clicking outside
        document.addEventListener('click', (e) => {
            const isDropdownButton = e.target.closest('.toolbar-dropdown-btn');
            const isDropdown = e.target.closest('.toolbar-dropdown');
            const isHistoryButton = e.target.closest('#history-dropdown-btn');
            const isHistoryDropdown = e.target.closest('#history-dropdown');
            
            if (!isDropdownButton && !isDropdown) {
                document.querySelectorAll('.toolbar-dropdown').forEach(dd => {
                    dd.classList.remove('active');
                });
            }
            
            if (!isHistoryButton && !isHistoryDropdown) {
                const historyDropdown = document.getElementById('history-dropdown');
                if (historyDropdown) {
                    historyDropdown.style.display = 'none';
                }
            }
        });
        
        // Initial canvas size
        this.updateCanvasSize();
        this.applyCanvasBackgroundSelection();
        this.renderEditorStackSkeleton();
        
        // Save initial state for undo/redo
        this.saveState();
    },

    initTaskbar() {
        const taskbar = document.getElementById('text-taskbar');
        if (!taskbar) return;

        // Font family
        const fontFamilySelect = document.getElementById('taskbar-font-family');
        fontFamilySelect.addEventListener('mousedown', (e) => {
            this.saveCurrentSelection();
        });
        fontFamilySelect.addEventListener('change', (e) => {
            this.updateSelectedTextProperty('fontFamily', e.target.value);
        });

        // Font size
        const fontSizeInput = document.getElementById('taskbar-font-size');
        fontSizeInput.addEventListener('focus', (e) => {
            this.saveCurrentSelection();
        });
        fontSizeInput.addEventListener('change', (e) => {
            this.updateSelectedTextProperty('fontSize', e.target.value);
        });

        // Font size increment/decrement buttons
        // Font size - continuous increment/decrement
        const fontSizeDecrementBtn = document.querySelector('.font-size-decrement');
        const fontSizeIncrementBtn = document.querySelector('.font-size-increment');
        let fontSizeInterval = null;
        
        const decrementFontSize = () => {
            this.saveCurrentSelection();
            const input = document.getElementById('taskbar-font-size');
            const currentValue = parseFloat(input.value) || 24;
            const min = parseFloat(input.min) || 8;
            const newValue = Math.max(min, currentValue - 1);
            input.value = newValue;
            this.updateSelectedTextProperty('fontSize', newValue);
        };
        
        const incrementFontSize = () => {
            this.saveCurrentSelection();
            const input = document.getElementById('taskbar-font-size');
            const currentValue = parseFloat(input.value) || 24;
            const max = parseFloat(input.max) || 200;
            const newValue = Math.min(max, currentValue + 1);
            input.value = newValue;
            this.updateSelectedTextProperty('fontSize', newValue);
        };
        
        fontSizeDecrementBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            decrementFontSize();
            fontSizeInterval = setInterval(decrementFontSize, 100);
        });
        
        fontSizeDecrementBtn.addEventListener('mouseup', () => {
            if (fontSizeInterval) clearInterval(fontSizeInterval);
            fontSizeInterval = null;
        });
        
        fontSizeDecrementBtn.addEventListener('mouseleave', () => {
            if (fontSizeInterval) clearInterval(fontSizeInterval);
            fontSizeInterval = null;
        });
        
        fontSizeIncrementBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            incrementFontSize();
            fontSizeInterval = setInterval(incrementFontSize, 100);
        });
        
        fontSizeIncrementBtn.addEventListener('mouseup', () => {
            if (fontSizeInterval) clearInterval(fontSizeInterval);
            fontSizeInterval = null;
        });
        
        fontSizeIncrementBtn.addEventListener('mouseleave', () => {
            if (fontSizeInterval) clearInterval(fontSizeInterval);
            fontSizeInterval = null;
        });

        // Text color
        document.getElementById('taskbar-text-color').addEventListener('change', (e) => {
            this.updateSelectedTextProperty('color', e.target.value);
            this.updateTaskbarTextColorIndicator(e.target.value);
        });

        const textColorButton = document.getElementById('taskbar-text-color-btn');
        const textColorInput = document.getElementById('taskbar-text-color');
        if (textColorButton && textColorInput) {
            // Use mousedown to prevent focus loss from the textbox
            textColorButton.addEventListener('mousedown', (e) => {
                e.preventDefault(); // Prevent default to keep textbox focused
                if (textColorButton.disabled) return;
                
                // Save the current text selection if in editing mode
                this.saveCurrentSelection();
            });
            
            textColorButton.addEventListener('click', (e) => {
                e.preventDefault();
                if (textColorButton.disabled) return;
                this.openUniversalColorPicker(textColorInput);
            });
        }

        // Opacity
        document.getElementById('taskbar-opacity').addEventListener('input', (e) => {
            this.updateSelectedTextProperty('opacity', e.target.value);
        });

        // Letter spacing
        const letterSpacingInput = document.getElementById('taskbar-letter-spacing');
        letterSpacingInput.addEventListener('focus', (e) => {
            this.saveCurrentSelection();
        });
        letterSpacingInput.addEventListener('input', (e) => {
            this.updateSelectedTextProperty('letterSpacing', e.target.value);
        });

        // Line height
        const lineHeightInput = document.getElementById('taskbar-line-height');
        lineHeightInput.addEventListener('mousedown', (e) => {
            console.log('Line-height mousedown event, saving selection');
            this.saveCurrentSelection();
        });
        lineHeightInput.addEventListener('input', (e) => {
            console.log('Line-height input event, value:', e.target.value);
            this.updateSelectedTextProperty('lineHeight', e.target.value);
        });

        // Font weight
        const fontWeightSelect = document.getElementById('taskbar-font-weight');
        fontWeightSelect.addEventListener('mousedown', (e) => {
            this.saveCurrentSelection();
        });
        fontWeightSelect.addEventListener('change', (e) => {
            this.updateSelectedTextProperty('fontWeight', e.target.value);
        });

        // Shadow toggle
        document.getElementById('taskbar-shadow-toggle').addEventListener('click', () => {
            this.toggleSelectedTextProperty('shadowEnabled');
        });

        // Shadow angle
        document.getElementById('taskbar-shadow-angle').addEventListener('change', (e) => {
            this.updateSelectedTextProperty('shadowAngle', e.target.value);
        });

        // Shadow distance
        document.getElementById('taskbar-shadow-distance').addEventListener('change', (e) => {
            this.updateSelectedTextProperty('shadowDistance', e.target.value);
        });

        // Shadow blur
        document.getElementById('taskbar-shadow-blur').addEventListener('change', (e) => {
            this.updateSelectedTextProperty('shadowBlur', e.target.value);
        });

        // Shadow color
        document.getElementById('taskbar-shadow-color').addEventListener('change', (e) => {
            this.updateSelectedTextProperty('shadowColor', e.target.value);
        });

        // Shadow opacity
        document.getElementById('taskbar-shadow-opacity').addEventListener('input', (e) => {
            this.updateSelectedTextProperty('shadowOpacity', e.target.value);
        });

        // Shadow increment/decrement buttons
        // Shadow controls - continuous increment/decrement
        document.querySelectorAll('.shadow-increment, .shadow-decrement').forEach(btn => {
            let shadowInterval = null;
            
            const updateShadowValue = (isIncrement) => {
                if (btn.disabled) return;
                const targetId = btn.dataset.target;
                const input = document.getElementById(targetId);
                if (!input) return;
                
                const currentValue = parseFloat(input.value) || 0;
                const min = parseFloat(input.min) || 0;
                const max = parseFloat(input.max) || 360;
                const step = parseFloat(input.step) || 1;
                
                let newValue;
                if (isIncrement) {
                    newValue = Math.min(max, currentValue + step);
                } else {
                    newValue = Math.max(min, currentValue - step);
                }
                
                input.value = newValue;
                
                // Determine which property to update based on input id
                if (targetId === 'taskbar-shadow-angle') {
                    this.updateSelectedTextProperty('shadowAngle', newValue);
                } else if (targetId === 'taskbar-shadow-distance') {
                    this.updateSelectedTextProperty('shadowDistance', newValue);
                } else if (targetId === 'taskbar-shadow-blur') {
                    this.updateSelectedTextProperty('shadowBlur', newValue);
                }
            };
            
            btn.addEventListener('mousedown', () => {
                const isIncrement = btn.classList.contains('shadow-increment');
                updateShadowValue(isIncrement);
                shadowInterval = setInterval(() => updateShadowValue(isIncrement), 100);
            });
            
            btn.addEventListener('mouseup', () => {
                if (shadowInterval) clearInterval(shadowInterval);
                shadowInterval = null;
            });
            
            btn.addEventListener('mouseleave', () => {
                if (shadowInterval) clearInterval(shadowInterval);
                shadowInterval = null;
            });
        });

        // Bold
        const boldBtn = document.getElementById('taskbar-bold');
        boldBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.saveCurrentSelection();
        });
        boldBtn.addEventListener('click', () => {
            this.toggleSelectedTextProperty('bold');
        });

        // Italic
        const italicBtn = document.getElementById('taskbar-italic');
        italicBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.saveCurrentSelection();
        });
        italicBtn.addEventListener('click', () => {
            this.toggleSelectedTextProperty('italic');
        });

        // Underline
        const underlineBtn = document.getElementById('taskbar-underline');
        underlineBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.saveCurrentSelection();
        });
        underlineBtn.addEventListener('click', () => {
            this.toggleSelectedTextProperty('underline');
        });

        // Align left
        document.getElementById('taskbar-align-left').addEventListener('click', () => {
            this.updateSelectedTextProperty('align', 'left');
        });

        // Align center
        document.getElementById('taskbar-align-center').addEventListener('click', () => {
            this.updateSelectedTextProperty('align', 'center');
        });

        // Align right
        document.getElementById('taskbar-align-right').addEventListener('click', () => {
            this.updateSelectedTextProperty('align', 'right');
        });

        // Shape taskbar listeners
        document.getElementById('taskbar-shape-border-size').addEventListener('change', (e) => {
            this.updateShapeProperty('borderSize', e.target.value);
        });

        document.getElementById('taskbar-shape-border-color').addEventListener('change', (e) => {
            this.updateShapeProperty('borderColor', e.target.value);
        });

        document.getElementById('taskbar-shape-border-opacity').addEventListener('input', (e) => {
            this.updateShapeProperty('borderOpacity', e.target.value);
        });

        document.getElementById('taskbar-shape-fill-color').addEventListener('change', (e) => {
            this.updateShapeProperty('fillColor', e.target.value);
        });

        document.getElementById('taskbar-shape-fill-opacity').addEventListener('input', (e) => {
            this.updateShapeProperty('fillOpacity', e.target.value);
        });

        document.getElementById('taskbar-shape-corner-radius').addEventListener('change', (e) => {
            this.updateShapeProperty('cornerRadius', e.target.value);
        });

        document.getElementById('taskbar-shape-corner-radius').addEventListener('input', (e) => {
            this.updateShapeProperty('cornerRadius', e.target.value);
        });

        document.getElementById('taskbar-shape-shadow-toggle').addEventListener('click', () => {
            this.toggleShapeShadow();
        });

        document.getElementById('taskbar-shape-shadow-angle').addEventListener('change', (e) => {
            this.updateShapeProperty('shadowAngle', e.target.value);
        });

        document.getElementById('taskbar-shape-shadow-distance').addEventListener('change', (e) => {
            this.updateShapeProperty('shadowDistance', e.target.value);
        });

        document.getElementById('taskbar-shape-shadow-blur').addEventListener('change', (e) => {
            this.updateShapeProperty('shadowBlur', e.target.value);
        });

        document.getElementById('taskbar-shape-shadow-color').addEventListener('change', (e) => {
            this.updateShapeProperty('shadowColor', e.target.value);
        });

        document.getElementById('taskbar-shape-shadow-opacity').addEventListener('input', (e) => {
            this.updateShapeProperty('shadowOpacity', e.target.value);
        });

        // Shape increment/decrement buttons
        document.querySelectorAll('.shape-increment, .shape-decrement').forEach(btn => {
            let shapeInterval = null;
            
            const updateShapeValue = (isIncrement) => {
                if (btn.disabled) return;
                const targetId = btn.dataset.target;
                const input = document.getElementById(targetId);
                if (!input) return;
                
                const currentValue = parseFloat(input.value) || 0;
                const min = parseFloat(input.min) || 0;
                const max = parseFloat(input.max) || 360;
                const step = parseFloat(input.step) || 1;
                
                let newValue;
                if (isIncrement) {
                    newValue = Math.min(max, currentValue + step);
                } else {
                    newValue = Math.max(min, currentValue - step);
                }
                
                input.value = newValue;
                
                // Trigger change event
                const event = new Event('change', { bubbles: true });
                input.dispatchEvent(event);
            };
            
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                const isIncrement = btn.classList.contains('shape-increment');
                updateShapeValue(isIncrement);
                
                // Start continuous increment/decrement
                shapeInterval = setInterval(() => {
                    updateShapeValue(isIncrement);
                }, 100);
            });
            
            btn.addEventListener('mouseup', () => {
                if (shapeInterval) clearInterval(shapeInterval);
                shapeInterval = null;
            });
            
            btn.addEventListener('mouseleave', () => {
                if (shapeInterval) clearInterval(shapeInterval);
                shapeInterval = null;
            });
        });

        // Canvas increment/decrement buttons
        document.querySelectorAll('.canvas-increment, .canvas-decrement').forEach(btn => {
            let canvasInterval = null;
            
            const updateCanvasValue = (isIncrement) => {
                const targetId = btn.dataset.target;
                const input = document.getElementById(targetId);
                if (!input) return;
                
                const currentValue = parseFloat(input.value) || 0;
                const min = parseFloat(input.min) || 400;
                const max = parseFloat(input.max) || 9999;
                const step = 50; // Increment by 50 pixels for canvas size
                
                let newValue;
                if (isIncrement) {
                    newValue = Math.min(max, currentValue + step);
                } else {
                    newValue = Math.max(min, currentValue - step);
                }
                
                input.value = newValue;
                
                // Update canvas size immediately
                if (targetId === 'canvas-width') {
                    this.canvasWidth = newValue;
                    this.updateCanvasSize();
                } else if (targetId === 'canvas-height') {
                    this.canvasHeight = newValue;
                    this.updateCanvasSize();
                }
                
                // Save state for undo/redo
                this.saveState();
            };
            
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                const isIncrement = btn.classList.contains('canvas-increment');
                updateCanvasValue.call(this, isIncrement);
                
                // Start continuous increment/decrement
                canvasInterval = setInterval(() => {
                    updateCanvasValue.call(this, isIncrement);
                }, 100);
            });
            
            btn.addEventListener('mouseup', () => {
                if (canvasInterval) clearInterval(canvasInterval);
                canvasInterval = null;
            });
            
            btn.addEventListener('mouseleave', () => {
                if (canvasInterval) clearInterval(canvasInterval);
                canvasInterval = null;
            });
        });

    },

    updateTaskbarState() {
        const taskbar = document.getElementById('text-taskbar');
        if (!taskbar) return;

        // If no element selected, disable all controls
        if (!this.selectedElement) {
            // Disable all taskbar controls
            document.getElementById('taskbar-font-family').disabled = true;
            document.getElementById('taskbar-font-size').disabled = true;
            document.getElementById('taskbar-text-color').disabled = true;
            const textColorButton = document.getElementById('taskbar-text-color-btn');
            if (textColorButton) {
                textColorButton.disabled = true;
            }
            document.getElementById('taskbar-opacity').disabled = true;
            document.getElementById('taskbar-letter-spacing').disabled = true;
            document.getElementById('taskbar-line-height').disabled = true;
            document.getElementById('taskbar-font-weight').disabled = true;
            document.getElementById('taskbar-shadow-toggle').disabled = true;
            document.getElementById('taskbar-shadow-angle').disabled = true;
            document.getElementById('taskbar-shadow-distance').disabled = true;
            document.getElementById('taskbar-shadow-blur').disabled = true;
            document.getElementById('taskbar-shadow-color').disabled = true;
            document.getElementById('taskbar-shadow-opacity').disabled = true;
            
            // Disable shadow increment/decrement buttons
            document.querySelectorAll('.shadow-increment, .shadow-decrement').forEach(btn => {
                btn.disabled = true;
            });
            
            // Disable shape increment/decrement buttons
            document.querySelectorAll('.shape-increment, .shape-decrement').forEach(btn => {
                btn.disabled = true;
            });
            
            document.getElementById('taskbar-bold').disabled = true;
            document.getElementById('taskbar-italic').disabled = true;
            document.getElementById('taskbar-underline').disabled = true;
            document.getElementById('taskbar-align-left').disabled = true;
            document.getElementById('taskbar-align-center').disabled = true;
            document.getElementById('taskbar-align-right').disabled = true;
            return;
        }

        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData) {
            return;
        }

        const isTextElement = elemData.type === 'text' || elemData.type === 'variable-text';
        const isImageElement = elemData.type === 'image' || elemData.type === 'variable-image';
        const isShapeElement = elemData.type === 'shape';

        // Show/hide taskbars
        document.getElementById('text-taskbar').style.display = (isTextElement || isImageElement) ? 'flex' : 'none';
        document.getElementById('shape-taskbar').style.display = isShapeElement ? 'flex' : 'none';

        // Enable controls based on element type
        // Text-specific controls
        document.getElementById('taskbar-font-family').disabled = !isTextElement;
        document.getElementById('taskbar-font-size').disabled = !isTextElement;
        document.getElementById('taskbar-text-color').disabled = !isTextElement;
        const textColorButton = document.getElementById('taskbar-text-color-btn');
        if (textColorButton) {
            textColorButton.disabled = !isTextElement;
        }
        document.getElementById('taskbar-letter-spacing').disabled = !isTextElement;
        document.getElementById('taskbar-line-height').disabled = !isTextElement;
        document.getElementById('taskbar-font-weight').disabled = !isTextElement;
        document.getElementById('taskbar-bold').disabled = !isTextElement;
        document.getElementById('taskbar-italic').disabled = !isTextElement;
        document.getElementById('taskbar-underline').disabled = !isTextElement;
        document.getElementById('taskbar-align-left').disabled = !isTextElement;
        document.getElementById('taskbar-align-center').disabled = !isTextElement;
        document.getElementById('taskbar-align-right').disabled = !isTextElement;

        // Controls that work for both text and images
        document.getElementById('taskbar-opacity').disabled = false;
        document.getElementById('taskbar-shadow-toggle').disabled = false;

        // Update taskbar controls to reflect current element state
        if (isTextElement) {
            // Ensure element's inline style matches its data (fix for fontSize reverting during/after resize)
            const currentFontSize = parseFloat(elemData.data.fontSize) || 24;
            if (this.selectedElement.style.fontSize !== currentFontSize + 'px') {
                this.selectedElement.style.fontSize = currentFontSize + 'px';
            }
            
            document.getElementById('taskbar-font-family').value = elemData.data.fontFamily || 'Arial';
            document.getElementById('taskbar-font-size').value = elemData.data.fontSize || '24';
            document.getElementById('taskbar-text-color').value = elemData.data.color || '#000000';
            this.updateTaskbarTextColorIndicator(elemData.data.color || '#000000');
            document.getElementById('taskbar-letter-spacing').value = elemData.data.letterSpacing || '0';
            document.getElementById('taskbar-font-weight').value = String(elemData.data.fontWeight || (elemData.data.bold ? '700' : '400'));
            document.getElementById('taskbar-bold').classList.toggle('active', !!elemData.data.bold);
            document.getElementById('taskbar-italic').classList.toggle('active', !!elemData.data.italic);
            document.getElementById('taskbar-underline').classList.toggle('active', !!elemData.data.underline);
        }
        
        if (isTextElement || isImageElement) {
            document.getElementById('taskbar-opacity').value = elemData.data.opacity !== undefined ? elemData.data.opacity : '100';

            // Update shadow controls
            const shadowEnabled = elemData.data.shadowEnabled || false;
            document.getElementById('taskbar-shadow-toggle').classList.toggle('active', shadowEnabled);
            document.getElementById('taskbar-shadow-angle').value = elemData.data.shadowAngle || '90';
            document.getElementById('taskbar-shadow-distance').value = elemData.data.shadowDistance || '19';
            document.getElementById('taskbar-shadow-blur').value = elemData.data.shadowBlur || '32';
            document.getElementById('taskbar-shadow-color').value = elemData.data.shadowColor || '#000000';
            document.getElementById('taskbar-shadow-opacity').value = elemData.data.shadowOpacity !== undefined ? elemData.data.shadowOpacity : '50';
            
            // Enable/disable shadow controls based on toggle
            document.getElementById('taskbar-shadow-angle').disabled = !shadowEnabled;
            document.getElementById('taskbar-shadow-distance').disabled = !shadowEnabled;
            document.getElementById('taskbar-shadow-blur').disabled = !shadowEnabled;
            document.getElementById('taskbar-shadow-color').disabled = !shadowEnabled;
            document.getElementById('taskbar-shadow-opacity').disabled = !shadowEnabled;
            
            // Enable/disable shadow increment/decrement buttons
            document.querySelectorAll('.shadow-increment, .shadow-decrement').forEach(btn => {
                btn.disabled = !shadowEnabled;
            });
        }

        if (isShapeElement) {
            const currentShapeType = elemData.shapeType || elemData.data.shapeType || elemData.element?.dataset?.shapeType;
            const isLineShape = currentShapeType === 'line';

            // Update shape taskbar controls
            document.getElementById('taskbar-shape-border-size').value = elemData.data.borderSize || 2;
            document.getElementById('taskbar-shape-border-color').value = elemData.data.borderColor || '#000000';
            document.getElementById('taskbar-shape-border-opacity').value = elemData.data.borderOpacity || 100;
            document.getElementById('taskbar-shape-fill-color').value = elemData.data.fillColor || '#FFFFFF';
            document.getElementById('taskbar-shape-fill-opacity').value = elemData.data.fillOpacity || 100;
            document.getElementById('taskbar-shape-corner-radius').value = elemData.data.cornerRadius || 0;

            document.getElementById('taskbar-shape-fill-color').disabled = isLineShape;
            document.getElementById('taskbar-shape-fill-opacity').disabled = isLineShape;
            document.getElementById('taskbar-shape-corner-radius').disabled = isLineShape;
            
            // Shadow controls for shapes
            const shadowEnabled = elemData.data.shadowEnabled || false;
            document.getElementById('taskbar-shape-shadow-toggle').classList.toggle('active', shadowEnabled);
            document.getElementById('taskbar-shape-shadow-angle').value = elemData.data.shadowAngle || '90';
            document.getElementById('taskbar-shape-shadow-distance').value = elemData.data.shadowDistance || '19';
            document.getElementById('taskbar-shape-shadow-blur').value = elemData.data.shadowBlur || '32';
            document.getElementById('taskbar-shape-shadow-color').value = elemData.data.shadowColor || '#000000';
            document.getElementById('taskbar-shape-shadow-opacity').value = elemData.data.shadowOpacity || 50;
            
            document.getElementById('taskbar-shape-shadow-angle').disabled = !shadowEnabled;
            document.getElementById('taskbar-shape-shadow-distance').disabled = !shadowEnabled;
            document.getElementById('taskbar-shape-shadow-blur').disabled = !shadowEnabled;
            document.getElementById('taskbar-shape-shadow-color').disabled = !shadowEnabled;
            document.getElementById('taskbar-shape-shadow-opacity').disabled = !shadowEnabled;
            
            // Enable/disable shape increment/decrement buttons for shadow controls
            document.querySelectorAll('.shape-decrement, .shape-increment').forEach(btn => {
                const targetId = btn.dataset.target;
                if (targetId && targetId.includes('shadow')) {
                    btn.disabled = !shadowEnabled;
                } else if (targetId) {
                    // Non-shadow shape buttons are generally enabled unless it's a line shape
                    if ((targetId.includes('fill') || targetId.includes('corner')) && isLineShape) {
                        btn.disabled = true;
                    } else {
                        btn.disabled = false;
                    }
                }
            });

            if (isLineShape) {
                document.getElementById('taskbar-shape-fill-color').disabled = true;
                document.getElementById('taskbar-shape-fill-opacity').disabled = true;
                document.getElementById('taskbar-shape-corner-radius').disabled = true;
            }
        }

        // Update active states for toggle buttons (text only)
        if (isTextElement) {
            const boldBtn = document.getElementById('taskbar-bold');
            const italicBtn = document.getElementById('taskbar-italic');
            const underlineBtn = document.getElementById('taskbar-underline');
            
            boldBtn.classList.toggle('active', elemData.data.bold);
            italicBtn.classList.toggle('active', elemData.data.italic);
            underlineBtn.classList.toggle('active', elemData.data.underline);

            // Update active states for alignment buttons
            const alignLeft = document.getElementById('taskbar-align-left');
            const alignCenter = document.getElementById('taskbar-align-center');
            const alignRight = document.getElementById('taskbar-align-right');
            
            alignLeft.classList.remove('active');
            alignCenter.classList.remove('active');
            alignRight.classList.remove('active');
            
            if (elemData.data.align === 'center') {
                alignCenter.classList.add('active');
            } else if (elemData.data.align === 'right') {
                alignRight.classList.add('active');
            } else {
                alignLeft.classList.add('active');
            }
        }
    },

    updateSelectedTextProperty(property, value) {
        console.log('updateSelectedTextProperty called', { property, value });
        
        if (!this.selectedElement) {
            console.log('No selected element');
            return;
        }
        
        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData) return;

        const isTextElement = elemData.type === 'text' || elemData.type === 'variable-text';
        const isImageElement = elemData.type === 'image' || elemData.type === 'variable-image';

        if (property === 'fontSize') {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'fontSize', value + 'px')) {
                console.log('Applied font size to selection only');
                // Don't extract text - leave the HTML intact
                return;
            }
            elemData.data.fontSize = value;
            this.selectedElement.style.fontSize = value + 'px';
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'fontSize', value + 'px');
        } else if (property === 'fontFamily') {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'fontFamily', value)) {
                console.log('Applied font family to selection only');
                // Don't extract text - leave the HTML intact
                return;
            }
            elemData.data.fontFamily = value;
            this.selectedElement.style.fontFamily = value;
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'fontFamily', value);
        } else if (property === 'color') {
            console.log('Color property update', { 
                isEditing: this.selectedElement.isEditing,
                selectedElement: this.selectedElement
            });
            
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyColorToSelection(this.selectedElement, value)) {
                console.log('Applied color to selection only');
                // Don't extract text - leave the HTML intact
                return; // Don't apply to entire element
            }
            
            console.log('Applying color to entire element');
            // Apply to entire element if no selection
            elemData.data.color = value;
            this.selectedElement.style.color = value;
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'color', value);
        } else if (property === 'fontWeight' && isTextElement) {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'fontWeight', value)) {
                console.log('Applied font weight to selection only');
                // Don't extract text - leave the HTML intact
                return;
            }
            const normalizedWeight = String(value);
            elemData.data.fontWeight = normalizedWeight;
            elemData.data.bold = parseInt(normalizedWeight, 10) >= 700;
            this.selectedElement.style.fontWeight = normalizedWeight;
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'fontWeight', normalizedWeight);
            document.getElementById('taskbar-bold').classList.toggle('active', elemData.data.bold);
        } else if (property === 'align') {
            elemData.data.align = value;
            this.selectedElement.style.textAlign = value;
            
            // Update button active states
            const alignLeft = document.getElementById('taskbar-align-left');
            const alignCenter = document.getElementById('taskbar-align-center');
            const alignRight = document.getElementById('taskbar-align-right');
            
            alignLeft.classList.remove('active');
            alignCenter.classList.remove('active');
            alignRight.classList.remove('active');
            
            if (value === 'center') {
                alignCenter.classList.add('active');
            } else if (value === 'right') {
                alignRight.classList.add('active');
            } else {
                alignLeft.classList.add('active');
            }
        } else if (property === 'opacity') {
            elemData.data.opacity = value;
            this.selectedElement.style.opacity = value / 100;
        } else if (property === 'letterSpacing' && isTextElement) {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'letterSpacing', value + 'px')) {
                console.log('Applied letter spacing to selection only');
                // Don't extract text - leave the HTML intact
                return;
            }
            elemData.data.letterSpacing = value;
            this.selectedElement.style.letterSpacing = value + 'px';
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'letterSpacing', value + 'px');
        } else if (property === 'lineHeight' && isTextElement) {
            console.log('lineHeight property detected, isEditing:', this.selectedElement.isEditing, 'hasSavedSelection:', !!this.savedTextSelection);
            // Check if element is in editing mode OR if we have a saved selection from earlier
            if ((this.selectedElement.isEditing || this.savedTextSelection) && this.applyStyleToSelection(this.selectedElement, 'lineHeight', value)) {
                console.log('Applied line height to selection only');
                // Reset height to auto so text box can reflow to fit new line-height
                this.selectedElement.style.height = 'auto';
                // Don't extract text - leave the HTML intact
                return;
            }
            console.log('lineHeight: applyStyleToSelection returned false or no selection available');
            // Line-height is selection-only, never applied at element level
            // If no active selection, changes are ignored
        } else if (property === 'shadowAngle') {
            elemData.data.shadowAngle = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shadow-angle').disabled = false;
                document.getElementById('taskbar-shadow-distance').disabled = false;
                document.getElementById('taskbar-shadow-blur').disabled = false;
                document.getElementById('taskbar-shadow-color').disabled = false;
                document.getElementById('taskbar-shadow-opacity').disabled = false;
            }
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        } else if (property === 'shadowDistance') {
            elemData.data.shadowDistance = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shadow-angle').disabled = false;
                document.getElementById('taskbar-shadow-distance').disabled = false;
                document.getElementById('taskbar-shadow-blur').disabled = false;
                document.getElementById('taskbar-shadow-color').disabled = false;
                document.getElementById('taskbar-shadow-opacity').disabled = false;
            }
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        } else if (property === 'shadowBlur') {
            elemData.data.shadowBlur = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shadow-angle').disabled = false;
                document.getElementById('taskbar-shadow-distance').disabled = false;
                document.getElementById('taskbar-shadow-blur').disabled = false;
                document.getElementById('taskbar-shadow-color').disabled = false;
                document.getElementById('taskbar-shadow-opacity').disabled = false;
            }
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        } else if (property === 'shadowColor') {
            elemData.data.shadowColor = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shadow-angle').disabled = false;
                document.getElementById('taskbar-shadow-distance').disabled = false;
                document.getElementById('taskbar-shadow-blur').disabled = false;
                document.getElementById('taskbar-shadow-color').disabled = false;
                document.getElementById('taskbar-shadow-opacity').disabled = false;
            }
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        } else if (property === 'shadowOpacity') {
            elemData.data.shadowOpacity = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shadow-angle').disabled = false;
                document.getElementById('taskbar-shadow-distance').disabled = false;
                document.getElementById('taskbar-shadow-blur').disabled = false;
                document.getElementById('taskbar-shadow-color').disabled = false;
                document.getElementById('taskbar-shadow-opacity').disabled = false;
            }
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        }

        // Regenerate layer thumbnail
        const layer = this.layers.find(l => String(l.id) === String(elemData.id) || String(l.id) === String(elemData.id.replace('text-', '').replace('elem-', '')));
        if (layer) {
            const thumbnail = layer.domElement.querySelector('.layer-thumbnail');
            if (thumbnail) {
                this.generateThumbnail(this.selectedElement, thumbnail);
            }
        }
    },

    toggleSelectedTextProperty(property) {
        if (!this.selectedElement) return;
        
        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData) return;

        if (property === 'bold') {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'fontWeight', 'bold', true)) {
                console.log('Applied bold to selection only');
                return;
            }
            elemData.data.bold = !elemData.data.bold;
            const updatedWeight = elemData.data.bold ? '700' : '400';
            elemData.data.fontWeight = updatedWeight;
            this.selectedElement.style.fontWeight = updatedWeight;
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'fontWeight', updatedWeight);
            const fontWeightSelect = document.getElementById('taskbar-font-weight');
            if (fontWeightSelect) {
                fontWeightSelect.value = updatedWeight;
            }
            document.getElementById('taskbar-bold').classList.toggle('active', elemData.data.bold);
        } else if (property === 'italic') {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'fontStyle', 'italic', true)) {
                console.log('Applied italic to selection only');
                return;
            }
            elemData.data.italic = !elemData.data.italic;
            this.selectedElement.style.fontStyle = elemData.data.italic ? 'italic' : 'normal';
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'fontStyle', this.selectedElement.style.fontStyle);
            document.getElementById('taskbar-italic').classList.toggle('active', elemData.data.italic);
        } else if (property === 'underline') {
            // Check if element is in editing mode and has text selected
            if (this.selectedElement.isEditing && this.applyStyleToSelection(this.selectedElement, 'textDecoration', 'underline', true)) {
                console.log('Applied underline to selection only');
                return;
            }
            elemData.data.underline = !elemData.data.underline;
            this.selectedElement.style.textDecoration = elemData.data.underline ? 'underline' : 'none';
            this.applyStyleToInlineVariableTokens(this.selectedElement, 'textDecoration', this.selectedElement.style.textDecoration);
            document.getElementById('taskbar-underline').classList.toggle('active', elemData.data.underline);
        } else if (property === 'shadowEnabled') {
            elemData.data.shadowEnabled = !elemData.data.shadowEnabled;
            document.getElementById('taskbar-shadow-toggle').classList.toggle('active', elemData.data.shadowEnabled);
            
            // Enable/disable shadow controls
            const enabled = elemData.data.shadowEnabled;
            document.getElementById('taskbar-shadow-angle').disabled = !enabled;
            document.getElementById('taskbar-shadow-distance').disabled = !enabled;
            document.getElementById('taskbar-shadow-blur').disabled = !enabled;
            document.getElementById('taskbar-shadow-color').disabled = !enabled;
            document.getElementById('taskbar-shadow-opacity').disabled = !enabled;
            
            // Apply or remove shadow
            this.applyShadow(this.selectedElement, elemData.data, elemData.type);
        }

        // Regenerate layer thumbnail
        const layer = this.layers.find(l => String(l.id) === String(elemData.id) || String(l.id) === String(elemData.id.replace('text-', '').replace('elem-', '')));
        if (layer) {
            const thumbnail = layer.domElement.querySelector('.layer-thumbnail');
            if (thumbnail) {
                this.generateThumbnail(this.selectedElement, thumbnail);
            }
        }
    },

    applyShadow(element, data, elementType) {
        const isTextElement = elementType === 'text' || elementType === 'variable-text';
        const isImageElement = elementType === 'image' || elementType === 'variable-image';

        if (!data.shadowEnabled) {
            if (isTextElement) {
                element.style.textShadow = 'none';
            } else if (isImageElement) {
                element.style.filter = 'none';
            }
            return;
        }
        
        const angle = parseFloat(data.shadowAngle || 90);
        const distance = parseFloat(data.shadowDistance || 19);
        const blur = parseFloat(data.shadowBlur || 32);
        const color = data.shadowColor || '#000000';
        const opacity = parseFloat(data.shadowOpacity !== undefined ? data.shadowOpacity : 50) / 100;
        
        // Convert angle to radians and calculate x, y offsets
        const angleRad = (angle * Math.PI) / 180;
        const offsetX = Math.cos(angleRad) * distance;
        const offsetY = Math.sin(angleRad) * distance;
        
        // Create rgba color from hex and opacity
        const r = parseInt(color.substr(1, 2), 16);
        const g = parseInt(color.substr(3, 2), 16);
        const b = parseInt(color.substr(5, 2), 16);
        const shadowColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        
        if (isTextElement) {
            element.style.textShadow = `${offsetX}px ${offsetY}px ${blur}px ${shadowColor}`;
        } else if (isImageElement) {
            // For images, use CSS filter drop-shadow
            const filterValue = `drop-shadow(${offsetX}px ${offsetY}px ${blur}px ${shadowColor})`;
            element.style.filter = filterValue;
        }
    },

    // Legacy method for backward compatibility
    applyTextShadow(element, data) {
        this.applyShadow(element, data, 'text');
    },

    async showPreview() {
        const modal = document.getElementById('preview-modal');

        const excelInput = document.getElementById('editor-stack-excel');
        const excelFile = excelInput?.files?.[0];

        if (window.XLSX && excelFile) {
            const readRows = () => new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const data = new Uint8Array(event.target.result);
                        const workbook = XLSX.read(data, { type: 'array' });
                        const sheetName = workbook.SheetNames[0];
                        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
                        resolve(rows);
                    } catch (error) {
                        reject(error);
                    }
                };
                reader.onerror = reject;
                reader.readAsArrayBuffer(excelFile);
            });

            try {
                const rows = await readRows();
                if (rows.length > 0) {
                    // Update variable elements with longest values for layout testing
                    this.updateVariableElementsWithLongestValues(rows);
                    
                    const bgColor = document.getElementById('editor-stack-bg-color')?.value || '#1B2F9F';
                    let bgImage = null;
                    const bgFileMode = document.getElementById('editor-stack-bg-file-radio')?.checked;
                    if (bgFileMode) {
                        const file = document.getElementById('editor-stack-bg-upload')?.files?.[0];
                        if (file) {
                            bgImage = await loadImageFromFile(file);
                        }
                    }

                    const dataUrl = await this.renderEditorTemplateForRow(rows[0], {
                        backgroundColor: bgColor,
                        backgroundImage: bgImage
                    });

                    const mergedPreviewCanvas = document.createElement('canvas');
                    mergedPreviewCanvas.width = this.canvasWidth;
                    mergedPreviewCanvas.height = this.canvasHeight;
                    const mergedCtx = mergedPreviewCanvas.getContext('2d');

                    await new Promise((resolve, reject) => {
                        const img = new Image();
                        img.onload = () => {
                            mergedCtx.drawImage(img, 0, 0, this.canvasWidth, this.canvasHeight);
                            resolve();
                        };
                        img.onerror = reject;
                        img.src = dataUrl;
                    });

                    this.previewSlides = [mergedPreviewCanvas];
                    this.currentSlide = 0;
                    this.updateSlideDisplay();
                    modal.style.display = 'flex';
                    return;
                }
            } catch (error) {
                alert('Could not render merge-style preview: ' + error);
                return;
            }
        }

        // Fallback: normal on-canvas preview (when no Excel file is uploaded)
        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = this.canvasWidth;
        previewCanvas.height = this.canvasHeight;
        const ctx = previewCanvas.getContext('2d');

        const bgLayerElem = this.canvas.querySelector('.canvas-background-layer');
        if (bgLayerElem) {
            const bgColor = bgLayerElem.style.backgroundColor || '#ffffff';
            ctx.fillStyle = bgColor;
            ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

            if (bgLayerElem.style.backgroundImage && bgLayerElem.style.backgroundImage !== 'none') {
                const bgImageUrl = bgLayerElem.style.backgroundImage.slice(5, -2);
                await new Promise((resolve) => {
                    const bgImage = new Image();
                    bgImage.onload = () => {
                        ctx.drawImage(bgImage, 0, 0, this.canvasWidth, this.canvasHeight);
                        resolve();
                    };
                    bgImage.onerror = () => resolve();
                    bgImage.src = bgImageUrl;
                });
            }
        }

        this.renderElementsToCanvas(ctx, previewCanvas);
        this.previewSlides = [previewCanvas];
        this.currentSlide = 0;
        this.updateSlideDisplay();
        modal.style.display = 'flex';
    },
    
    updateSlideDisplay() {
        const container = document.getElementById('preview-canvas-container');
        const counter = document.getElementById('preview-slide-counter');
        const prevBtn = document.getElementById('preview-prev-btn');
        const nextBtn = document.getElementById('preview-next-btn');
        const thumbnails = document.getElementById('preview-thumbnails');
        
        if (!this.previewSlides.length) return;
        
        // Display current slide
        container.innerHTML = '';
        container.appendChild(this.previewSlides[this.currentSlide]);
        
        // Update counter
        counter.textContent = `${this.currentSlide + 1} / ${this.previewSlides.length}`;
        
        // Update button states
        prevBtn.disabled = this.currentSlide === 0;
        nextBtn.disabled = this.currentSlide === this.previewSlides.length - 1;
        
        // Update thumbnails
        thumbnails.innerHTML = '';
        this.previewSlides.forEach((slide, index) => {
            const thumb = document.createElement('div');
            thumb.className = 'preview-thumbnail' + (index === this.currentSlide ? ' active' : '');
            thumb.onclick = () => {
                this.currentSlide = index;
                this.updateSlideDisplay();
            };
            
            // Create mini canvas for thumbnail
            const thumbCanvas = document.createElement('canvas');
            thumbCanvas.width = 60;
            thumbCanvas.height = 80;
            const thumbCtx = thumbCanvas.getContext('2d');
            
            // Scale and draw the slide onto thumbnail
            const scale = Math.min(60 / slide.width, 80 / slide.height);
            const x = (60 - slide.width * scale) / 2;
            const y = (80 - slide.height * scale) / 2;
            thumbCtx.drawImage(slide, x, y, slide.width * scale, slide.height * scale);
            
            thumb.appendChild(thumbCanvas);
            thumbnails.appendChild(thumb);
        });
    },
    
    nextSlide() {
        if (this.currentSlide < this.previewSlides.length - 1) {
            this.currentSlide++;
            this.updateSlideDisplay();
        }
    },
    
    prevSlide() {
        if (this.currentSlide > 0) {
            this.currentSlide--;
            this.updateSlideDisplay();
        }
    },

    renderElementsToCanvas(ctx, canvas) {
        // Sort elements by z-index (layer order)
        const sortedElements = [...this.elements].sort((a, b) => {
            const aIndex = Array.from(this.canvas.children).indexOf(a.element);
            const bIndex = Array.from(this.canvas.children).indexOf(b.element);
            return aIndex - bIndex;
        });
        
        sortedElements.forEach(elem => {
            if (elem.type === 'text' || elem.type === 'variable-text') {
                ctx.save();
                
                const left = parseFloat(elem.element.style.left) || 0;
                const top = parseFloat(elem.element.style.top) || 0;
                const width = parseFloat(elem.element.style.width) || elem.element.offsetWidth || 200;
                const fontSize = parseFloat(elem.data.fontSize) || 24;
                const fontFamily = elem.data.fontFamily || 'Arial';
                const color = elem.data.color || '#000';
                const fontWeight = elem.data.fontWeight || (elem.data.bold ? '700' : '400');
                const italic = elem.data.italic ? 'italic' : 'normal';
                const align = elem.data.align || 'left';
                const opacity = elem.data.opacity !== undefined ? elem.data.opacity / 100 : 1;
                const letterSpacing = parseFloat(elem.data.letterSpacing) || 0;
                
                ctx.globalAlpha = opacity;
                ctx.font = `${italic} ${fontWeight} ${fontSize}px ${fontFamily}`;
                ctx.fillStyle = color;
                ctx.textAlign = align;
                ctx.textBaseline = 'top';
                
                // Use longest value if in preview mode, otherwise use current text
                let text = elem.data.text || '';
                if (this.showingLongestValues && elem.data.longestValue) {
                    text = elem.data.longestValue;
                }
                
                // Check if text has HTML with inline styles (variable tokens)
                const hasHTMLTags = /<[^>]+>/.test(text);
                // Use sensible default line height for both plain and HTML text
                const lineHeight = fontSize * 1.2;
                
                if (hasHTMLTags) {
                    // Parse styled HTML to preserve inline styles from variable tokens
                    const segments = this.parseStyledHTML(text);
                    
                    // Calculate base X position for alignment
                    const baseX = align === 'center' ? left + (width / 2) : (align === 'right' ? left + width : left);
                    
                    // Render with wrapping
                    this.renderStyledTextWrapped(ctx, segments, baseX, top, width, lineHeight, align, fontSize, fontFamily, fontWeight, italic, color, letterSpacing);
                } else {
                    // Plain text rendering (existing code)
                    const lines = text.split('\n');
                    
                    let yOffset = top;
                    lines.forEach(line => {
                        if (letterSpacing !== 0) {
                            // Manual letter spacing
                            const chars = line.split('');
                            let xPos = left;
                            if (align === 'center') {
                                const totalWidth = chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * letterSpacing;
                                xPos = left - totalWidth / 2;
                            } else if (align === 'right') {
                                const totalWidth = chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * letterSpacing;
                                xPos = left - totalWidth;
                            }
                            chars.forEach(char => {
                                ctx.fillText(char, xPos, yOffset);
                                xPos += ctx.measureText(char).width + letterSpacing;
                            });
                        } else {
                            let xPos = left;
                            if (align === 'center') {
                                xPos = left;
                            } else if (align === 'right') {
                                xPos = left;
                            }
                            ctx.fillText(line, xPos, yOffset);
                        }
                        yOffset += fontSize * 1.2;
                    });
                }
                
                ctx.restore();
            } else if (elem.type === 'image') {
                ctx.save();
                const left = parseFloat(elem.element.style.left) || 0;
                const top = parseFloat(elem.element.style.top) || 0;
                const width = elem.element.offsetWidth;
                const height = elem.element.offsetHeight;
                const img = elem.element.querySelector('img');

                if (img && img.complete && width > 0 && height > 0) {
                    ctx.drawImage(img, left, top, width, height);
                }
                ctx.restore();
            } else if (elem.type === 'variable-image') {
                // Draw placeholder for variable images
                ctx.save();
                const left = parseFloat(elem.element.style.left) || 0;
                const top = parseFloat(elem.element.style.top) || 0;
                const width = parseFloat(elem.data.width) || 200;
                const height = parseFloat(elem.data.height) || 200;
                
                ctx.fillStyle = '#e0e0e0';
                ctx.fillRect(left, top, width, height);
                ctx.strokeStyle = '#ff6b35';
                ctx.lineWidth = 3;
                ctx.setLineDash([10, 5]);
                ctx.strokeRect(left, top, width, height);
                ctx.setLineDash([]);
                
                ctx.fillStyle = '#ff6b35';
                ctx.font = 'bold 14px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`[${elem.data.variableName}]`, left + width / 2, top + height / 2);
                
                ctx.restore();
            } else if (elem.type === 'shape') {
                ctx.save();

                const left = parseFloat(elem.element.style.left) || 0;
                const top = parseFloat(elem.element.style.top) || 0;
                const width = elem.element.offsetWidth || parseFloat(elem.element.style.width) || 100;
                const height = elem.element.offsetHeight || parseFloat(elem.element.style.height) || 100;

                const shapeType = elem.shapeType || elem.data?.shapeType || elem.element?.dataset?.shapeType || 'square';
                const borderSize = parseFloat(elem.data?.borderSize || 2);
                const borderColor = elem.data?.borderColor || '#000000';
                const borderOpacity = parseFloat(elem.data?.borderOpacity ?? 100) / 100;
                const fillColor = elem.data?.fillColor || '#FFFFFF';
                const fillOpacity = parseFloat(elem.data?.fillOpacity ?? 100) / 100;
                const cornerRadius = parseFloat(elem.data?.cornerRadius || 0);
                const rotation = parseFloat(elem.data?.rotation || 0);

                if (rotation !== 0) {
                    const centerX = left + width / 2;
                    const centerY = top + height / 2;
                    ctx.translate(centerX, centerY);
                    ctx.rotate((rotation * Math.PI) / 180);
                    ctx.translate(-centerX, -centerY);
                }

                ctx.strokeStyle = this.hexToRgba(borderColor, borderOpacity);
                ctx.lineWidth = borderSize;
                ctx.fillStyle = this.hexToRgba(fillColor, fillOpacity);

                if (shapeType === 'line') {
                    ctx.beginPath();
                    ctx.lineCap = 'round';
                    ctx.moveTo(left, top + height / 2);
                    ctx.lineTo(left + width, top + height / 2);
                    ctx.stroke();
                } else if (shapeType === 'circle') {
                    ctx.beginPath();
                    ctx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                } else if (shapeType === 'triangle') {
                    ctx.beginPath();
                    ctx.moveTo(left + width / 2, top);
                    ctx.lineTo(left + width, top + height);
                    ctx.lineTo(left, top + height);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                } else if (shapeType === 'semicircle') {
                    ctx.beginPath();
                    ctx.ellipse(left + width / 2, top + height, width / 2, height, 0, Math.PI, 0, true);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                } else {
                    const radius = Math.max(0, Math.min(cornerRadius, Math.min(width, height) / 2));
                    if (ctx.roundRect) {
                        ctx.beginPath();
                        ctx.roundRect(left, top, width, height, radius);
                        ctx.fill();
                        ctx.stroke();
                    } else {
                        ctx.fillRect(left, top, width, height);
                        ctx.strokeRect(left, top, width, height);
                    }
                }

                ctx.restore();
            }
        });
    },

    closePreview() {
        const modal = document.getElementById('preview-modal');
        modal.style.display = 'none';
        const container = document.getElementById('preview-canvas-container');
        container.innerHTML = '';
        this.previewSlides = [];
        this.currentSlide = 0;
        // Keep variable elements showing the actual data so user can position them in the canvas
    },

    setZoom(zoomPercent, focalPoint = null) {
        const wrapper = document.getElementById('canvas-wrapper') || this.canvas.parentElement;
        const previousScale = wrapper ? this.getTotalScale(wrapper) : 1;
        const previousBase = wrapper ? this.getBaseOffset(previousScale, wrapper) : { x: 0, y: 0 };

        const safeZoom = Number.isFinite(zoomPercent) ? zoomPercent : 100;
        this.userZoom = Math.max(0.5, safeZoom / 100);

        if (wrapper && focalPoint && previousScale > 0) {
            const nextScale = this.getTotalScale(wrapper);
            const nextBase = this.getBaseOffset(nextScale, wrapper);

            const canvasX = (focalPoint.x - (previousBase.x + this.panX)) / previousScale;
            const canvasY = (focalPoint.y - (previousBase.y + this.panY)) / previousScale;

            this.panX = focalPoint.x - nextBase.x - canvasX * nextScale;
            this.panY = focalPoint.y - nextBase.y - canvasY * nextScale;
        }

        const zoomValue = document.getElementById('canvas-zoom-value');
        if (zoomValue) {
            zoomValue.textContent = `${Math.round(this.userZoom * 100)}%`;
        }
        this.updateCanvasSize();
    },

    handleCanvasWheelZoom(e) {
        // Canva-like zoom: hold Ctrl (or Cmd) and use mouse wheel
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();

        const zoomInput = document.getElementById('canvas-zoom');
        if (!zoomInput) return;

        const minZoom = parseInt(zoomInput.min || '50', 10);
        const maxZoom = parseInt(zoomInput.max || '250', 10);
        const step = parseInt(zoomInput.step || '5', 10) || 5;
        const current = parseInt(zoomInput.value || '100', 10);
        const delta = e.deltaY < 0 ? step : -step;
        const next = Math.max(minZoom, Math.min(maxZoom, current + delta));

        if (next !== current) {
            const wrapperRect = e.currentTarget.getBoundingClientRect();
            const focalPoint = {
                x: e.clientX - wrapperRect.left,
                y: e.clientY - wrapperRect.top
            };
            zoomInput.value = String(next);
            this.setZoom(next, focalPoint);
        }
    },

    startCanvasPan(e) {
        // middle mouse button press
        if (e.button !== 1) return;
        e.preventDefault();
        this.isPanning = true;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panStartOffsetX = this.panX;
        this.panStartOffsetY = this.panY;
        const wrapper = document.getElementById('canvas-wrapper') || this.canvas.parentElement;
        if (wrapper) {
            wrapper.classList.add('is-panning');
        }
    },

    handleCanvasPanMove(e) {
        if (!this.isPanning) return;
        e.preventDefault();
        this.panX = this.panStartOffsetX + (e.clientX - this.panStartX);
        this.panY = this.panStartOffsetY + (e.clientY - this.panStartY);
        this.updateCanvasSize();
    },

    endCanvasPan() {
        if (!this.isPanning) return;
        this.isPanning = false;
        const wrapper = document.getElementById('canvas-wrapper') || this.canvas.parentElement;
        if (wrapper) {
            wrapper.classList.remove('is-panning');
        }
    },

    getFitScale(wrapper) {
        const availableWidth = Math.max(100, wrapper.clientWidth - 20);
        const availableHeight = Math.max(100, Math.min(wrapper.clientHeight || window.innerHeight, window.innerHeight - 150));
        return Math.min(1, availableWidth / this.canvasWidth, availableHeight / this.canvasHeight);
    },

    getTotalScale(wrapper) {
        return this.getFitScale(wrapper) * this.userZoom;
    },

    getBaseOffset(scale, wrapper) {
        const scaledWidth = this.canvasWidth * scale;
        const scaledHeight = this.canvasHeight * scale;
        return {
            x: (wrapper.clientWidth - scaledWidth) / 2,
            y: (wrapper.clientHeight - scaledHeight) / 2
        };
    },
    
    changeCanvasSize(width, height) {
        this.canvasWidth = width;
        this.canvasHeight = height;
        document.getElementById('canvas-width').value = width;
        document.getElementById('canvas-height').value = height;
        this.updateCanvasSize();
        this.saveState();
    },
    
    updateCanvasSize() {
        // set the intrinsic size
        this.canvas.style.width = this.canvasWidth + 'px';
        this.canvas.style.height = this.canvasHeight + 'px';
        this.canvas.style.transformOrigin = 'top left';

        // try to fit the canvas inside its wrapper by scaling down if necessary
        const wrapper = document.getElementById('canvas-wrapper') || this.canvas.parentElement;
        if (wrapper) {
            const scale = this.getTotalScale(wrapper);
            const base = this.getBaseOffset(scale, wrapper);
            this.canvas.style.transform = `translate(${base.x + this.panX}px, ${base.y + this.panY}px) scale(${scale})`;
        } else {
            this.canvas.style.transform = 'scale(1)';
        }
    },

    ensureCanvasBackgroundLayer() {
        if (this.canvasBackgroundLayer && this.canvas.contains(this.canvasBackgroundLayer)) {
            return this.canvasBackgroundLayer;
        }
        const existing = this.canvas.querySelector('.canvas-background-layer');
        if (existing) {
            this.canvasBackgroundLayer = existing;
            return existing;
        }

        const layer = document.createElement('div');
        layer.className = 'canvas-background-layer';
        this.canvas.insertBefore(layer, this.canvas.firstChild);
        this.canvasBackgroundLayer = layer;
        return layer;
    },

    applyCanvasBackgroundColor() {
        const colorInput = document.getElementById('editor-stack-bg-color');
        if (!colorInput) return;
        const layer = this.ensureCanvasBackgroundLayer();
        layer.style.backgroundImage = 'none';
        layer.style.backgroundSize = 'cover';
        layer.style.backgroundPosition = 'center';
        layer.style.backgroundRepeat = 'no-repeat';
        layer.style.backgroundColor = colorInput.value || '#ffffff';
    },

    applyCanvasBackgroundSelection() {
        const fileMode = document.getElementById('editor-stack-bg-file-radio')?.checked;
        if (!fileMode) {
            this.applyCanvasBackgroundColor();
            return;
        }

        const fileInput = document.getElementById('editor-stack-bg-upload');
        const file = fileInput?.files?.[0];
        if (!file) {
            this.applyCanvasBackgroundColor();
            return;
        }

        const layer = this.ensureCanvasBackgroundLayer();
        const reader = new FileReader();
        reader.onload = () => {
            layer.style.backgroundColor = 'transparent';
            layer.style.backgroundImage = `url(${reader.result})`;
            layer.style.backgroundSize = 'cover';
            layer.style.backgroundPosition = 'center';
            layer.style.backgroundRepeat = 'no-repeat';
        };
        reader.readAsDataURL(file);
    },
    
    addTextBox() {
        const id = this.nextId++;
        const textBox = document.createElement('div');
        textBox.className = 'text-box';
        textBox.id = `text-${id}`;
        textBox.textContent = 'Double-click to edit';
        textBox.style.left = '50px';
        textBox.style.top = '50px';
        textBox.style.fontFamily = 'Supreme';
        textBox.style.color = '#000';
        textBox.style.fontWeight = 'normal';
        textBox.style.fontStyle = 'normal';
        textBox.style.textDecoration = 'none';
        textBox.style.textAlign = 'left';
        textBox.style.width = 'auto';
        textBox.style.height = 'auto';
        textBox.style.display = 'inline-block';
        textBox.style.minWidth = '1px';
        textBox.style.minHeight = '1px';
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        textBox.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(textBox);
        
        this.canvas.appendChild(textBox);
        const elemEntry = {
            id: `text-${id}`,
            type: 'text',
            element: textBox,
            data: {
                text: 'Double-click to edit',
                fontSize: '100',
                fontFamily: 'Supreme',
                color: '#000',
                bold: false,
                fontWeight: '400',
                italic: false,
                underline: false,
                align: 'left',
                opacity: 100,
                letterSpacing: 0,
                lineHeight: 1.2,
                rotation: 0,
                shadowEnabled: true,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        };
        this.elements.push(elemEntry);
        
        // Apply fontSize from data to element style
        textBox.style.fontSize = elemEntry.data.fontSize + 'px';
        
        this.addDragListeners(textBox, id);
        textBox.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            this.enableInlineEditing(textBox);
        });
        
        this.addLayer(id, 'Text', textBox, 'text');
        this.selectElement({target: textBox});
        this.saveState();
    },
    
    addImageUploadedImage(dataURL, id) {
        // Create wrapper container for image
        const imgContainer = document.createElement('div');
        imgContainer.className = 'editor-image';
        imgContainer.id = `image-${id}`;
        imgContainer.style.position = 'absolute';
        imgContainer.style.left = '50px';
        imgContainer.style.top = '50px';
        imgContainer.style.width = '150px';
        imgContainer.style.height = '150px';
        
        const imgEl = document.createElement('img');
        imgEl.src = dataURL;
        imgEl.style.width = '100%';
        imgEl.style.height = '100%';
        imgEl.style.display = 'block';
        imgEl.style.pointerEvents = 'none';
        imgEl.style.objectFit = 'contain';
        imgContainer.appendChild(imgEl);
        
        // Add rotation handle
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        imgContainer.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(imgContainer);
        
        this.canvas.appendChild(imgContainer);
        
        this.elements.push({
            id: `image-${id}`,
            type: 'image',
            element: imgContainer,
            imgElement: imgEl,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: { 
                src: dataURL, 
                width: 150,
                height: 150,
                opacity: 100,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });
        
        this.addDragListeners(imgContainer, id);
        this.addLayer(id, 'Image', imgContainer, 'image');
        this.selectElement({target: imgContainer});
        this.saveState();
    },
    
    triggerImageUpload() {
        document.getElementById('image-input').click();
    },
    
    handleImageUpload(e) {
        const files = e.target.files;
        Array.from(files).forEach(file => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const id = this.nextId++;
                this.addImageUploadedImage(ev.target.result, id);
            };
            reader.readAsDataURL(file);
        });
        e.target.value = '';
    },
    
    addDragListeners(element, id) {
        let isDragging = false;
        let isResizing = false;
        let isRotating = false;
        let resizeHandle = null;
        let startX, startY, startLeft, startTop, startWidth, startHeight;
        let startDistance, startFontSize, startRotation, centerX, centerY;

        // Add mousedown listeners to all resize handles
        const resizeHandles = element.querySelectorAll('.resize-handle');
        resizeHandles.forEach(handle => {
            handle.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                isResizing = true;
                resizeHandle = handle.dataset.position;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = element.offsetLeft;
                startTop = element.offsetTop;
                startWidth = element.offsetWidth;
                startHeight = element.offsetHeight;
                
                // Store font size for text elements and variable-image placeholders
                if (element.classList.contains('text-box')) {
                    startFontSize = parseFloat(element.style.fontSize) || 24;
                } else if (element.classList.contains('variable-image')) {
                    startFontSize = parseFloat(element.style.fontSize) || parseFloat(window.getComputedStyle(element).fontSize) || 32;
                }
                
                this.selectElement({target: element});
            });
        });
        
        element.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            
            // Skip dragging if element is being edited (inline editing mode)
            if (element.isEditing) {
                e.stopPropagation();
                return;
            }
            
            // Handle rotation handle
            if (e.target.classList.contains('rotation-handle')) {
                isRotating = true;
                startX = e.clientX;
                startY = e.clientY;
                const rect = element.getBoundingClientRect();
                centerX = rect.left + rect.width / 2;
                centerY = rect.top + rect.height / 2;
                
                const elemData = this.elements.find(el => el.element === element);
                startRotation = elemData?.data?.rotation || 0;
                
                this.selectElement({target: element});
                return;
            }
            
            // Handle resize handles
            if (e.target.classList.contains('resize-handle')) {
                return; // Already handled above
            }
            
            // Default: start dragging
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            startLeft = element.offsetLeft;
            startTop = element.offsetTop;
            this.selectElement({target: element});
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging && !isResizing && !isRotating) return;

            const wrapper = document.getElementById('canvas-wrapper') || this.canvas.parentElement;
            const zoomScale = wrapper ? this.getTotalScale(wrapper) : 1;
            
            if (isDragging) {
                const deltaX = (e.clientX - startX) / zoomScale;
                const deltaY = (e.clientY - startY) / zoomScale;
                let newLeft = startLeft + deltaX;
                let newTop = startTop + deltaY;
                
                // Apply magnetic snapping
                const snapped = this.applyMagneticSnap(element, newLeft, newTop);
                element.style.left = snapped.left + 'px';
                element.style.top = snapped.top + 'px';
                
                // Show alignment guides during drag
                this.showDragAlignmentGuides(element);
            }
            
            if (isRotating) {
                // Calculate angle from center to current mouse position
                const currentAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
                const startAngle = Math.atan2(startY - centerY, startX - centerX) * (180 / Math.PI);
                let angleDelta = currentAngle - startAngle;
                let newRotation = (startRotation + angleDelta) % 360;
                
                // Apply 45-degree snapping when Shift is held
                if (e.shiftKey) {
                    newRotation = Math.round(newRotation / 45) * 45;
                    this.showRotationSnapGuides(element, newRotation);
                } else {
                    this.clearAlignmentGuides();
                }
                
                // Apply rotation to element
                element.style.transform = `rotate(${newRotation}deg)`;
                
                // Update element data
                const elemData = this.elements.find(el => el.element === element);
                if (elemData?.data) {
                    elemData.data.rotation = Math.round(newRotation);
                }
            }
            
            if (isResizing) {
                const deltaX = (e.clientX - startX) / zoomScale;
                const deltaY = (e.clientY - startY) / zoomScale;
                const aspectRatio = startWidth / startHeight;
                
                // Check if element is a text box
                const isTextElement = element.classList.contains('text-box');
                
                if (isTextElement) {
                    // Text element resizing
                    const shouldScaleFontSize = e.shiftKey;
                    
                    if (shouldScaleFontSize) {
                        // Shift pressed: scale font size proportionally
                        let scaleFactor = 1;
                        
                        // Calculate scale factor based on diagonal resize for corner handles
                        if (['se', 'sw', 'ne', 'nw'].includes(resizeHandle)) {
                            const diagonal = Math.hypot(deltaX, deltaY);
                            const direction = (resizeHandle === 'se' || resizeHandle === 'ne') ? 
                                              (deltaX > 0 ? 1 : -1) : (deltaX < 0 ? 1 : -1);
                            scaleFactor = 1 + (diagonal * direction) / Math.max(startWidth, startHeight);
                        } else if (resizeHandle === 'e' || resizeHandle === 'w') {
                            // Horizontal resize
                            scaleFactor = (resizeHandle === 'e') ? 
                                         (startWidth + deltaX) / startWidth : 
                                         (startWidth - deltaX) / startWidth;
                        } else if (resizeHandle === 's' || resizeHandle === 'n') {
                            // Vertical resize
                            scaleFactor = (resizeHandle === 's') ? 
                                         (startHeight + deltaY) / startHeight : 
                                         (startHeight - deltaY) / startHeight;
                        }
                        
                        const nextFontSize = Math.max(8, Math.min(500, startFontSize * scaleFactor));
                        element.style.fontSize = nextFontSize + 'px';
                        element.style.width = 'auto';
                        element.style.height = 'auto';
                        
                        const elemData = this.elements.find(el => el.element === element);
                        if (elemData?.data) {
                            elemData.data.fontSize = String(Math.round(nextFontSize));
                            // Update the taskbar immediately to reflect the new font size
                            if (this.selectedElement === element) {
                                document.getElementById('taskbar-font-size').value = elemData.data.fontSize;
                            }
                        }
                    } else {
                        // No Shift: free-form resize (change width/height)
                        let newWidth = startWidth;
                        let newHeight = startHeight;
                        let newLeft = startLeft;
                        let newTop = startTop;
                        
                        if (resizeHandle === 'se') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                        } else if (resizeHandle === 'sw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                            newLeft = startLeft + (startWidth - newWidth);
                        } else if (resizeHandle === 'ne') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight - deltaY);
                            newTop = startTop + (startHeight - newHeight);
                        } else if (resizeHandle === 'nw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, startHeight - deltaY);
                            newLeft = startLeft + (startWidth - newWidth);
                            newTop = startTop + (startHeight - newHeight);
                        } else if (resizeHandle === 'e') {
                            newWidth = Math.max(20, startWidth + deltaX);
                        } else if (resizeHandle === 'w') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newLeft = startLeft + (startWidth - newWidth);
                        } else if (resizeHandle === 's') {
                            newHeight = Math.max(20, startHeight + deltaY);
                        } else if (resizeHandle === 'n') {
                            newHeight = Math.max(20, startHeight - deltaY);
                            newTop = startTop + (startHeight - newHeight);
                        }
                        
                        element.style.width = newWidth + 'px';
                        element.style.height = newHeight + 'px';
                        element.style.left = newLeft + 'px';
                        element.style.top = newTop + 'px';
                    }
                } else {
                    // Image and shape resize with 8 handles
                    let newWidth = startWidth;
                    let newHeight = startHeight;
                    let newLeft = startLeft;
                    let newTop = startTop;
                    
                    const shouldLockAspectRatio = e.shiftKey;
                    
                    if (shouldLockAspectRatio) {
                        // Shift pressed: maintain aspect ratio
                        // Corner handles: scale uniformly
                        if (resizeHandle === 'se') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, newWidth / aspectRatio);
                        } else if (resizeHandle === 'sw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, newWidth / aspectRatio);
                            newLeft = startLeft + (startWidth - newWidth);
                        } else if (resizeHandle === 'ne') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, newWidth / aspectRatio);
                            newTop = startTop + (startHeight - newHeight);
                        } else if (resizeHandle === 'nw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, newWidth / aspectRatio);
                            newLeft = startLeft + (startWidth - newWidth);
                            newTop = startTop + (startHeight - newHeight);
                        }
                        // Edge handles: scale maintaining aspect ratio
                        else if (resizeHandle === 'e' || resizeHandle === 'w') {
                            if (resizeHandle === 'e') {
                                newWidth = Math.max(20, startWidth + deltaX);
                            } else {
                                newWidth = Math.max(20, startWidth - deltaX);
                                newLeft = startLeft + (startWidth - newWidth);
                            }
                            newHeight = Math.max(20, newWidth / aspectRatio);
                        } else if (resizeHandle === 's' || resizeHandle === 'n') {
                            if (resizeHandle === 's') {
                                newHeight = Math.max(20, startHeight + deltaY);
                            } else {
                                newHeight = Math.max(20, startHeight - deltaY);
                                newTop = startTop + (startHeight - newHeight);
                            }
                            newWidth = Math.max(20, newHeight * aspectRatio);
                        }
                    } else {
                        // No Shift: free-form resize with distortion
                        // All handles can change both dimensions
                        if (resizeHandle === 'se') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                        } else if (resizeHandle === 'sw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                            newLeft = startLeft + (startWidth - newWidth);
                        } else if (resizeHandle === 'ne') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight - deltaY);
                            newTop = startTop + (startHeight - newHeight);
                        } else if (resizeHandle === 'nw') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, startHeight - deltaY);
                            newLeft = startLeft + (startWidth - newWidth);
                            newTop = startTop + (startHeight - newHeight);
                        }
                        // Edge handles: can also distort (change both dimensions)
                        else if (resizeHandle === 'e') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                        } else if (resizeHandle === 'w') {
                            newWidth = Math.max(20, startWidth - deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                            newLeft = startLeft + (startWidth - newWidth);
                        } else if (resizeHandle === 's') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight + deltaY);
                        } else if (resizeHandle === 'n') {
                            newWidth = Math.max(20, startWidth + deltaX);
                            newHeight = Math.max(20, startHeight - deltaY);
                            newTop = startTop + (startHeight - newHeight);
                        }
                    }
                    
                    element.style.width = newWidth + 'px';
                    element.style.height = newHeight + 'px';
                    element.style.left = newLeft + 'px';
                    element.style.top = newTop + 'px';

                    // Scale variable-image placeholder text with resize.
                    if (element.classList.contains('variable-image')) {
                        const widthScale = newWidth / Math.max(startWidth, 1);
                        const heightScale = newHeight / Math.max(startHeight, 1);
                        const scaleFactor = Math.min(widthScale, heightScale);
                        const baseFontSize = startFontSize || parseFloat(element.style.fontSize) || 32;
                        const nextFontSize = Math.max(10, Math.min(240, baseFontSize * scaleFactor));
                        element.style.fontSize = `${nextFontSize}px`;

                        const elemData = this.elements.find(el => el.element === element);
                        if (elemData?.data) {
                            elemData.data.fontSize = String(Math.round(nextFontSize));
                        }
                    }
                }
            }
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging || isResizing || isRotating) {
                this.clearAlignmentGuides();
                this.saveState();
            }
            isDragging = false;
            isResizing = false;
            isRotating = false;
            resizeHandle = null;
        });
    },
    
    handleKeyboardShortcuts(e) {
        const target = e.target;
        const isTypingContext = !!target && (
            target.isContentEditable ||
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT'
        );

        // Let native editing shortcuts work in inputs/contenteditable fields.
        if (isTypingContext) {
            return;
        }

        // Undo: Ctrl+Z or Cmd+Z
        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            this.undo();
            return;
        }
        
        // Redo: Ctrl+Y or Cmd+Shift+Z
        if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
            e.preventDefault();
            this.redo();
            return;
        }
        
        // Delete: Delete or Backspace (when element is selected)
        if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedElement) {
            e.preventDefault();
            this.deleteSelectedElement();
            return;
        }
    },
    
    deleteSelectedElement() {
        if (!this.selectedElement) return;
        
        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData) return;
        
        // Extract numeric ID from the element's full ID
        let numericId = elemData.id;
        if (numericId.includes('-')) {
            numericId = numericId.split('-').pop();
        }
        
        this.deleteElement(numericId, elemData.type);
        this.saveState();
    },
    
    selectElement(e) {
        e.stopPropagation?.();
        
        if (this.selectedElement) {
            this.selectedElement.classList.remove('selected');
        }
        
        // Find the closest parent element that is selectable
        let target = e.target.closest('.text-box, .editor-image, .editor-shape');
        
        if (target) {
            target.classList.add('selected');
            this.selectedElement = target;
            
            const elemData = this.elements.find(el => el.element === target);
            if (elemData) {
                this.updateLayerHighlight(elemData.id);
                this.updateTaskbarState();
            }
        } else {
            // Clicked on canvas background
            this.selectedElement = null;
            this.updateTaskbarState();
        }
    },
    
    editText(id) {
        const elem = this.elements.find(e => e.id === `text-${id}`);
        if (!elem) return;
        
        // Strip HTML tags if present (from inline styles) for plain text modal
        let text = elem.data.text;
        const hasHTMLTags = /<[^>]+>/.test(text);
        if (hasHTMLTags) {
            text = this.stripHTMLPreservingNewlines(text);
        }
        
        document.getElementById('text-editor-textarea').textContent = text;
        document.getElementById('font-size').value = elem.data.fontSize;
        document.getElementById('font-family').value = elem.data.fontFamily;
        document.getElementById('text-color').value = elem.data.color;
        document.getElementById('bold-check').checked = elem.data.bold;
        document.getElementById('italic-check').checked = elem.data.italic;
        document.getElementById('underline-check').checked = elem.data.underline;
        document.getElementById('text-align').value = elem.data.align;
        
        document.getElementById('text-editor-modal').dataset.editId = `text-${id}`;
        document.getElementById('text-editor-modal').dataset.isVariable = 'false';
        document.getElementById('text-editor-modal').style.display = 'flex';
    },
    
    saveTextEdit() {
        const editId = document.getElementById('text-editor-modal').dataset.editId;
        const isVariable = document.getElementById('text-editor-modal').dataset.isVariable === 'true';
        
        const elem = this.elements.find(e => {
            if (isVariable) {
                return e.id === editId && e.type === 'variable-text';
            } else {
                return e.id === `text-${editId}` || e.id === editId;
            }
        });
        if (!elem) return;
        
        const text = document.getElementById('text-editor-textarea').textContent;
        const fontSize = document.getElementById('font-size').value;
        const fontFamily = document.getElementById('font-family').value;
        const color = document.getElementById('text-color').value;
        const bold = document.getElementById('bold-check').checked;
        const italic = document.getElementById('italic-check').checked;
        const underline = document.getElementById('underline-check').checked;
        const align = document.getElementById('text-align').value;
        
        elem.data.text = text;
        elem.data.fontSize = fontSize;
        elem.data.fontFamily = fontFamily;
        elem.data.color = color;
        elem.data.bold = bold;
        elem.data.fontWeight = bold ? '700' : '400';
        elem.data.italic = italic;
        elem.data.underline = underline;
        elem.data.align = align;
        
        elem.element.textContent = text;
        elem.element.style.fontSize = fontSize + 'px';
        elem.element.style.fontFamily = fontFamily;
        elem.element.style.color = color;
        elem.element.style.fontWeight = elem.data.fontWeight;
        elem.element.style.fontStyle = italic ? 'italic' : 'normal';
        elem.element.style.textDecoration = underline ? 'underline' : 'none';
        elem.element.style.textAlign = align;

        // regenerate the layer thumbnail to reflect text changes
        const layer = this.layers.find(l => String(l.id) === String(editId));
        if (layer) {
            const thumbnail = layer.domElement.querySelector('.layer-thumbnail');
            if (thumbnail) {
                this.generateThumbnail(elem.element, thumbnail);
            }
        }
        
        this.closeTextModal();
        this.saveState();
    },
    
    editVariableText(id) {
        const elem = this.elements.find(e => e.id === id && e.type === 'variable-text');
        if (!elem) return;
        
        // Strip HTML tags if present (from inline styles) for plain text modal
        let text = elem.data.text;
        const hasHTMLTags = /<[^>]+>/.test(text);
        if (hasHTMLTags) {
            text = this.stripHTMLPreservingNewlines(text);
        }
        
        document.getElementById('text-editor-textarea').textContent = text;
        document.getElementById('font-size').value = elem.data.fontSize;
        document.getElementById('font-family').value = elem.data.fontFamily;
        document.getElementById('text-color').value = elem.data.color;
        document.getElementById('bold-check').checked = elem.data.bold;
        document.getElementById('italic-check').checked = elem.data.italic;
        document.getElementById('underline-check').checked = elem.data.underline;
        document.getElementById('text-align').value = elem.data.align;
        
        document.getElementById('text-editor-modal').dataset.editId = id;
        document.getElementById('text-editor-modal').dataset.isVariable = 'true';
        document.getElementById('text-editor-modal').style.display = 'flex';
    },
    
    closeTextModal() {
        document.getElementById('text-editor-modal').style.display = 'none';
        document.getElementById('text-editor-modal').dataset.editId = '';
        document.getElementById('text-editor-modal').dataset.isVariable = 'false';
    },

    normalizeFontFamilyName(fontFamilyValue) {
        if (!fontFamilyValue) return '';
        const first = String(fontFamilyValue)
            .replace(/!important/gi, '')
            .split(',')[0]
            .trim();
        return first.replace(/^['"]|['"]$/g, '').trim();
    },

    extractFontFamilyFromClipboardHtml(html) {
        if (!html) return '';

        const doc = new DOMParser().parseFromString(html, 'text/html');
        const candidates = [doc.body, ...doc.body.querySelectorAll('[style], font')];

        for (const node of candidates) {
            if (!node) continue;

            const styleAttr = node.getAttribute?.('style') || '';
            const styleMatch = styleAttr.match(/font-family\s*:\s*([^;]+)/i);
            if (styleMatch && styleMatch[1]) {
                const parsed = this.normalizeFontFamilyName(styleMatch[1]);
                if (parsed) return parsed;
            }

            const faceAttr = node.getAttribute?.('face');
            if (faceAttr) {
                const parsed = this.normalizeFontFamilyName(faceAttr);
                if (parsed) return parsed;
            }
        }

        return '';
    },

    getInlineTextClasses(classNameValue) {
        if (!classNameValue) return '';
        const classNames = String(classNameValue)
            .split(/\s+/)
            .map(cls => cls.trim())
            .filter(Boolean);

        // Keep only inline text-token classes, never structural editor classes.
        return classNames
            .filter(cls => cls === 'inline-variable-token' || cls.startsWith('inline-'))
            .join(' ');
    },

    sanitizeInlineCharacterSpanClasses(textBox) {
        if (!textBox) return;
        const spans = Array.from(textBox.querySelectorAll('span'));
        spans.forEach(span => {
            // Skip editor handles and non-text utility spans.
            if (span.classList.contains('resize-handle') || span.classList.contains('rotation-handle')) {
                return;
            }
            const sanitized = this.getInlineTextClasses(span.className || '');
            span.className = sanitized;
        });
    },

    getContainingVariableToken(node, textBox) {
        if (!node || !textBox) return null;
        const base = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (!base || !textBox.contains(base)) return null;

        const token = base.closest('.inline-variable-token');
        return token && textBox.contains(token) ? token : null;
    },

    applyStyleToInlineVariableTokens(textBox, styleProperty, styleValue) {
        if (!textBox) return false;
        const tokens = Array.from(textBox.querySelectorAll('.inline-variable-token'));
        if (tokens.length === 0) return false;

        tokens.forEach(token => {
            token.style[styleProperty] = styleValue;
        });
        return true;
    },
    
    normalizeToCharacterSpans(textBox) {
        // Save handles
        const handles = Array.from(textBox.querySelectorAll('.resize-handle, .rotation-handle'));
        handles.forEach(handle => handle.remove());
        
        // Process all text nodes and convert to character-level spans
        const processNode = (node, parentStyles = {}, parentClasses = '') => {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node.textContent;
                const fragment = document.createDocumentFragment();
                
                for (let i = 0; i < text.length; i++) {
                    const char = text[i];
                    const charSpan = document.createElement('span');
                    if (parentClasses) charSpan.className = parentClasses;
                    
                    // Apply inherited styles
                    Object.keys(parentStyles).forEach(prop => {
                        charSpan.style[prop] = parentStyles[prop];
                    });
                    
                    charSpan.textContent = char;
                    fragment.appendChild(charSpan);
                }
                
                return fragment;
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.classList.contains('resize-handle') || node.classList.contains('rotation-handle')) {
                    return null; // Skip handles
                }
                
                // Get styles from this element
                const styles = {};
                if (node.style && node.style.cssText) {
                    for (let i = 0; i < node.style.length; i++) {
                        const prop = node.style[i];
                        styles[prop] = node.style[prop];
                    }
                }
                
                // Merge with parent styles
                const mergedStyles = { ...parentStyles, ...styles };
                const classes = this.getInlineTextClasses(node.className || parentClasses);

                // Keep variable tokens as single atomic spans.
                if (node.classList.contains('inline-variable-token')) {
                    const tokenSpan = document.createElement('span');
                    tokenSpan.className = 'inline-variable-token';
                    Object.keys(mergedStyles).forEach(prop => {
                        tokenSpan.style[prop] = mergedStyles[prop];
                    });
                    tokenSpan.textContent = node.textContent || '';
                    return tokenSpan;
                }
                
                // Handle BR tags
                if (node.nodeName === 'BR') {
                    const br = document.createElement('br');
                    return br;
                }
                
                // Process child nodes
                const fragment = document.createDocumentFragment();
                Array.from(node.childNodes).forEach(child => {
                    const processed = processNode(child, mergedStyles, classes);
                    if (processed) {
                        fragment.appendChild(processed);
                    }
                });
                
                return fragment;
            }
            
            return null;
        };
        
        // Process all content
        const newContent = document.createDocumentFragment();
        Array.from(textBox.childNodes).forEach(child => {
            const processed = processNode(child);
            if (processed) {
                newContent.appendChild(processed);
            }
        });
        
        // Replace content
        textBox.innerHTML = '';
        textBox.appendChild(newContent);
        
        // Restore handles
        handles.forEach(handle => textBox.appendChild(handle));
    },
    
    enableInlineEditing(textBox) {
        // Mark element as editing to disable dragging
        textBox.isEditing = true;
        textBox.style.cursor = 'text';
        
        // Make the textbox editable
        textBox.contentEditable = 'true';
        textBox.style.userSelect = 'text';
        
        // Normalize content to character-level spans for fine-grained editing
        this.normalizeToCharacterSpans(textBox);
        this.sanitizeInlineCharacterSpanClasses(textBox);
        
        // Focus on the textbox
        textBox.focus();

        // Check if the element already has styled spans (from inline formatting)
        const hasStyledSpans = textBox.querySelector('span[style]') !== null;
        
        // Only apply variable highlighting if there are no styled spans
        // (to preserve custom formatting like font-size, color, etc.)
        if (!hasStyledSpans) {
            this.applyInlineVariableHighlighting(textBox, false);
        }
        
        // Select all text content (excluding resize and rotation handles)
        const range = document.createRange();
        const textNodes = Array.from(textBox.childNodes).filter(node => 
            node.nodeType === Node.TEXT_NODE
        );
        if (textNodes.length > 0) {
            range.setStart(textNodes[0], 0);
            const lastNode = textNodes[textNodes.length - 1];
            range.setEnd(lastNode, lastNode.length);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        }
        
        // Save when user clicks away (blur) or presses Escape/Enter
        const saveEdit = () => {
            // Don't exit editing mode if we're in the middle of color picking
            if (this.isColorPickerOpen) {
                console.log('Ignoring blur - color picker is open');
                return;
            }

            // Keep variable tokens as inline spans across blur/edit cycles.
            this.applyInlineVariableHighlighting(textBox, false);
            
            textBox.contentEditable = 'false';
            textBox.style.userSelect = 'none';
            textBox.style.cursor = 'move';
            textBox.isEditing = false;  // Enable dragging again
            
            // Update the data - get text content excluding handles
            const elemData = this.elements.find(e => e.element === textBox);
            if (elemData) {
                // Check if there are inline styled elements (spans with style attributes), line breaks, or variable tokens
                const hasInlineStyles = textBox.querySelector('span[style]') !== null;
                const hasVariableTokens = textBox.querySelector('.inline-variable-token') !== null;
                const hasLineBreaks = textBox.querySelector('br') !== null;
                
                if (hasInlineStyles || hasVariableTokens || hasLineBreaks) {
                    // Preserve HTML structure with inline styles and line breaks
                    const htmlContent = this.extractEditableHTML(textBox);
                    elemData.data.text = htmlContent;
                    if (elemData.data.originalTemplateText) {
                        elemData.data.originalTemplateText = htmlContent;
                    }
                    // Don't reset the content - it already has the correct HTML
                } else {
                    // No inline styles or line breaks - extract plain text
                    const textContent = this.extractEditableText(textBox);
                    elemData.data.text = textContent;
                    if (elemData.data.originalTemplateText) {
                        elemData.data.originalTemplateText = textContent;
                    }
                    this.setTextContentPreserveHandles(textBox, textContent);
                }
                
                // Update layer thumbnail
                const layer = this.layers.find(l => String(l.id) === String(elemData.id) || String(l.id) === String(elemData.id.replace('text-', '').replace('elem-', '')));
                if (layer) {
                    const thumbnail = layer.domElement.querySelector('.layer-thumbnail');
                    if (thumbnail) {
                        this.generateThumbnail(textBox, thumbnail);
                    }
                }
            }

            this.saveState();
            
            // Remove event listeners
            textBox.removeEventListener('blur', saveEdit);
            textBox.removeEventListener('keydown', escapeHandler);
            textBox.removeEventListener('keydown', enterHandler);
            textBox.removeEventListener('paste', pasteHandler);
            textBox.removeEventListener('input', inputHandler);
        };
        
        const escapeHandler = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                textBox.blur();
            }
        };

        const enterHandler = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                
                // Insert a line break using the execCommand, which handles it properly
                // for contenteditable elements
                document.execCommand('insertLineBreak', false, null);
                
                // Re-apply variable highlighting after inserting line break
                requestAnimationFrame(() => this.applyInlineVariableHighlighting(textBox));
            }
        };

        const pasteHandler = (e) => {
            const html = e.clipboardData?.getData('text/html') || '';
            const pastedFont = this.extractFontFamilyFromClipboardHtml(html);
            if (!pastedFont) return;

            const elemData = this.elements.find(el => el.element === textBox);
            textBox.style.fontFamily = pastedFont;
            if (elemData?.data) {
                elemData.data.fontFamily = pastedFont;
            }

            const fontSelect = document.getElementById('taskbar-font-family');
            if (fontSelect) {
                const hasOption = Array.from(fontSelect.options).some(option => option.value === pastedFont);
                if (hasOption) {
                    fontSelect.value = pastedFont;
                }
            }

            // Wait for pasted content to land before re-highlighting.
            requestAnimationFrame(() => this.applyInlineVariableHighlighting(textBox));
        };

        const inputHandler = () => {
            this.applyInlineVariableHighlighting(textBox);
        };
        
        // Keep blur listener persistent because blur can be temporarily ignored
        // while the color picker is open; saveEdit removes listeners on real exit.
        textBox.addEventListener('blur', saveEdit);
        textBox.addEventListener('keydown', escapeHandler);
        textBox.addEventListener('keydown', enterHandler);
        textBox.addEventListener('paste', pasteHandler);
        textBox.addEventListener('input', inputHandler);
    },

    extractEditableText(textBox) {
        return this.extractTextWithLineBreaks(textBox);
    },

    extractEditableHTML(textBox) {
        if (!textBox) return '';
        
        // Clone the textbox to manipulate without affecting the original
        const clone = textBox.cloneNode(true);
        
        // Remove handles from the clone
        clone.querySelectorAll('.resize-handle, .rotation-handle').forEach(handle => handle.remove());
        
        // Return the innerHTML which preserves inline styles
        return clone.innerHTML;
    },

    stripHTMLPreservingNewlines(html) {
        if (!html) return '';
        if (typeof html !== 'string') return String(html);
        
        // Create a temporary element to parse HTML
        const temp = document.createElement('div');
        temp.innerHTML = html;
        
        // Use extractTextWithLineBreaks to properly handle <br> and block elements
        return this.extractTextWithLineBreaks(temp);
    },

    parseStyledHTML(html) {
        if (!html) return [];
        
        const temp = document.createElement('div');
        temp.innerHTML = html;
        
        const segments = [];
        
        const walk = (node, inheritedStyles = {}) => {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node.textContent || '';
                // Include all text, even whitespace-only (needed for proper spacing)
                if (text.length > 0) {
                    segments.push({
                        text: text,
                        styles: { ...inheritedStyles }
                    });
                }
                return;
            }
            
            if (node.nodeType !== Node.ELEMENT_NODE) {
                return;
            }
            
            const element = node;
            
            // Skip handles
            if (element.classList?.contains('resize-handle') || element.classList?.contains('rotation-handle')) {
                return;
            }
            
            // Handle line breaks
            if (element.tagName === 'BR') {
                segments.push({ text: '\n', styles: {} });
                return;
            }
            
            // Extract inline styles from this element
            const styles = { ...inheritedStyles };
            if (element.style) {
                if (element.style.fontSize) styles.fontSize = element.style.fontSize;
                if (element.style.fontFamily) styles.fontFamily = element.style.fontFamily;
                if (element.style.fontWeight) styles.fontWeight = element.style.fontWeight;
                if (element.style.fontStyle) styles.fontStyle = element.style.fontStyle;
                if (element.style.color) styles.color = element.style.color;
                if (element.style.letterSpacing) styles.letterSpacing = element.style.letterSpacing;
                
                // Extract line-height (try element.style first, then parse from styleAttribute if needed)
                if (element.style.lineHeight && element.style.lineHeight !== 'normal') {
                    styles.lineHeight = element.style.lineHeight;
                    console.log('Extracted lineHeight from span.style:', { text: element.textContent, lineHeight: element.style.lineHeight });
                } else {
                    // Fallback: parse from style attribute directly
                    const styleAttr = element.getAttribute('style') || '';
                    const lhMatch = styleAttr.match(/line-height\s*:\s*([^;]+)/i);
                    if (lhMatch && lhMatch[1]) {
                        const lhValue = lhMatch[1].trim();
                        if (lhValue !== 'normal') {
                            styles.lineHeight = lhValue;
                            console.log('Extracted lineHeight from styleAttribute:', { text: element.textContent, lineHeight: lhValue });
                        }
                    }
                }
                
                if (element.style.textDecoration) styles.textDecoration = element.style.textDecoration;
            }
            
            // Walk children with inherited styles
            Array.from(element.childNodes).forEach(child => walk(child, styles));
        };
        
        Array.from(temp.childNodes).forEach(child => walk(child, {}));
        
        return segments;
    },

    renderStyledLine(ctx, segments, baseLeft, yOffset, align, baseFontSize, baseFontFamily, baseFontWeight, baseItalic, baseColor, baseLetterSpacing) {
        if (segments.length === 0) return;
        
        // Calculate total line width first for alignment
        let totalWidth = 0;
        segments.forEach(segment => {
            const segFontSize = segment.styles.fontSize ? parseFloat(segment.styles.fontSize) : baseFontSize;
            const segFontFamily = segment.styles.fontFamily || baseFontFamily;
            const segFontWeight = segment.styles.fontWeight || baseFontWeight;
            const segItalic = segment.styles.fontStyle || baseItalic;
            const segLetterSpacing = segment.styles.letterSpacing ? parseFloat(segment.styles.letterSpacing) : baseLetterSpacing;
            
            ctx.font = `${segItalic} ${segFontWeight} ${segFontSize}px ${segFontFamily}`;
            
            if (segLetterSpacing !== 0) {
                const chars = segment.text.split('');
                totalWidth += chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * segLetterSpacing;
            } else {
                totalWidth += ctx.measureText(segment.text).width;
            }
        });
        
        // Calculate starting position based on alignment
        let xPos = baseLeft;
        if (align === 'center') {
            xPos = baseLeft - totalWidth / 2;
        } else if (align === 'right') {
            xPos = baseLeft - totalWidth;
        }
        
        // Render each segment
        segments.forEach(segment => {
            const segFontSize = segment.styles.fontSize ? parseFloat(segment.styles.fontSize) : baseFontSize;
            const segFontFamily = segment.styles.fontFamily || baseFontFamily;
            const segFontWeight = segment.styles.fontWeight || baseFontWeight;
            const segItalic = segment.styles.fontStyle || baseItalic;
            const segColor = segment.styles.color || baseColor;
            const segLetterSpacing = segment.styles.letterSpacing ? parseFloat(segment.styles.letterSpacing) : baseLetterSpacing;
            
            ctx.font = `${segItalic} ${segFontWeight} ${segFontSize}px ${segFontFamily}`;
            ctx.fillStyle = segColor;
            
            if (segLetterSpacing !== 0) {
                const chars = segment.text.split('');
                chars.forEach(char => {
                    ctx.fillText(char, xPos, yOffset);
                    xPos += ctx.measureText(char).width + segLetterSpacing;
                });
            } else {
                ctx.fillText(segment.text, xPos, yOffset);
                xPos += ctx.measureText(segment.text).width;
            }
        });
    },

    renderStyledTextWrapped(ctx, segments, left, top, maxWidth, lineHeight, align, baseFontSize, baseFontFamily, baseFontWeight, baseItalic, baseColor, baseLetterSpacing) {
        if (segments.length === 0) return;

        const baseLineHeight = parseFloat(lineHeight) || (baseFontSize * 1.2);
        
        // Split segments into words while preserving styles
        const words = [];
        segments.forEach(segment => {
            if (segment.text === '\n' || segment.text === '') {
                if (segment.text === '\n') {
                    words.push({ text: '\n', styles: segment.styles, isNewline: true });
                }
                return;
            }
            
            // Split by spaces but keep track of them
            const parts = segment.text.split(' ');
            parts.forEach((part, idx) => {
                if (part) {
                    words.push({ text: part, styles: segment.styles, isNewline: false });
                }
                // Add space between words (but not after the last part)
                if (idx < parts.length - 1) {
                    words.push({ text: ' ', styles: segment.styles, isSpace: true });
                }
            });
        });
        
        // Helper function to measure word width
        const measureWord = (word) => {
            const wordFontSize = word.styles.fontSize ? parseFloat(word.styles.fontSize) : baseFontSize;
            const wordFontFamily = word.styles.fontFamily || baseFontFamily;
            const wordFontWeight = word.styles.fontWeight || baseFontWeight;
            const wordItalic = word.styles.fontStyle || baseItalic;
            const wordLetterSpacing = word.styles.letterSpacing ? parseFloat(word.styles.letterSpacing) : baseLetterSpacing;
            
            ctx.font = `${wordItalic} ${wordFontWeight} ${wordFontSize}px ${wordFontFamily}`;
            
            if (wordLetterSpacing !== 0) {
                const chars = word.text.split('');
                return chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + (chars.length - 1) * wordLetterSpacing;
            } else {
                return ctx.measureText(word.text).width;
            }
        };

        const getSegmentLineHeight = (segment) => {
            const segFontSize = segment.styles.fontSize ? parseFloat(segment.styles.fontSize) : baseFontSize;
            const rawLineHeight = segment.styles.lineHeight;
            if (!rawLineHeight) return baseLineHeight;

            const numeric = parseFloat(rawLineHeight);
            if (!Number.isFinite(numeric) || numeric <= 0) return baseLineHeight;

            if (String(rawLineHeight).includes('px')) {
                return numeric;
            }

            // Unitless line-height is a multiplier of the local font size.
            // Ensure segFontSize is a valid number
            const fontSize = Number.isFinite(segFontSize) ? segFontSize : baseFontSize;
            const result = fontSize * numeric;
            console.log('Line-height calculation:', { rawLineHeight, numeric, fontSize, result, baseFontSize });
            return result;
        };
        
        // Build lines by checking if words fit
        const lines = [];
        let currentLine = [];
        let currentLineWidth = 0;
        
        for (let i = 0; i < words.length; i++) {
            const word = words[i];
            
            // Handle explicit newlines
            if (word.isNewline) {
                if (currentLine.length > 0) {
                    lines.push(currentLine);
                    currentLine = [];
                    currentLineWidth = 0;
                } else {
                    lines.push([]); // Empty line
                }
                continue;
            }
            
            // Skip leading spaces on new lines
            if (word.isSpace && currentLine.length === 0) {
                continue;
            }
            
            const wordWidth = measureWord(word);
            
            // For spaces, just add them without checking
            if (word.isSpace) {
                currentLine.push(word);
                currentLineWidth += wordWidth;
                continue;
            }
            
            // For actual words, check if they fit
            if (currentLine.length === 0) {
                // First word on line always fits
                currentLine.push(word);
                currentLineWidth = wordWidth;
            } else {
                // Check if adding this word would exceed the width
                if (currentLineWidth + wordWidth > maxWidth) {
                    // Remove trailing spaces from current line
                    while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
                        const removedWord = currentLine.pop();
                        currentLineWidth -= measureWord(removedWord);
                    }
                    
                    // Push current line and start new line with this word
                    lines.push(currentLine);
                    currentLine = [word];
                    currentLineWidth = wordWidth;
                } else {
                    // Word fits, add it
                    currentLine.push(word);
                    currentLineWidth += wordWidth;
                }
            }
        }
        
        // Add remaining line
        if (currentLine.length > 0) {
            // Remove trailing spaces
            while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
                currentLine.pop();
            }
            if (currentLine.length > 0) {
                lines.push(currentLine);
            }
        }
        
        // Render each line
        let yOffset = top;
        lines.forEach(line => {
            if (line.length > 0) {
                this.renderStyledLine(ctx, line, left, yOffset, align, baseFontSize, baseFontFamily, baseFontWeight, baseItalic, baseColor, baseLetterSpacing);
            }
            // Use the maximum line-height from segments on this line; fallback to base if no segments
            let dynamicLineHeight;
            if (line.length > 0) {
                const segmentHeights = line.map(seg => getSegmentLineHeight(seg));
                // If all segments have explicit line-height, use the max; otherwise use base
                dynamicLineHeight = segmentHeights.length > 0 ? Math.max(...segmentHeights) : baseLineHeight;
            } else {
                dynamicLineHeight = baseLineHeight;
            }
            yOffset += dynamicLineHeight;
        });
    },

    extractTextWithLineBreaks(container) {
        if (!container) return '';

        const chunks = [];
        const appendNewline = () => {
            if (chunks.length === 0) return;
            const lastChunk = String(chunks[chunks.length - 1] || '');
            if (!lastChunk.endsWith('\n')) {
                chunks.push('\n');
            }
        };

        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                chunks.push(node.textContent || '');
                return;
            }

            if (node.nodeType !== Node.ELEMENT_NODE) {
                return;
            }

            const element = node;
            if (element.classList?.contains('resize-handle') || element.classList?.contains('rotation-handle')) {
                return;
            }

            if (element.tagName === 'BR') {
                chunks.push('\n');
                return;
            }

            const isBlockElement = /^(DIV|P|LI)$/.test(element.tagName);

            // In contenteditable fields, Enter commonly creates block nodes.
            // Add a newline before and after each block so visual line breaks
            // are preserved when converting DOM back to plain text.
            if (isBlockElement) {
                appendNewline();
            }

            Array.from(element.childNodes).forEach(walk);

            if (isBlockElement) {
                appendNewline();
            }
        };

        Array.from(container.childNodes).forEach(walk);
        return chunks.join('')
            .replace(/\u00A0/g, ' ')
            .replace(/\n$/, '');
    },

    setTextContentPreserveHandles(textBox, text) {
        if (!textBox) return;

        const handles = Array.from(textBox.querySelectorAll('.resize-handle, .rotation-handle'));
        handles.forEach(handle => handle.remove());

        // Check if text contains HTML tags (inline styles)
        const hasHTMLTags = /<[^>]+>/.test(text);
        
        if (hasHTMLTags) {
            // Use innerHTML to preserve inline styles
            textBox.innerHTML = String(text || '');
        } else {
            // Use textContent for plain text
            textBox.textContent = String(text || '');
        }

        handles.forEach(handle => textBox.appendChild(handle));
    },

    escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    getCaretTextOffset(container) {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return 0;

        const range = selection.getRangeAt(0);
        if (!container.contains(range.startContainer)) return 0;

        const preRange = range.cloneRange();
        preRange.selectNodeContents(container);
        preRange.setEnd(range.startContainer, range.startOffset);
        return preRange.toString().length;
    },

    setCaretTextOffset(container, offset) {
        const selection = window.getSelection();
        if (!selection) return;

        let remaining = Math.max(0, offset || 0);
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
        const range = document.createRange();
        let found = false;

        while (walker.nextNode()) {
            const node = walker.currentNode;
            const len = node.textContent.length;
            if (remaining <= len) {
                range.setStart(node, remaining);
                range.collapse(true);
                found = true;
                break;
            }
            remaining -= len;
        }

        if (!found) {
            range.selectNodeContents(container);
            range.collapse(false);
        }

        selection.removeAllRanges();
        selection.addRange(range);
    },

    setRangeFromOffsets(container, range, startOffset, endOffset) {
        // Reconstruct a range from text offset positions
        console.log('setRangeFromOffsets called', { startOffset, endOffset, containerText: container.textContent.substring(0, 50) });
        
        let currentOffset = 0;
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
        let startNode = null, startNodeOffset = 0;
        let endNode = null, endNodeOffset = 0;

        let node;
        while ((node = walker.nextNode())) {
            const nodeLength = node.textContent.length;
            const nodeEndOffset = currentOffset + nodeLength;
            
            console.log('Walking node', { 
                text: node.textContent, 
                currentOffset, 
                nodeLength, 
                nodeEndOffset,
                matchesStart: currentOffset <= startOffset && startOffset <= nodeEndOffset,
                matchesEnd: currentOffset <= endOffset && endOffset <= nodeEndOffset
            });

            if (!startNode && currentOffset <= startOffset && startOffset <= nodeEndOffset) {
                startNode = node;
                startNodeOffset = startOffset - currentOffset;
                console.log('Found startNode', { startNodeOffset });
            }

            if (!endNode && currentOffset <= endOffset && endOffset <= nodeEndOffset) {
                endNode = node;
                endNodeOffset = endOffset - currentOffset;
                console.log('Found endNode', { endNodeOffset });
            }

            if (startNode && endNode) {
                console.log('Both nodes found, breaking');
                break;
            }
            currentOffset = nodeEndOffset;
        }

        console.log('After walk', { hasStartNode: !!startNode, hasEndNode: !!endNode });
        
        if (startNode && endNode) {
            range.setStart(startNode, startNodeOffset);
            range.setEnd(endNode, endNodeOffset);
            console.log('Range reconstructed successfully');
        } else {
            console.error('Could not reconstruct range from offsets', { startNode, endNode });
            throw new Error('Could not reconstruct range from offsets');
        }
    },

    applyStyleToCharacters(textBox, range, styleProperty, styleValue) {
        // Repair malformed classes from older span generation before styling.
        this.sanitizeInlineCharacterSpanClasses(textBox);

        // Get all text nodes within the selection
        const startContainer = range.startContainer;
        const endContainer = range.endContainer;
        const startOffset = range.startOffset;
        const endOffset = range.endOffset;
        
        // Save caret position
        const caretOffset = this.getCaretTextOffset(textBox);
        
        // Collect all text nodes in the range
        const textNodesToProcess = [];
        
        if (startContainer === endContainer && startContainer.nodeType === Node.TEXT_NODE) {
            // Selection is within a single text node
            textNodesToProcess.push({
                node: startContainer,
                start: startOffset,
                end: endOffset
            });
        } else {
            // Selection spans multiple nodes
            const walker = document.createTreeWalker(
                range.commonAncestorContainer,
                NodeFilter.SHOW_TEXT,
                null
            );
            
            let currentNode;
            let started = false;
            
            while (currentNode = walker.nextNode()) {
                if (currentNode === startContainer) {
                    started = true;
                    textNodesToProcess.push({
                        node: currentNode,
                        start: startOffset,
                        end: currentNode.length
                    });
                } else if (started && currentNode === endContainer) {
                    textNodesToProcess.push({
                        node: currentNode,
                        start: 0,
                        end: endOffset
                    });
                    break;
                } else if (started) {
                    textNodesToProcess.push({
                        node: currentNode,
                        start: 0,
                        end: currentNode.length
                    });
                }
            }
        }
        
        // Process each text node, wrapping characters in individual spans
        const processedVariableTokens = new Set();
        textNodesToProcess.forEach(({ node, start, end }) => {
            const text = node.textContent;
            const parent = node.parentElement;

            const variableToken = this.getContainingVariableToken(node, textBox);
            if (variableToken) {
                // Variable token should always be styled as one unit.
                if (!processedVariableTokens.has(variableToken)) {
                    variableToken.style[styleProperty] = styleValue;
                    processedVariableTokens.add(variableToken);
                }
                return;
            }
            
            // Get existing styles from parent if it's a styled span
            const inheritedStyles = {};
            if (parent && parent.nodeName === 'SPAN' && parent.style.cssText) {
                // Copy all existing styles
                for (let i = 0; i < parent.style.length; i++) {
                    const prop = parent.style[i];
                    inheritedStyles[prop] = parent.style[prop];
                }
            }
            
            // Keep special classes like inline-variable-token
            const parentClasses = this.getInlineTextClasses(parent?.className || '');
            
            const fragment = document.createDocumentFragment();
            
            // Characters before selection (if any)
            if (start > 0) {
                const beforeText = text.substring(0, start);
                for (let i = 0; i < beforeText.length; i++) {
                    const char = beforeText[i];
                    const charSpan = document.createElement('span');
                    if (parentClasses) charSpan.className = parentClasses;
                    
                    // Apply inherited styles
                    Object.keys(inheritedStyles).forEach(prop => {
                        charSpan.style[prop] = inheritedStyles[prop];
                    });
                    
                    charSpan.textContent = char;
                    fragment.appendChild(charSpan);
                }
            }
            
            // Selected characters - apply new style
            const selectedText = text.substring(start, end);
            for (let i = 0; i < selectedText.length; i++) {
                const char = selectedText[i];
                const charSpan = document.createElement('span');
                if (parentClasses) charSpan.className = parentClasses;
                
                // Apply inherited styles
                Object.keys(inheritedStyles).forEach(prop => {
                    charSpan.style[prop] = inheritedStyles[prop];
                });
                
                // Apply new style
                charSpan.style[styleProperty] = styleValue;
                
                // If applying line-height and fontSize is not already set, get it from the text box
                if (styleProperty === 'lineHeight' && !inheritedStyles['fontSize'] && !charSpan.style.fontSize) {
                    const elemData = PostEditor.elements.find(e => e.element === textBox);
                    if (elemData && elemData.data.fontSize) {
                        charSpan.style.fontSize = elemData.data.fontSize + 'px';
                    }
                }
                
                charSpan.textContent = char;
                fragment.appendChild(charSpan);
            }
            
            // Characters after selection (if any)
            if (end < text.length) {
                const afterText = text.substring(end);
                for (let i = 0; i < afterText.length; i++) {
                    const char = afterText[i];
                    const charSpan = document.createElement('span');
                    if (parentClasses) charSpan.className = parentClasses;
                    
                    // Apply inherited styles
                    Object.keys(inheritedStyles).forEach(prop => {
                        charSpan.style[prop] = inheritedStyles[prop];
                    });
                    
                    charSpan.textContent = char;
                    fragment.appendChild(charSpan);
                }
            }
            
            // Replace the text node with character spans
            if (parent && parent !== textBox) {
                // If parent is a span, replace it entirely
                parent.parentNode.replaceChild(fragment, parent);
            } else {
                // If text node is direct child of textBox
                node.parentNode.replaceChild(fragment, node);
            }
        });
        
        // Restore caret position
        setTimeout(() => {
            this.setCaretTextOffset(textBox, caretOffset);
            textBox.focus();
        }, 0);
    },

    formatStyleToTitle(styleAttr) {
        if (!styleAttr) return '';
        
        // Parse style attribute and create readable title
        const styles = {};
        styleAttr.split(';').forEach(declaration => {
            const [property, value] = declaration.split(':').map(s => s.trim());
            if (property && value) {
                styles[property] = value;
            }
        });
        
        // Map CSS property names to readable labels
        const propertyLabels = {
            'font-size': 'Font Size',
            'color': 'Color',
            'font-weight': 'Font Weight',
            'font-style': 'Font Style',
            'text-decoration': 'Text Decoration',
            'line-height': 'Line Height',
            'letter-spacing': 'Letter Spacing',
            'opacity': 'Opacity'
        };
        
        return Object.entries(styles)
            .map(([prop, val]) => {
                const label = propertyLabels[prop] || prop;
                return `${label}: ${val}`;
            })
            .join(' | ');
    },

    applyInlineVariableHighlighting(textBox, preserveCaret = true) {
        if (!textBox || textBox.contentEditable !== 'true') return;

        const caretOffset = preserveCaret ? this.getCaretTextOffset(textBox) : null;
        
        // Check if there are any inline styled spans (character-level styles like line-height, fontSize, etc)
        const hasCharacterStyles = Array.from(textBox.querySelectorAll('span[style]')).some(span => 
            !span.classList.contains('inline-variable-token')
        );
        
        // If there are character-level styles, preserve the full HTML structure
        if (hasCharacterStyles) {
            // Just ensure variable tokens are properly classed and add titles
            textBox.querySelectorAll('span').forEach(span => {
                if (/^\$/.test(span.textContent)) {
                    span.classList.add('inline-variable-token');
                    const styleAttr = span.getAttribute('style');
                    if (styleAttr) {
                        span.setAttribute('title', this.formatStyleToTitle(styleAttr));
                    }
                }
            });
        } else {
            // Original logic: reconstruct HTML for plain text or variable-only content
            // Save existing variable token styles before regenerating
            const variableStyles = {};
            textBox.querySelectorAll('.inline-variable-token').forEach(span => {
                const varName = span.textContent;
                if (span.style.cssText) {
                    variableStyles[varName] = span.getAttribute('style');
                }
            });

            const rawText = this.extractEditableText(textBox);
            
            // Create highlighted HTML with preserved styles for variables
            let highlightedHtml = this.escapeHtml(rawText)
                .replace(/\$[^\s]+/g, (match) => {
                    const styleAttr = variableStyles[match] ? ` style="${variableStyles[match]}"` : '';
                    const titleAttr = variableStyles[match] ? ` title="${this.formatStyleToTitle(variableStyles[match])}"` : '';
                    return `<span class="inline-variable-token"${styleAttr}${titleAttr}>${match}</span>`;
                })
                .replace(/\n/g, '<br>');

            const handles = Array.from(textBox.querySelectorAll('.resize-handle, .rotation-handle'));
            handles.forEach(handle => handle.remove());
            
            textBox.innerHTML = highlightedHtml;
            handles.forEach(handle => textBox.appendChild(handle));
        }

        if (preserveCaret) {
            this.setCaretTextOffset(textBox, caretOffset);
        }
    },
    
    applyColorToSelection(textBox, color) {
        console.log('applyColorToSelection called', { 
            hasSavedSelection: !!this.savedTextSelection, 
            isEditing: textBox.isEditing 
        });
        
        // Restore saved selection if available
        let range = null;
        if (this.savedTextSelection) {
            try {
                // Reconstruct range from saved data
                range = document.createRange();
                range.setStart(this.savedTextSelection.startContainer, this.savedTextSelection.startOffset);
                range.setEnd(this.savedTextSelection.endContainer, this.savedTextSelection.endOffset);
                
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            } catch (e) {
                console.error('Failed to restore saved selection:', e);
                this.savedTextSelection = null;
                return false;
            }
        } else {
            // Check if there's a current text selection
            const selection = window.getSelection();
            if (!selection || selection.rangeCount === 0) return false;
            range = selection.getRangeAt(0);
        }
        
        // Check if the selection is within our textBox
        if (!textBox.contains(range.commonAncestorContainer)) {
            return false;
        }
        
        // If no selection (collapsed) but cursor is inside a variable token, style just that token
        if (range.collapsed) {
            const token = this.getContainingVariableToken(range.startContainer, textBox);
            if (token) {
                token.style['color'] = color;
                console.log('Applied color to single variable token (cursor position)');
                return true;
            }
            return false; // No text selected and not in a variable token
        }
        
        try {
            // Apply color character-by-character
            this.applyStyleToCharacters(textBox, range, 'color', color);
            
            console.log('Color applied successfully to selection');
            return true;
        } catch (e) {
            console.error('Failed to apply color to selection:', e);
            return false;
        } finally {
            // Clear saved selection after use
            this.savedTextSelection = null;
        }
    },
    
    getTextContentFromElement(element) {
        return this.extractTextWithLineBreaks(element);
    },
    
    saveCurrentSelection() {
        // Save the current text selection if in editing mode
        if (this.selectedElement && this.selectedElement.isEditing) {
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0) {
                const range = selection.getRangeAt(0);
                const textBox = this.selectedElement;
                
                // Convert DOM range to text offset positions (more stable across DOM mutations)
                const preRange = range.cloneRange();
                preRange.selectNodeContents(textBox);
                preRange.setEnd(range.startContainer, range.startOffset);
                const startOffset = preRange.toString().length;
                
                preRange.setEnd(range.endContainer, range.endOffset);
                const endOffset = preRange.toString().length;
                
                // Save selection as offset positions instead of DOM references
                this.savedTextSelection = {
                    startOffset,
                    endOffset,
                    element: this.selectedElement
                };
                console.log('Saved selection as offsets:', { startOffset, endOffset });
            }
        }
    },
    
    applyStyleToSelection(textBox, styleProperty, styleValue, isToggle = false) {
        console.log('applyStyleToSelection called', { 
            styleProperty, 
            styleValue,
            hasSavedSelection: !!this.savedTextSelection, 
            isEditing: textBox.isEditing 
        });
        
        // Restore saved selection if available
        let range = null;
        if (this.savedTextSelection && this.savedTextSelection.startOffset !== undefined) {
            try {
                // Reconstruct range from saved text offset positions
                range = document.createRange();
                this.setRangeFromOffsets(textBox, range, this.savedTextSelection.startOffset, this.savedTextSelection.endOffset);
                
                console.log('Reconstructed selection from offsets', { 
                    collapsed: range.collapsed,
                    startOffset: this.savedTextSelection.startOffset,
                    endOffset: this.savedTextSelection.endOffset
                });
                
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            } catch (e) {
                console.error('Failed to restore saved selection:', e);
                this.savedTextSelection = null;
                return false;
            }
        } else {
            // Check if there's a current text selection
            const selection = window.getSelection();
            console.log('Checking current selection', { 
                hasSelection: !!selection, 
                rangeCount: selection?.rangeCount 
            });
            if (!selection || selection.rangeCount === 0) return false;
            range = selection.getRangeAt(0);
        }
        
        console.log('Range check', { 
            hasRange: !!range, 
            collapsed: range?.collapsed
        });
        
        // Check if the selection is within our textBox
        if (!textBox.contains(range.commonAncestorContainer)) {
            console.log('Selection not within textBox, returning false');
            return false;
        }
        
        // If no selection (collapsed) but cursor is inside a variable token, style just that token
        if (range.collapsed) {
            const token = this.getContainingVariableToken(range.startContainer, textBox);
            if (token) {
                let nextStyleValue = styleValue;
                if (isToggle) {
                    const currentInline = token.style[styleProperty] || window.getComputedStyle(token)[styleProperty] || '';
                    const shouldTurnOff = this.isStyleActive(styleProperty, styleValue, currentInline);
                    nextStyleValue = shouldTurnOff ? this.getToggleOffStyleValue(styleProperty) : styleValue;
                }
                token.style[styleProperty] = nextStyleValue;
                console.log('Applied style to single variable token (cursor position)', {styleProperty, styleValue: nextStyleValue});
                return true;
            }
            console.log('Range is collapsed and not in variable token, returning false');
            return false;
        }

        let finalStyleValue = styleValue;
        if (isToggle) {
            const shouldTurnOff = this.shouldToggleStyleOff(textBox, range, styleProperty, styleValue);
            finalStyleValue = shouldTurnOff ? this.getToggleOffStyleValue(styleProperty) : styleValue;
        }
        
        // If applying a saved selection and not in editing mode, temporarily enable it
        const wasEditing = textBox.isEditing;
        const needsEditMode = this.savedTextSelection && !wasEditing;
        if (needsEditMode) {
            console.log('Temporarily enabling editing mode for saved selection style application');
            textBox.contentEditable = 'true';
        }
        
        try {
            // Apply style character-by-character
            this.applyStyleToCharacters(textBox, range, styleProperty, finalStyleValue);
            
            console.log('Style applied successfully to selection');
            return true;
        } catch (e) {
            console.error('Failed to apply style to selection:', e);
            // Clear saved selection only on error
            this.savedTextSelection = null;
            return false;
        } finally {
            // Restore editing mode state if we temporarily changed it
            if (needsEditMode) {
                console.log('Restoring editing mode state');
                textBox.contentEditable = 'false';
            }
        }
    },
    
    checkIfHasStyle(element, styleProperty, styleValue) {
        if (!element || !element.style) return false;
        
        if (styleProperty === 'fontWeight') {
            return element.style.fontWeight === styleValue || element.style.fontWeight === '700' || element.style.fontWeight === 'bold';
        } else if (styleProperty === 'fontStyle') {
            return element.style.fontStyle === styleValue;
        } else if (styleProperty === 'textDecoration') {
            return element.style.textDecoration.includes(styleValue);
        }
        
        return false;
    },

    getToggleOffStyleValue(styleProperty) {
        if (styleProperty === 'fontWeight') return '400';
        if (styleProperty === 'fontStyle') return 'normal';
        if (styleProperty === 'textDecoration') return 'none';
        return '';
    },

    isStyleActive(styleProperty, styleValue, currentValue) {
        const normalizedCurrent = String(currentValue || '').toLowerCase();
        const normalizedTarget = String(styleValue || '').toLowerCase();

        if (styleProperty === 'fontWeight') {
            if (!normalizedCurrent) return false;
            if (normalizedCurrent === 'bold') return true;
            const weight = parseInt(normalizedCurrent, 10);
            return Number.isFinite(weight) ? weight >= 700 : false;
        }

        if (styleProperty === 'fontStyle') {
            return normalizedCurrent === normalizedTarget;
        }

        if (styleProperty === 'textDecoration') {
            if (!normalizedCurrent) return false;
            return normalizedCurrent.includes(normalizedTarget);
        }

        return normalizedCurrent === normalizedTarget;
    },

    shouldToggleStyleOff(textBox, range, styleProperty, styleValue) {
        if (!textBox || !range || !styleProperty) return false;

        const relevantNodes = [];
        const variableTokens = new Set();
        const root = range.commonAncestorContainer;

        const collectRelevantNode = (textNode) => {
            if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;
            if (!range.intersectsNode(textNode)) return;
            if (!textBox.contains(textNode)) return;
            if (!(textNode.textContent || '').length) return;

            const token = this.getContainingVariableToken(textNode, textBox);
            if (token) {
                variableTokens.add(token);
            } else {
                relevantNodes.push(textNode.parentElement || textBox);
            }
        };

        // TreeWalker does not include the root node itself, so handle text-root explicitly.
        if (root.nodeType === Node.TEXT_NODE) {
            collectRelevantNode(root);
        }

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            null
        );

        let node;
        while ((node = walker.nextNode())) {
            collectRelevantNode(node);
        }

        variableTokens.forEach(token => relevantNodes.push(token));
        if (relevantNodes.length === 0) return false;

        return relevantNodes.every((el) => {
            const inlineValue = el?.style?.[styleProperty] || '';
            if (inlineValue) {
                return this.isStyleActive(styleProperty, styleValue, inlineValue);
            }
            const computedValue = window.getComputedStyle(el)[styleProperty] || '';
            return this.isStyleActive(styleProperty, styleValue, computedValue);
        });
    },
    
    openVariableTextSelector() {
        document.getElementById('variable-selector-modal').style.display = 'flex';
    },
    
    closeVariableModal() {
        document.getElementById('variable-selector-modal').style.display = 'none';
    },
    
    toggleVariableHitboxes(show) {
        // Update the state
        this.showVariableHitboxes = show;
        
        // Toggle visibility of hitbox styling (borders and backgrounds) but keep text visible
        const variableTextBoxes = document.querySelectorAll('.variable-text-box');
        const variableImages = document.querySelectorAll('.variable-image');
        
        variableTextBoxes.forEach(box => {
            if (show) {
                box.style.borderStyle = 'dashed';
                box.style.backgroundColor = 'rgba(255, 107, 53, 0.1)';
                box.style.fontStyle = 'normal';
            } else {
                box.style.borderStyle = 'none';
                box.style.backgroundColor = 'transparent';
                box.style.fontStyle = 'normal';
            }
        });
        
        variableImages.forEach(img => {
            if (show) {
                img.style.borderStyle = 'dashed';
                img.style.background = '#e0e0e0';
                img.style.color = '#ff6b35';
                img.style.fontWeight = 'bold';
            } else {
                img.style.borderStyle = 'none';
                img.style.background = 'transparent';
                img.style.color = 'inherit';
                img.style.fontWeight = 'normal';
            }
        });
    },
    
    openCustomVariableInput() {
        document.getElementById('variable-custom-input-modal').style.display = 'flex';
        document.getElementById('custom-variable-input').value = '';
        document.getElementById('custom-variable-input').focus();
    },
    
    closeCustomVariableInput() {
        document.getElementById('variable-custom-input-modal').style.display = 'none';
    },
    
    confirmCustomVariable() {
        const customVar = document.getElementById('custom-variable-input').value.trim();
        if (!customVar) {
            alert('Please enter a variable name');
            return;
        }
        const formattedVar = customVar.startsWith('$') ? customVar : '$' + customVar;
        this.addVariableText(formattedVar);
        this.closeCustomVariableInput();
        this.closeVariableModal();
    },
    
    openVariableImageSelector() {
        document.getElementById('variable-image-selector-modal').style.display = 'flex';
    },
    
    closeVariableImageModal() {
        document.getElementById('variable-image-selector-modal').style.display = 'none';
    },
    
    openCustomImageVariableInput() {
        document.getElementById('variable-image-custom-input-modal').style.display = 'flex';
        document.getElementById('custom-image-variable-input').value = '';
        document.getElementById('custom-image-variable-input').focus();
    },
    
    closeCustomImageVariableInput() {
        document.getElementById('variable-image-custom-input-modal').style.display = 'none';
    },
    
    editVariableImageShadow(id) {
        const elem = this.elements.find(e => e.id === id && e.type === 'variable-image');
        if (!elem) return;
        
        const data = elem.data || {};
        document.getElementById('shadow-enable-check').checked = data.shadowEnabled || false;
        document.getElementById('shadow-size').value = data.shadowSize || 10;
        document.getElementById('shadow-blur').value = data.shadowBlur || 15;
        document.getElementById('shadow-color').value = data.shadowColor || '#000000';
        document.getElementById('shadow-opacity').value = data.shadowOpacity || 50;
        
        document.getElementById('shadow-editor-modal').dataset.editId = id;
        document.getElementById('shadow-editor-modal').style.display = 'flex';
    },
    
    saveShadowEdit() {
        const editId = document.getElementById('shadow-editor-modal').dataset.editId;
        const elem = this.elements.find(e => e.id === editId && e.type === 'variable-image');
        if (!elem) return;
        
        const shadowEnabled = document.getElementById('shadow-enable-check').checked;
        const shadowAngle = parseInt(document.getElementById('shadow-angle').value || 135, 10);
        const shadowDistance = parseInt(document.getElementById('shadow-distance').value || 5, 10);
        const shadowBlur = parseInt(document.getElementById('shadow-blur').value, 10);
        const shadowColor = document.getElementById('shadow-color').value;
        const shadowOpacity = parseInt(document.getElementById('shadow-opacity').value, 10);
        
        elem.data.shadowEnabled = shadowEnabled;
        elem.data.shadowAngle = shadowAngle;
        elem.data.shadowDistance = shadowDistance;
        elem.data.shadowBlur = shadowBlur;
        elem.data.shadowColor = shadowColor;
        elem.data.shadowOpacity = shadowOpacity;
        
        this.applyShadow(elem.element, elem.data, elem.type);
        this.closeShadowModal();
    },
    
    closeShadowModal() {
        document.getElementById('shadow-editor-modal').style.display = 'none';
        document.getElementById('shadow-editor-modal').dataset.editId = '';
    },
    
    confirmCustomImageVariable() {
        const customVar = document.getElementById('custom-image-variable-input').value.trim();
        if (!customVar) {
            alert('Please enter a variable name');
            return;
        }
        const formattedVar = customVar.startsWith('$') ? customVar : '$' + customVar;
        this.addVariableImage(formattedVar);
        this.closeCustomImageVariableInput();
        this.closeVariableImageModal();
    },
    
    addVariableText(variableName) {
        const id = String(this.nextId++);
        const textBox = document.createElement('div');
        textBox.className = 'text-box variable-text-box';
        textBox.id = `elem-${id}`;
        textBox.style.left = '50px';
        textBox.style.top = '50px';
        textBox.style.fontFamily = 'Supreme';
        textBox.style.color = '#002855';
        textBox.style.fontWeight = 'normal';
        textBox.style.fontStyle = 'normal';
        textBox.style.textDecoration = 'none';
        textBox.style.textAlign = 'left';
        textBox.style.width = 'auto';
        textBox.style.height = 'auto';
        textBox.style.display = 'inline-block';
        textBox.style.minWidth = '1px';
        textBox.style.minHeight = '1px';
        textBox.style.borderWidth = '2px';
        textBox.style.borderColor = '#ff6b35';
        textBox.style.borderStyle = this.showVariableHitboxes ? 'dashed' : 'none';
        textBox.style.backgroundColor = this.showVariableHitboxes ? 'rgba(255, 107, 53, 0.1)' : 'transparent';
        textBox.textContent = `[${variableName}]`;
        textBox.dataset.isVariable = 'true';
        textBox.dataset.variableName = variableName;
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        textBox.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(textBox);
        
        this.canvas.appendChild(textBox);
        const elemEntry = {
            id,
            type: 'variable-text',
            element: textBox,
            data: {
                text: `[${variableName}]`,
                variableName: variableName,
                fontSize: '100',
                fontFamily: 'Supreme',
                color: '#002855',
                bold: false,
                fontWeight: '400',
                italic: false,
                underline: false,
                align: 'left',
                opacity: 100,
                letterSpacing: 0,
                lineHeight: 1.2,
                rotation: 0,
                shadowEnabled: true,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        };
        this.elements.push(elemEntry);
        
        // Apply fontSize from data to element style
        textBox.style.fontSize = elemEntry.data.fontSize + 'px';
        
        this.addLayer(id, `Variable: ${variableName}`, textBox, 'variable-text');
        this.addDragListeners(textBox, id);
        textBox.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            this.enableInlineEditing(textBox);
        });
        this.closeVariableModal();
        this.saveState();
    },
    
    addVariableImage(variableName) {
        const finalVar = variableName;
        
        const id = String(this.nextId++);
        const imgEl = document.createElement('div');
        imgEl.className = 'editor-image variable-image';
        imgEl.id = `elem-${id}`;
        imgEl.style.left = '100px';
        imgEl.style.top = '100px';
        imgEl.style.width = '200px';
        imgEl.style.height = '200px';
        imgEl.style.background = '#e0e0e0';
        imgEl.style.borderWidth = '3px';
        imgEl.style.borderColor = '#ff6b35';
        imgEl.style.borderStyle = this.showVariableHitboxes ? 'dashed' : 'none';
        imgEl.style.display = 'flex';
        imgEl.style.backgroundColor = this.showVariableHitboxes ? '#e0e0e0' : 'transparent';
        imgEl.style.alignItems = 'center';
        imgEl.style.justifyContent = 'center';
        imgEl.style.fontSize = '32px';
        imgEl.style.color = this.showVariableHitboxes ? '#ff6b35' : 'inherit';
        imgEl.style.fontWeight = this.showVariableHitboxes ? 'bold' : 'normal';
        imgEl.style.position = 'absolute';
        imgEl.style.filter = 'none';
        imgEl.textContent = `[${finalVar}]`;
        imgEl.dataset.isVariable = 'true';
        imgEl.dataset.variableName = finalVar;
        
        // Add rotation handle
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        imgEl.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(imgEl);
        
        this.canvas.appendChild(imgEl);
        this.elements.push({
            id, 
            type: 'variable-image', 
            element: imgEl,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                variableName: finalVar, 
                width: '200', 
                height: '200',
                fontSize: '32',
                opacity: 100,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });
        
        this.addLayer(id, `Image: ${finalVar}`, imgEl, 'variable-image');
        this.addDragListeners(imgEl, id);
        imgEl.addEventListener('dblclick', () => this.editVariableImageShadow(id));
        this.closeVariableImageModal();
        this.saveState();
    },
    
    addLayer(id, label, element, type) {
        const layerItem = document.createElement('div');
        layerItem.className = 'layer-item';
        layerItem.id = `layer-${id}`;
        layerItem.draggable = true;
        
        // Thumbnail
        const thumbnail = document.createElement('img');
        thumbnail.className = 'layer-thumbnail';
        thumbnail.alt = label;
        this.generateThumbnail(element, thumbnail);
        layerItem.appendChild(thumbnail);
        
        // Content wrapper
        const content = document.createElement('div');
        content.className = 'layer-content';
        const labelSpan = document.createElement('span');
        labelSpan.className = 'layer-item-label';
        labelSpan.textContent = label;
        content.appendChild(labelSpan);
        layerItem.appendChild(content);
        
        // Buttons wrapper
        const buttons = document.createElement('div');
        buttons.className = 'layer-item-buttons';
        const upBtn = document.createElement('button');
        upBtn.className = 'layer-item-move layer-item-up';
        upBtn.title = 'Bring forward';
        upBtn.textContent = '▲';
        upBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.moveLayerUp(id);
        });
        buttons.appendChild(upBtn);

        const downBtn = document.createElement('button');
        downBtn.className = 'layer-item-move layer-item-down';
        downBtn.title = 'Send backward';
        downBtn.textContent = '▼';
        downBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.moveLayerDown(id);
        });
        buttons.appendChild(downBtn);

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'layer-item-delete';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deleteElement(id, type);
        });
        buttons.appendChild(deleteBtn);
        layerItem.appendChild(buttons);
        
        layerItem.addEventListener('click', () => {
            this.selectElement({target: element});
        });
        
        // Drag and drop for layer reordering
        layerItem.addEventListener('dragstart', (e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', id);
            layerItem.style.opacity = 0.5;
        });
        
        layerItem.addEventListener('dragend', () => {
            layerItem.style.opacity = 1;
        });
        
        layerItem.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        });
        
        layerItem.addEventListener('drop', (e) => {
            e.preventDefault();
            const draggedId = e.dataTransfer.getData('text/plain');
            this.reorderLayers(draggedId, id);
        });
        
        // Keep panel order top=foreground (newly added items are on top)
        this.layersList.insertBefore(layerItem, this.layersList.firstChild);
        this.layers.push({id, label, element, type, domElement: layerItem});
    },
    
    generateThumbnail(element, thumbnailImg) {
        if (element.classList.contains('editor-image')) {
            const imgElement = element.querySelector('img');
            if (imgElement) {
                thumbnailImg.src = imgElement.src;
            } else {
                // Variable image without actual image - create placeholder thumbnail
                const canvas = document.createElement('canvas');
                canvas.width = 40;
                canvas.height = 40;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#e0e0e0';
                ctx.fillRect(0, 0, 40, 40);
                ctx.strokeStyle = '#ff6b35';
                ctx.lineWidth = 2;
                ctx.setLineDash([3, 3]);
                ctx.strokeRect(2, 2, 36, 36);
                ctx.fillStyle = '#ff6b35';
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('IMG', 20, 20);
                thumbnailImg.src = canvas.toDataURL();
            }
        } else if (element.classList.contains('text-box')) {
            const canvas = document.createElement('canvas');
            canvas.width = 40;
            canvas.height = 40;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#f5f5f5';
            ctx.fillRect(0, 0, 40, 40);
            ctx.fillStyle = element.style.color || '#000';
            ctx.font = '10px Arial';
            ctx.textBaseline = 'middle';
            const textLines = element.textContent.split('\n').slice(0, 2);
            textLines.forEach((line, i) => {
                ctx.fillText(line.substring(0, 5), 3, 12 + i * 12);
            });
            ctx.strokeStyle = '#ddd';
            ctx.strokeRect(0, 0, 40, 40);
            thumbnailImg.src = canvas.toDataURL();
        } else if (element.classList.contains('editor-shape')) {
            // Create thumbnail canvas for shapes
            const canvas = document.createElement('canvas');
            canvas.width = 40;
            canvas.height = 40;
            const ctx = canvas.getContext('2d');
            
            // Background
            ctx.fillStyle = '#f5f5f5';
            ctx.fillRect(0, 0, 40, 40);
            
            // Get shape data
            const elemData = this.elements.find(el => el.element === element);
            const fillColor = elemData?.data?.fillColor || '#FFFFFF';
            const borderColor = elemData?.data?.borderColor || '#000000';
            const borderSize = elemData?.data?.borderSize || 2;
            const shapeType = element.dataset.shapeType || 'square';
            
            // Set fill and stroke
            ctx.fillStyle = fillColor;
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = borderSize;
            
            // Draw shape in center of canvas
            const centerX = 20;
            const centerY = 20;
            const size = 14;
            
            if (shapeType === 'circle') {
                ctx.beginPath();
                ctx.arc(centerX, centerY, size, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else if (shapeType === 'square') {
                ctx.fillRect(centerX - size, centerY - size, size * 2, size * 2);
                ctx.strokeRect(centerX - size, centerY - size, size * 2, size * 2);
            } else if (shapeType === 'triangle') {
                ctx.beginPath();
                ctx.moveTo(centerX, centerY - size);
                ctx.lineTo(centerX + size, centerY + size);
                ctx.lineTo(centerX - size, centerY + size);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            } else if (shapeType === 'semicircle') {
                ctx.beginPath();
                ctx.arc(centerX, centerY, size, 0, Math.PI);
                ctx.lineTo(centerX - size, centerY);
                ctx.fill();
                ctx.stroke();
            } else if (shapeType === 'line') {
                ctx.beginPath();
                ctx.lineWidth = Math.max(2, borderSize);
                ctx.lineCap = 'round';
                ctx.moveTo(centerX - size, centerY);
                ctx.lineTo(centerX + size, centerY);
                ctx.stroke();
            }
            
            // Border
            ctx.strokeStyle = '#ddd';
            ctx.strokeRect(0, 0, 40, 40);
            
            thumbnailImg.src = canvas.toDataURL();
        }
    },
    
    showAlignmentGuides(e) {
        if (!this.selectedElement) return;
        
        const guides = this.canvas.querySelector('.alignment-guides');
        if (guides) guides.remove();
        
        const selectedRect = this.selectedElement.getBoundingClientRect();
        const canvasRect = this.canvas.getBoundingClientRect();
        
        const alignmentThreshold = 10;
        const guideContainer = document.createElement('div');
        guideContainer.className = 'alignment-guides';
        
        const otherElements = this.elements.filter(el => el.element !== this.selectedElement);
        
        otherElements.forEach(other => {
            const otherRect = other.element.getBoundingClientRect();
            
            const leftDiff = Math.abs(selectedRect.left - otherRect.left);
            const rightDiff = Math.abs(selectedRect.right - otherRect.right);
            const centerXDiff = Math.abs(selectedRect.left + selectedRect.width / 2 - (otherRect.left + otherRect.width / 2));
            
            if (leftDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line vertical';
                guide.style.left = (selectedRect.left - canvasRect.left) + 'px';
                guide.style.height = Math.max(selectedRect.height, otherRect.height) + 'px';
                guideContainer.appendChild(guide);
            }
            
            if (rightDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line vertical';
                guide.style.left = (selectedRect.right - canvasRect.left) + 'px';
                guide.style.height = Math.max(selectedRect.height, otherRect.height) + 'px';
                guideContainer.appendChild(guide);
            }
            
            if (centerXDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line vertical';
                guide.style.left = (selectedRect.left + selectedRect.width / 2 - canvasRect.left) + 'px';
                guide.style.height = Math.max(selectedRect.height, otherRect.height) + 'px';
                const label = document.createElement('span');
                label.className = 'guide-label';
                label.textContent = 'CENTER';
                label.style.top = '5px';
                label.style.left = (selectedRect.left + selectedRect.width / 2 - canvasRect.left + 5) + 'px';
                guideContainer.appendChild(label);
                guideContainer.appendChild(guide);
            }
            
            const topDiff = Math.abs(selectedRect.top - otherRect.top);
            const bottomDiff = Math.abs(selectedRect.bottom - otherRect.bottom);
            const centerYDiff = Math.abs(selectedRect.top + selectedRect.height / 2 - (otherRect.top + otherRect.height / 2));
            
            if (topDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line horizontal';
                guide.style.top = (selectedRect.top - canvasRect.top) + 'px';
                guide.style.width = Math.max(selectedRect.width, otherRect.width) + 'px';
                guideContainer.appendChild(guide);
            }
            
            if (bottomDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line horizontal';
                guide.style.top = (selectedRect.bottom - canvasRect.top) + 'px';
                guide.style.width = Math.max(selectedRect.width, otherRect.width) + 'px';
                guideContainer.appendChild(guide);
            }
            
            if (centerYDiff < alignmentThreshold) {
                const guide = document.createElement('div');
                guide.className = 'guide-line horizontal';
                guide.style.top = (selectedRect.top + selectedRect.height / 2 - canvasRect.top) + 'px';
                guide.style.width = Math.max(selectedRect.width, otherRect.width) + 'px';
                const label = document.createElement('span');
                label.className = 'guide-label';
                label.textContent = 'CENTER';
                label.style.left = '5px';
                label.style.top = (selectedRect.top + selectedRect.height / 2 - canvasRect.top + 5) + 'px';
                guideContainer.appendChild(label);
                guideContainer.appendChild(guide);
            }
        });
        
        if (guideContainer.children.length > 0) {
            this.canvas.appendChild(guideContainer);
        }
    },
    
    clearAlignmentGuides() {
        const guides = this.canvas.querySelector('.alignment-guides');
        if (guides) guides.remove();
    },

    showRotationSnapGuides(element, snappedRotation) {
        const existingGuides = this.canvas.querySelector('.alignment-guides');
        if (existingGuides) existingGuides.remove();

        const canvasRect = this.canvas.getBoundingClientRect();
        const elementRect = element.getBoundingClientRect();
        const centerX = elementRect.left + elementRect.width / 2 - canvasRect.left;
        const centerY = elementRect.top + elementRect.height / 2 - canvasRect.top;

        const guideContainer = document.createElement('div');
        guideContainer.className = 'alignment-guides';

        const guideLength = Math.max(this.canvasWidth, this.canvasHeight) * 1.6;

        const angleLine = document.createElement('div');
        angleLine.className = 'guide-line rotation-angle';
        angleLine.style.width = `${guideLength}px`;
        angleLine.style.left = `${centerX}px`;
        angleLine.style.top = `${centerY}px`;
        angleLine.style.transform = `translate(-50%, -50%) rotate(${snappedRotation}deg)`;

        const perpendicularLine = document.createElement('div');
        perpendicularLine.className = 'guide-line rotation-angle secondary';
        perpendicularLine.style.width = `${guideLength}px`;
        perpendicularLine.style.left = `${centerX}px`;
        perpendicularLine.style.top = `${centerY}px`;
        perpendicularLine.style.transform = `translate(-50%, -50%) rotate(${snappedRotation + 90}deg)`;

        const label = document.createElement('span');
        label.className = 'guide-label rotation-snap-label';
        label.textContent = `SNAP ${Math.round(snappedRotation)}°`;
        label.style.left = `${centerX + 10}px`;
        label.style.top = `${centerY + 10}px`;

        guideContainer.appendChild(angleLine);
        guideContainer.appendChild(perpendicularLine);
        guideContainer.appendChild(label);
        this.canvas.appendChild(guideContainer);
    },
    
    applyMagneticSnap(element, left, top) {
        const snapThreshold = 15; // pixels within which snapping occurs
        const elementWidth = element.offsetWidth;
        const elementHeight = element.offsetHeight;
        
        let snappedLeft = left;
        let snappedTop = top;
        this.snapGuides = { vertical: [], horizontal: [] }; // Store active snap lines
        
        // Canvas boundaries
        const canvasWidth = this.canvasWidth;
        const canvasHeight = this.canvasHeight;
        
        // Element edges and center
        const elemLeft = left;
        const elemRight = left + elementWidth;
        const elemCenterX = left + elementWidth / 2;
        const elemTop = top;
        const elemBottom = top + elementHeight;
        const elemCenterY = top + elementHeight / 2;
        
        // Canvas center lines
        const canvasCenterX = canvasWidth / 2;
        const canvasCenterY = canvasHeight / 2;
        
        // Snap to canvas edges (left, right)
        if (Math.abs(elemLeft) < snapThreshold) {
            snappedLeft = 0;
            this.snapGuides.vertical.push({ x: 0, type: 'edge' });
        } else if (Math.abs(elemRight - canvasWidth) < snapThreshold) {
            snappedLeft = canvasWidth - elementWidth;
            this.snapGuides.vertical.push({ x: canvasWidth, type: 'edge' });
        }
        
        // Snap to canvas edges (top, bottom)
        if (Math.abs(elemTop) < snapThreshold) {
            snappedTop = 0;
            this.snapGuides.horizontal.push({ y: 0, type: 'edge' });
        } else if (Math.abs(elemBottom - canvasHeight) < snapThreshold) {
            snappedTop = canvasHeight - elementHeight;
            this.snapGuides.horizontal.push({ y: canvasHeight, type: 'edge' });
        }
        
        // Snap to canvas center (horizontal)
        if (Math.abs(elemCenterX - canvasCenterX) < snapThreshold) {
            snappedLeft = canvasCenterX - elementWidth / 2;
            this.snapGuides.vertical.push({ x: canvasCenterX, type: 'center' });
        }
        
        // Snap to canvas center (vertical)
        if (Math.abs(elemCenterY - canvasCenterY) < snapThreshold) {
            snappedTop = canvasCenterY - elementHeight / 2;
            this.snapGuides.horizontal.push({ y: canvasCenterY, type: 'center' });
        }
        
        // Snap to other elements
        const otherElements = this.elements.filter(el => el.element !== element);
        otherElements.forEach(other => {
            const otherEl = other.element;
            const otherLeft = otherEl.offsetLeft;
            const otherRight = otherLeft + otherEl.offsetWidth;
            const otherCenterX = otherLeft + otherEl.offsetWidth / 2;
            const otherTop = otherEl.offsetTop;
            const otherBottom = otherTop + otherEl.offsetHeight;
            const otherCenterY = otherTop + otherEl.offsetHeight / 2;
            
            // Horizontal snapping to other elements
            if (Math.abs(elemLeft - otherLeft) < snapThreshold) {
                snappedLeft = otherLeft;
                this.snapGuides.vertical.push({ x: otherLeft, type: 'element' });
            } else if (Math.abs(elemRight - otherRight) < snapThreshold) {
                snappedLeft = otherRight - elementWidth;
                this.snapGuides.vertical.push({ x: otherRight, type: 'element' });
            } else if (Math.abs(elemCenterX - otherCenterX) < snapThreshold) {
                snappedLeft = otherCenterX - elementWidth / 2;
                this.snapGuides.vertical.push({ x: otherCenterX, type: 'element' });
            }
            
            // Vertical snapping to other elements
            if (Math.abs(elemTop - otherTop) < snapThreshold) {
                snappedTop = otherTop;
                this.snapGuides.horizontal.push({ y: otherTop, type: 'element' });
            } else if (Math.abs(elemBottom - otherBottom) < snapThreshold) {
                snappedTop = otherBottom - elementHeight;
                this.snapGuides.horizontal.push({ y: otherBottom, type: 'element' });
            } else if (Math.abs(elemCenterY - otherCenterY) < snapThreshold) {
                snappedTop = otherCenterY - elementHeight / 2;
                this.snapGuides.horizontal.push({ y: otherCenterY, type: 'element' });
            }
        });
        
        return { left: snappedLeft, top: snappedTop };
    },
    
    showDragAlignmentGuides(element) {
        // Clear existing guides
        const existingGuides = this.canvas.querySelector('.alignment-guides');
        if (existingGuides) existingGuides.remove();
        
        if (!this.snapGuides || (this.snapGuides.vertical.length === 0 && this.snapGuides.horizontal.length === 0)) {
            return;
        }
        
        const guideContainer = document.createElement('div');
        guideContainer.className = 'alignment-guides';
        
        // Draw vertical snap guides
        this.snapGuides.vertical.forEach(guide => {
            const line = document.createElement('div');
            line.className = 'guide-line vertical';
            line.style.left = guide.x + 'px';
            line.style.height = this.canvasHeight + 'px';
            line.style.top = '0px';
            
            if (guide.type === 'center') {
                const label = document.createElement('span');
                label.className = 'guide-label';
                label.textContent = 'CENTER';
                label.style.left = (guide.x + 5) + 'px';
                label.style.top = '5px';
                guideContainer.appendChild(label);
            }
            
            guideContainer.appendChild(line);
        });
        
        // Draw horizontal snap guides
        this.snapGuides.horizontal.forEach(guide => {
            const line = document.createElement('div');
            line.className = 'guide-line horizontal';
            line.style.top = guide.y + 'px';
            line.style.width = this.canvasWidth + 'px';
            line.style.left = '0px';
            
            if (guide.type === 'center') {
                const label = document.createElement('span');
                label.className = 'guide-label';
                label.textContent = 'CENTER';
                label.style.top = (guide.y + 5) + 'px';
                label.style.left = '5px';
                guideContainer.appendChild(label);
            }
            
            guideContainer.appendChild(line);
        });
        
        this.canvas.appendChild(guideContainer);
    },
    
    updateLayerHighlight(id) {
        document.querySelectorAll('.layer-item').forEach(item => {
            item.classList.remove('active');
        });
        const layer = document.getElementById(`layer-${id}`);
        if (layer) layer.classList.add('active');
    },

    normalizeLayerId(rawId) {
        const idString = String(rawId || '');
        if (!idString) return '';
        if (!idString.includes('-')) return idString;
        return idString.split('-').pop();
    },

    syncLayerPanelOrderFromCanvas() {
        const actualChildren = Array.from(this.canvas.children).filter(child => !child.classList.contains('alignment-guides'));
        // canvas children are bottom->top, panel should be top->bottom
        for (let i = actualChildren.length - 1; i >= 0; i--) {
            const elem = actualChildren[i];
            const elemId = this.normalizeLayerId(elem.id);
            if (!elemId) continue;
            const layerElem = document.getElementById(`layer-${elemId}`);
            if (layerElem) {
                this.layersList.appendChild(layerElem);
            }
        }
    },
    
    reorderLayers(draggedId, targetId) {
        if (draggedId === targetId) return;
        
        const draggedKey = String(draggedId);
        const targetKey = String(targetId);

        const draggedElem = this.elements.find(e => this.normalizeLayerId(e.id) === draggedKey)?.element;
        const targetElem = this.elements.find(e => this.normalizeLayerId(e.id) === targetKey)?.element;
        
        if (!draggedElem || !targetElem) return;
        
        // Get proper index excluding guides
        const actualChildren = Array.from(this.canvas.children).filter(child => !child.classList.contains('alignment-guides'));
        const draggedIndex = actualChildren.indexOf(draggedElem);
        const targetIndex = actualChildren.indexOf(targetElem);
        
        if (draggedIndex < targetIndex) {
            targetElem.parentNode.insertBefore(draggedElem, targetElem.nextSibling);
        } else {
            targetElem.parentNode.insertBefore(draggedElem, targetElem);
        }
        
        // Reorder in layers list as well
        const draggedLayer = document.getElementById(`layer-${draggedId}`);
        const targetLayer = document.getElementById(`layer-${targetId}`);
        
        if (draggedLayer && targetLayer) {
            if (draggedIndex < targetIndex) {
                targetLayer.parentNode.insertBefore(draggedLayer, targetLayer.nextSibling);
            } else {
                targetLayer.parentNode.insertBefore(draggedLayer, targetLayer);
            }
        }

        // normalize panel order after canvas reordering
        this.syncLayerPanelOrderFromCanvas();
        this.saveState();
    },

    moveLayerUp(id) {
        const lid = String(id);
        const layer = this.layers.find(l => String(l.id) === lid);
        if (!layer) return;

        // move element in canvas one step forward (towards top)
        const elem = layer.element;
        const actualChildren = Array.from(this.canvas.children).filter(child => !child.classList.contains('alignment-guides'));
        const idx = actualChildren.indexOf(elem);
        if (idx === -1 || idx === actualChildren.length - 1) return; // already topmost
        const nextElem = actualChildren[idx + 1];
        this.canvas.insertBefore(elem, nextElem.nextSibling);

        // keep panel and canvas consistently aligned
        this.syncLayerPanelOrderFromCanvas();
        this.saveState();
    },

    moveLayerDown(id) {
        const lid = String(id);
        const layer = this.layers.find(l => String(l.id) === lid);
        if (!layer) return;

        // move element in canvas one step backward (towards background)
        const elem = layer.element;
        const actualChildren = Array.from(this.canvas.children).filter(child => !child.classList.contains('alignment-guides'));
        const idx = actualChildren.indexOf(elem);
        if (idx <= 0) return; // already bottom-most
        const prevElem = actualChildren[idx - 1];
        this.canvas.insertBefore(elem, prevElem);

        // keep panel and canvas consistently aligned
        this.syncLayerPanelOrderFromCanvas();
        this.saveState();
    },

    wireEditorStackDropzone(dropEl, inputEl) {
        dropEl.addEventListener('dragover', (event) => {
            event.preventDefault();
            dropEl.classList.add('dragover');
        });
        dropEl.addEventListener('dragleave', () => {
            dropEl.classList.remove('dragover');
        });
        dropEl.addEventListener('drop', (event) => {
            event.preventDefault();
            dropEl.classList.remove('dragover');
            this.addEditorStackFiles(event.dataTransfer.files);
        });
        dropEl.addEventListener('click', () => inputEl.click());
        inputEl.addEventListener('change', (event) => this.addEditorStackFiles(event.target.files));
    },

    addEditorStackFiles(fileList) {
        const previews = document.getElementById('editor-stack-previews');
        if (!previews) return;

        Array.from(fileList).forEach((file) => {
            if (!file.type.startsWith('image/')) return;
            // Normalize: lowercase, trim, and collapse multiple spaces to single space
            const key = file.name.toLowerCase().trim().replace(/\s+/g, ' ');
            if (this.editorStackFilesMap[key]) return;

            this.editorStackFiles.push(file);
            this.editorStackFilesMap[key] = file;

            const reader = new FileReader();
            reader.onload = () => {
                const wrap = document.createElement('div');
                wrap.className = 'thumb';
                const img = document.createElement('img');
                img.src = reader.result;
                wrap.appendChild(img);
                const remove = document.createElement('div');
                remove.className = 'remove';
                remove.textContent = '✕';
                remove.addEventListener('click', () => {
                    delete this.editorStackFilesMap[key];
                    const idx = this.editorStackFiles.indexOf(file);
                    if (idx > -1) this.editorStackFiles.splice(idx, 1);
                    wrap.remove();
                });
                wrap.appendChild(remove);
                previews.appendChild(wrap);
            };
            reader.readAsDataURL(file);
        });
    },

    renderEditorStackSkeleton() {
        const container = document.getElementById('editor-stack-results');
        if (!container) return;
        container.innerHTML = '';
        for (let i = 0; i < 8; i++) {
            const box = document.createElement('div');
            box.className = 'skeleton';
            container.appendChild(box);
        }
    },

    normalizeVariableName(variableName) {
        return String(variableName || '').replace(/^\$/, '').toLowerCase().trim().replace(/\s+/g, ' ');
    },

    positionImageRotateHandle(imgEl, handle) {
        if (!imgEl || !handle) return;
        const rect = imgEl.getBoundingClientRect();
        const canvasRect = this.canvas.getBoundingClientRect();
        handle.style.left = (rect.left - canvasRect.left + rect.width / 2) + 'px';
        handle.style.top = (rect.top - canvasRect.top - 30) + 'px';
        handle.style.display = imgEl.classList.contains('selected') ? 'block' : 'none';
    },

    addResizeHandles(element) {
        const handles = {};
        const positions = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
        
        positions.forEach(pos => {
            const handle = document.createElement('div');
            handle.className = `resize-handle resize-handle-${pos}`;
            handle.dataset.position = pos;
            element.appendChild(handle);
            handles[pos] = handle;
        });
        
        return handles;
    },

    replaceVariablesInText(text, row) {
        if (!text || !row) return text;
        
        // Find all $variableName patterns and replace them
        return String(text).replace(/\$([a-zA-Z_][a-zA-Z0-9_]*)/g, (match, varName) => {
            const value = this.getRowValueByVariable(row, varName);
            return value || '';
        });
    },

    getLongestValueForVariable(rows, variableName) {
        if (!Array.isArray(rows) || rows.length === 0) return '';

        let longestValue = '';
        rows.forEach((row) => {
            const value = this.getRowValueByVariable(row, variableName);
            if (value && value.length > longestValue.length) {
                longestValue = value;
            }
        });
        return longestValue;
    },

    replaceVariablesInTextWithLongest(text, rows) {
        if (!text) return '';
        return String(text).replace(/\$([a-zA-Z_][a-zA-Z0-9_]*)/g, (match, varName) => {
            return this.getLongestValueForVariable(rows, varName) || '';
        });
    },

    getRowValueByVariable(row, variableName) {
        const normalized = this.normalizeVariableName(variableName);
        const rowMap = {};
        Object.keys(row || {}).forEach((key) => {
            // Normalize: trim, collapse spaces, and lowercase
            const normalizedKey = String(key).toLowerCase().trim().replace(/\s+/g, ' ');
            rowMap[normalizedKey] = row[key];
        });

        if (rowMap[normalized] != null && rowMap[normalized] !== '') {
            return String(rowMap[normalized]);
        }

        if (normalized === 'speakerimage') {
            return String(rowMap.image || rowMap.filename || rowMap.speaker || rowMap['speakerimageplaceholder'] || '').trim();
        }
        if (normalized === 'companylogo') {
            return String(rowMap.company || rowMap.logo || rowMap.companylogo || rowMap['company logo'] || '').trim();
        }

        return '';
    },

    findEditorStackImageFile(reference) {
        // Normalize: lowercase, trim, and collapse multiple spaces to single space
        const lookup = String(reference || '').toLowerCase().trim().replace(/\s+/g, ' ');
        if (!lookup) return null;

        // First try exact match
        let file = this.editorStackFilesMap[lookup];
        if (file) return file;

        // Check if lookup already has an extension, if so try removing it
        const commonExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'];
        let lookupWithoutExt = lookup;
        for (const ext of commonExtensions) {
            if (lookup.endsWith(ext)) {
                lookupWithoutExt = lookup.slice(0, -ext.length);
                break;
            }
        }

        // Try exact match without extension
        if (lookupWithoutExt !== lookup) {
            file = this.editorStackFilesMap[lookupWithoutExt];
            if (file) return file;
        }

        // Try adding common extensions to the lookup (without extension)
        for (const ext of commonExtensions) {
            file = this.editorStackFilesMap[lookupWithoutExt + ext];
            if (file) return file;
        }

        // Try startsWith as fallback (useful for partial matches)
        for (const key of Object.keys(this.editorStackFilesMap)) {
            if (key.startsWith(lookupWithoutExt)) {
                file = this.editorStackFilesMap[key];
                break;
            }
        }
        return file || null;
    },

    updateVariableElementsWithLongestValues(rows) {
        // Ensure rows is an array
        if (!rows || !Array.isArray(rows) || rows.length === 0) {
            console.warn('No rows provided to updateVariableElementsWithLongestValues');
            return;
        }
        
        console.log('=== Starting longest values update ===');
        // Find all variable-text elements
        const variableTextElements = this.elements.filter(e => e.type === 'variable-text');
        console.log('Found ' + variableTextElements.length + ' variable text elements');
        
        let foundAnyValues = false;
        
        // For each variable element, find the longest value in the Excel data
        variableTextElements.forEach(elemEntry => {
            const variableName = elemEntry.data?.variableName;
            if (!variableName) {
                console.warn('Variable element has no variableName:', elemEntry);
                return;
            }
            
            console.log('Processing variable: ' + variableName);
            
            // Find the longest value for this variable across all rows
            const longestValue = this.getLongestValueForVariable(rows, variableName);

            if (longestValue.length > 0) {
                console.log('  === UPDATING element text to: "' + longestValue + '" ===');
                // Store original text for restoration
                if (!elemEntry.data.originalText) {
                    elemEntry.data.originalText = elemEntry.data.text;
                }
                this.setTextContentPreserveHandles(elemEntry.element, longestValue);
                
                // Update the data
                elemEntry.data.text = longestValue;
                elemEntry.data.longestValue = longestValue;
                foundAnyValues = true;
            } else {
                console.log('  No matching values found in Excel for ' + variableName + ', setting empty value');
                if (!elemEntry.data.originalText) {
                    elemEntry.data.originalText = elemEntry.data.text;
                }
                this.setTextContentPreserveHandles(elemEntry.element, '');
                elemEntry.data.text = '';
                elemEntry.data.longestValue = '';
            }
        });

        // Also update regular text elements that contain inline $variables.
        const inlineVariableTextElements = this.elements.filter(e => e.type === 'text' && /\$[a-zA-Z_][a-zA-Z0-9_]*/.test(String(e.data?.text || e.data?.originalTemplateText || '')));
        inlineVariableTextElements.forEach(elemEntry => {
            const templateText = elemEntry.data.originalTemplateText || elemEntry.data.text || '';
            if (!elemEntry.data.originalTemplateText) {
                elemEntry.data.originalTemplateText = templateText;
            }

            const previewText = this.replaceVariablesInTextWithLongest(templateText, rows);
            this.setTextContentPreserveHandles(elemEntry.element, previewText);
            elemEntry.data.text = previewText;
            elemEntry.data.longestValue = previewText;
            foundAnyValues = true;
        });
        
        // Set flag to indicate we're showing longest values
        if (foundAnyValues) {
            this.showingLongestValues = true;
            console.log('=== Showing longest values mode ENABLED ===');
        } else {
            console.log('=== NO longest values found to show ===');
        }
    },

    updateVariableElementsWithRowData(row) {
        // Update variable elements with values from a specific row (used in preview)
        if (!row) return;
        
        console.log('=== Updating variable elements with row data ===');
        const variableTextElements = this.elements.filter(e => e.type === 'variable-text');
        
        variableTextElements.forEach(elemEntry => {
            const variableName = elemEntry.data?.variableName;
            if (!variableName) return;
            
            const value = this.getRowValueByVariable(row, variableName);
            const nextValue = value || '';
            console.log(`  Updated ${variableName}: "${nextValue}"`);
            this.setTextContentPreserveHandles(elemEntry.element, nextValue);
            elemEntry.data.text = nextValue;
            elemEntry.data.currentValue = nextValue;
        });
    },

    restoreVariableElementsPlaceholders() {
        // Restore all variable-text elements to their placeholder text
        const variableTextElements = this.elements.filter(e => e.type === 'variable-text');
        
        console.log('=== Restoring variable element placeholders ===');
        variableTextElements.forEach(elemEntry => {
            const variableName = elemEntry.data?.variableName;
            if (variableName) {
                // Use original text if available, otherwise reconstruct placeholder
                const placeholderText = elemEntry.data.originalText || `[${variableName}]`;
                console.log('  Restoring ' + variableName + ' to: "' + placeholderText + '"');
                this.setTextContentPreserveHandles(elemEntry.element, placeholderText);
                
                elemEntry.data.text = placeholderText;
                delete elemEntry.data.longestValue;  // Remove the stored longest value
            }
        });

        // Restore regular text templates after merge if inline variables were previewed.
        this.elements
            .filter(e => e.type === 'text' && e.data?.originalTemplateText)
            .forEach(elemEntry => {
                const templateText = elemEntry.data.originalTemplateText;
                this.setTextContentPreserveHandles(elemEntry.element, templateText);
                elemEntry.data.text = templateText;
                delete elemEntry.data.longestValue;
            });
        
        // Reset flag
        this.showingLongestValues = false;
        console.log('=== Showing longest values mode DISABLED ===');
    },

    drawBackgroundCover(ctx, canvasWidth, canvasHeight, image) {
        if (!image) return;
        const scale = Math.max(canvasWidth / image.width, canvasHeight / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        const drawX = (canvasWidth - drawWidth) / 2;
        const drawY = (canvasHeight - drawHeight) / 2;
        ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    },

    drawImageContain(ctx, image, left, top, containerWidth, containerHeight) {
        if (!image) return;
        // Calculate scale to fit image within container while maintaining aspect ratio
        // Scale to fill either max width or max height (whichever constraint comes first)
        const scale = Math.min(containerWidth / image.width, containerHeight / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        // Center the image within the container
        const drawX = left + (containerWidth - drawWidth) / 2;
        const drawY = top + (containerHeight - drawHeight) / 2;
        ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    },

    drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
        const paragraphs = String(text || '').split('\n');
        let yOffset = y;

        paragraphs.forEach((paragraph) => {
            if (paragraph === '') {
                // Preserve empty lines entered by the user.
                yOffset += lineHeight;
                return;
            }

            const words = paragraph.split(' ');
            let currentLine = '';
            const lines = [];

            for (let i = 0; i < words.length; i++) {
                const word = words[i];
                const testLine = currentLine ? currentLine + ' ' + word : word;
                const metrics = ctx.measureText(testLine);

                if (metrics.width > maxWidth && currentLine !== '') {
                    lines.push(currentLine);
                    currentLine = word;
                } else {
                    currentLine = testLine;
                }
            }

            if (currentLine) {
                lines.push(currentLine);
            }

            lines.forEach((line) => {
                ctx.fillText(line, x, yOffset);
                yOffset += lineHeight;
            });
        });
    },

    async renderEditorTemplateForRow(row, options = {}) {
        const canvas = document.createElement('canvas');
        canvas.width = this.canvasWidth;
        canvas.height = this.canvasHeight;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = options.backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (options.backgroundImage) {
            this.drawBackgroundCover(ctx, canvas.width, canvas.height, options.backgroundImage);
        }

        const orderedElements = Array.from(this.canvas.children).filter((child) => !child.classList.contains('alignment-guides'));

        for (const child of orderedElements) {
            const elementEntry = this.elements.find((entry) => entry.element === child);
            if (!elementEntry) continue;

            if (child.classList.contains('text-box')) {
                const data = elementEntry.data || {};
                const left = child.offsetLeft;
                const top = child.offsetTop;
                const width = Math.max(40, child.offsetWidth || 200);
                const fontSize = parseFloat(data.fontSize || child.style.fontSize || '24') || 24;
                const fontFamily = data.fontFamily || child.style.fontFamily || 'Arial';
                const fontWeight = data.fontWeight || (data.bold ? '700' : (child.style.fontWeight || '400'));
                const fontStyle = data.italic ? 'italic' : (child.style.fontStyle || 'normal');
                const color = data.color || child.style.color || '#000000';
                const align = data.align || child.style.textAlign || 'left';

                let text = data.text || '';
                if (elementEntry.type === 'variable-text') {
                    // Always get the actual value for the row being rendered
                    const value = this.getRowValueByVariable(row, data.variableName);
                    text = value || '';
                }
                
                // Replace any $variable patterns in the text
                const templateText = data.originalTemplateText || text;
                text = this.replaceVariablesInText(templateText, row);

                // Check for HTML tags (inline styled spans from variable tokens)
                const hasHTMLTags = /<[^>]+>/.test(text);
                
                ctx.save();
                
                // Apply rotation if present
                const rotation = data.rotation || 0;
                // Use sensible default line height for both plain and HTML text
                const lineHeight = fontSize * 1.2;
                if (rotation !== 0) {
                    const centerX = left + width / 2;
                    const centerY = top + lineHeight / 2;
                    ctx.translate(centerX, centerY);
                    ctx.rotate((rotation * Math.PI) / 180);
                    ctx.translate(-centerX, -centerY);
                }
                
                ctx.textBaseline = 'top';
                
                if (hasHTMLTags) {
                    // Parse HTML to extract styled segments
                    const segments = this.parseStyledHTML(text);
                    
                    // Calculate base X position for alignment
                    const baseX = align === 'center' ? left + (width / 2) : (align === 'right' ? left + width : left);
                    
                    // Render with wrapping
                    const letterSpacing = data.letterSpacing || 0;
                    this.renderStyledTextWrapped(ctx, segments, baseX, top, width, lineHeight, align, fontSize, fontFamily, fontWeight, fontStyle, color, letterSpacing);
                } else {
                    // Plain text rendering (original logic)
                    ctx.fillStyle = color;
                    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
                    ctx.textAlign = align;
                    
                    const drawX = align === 'center' ? left + (width / 2) : (align === 'right' ? left + width : left);
                    this.drawWrappedText(ctx, text, drawX, top, width, lineHeight);
                    
                    // Apply underline for plain text
                    if (data.underline) {
                        const measure = ctx.measureText(text);
                        const underlineY = top + lineHeight;
                        let fromX = drawX;
                        let toX = drawX + measure.width;
                        if (align === 'center') {
                            fromX = drawX - measure.width / 2;
                            toX = drawX + measure.width / 2;
                        } else if (align === 'right') {
                            fromX = drawX - measure.width;
                            toX = drawX;
                        }
                        ctx.beginPath();
                        ctx.moveTo(fromX, underlineY);
                        ctx.lineTo(toX, underlineY);
                        ctx.lineWidth = Math.max(1, fontSize / 14);
                        ctx.strokeStyle = color;
                        ctx.stroke();
                    }
                }
                ctx.restore();
                continue;
            }

            if (child.classList.contains('editor-image')) {
                const left = child.offsetLeft;
                const top = child.offsetTop;
                const width = child.offsetWidth;
                const height = child.offsetHeight;
                const data = elementEntry.data || {};

                let sourceImage = null;
                if (elementEntry.type === 'image') {
                    // Images are now wrapped in a container, find the img element
                    const imgEl = elementEntry.imgElement || child.querySelector('img');
                    if (imgEl && imgEl.src) {
                        sourceImage = await loadImageFromPath(imgEl.src);
                    }
                } else if (elementEntry.type === 'variable-image') {
                    const ref = this.getRowValueByVariable(row, elementEntry.data?.variableName);
                    const file = this.findEditorStackImageFile(ref);
                    if (file) {
                        sourceImage = await loadImageFromFile(file);
                    }
                }

                if (sourceImage) {
                    ctx.save();
                    
                    // Apply rotation if present
                    const rotation = data.rotation || 0;
                    if (rotation !== 0) {
                        const centerX = left + width / 2;
                        const centerY = top + height / 2;
                        ctx.translate(centerX, centerY);
                        ctx.rotate((rotation * Math.PI) / 180);
                        ctx.translate(-centerX, -centerY);
                    }
                    
                    // Apply shadow if enabled
                    if (data.shadowEnabled) {
                        const opacity = (data.shadowOpacity || 50) / 100;
                        ctx.shadowColor = this.hexToRgba(data.shadowColor || '#000000', opacity);
                        ctx.shadowOffsetX = data.shadowSize || 10;
                        ctx.shadowOffsetY = data.shadowSize || 10;
                        ctx.shadowBlur = data.shadowBlur || 15;
                    }
                    
                    // Draw image with aspect ratio preservation and centering
                    this.drawImageContain(ctx, sourceImage, left, top, width, height);
                    ctx.restore();
                } else if (elementEntry.type === 'variable-image') {
                    ctx.save();
                    ctx.strokeStyle = '#ff6b35';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([8, 6]);
                    ctx.strokeRect(left, top, width, height);
                    ctx.setLineDash([]);
                    ctx.fillStyle = '#ff6b35';
                    ctx.font = 'bold 14px Arial';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(String(elementEntry.data?.variableName || 'image'), left + width / 2, top + height / 2);
                    ctx.restore();
                }
            }
        }

        return canvas.toDataURL('image/png');
    },

    async mergeEditorStack() {
        if (!window.XLSX) {
            alert('Excel parser not loaded.');
            return;
        }

        const excelInput = document.getElementById('editor-stack-excel');
        const excelFile = excelInput?.files?.[0];
        if (!excelFile) {
            alert('Please upload an Excel file.');
            return;
        }

        const output = document.getElementById('editor-stack-results');
        this.renderEditorStackSkeleton();

        const bgColor = document.getElementById('editor-stack-bg-color')?.value || '#1B2F9F';
        let bgImage = null;
        const bgFileMode = document.getElementById('editor-stack-bg-file-radio')?.checked;
        if (bgFileMode) {
            const file = document.getElementById('editor-stack-bg-upload')?.files?.[0];
            if (file) {
                bgImage = await loadImageFromFile(file);
            }
        }

        const readRows = () => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = new Uint8Array(event.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheetName = workbook.SheetNames[0];
                    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
                    resolve(rows);
                } catch (error) {
                    reject(error);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(excelFile);
        });

        let rows = [];
        try {
            rows = await readRows();
        } catch (error) {
            alert('Could not read Excel file: ' + error);
            return;
        }

        output.innerHTML = '';
        const zip = new JSZip();
        const zipButton = document.getElementById('editor-stack-zip-btn');
        if (zipButton) zipButton.style.display = 'none';
        
        for (const row of rows) {
            const dataUrl = await this.renderEditorTemplateForRow(row, {
                backgroundColor: bgColor,
                backgroundImage: bgImage
            });

            const rowMap = {};
            Object.keys(row || {}).forEach((key) => {
                rowMap[String(key).toLowerCase()] = row[key];
            });
            const filenameBase = String(rowMap.name || rowMap.filename || 'post').trim() || 'post';
            const filename = filenameBase.replace(/\s+/g, '_') + '.png';
            output.appendChild(createResultNode(dataUrl, filename));
            
            // Add to ZIP
            const base64 = dataUrl.split(',')[1];
            zip.file(filename, base64, { base64: true });
        }
        
        // Restore variable elements to their placeholder text after merge completes
        this.restoreVariableElementsPlaceholders();
        
        // Generate ZIP download button
        if (zipButton) {
            zip.generateAsync({ type: 'blob' }).then(blob => {
                zipButton.href = URL.createObjectURL(blob);
                zipButton.download = 'editor_stack_posts.zip';
                zipButton.style.display = 'inline-block';
                zipButton.textContent = 'Download all as ZIP';
            });
        }
    },

    insertFrankfurtLogo() {
        const id = this.nextId++;
        this.addImageUploadedImage('img/frankfurt_logo.png', id);
        this.closePresetsDropdown();
        this.saveState();
    },

    addCircle() {
        const id = String(this.nextId++);
        const shapeContainer = document.createElement('div');
        shapeContainer.className = 'shape-element editor-shape';
        shapeContainer.id = `shape-${id}`;
        shapeContainer.dataset.shapeType = 'circle';
        shapeContainer.style.position = 'absolute';
        shapeContainer.style.left = '100px';
        shapeContainer.style.top = '100px';
        shapeContainer.style.width = '140px';
        shapeContainer.style.height = '140px';
        
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('viewBox', '-2 -2 104 104');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.overflow = 'visible';
        
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', '50');
        circle.setAttribute('cy', '50');
        circle.setAttribute('r', '50');
        circle.setAttribute('fill', '#FFFFFF');
        circle.setAttribute('stroke', '#000000');
        circle.setAttribute('stroke-width', '2');
        circle.classList.add('shape-svg-element');
        
        svg.appendChild(circle);
        shapeContainer.appendChild(svg);
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shapeContainer.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(shapeContainer);
        
        this.canvas.appendChild(shapeContainer);
        this.elements.push({
            id: `shape-${id}`,
            type: 'shape',
            shapeType: 'circle',
            element: shapeContainer,
            svgElement: circle,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                shapeType: 'circle',
                borderSize: 2,
                borderColor: '#000000',
                borderOpacity: 100,
                fillColor: '#FFFFFF',
                fillOpacity: 50,
                cornerRadius: 0,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });
        
        this.addDragListeners(shapeContainer, id);
        this.addLayer(id, 'Circle', shapeContainer, 'shape');
        this.selectElement({target: shapeContainer});
        this.closeShapeDropdown();
        this.saveState();
    },

    addSquare() {
        const id = String(this.nextId++);
        const shape = document.createElement('div');
        shape.className = 'editor-shape';
        shape.id = `shape-${id}`;
        shape.dataset.shapeType = 'square';
        shape.style.position = 'absolute';
        shape.style.left = '100px';
        shape.style.top = '100px';
        shape.style.width = '100px';
        shape.style.height = '100px';
        shape.style.border = '2px solid #000000';
        shape.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
        shape.style.borderRadius = '0px';
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shape.appendChild(rotateHandle);

        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(shape);

        this.canvas.appendChild(shape);
        this.elements.push({
            id: `shape-${id}`,
            type: 'shape',
            shapeType: 'square',
            element: shape,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                shapeType: 'square',
                borderSize: 2,
                borderColor: '#000000',
                borderOpacity: 100,
                fillColor: '#FFFFFF',
                fillOpacity: 50,
                cornerRadius: 0,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });

        this.addDragListeners(shape, id);
        this.addLayer(id, 'Square', shape, 'shape');
        this.selectElement({target: shape});
        this.closeShapeDropdown();
        this.saveState();
    },

    addTriangle() {
        const id = String(this.nextId++);
        const shapeContainer = document.createElement('div');
        shapeContainer.className = 'shape-element editor-shape';
        shapeContainer.id = `shape-${id}`;
        shapeContainer.dataset.shapeType = 'triangle';
        shapeContainer.style.position = 'absolute';
        shapeContainer.style.left = '100px';
        shapeContainer.style.top = '100px';
        shapeContainer.style.width = '100px';
        shapeContainer.style.height = '100px';
        
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('viewBox', '-2 -2 104 104');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.overflow = 'visible';
        
        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        polygon.setAttribute('points', '50,0 100,100 0,100');
        polygon.setAttribute('fill', '#FFFFFF');
        polygon.setAttribute('stroke', '#000000');
        polygon.setAttribute('stroke-width', '2');
        polygon.classList.add('shape-svg-element');
        
        svg.appendChild(polygon);
        shapeContainer.appendChild(svg);
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shapeContainer.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(shapeContainer);
        
        this.canvas.appendChild(shapeContainer);
        this.elements.push({
            id: `shape-${id}`,
            type: 'shape',
            shapeType: 'triangle',
            element: shapeContainer,
            svgElement: polygon,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                shapeType: 'triangle',
                borderSize: 2,
                borderColor: '#000000',
                borderOpacity: 100,
                fillColor: '#FFFFFF',
                fillOpacity: 50,
                cornerRadius: 0,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });
        
        this.addDragListeners(shapeContainer, id);
        this.addLayer(id, 'Triangle', shapeContainer, 'shape');
        this.selectElement({target: shapeContainer});
        this.closeShapeDropdown();
        this.saveState();
    },

    addSemiCircle() {
        const id = String(this.nextId++);
        const shapeContainer = document.createElement('div');
        shapeContainer.className = 'shape-element editor-shape';
        shapeContainer.id = `shape-${id}`;
        shapeContainer.dataset.shapeType = 'semicircle';
        shapeContainer.style.position = 'absolute';
        shapeContainer.style.left = '100px';
        shapeContainer.style.top = '100px';
        shapeContainer.style.width = '100px';
        shapeContainer.style.height = '100px';
        
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('viewBox', '-2 -2 104 104');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.overflow = 'visible';
        
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M0,50 A50,50 0 0,1 100,50 L100,50 L0,50');
        path.setAttribute('fill', '#FFFFFF');
        path.setAttribute('stroke', '#000000');
        path.setAttribute('stroke-width', '2');
        path.classList.add('shape-svg-element');
        
        svg.appendChild(path);
        shapeContainer.appendChild(svg);
        
        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shapeContainer.appendChild(rotateHandle);
        
        // Add 8 resize handles
        const resizeHandles = this.addResizeHandles(shapeContainer);
        
        this.canvas.appendChild(shapeContainer);
        this.elements.push({
            id: `shape-${id}`,
            type: 'shape',
            shapeType: 'semicircle',
            element: shapeContainer,
            svgElement: path,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                shapeType: 'semicircle',
                borderSize: 2,
                borderColor: '#000000',
                borderOpacity: 100,
                fillColor: '#FFFFFF',
                fillOpacity: 50,
                cornerRadius: 0,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });
        
        this.addDragListeners(shapeContainer, id);
        this.addLayer(id, 'Half-Circle', shapeContainer, 'shape');
        this.selectElement({target: shapeContainer});
        this.closeShapeDropdown();
        this.saveState();
    },

    addLine() {
        const id = String(this.nextId++);
        const shapeContainer = document.createElement('div');
        shapeContainer.className = 'shape-element editor-shape';
        shapeContainer.id = `shape-${id}`;
        shapeContainer.dataset.shapeType = 'line';
        shapeContainer.style.position = 'absolute';
        shapeContainer.style.left = '100px';
        shapeContainer.style.top = '100px';
        shapeContainer.style.width = '220px';
        shapeContainer.style.height = '12px';

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('viewBox', '-2 -2 104 104');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.overflow = 'visible';

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', '0');
        line.setAttribute('y1', '50');
        line.setAttribute('x2', '100');
        line.setAttribute('y2', '50');
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', '#000000');
        line.setAttribute('stroke-width', '6');
        line.setAttribute('stroke-linecap', 'round');
        line.classList.add('shape-svg-element');

        svg.appendChild(line);
        shapeContainer.appendChild(svg);

        const rotateHandle = document.createElement('div');
        rotateHandle.className = 'rotation-handle';
        shapeContainer.appendChild(rotateHandle);

        const resizeHandles = this.addResizeHandles(shapeContainer);

        this.canvas.appendChild(shapeContainer);
        this.elements.push({
            id: `shape-${id}`,
            type: 'shape',
            shapeType: 'line',
            element: shapeContainer,
            svgElement: line,
            rotateHandle: rotateHandle,
            resizeHandles: resizeHandles,
            data: {
                shapeType: 'line',
                borderSize: 6,
                borderColor: '#000000',
                borderOpacity: 100,
                fillColor: '#FFFFFF',
                fillOpacity: 0,
                cornerRadius: 0,
                rotation: 0,
                shadowEnabled: false,
                shadowAngle: 90,
                shadowDistance: 19,
                shadowBlur: 32,
                shadowColor: '#000000',
                shadowOpacity: 50
            }
        });

        this.addDragListeners(shapeContainer, id);
        this.addLayer(id, 'Line', shapeContainer, 'shape');
        this.selectElement({target: shapeContainer});
        this.closeShapeDropdown();
        this.saveState();
    },

    updateShapeProperty(property, value) {
        if (!this.selectedElement) return;
        
        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData || elemData.type !== 'shape') return;
        const shapeType = elemData.shapeType || elemData.data.shapeType || elemData.element?.dataset?.shapeType;
        const isLineShape = shapeType === 'line';
        const isCssShape = !isLineShape && !elemData.svgElement; // CSS-based shapes like square, circle
        const isSvgShape = elemData.svgElement; // SVG-based shapes like triangle, line, circle (legacy)
        
        if (property === 'borderSize') {
            elemData.data.borderSize = value;
            if (isCssShape) {
                elemData.element.style.borderWidth = value + 'px';
            } else if (isSvgShape) {
                elemData.svgElement.setAttribute('stroke-width', value);
            }
        } else if (property === 'borderColor') {
            elemData.data.borderColor = value;
            if (isCssShape) {
                elemData.element.style.borderColor = value;
            } else if (isSvgShape) {
                elemData.svgElement.setAttribute('stroke', value);
            }
        } else if (property === 'borderOpacity') {
            elemData.data.borderOpacity = value;
            if (isSvgShape) {
                elemData.svgElement.style.strokeOpacity = value / 100;
            }
        } else if (property === 'fillColor' && !isLineShape) {
            elemData.data.fillColor = value;
            if (isCssShape) {
                const opacity = (elemData.data.fillOpacity !== undefined ? elemData.data.fillOpacity : 100) / 100;
                elemData.element.style.backgroundColor = this.hexToRgba(value, opacity);
            } else if (isSvgShape) {
                elemData.svgElement.setAttribute('fill', value);
            }
        } else if (property === 'fillOpacity' && !isLineShape) {
            elemData.data.fillOpacity = value;
            if (isCssShape) {
                const color = elemData.data.fillColor || '#FFFFFF';
                const opacity = value / 100;
                elemData.element.style.backgroundColor = this.hexToRgba(color, opacity);
            } else if (isSvgShape) {
                elemData.svgElement.setAttribute('fill-opacity', value / 100);
            }
        } else if (property === 'cornerRadius' && !isLineShape) {
            elemData.data.cornerRadius = value;
            // Apply border-radius to CSS-based shapes
            if (isCssShape) {
                elemData.element.style.borderRadius = value + 'px';
            }
        } else if (property === 'shadowAngle') {
            elemData.data.shadowAngle = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shape-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shape-shadow-angle').disabled = false;
                document.getElementById('taskbar-shape-shadow-distance').disabled = false;
                document.getElementById('taskbar-shape-shadow-blur').disabled = false;
                document.getElementById('taskbar-shape-shadow-color').disabled = false;
                document.getElementById('taskbar-shape-shadow-opacity').disabled = false;
            }
            this.applyShapeShadow(elemData);
        } else if (property === 'shadowDistance') {
            elemData.data.shadowDistance = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shape-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shape-shadow-angle').disabled = false;
                document.getElementById('taskbar-shape-shadow-distance').disabled = false;
                document.getElementById('taskbar-shape-shadow-blur').disabled = false;
                document.getElementById('taskbar-shape-shadow-color').disabled = false;
                document.getElementById('taskbar-shape-shadow-opacity').disabled = false;
            }
            this.applyShapeShadow(elemData);
        } else if (property === 'shadowBlur') {
            elemData.data.shadowBlur = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shape-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shape-shadow-angle').disabled = false;
                document.getElementById('taskbar-shape-shadow-distance').disabled = false;
                document.getElementById('taskbar-shape-shadow-blur').disabled = false;
                document.getElementById('taskbar-shape-shadow-color').disabled = false;
                document.getElementById('taskbar-shape-shadow-opacity').disabled = false;
            }
            this.applyShapeShadow(elemData);
        } else if (property === 'shadowColor') {
            elemData.data.shadowColor = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shape-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shape-shadow-angle').disabled = false;
                document.getElementById('taskbar-shape-shadow-distance').disabled = false;
                document.getElementById('taskbar-shape-shadow-blur').disabled = false;
                document.getElementById('taskbar-shape-shadow-color').disabled = false;
                document.getElementById('taskbar-shape-shadow-opacity').disabled = false;
            }
            this.applyShapeShadow(elemData);
        } else if (property === 'shadowOpacity') {
            elemData.data.shadowOpacity = value;
            // Auto-enable shadow when changing shadow properties
            if (!elemData.data.shadowEnabled) {
                elemData.data.shadowEnabled = true;
                document.getElementById('taskbar-shape-shadow-toggle').classList.add('active');
                document.getElementById('taskbar-shape-shadow-angle').disabled = false;
                document.getElementById('taskbar-shape-shadow-distance').disabled = false;
                document.getElementById('taskbar-shape-shadow-blur').disabled = false;
                document.getElementById('taskbar-shape-shadow-color').disabled = false;
                document.getElementById('taskbar-shape-shadow-opacity').disabled = false;
            }
            this.applyShapeShadow(elemData);
        }
        
        // Save state for undo/redo
        this.saveState();
    },

    toggleShapeShadow() {
        if (!this.selectedElement) return;
        
        const elemData = this.elements.find(e => e.element === this.selectedElement);
        if (!elemData || elemData.type !== 'shape') return;
        
        elemData.data.shadowEnabled = !elemData.data.shadowEnabled;
        
        const enabled = elemData.data.shadowEnabled;
        document.getElementById('taskbar-shape-shadow-angle').disabled = !enabled;
        document.getElementById('taskbar-shape-shadow-distance').disabled = !enabled;
        document.getElementById('taskbar-shape-shadow-blur').disabled = !enabled;
        document.getElementById('taskbar-shape-shadow-color').disabled = !enabled;
        document.getElementById('taskbar-shape-shadow-opacity').disabled = !enabled;
        document.getElementById('taskbar-shape-shadow-toggle').classList.toggle('active', enabled);
        
        this.applyShapeShadow(elemData);
    },

    applyShapeShadow(elemData) {
        if (!elemData.data.shadowEnabled) {
            elemData.element.style.filter = 'none';
            return;
        }
        
        const angle = parseFloat(elemData.data.shadowAngle || 90);
        const distance = parseFloat(elemData.data.shadowDistance || 19);
        const blur = parseFloat(elemData.data.shadowBlur || 32);
        const color = elemData.data.shadowColor || '#000000';
        const opacity = parseFloat(elemData.data.shadowOpacity !== undefined ? elemData.data.shadowOpacity : 50) / 100;
        
        const angleRad = (angle * Math.PI) / 180;
        const offsetX = Math.cos(angleRad) * distance;
        const offsetY = Math.sin(angleRad) * distance;
        
        const r = parseInt(color.substr(1, 2), 16);
        const g = parseInt(color.substr(3, 2), 16);
        const b = parseInt(color.substr(5, 2), 16);
        const shadowColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        
        const filterValue = `drop-shadow(${offsetX}px ${offsetY}px ${blur}px ${shadowColor})`;
        elemData.element.style.filter = filterValue;
    },
    
    deleteElement(id, type) {
        const targetId = String(id);
        this.elements = this.elements.filter((entry) => {
            const entryId = String(entry.id);
            if (entryId === `${type}-${targetId}`) return false;
            if (entryId === targetId) return false;
            return !entryId.endsWith(`-${targetId}`);
        });
        this.layers = this.layers.filter(l => String(l.id) !== String(id));
        
        const elem = document.getElementById(`${type}-${id}`) || document.getElementById(`elem-${id}`);
        if (elem) elem.remove();
        
        const layerElem = document.getElementById(`layer-${id}`);
        if (layerElem) layerElem.remove();
        
        if (this.selectedElement?.id === `${type}-${id}` || this.selectedElement?.id === `elem-${id}`) {
            this.selectedElement = null;
        }
        
        this.saveState();
    }
};

PostEditor.init();

// ========== BACKGROUND TOGGLE ==========
const bgToggle = document.getElementById('rihanna-mode');
if (bgToggle) {
    // Load saved preference
    const savedMode = localStorage.getItem('rihannaMode');
    if (savedMode === 'true') {
        bgToggle.checked = true;
        document.body.classList.add('rihanna-mode');
    }

    bgToggle.addEventListener('change', function() {
        if (this.checked) {
            document.body.classList.add('rihanna-mode');
            localStorage.setItem('rihannaMode', 'true');
        } else {
            document.body.classList.remove('rihanna-mode');
            localStorage.setItem('rihannaMode', 'false');
        }
    });
}
