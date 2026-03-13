/**
 * Advanced Text Editor Modal
 * Allows double-click editing with per-segment formatting (color, font-size, bold, italic)
 */

class TextEditorModal {
    constructor() {
        this.currentField = null;
        this.currentValue = '';
        this.setupModal();
    }

    setupModal() {
        // Create modal HTML if it doesn't exist
        if (!document.getElementById('text-editor-modal')) {
            const modal = document.createElement('div');
            modal.id = 'text-editor-modal';
            modal.className = 'text-editor-modal';
            modal.innerHTML = `
                <div class="text-editor-content">
                    <div class="text-editor-header">
                        <h3>Rich Text Editor</h3>
                        <button class="text-editor-close">&times;</button>
                    </div>
                    <div class="text-editor-toolbar">
                        <div class="toolbar-section">
                            <label>Color:</label>
                            <input type="color" id="text-editor-color" value="#000000">
                        </div>
                        <div class="toolbar-section">
                            <label>Font Size:</label>
                            <select id="text-editor-font-size">
                                <option value="">-- Default --</option>
                                <option value="small">Small</option>
                                <option value="normal">Normal</option>
                                <option value="large">Large</option>
                                <option value="14px">14px</option>
                                <option value="16px">16px</option>
                                <option value="18px">18px</option>
                                <option value="20px">20px</option>
                                <option value="24px">24px</option>
                                <option value="28px">28px</option>
                                <option value="32px">32px</option>
                            </select>
                        </div>
                        <div class="toolbar-section">
                            <button id="text-editor-bold" title="Bold" class="format-btn">
                                <strong>B</strong>
                            </button>
                            <button id="text-editor-italic" title="Italic" class="format-btn">
                                <em>I</em>
                            </button>
                        </div>
                        <button id="text-editor-apply-format" class="apply-format-btn">Apply to Selection</button>
                    </div>
                    <div class="text-editor-text-area">
                        <div id="text-editor-textarea" class="text-editor-editor" contenteditable="true" data-placeholder="Double-click a text field to edit"></div>
                    </div>
                    <div class="text-editor-footer">
                        <p style="font-size: 12px; color: #666; margin: 0;">
                            💡 Tip: Highlight text to apply color, font size, or style formatting to just that selection.
                        </p>
                    </div>
                    <div class="text-editor-buttons">
                        <button id="text-editor-save" class="btn-save">Save</button>
                        <button id="text-editor-cancel" class="btn-cancel">Cancel</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            // Add styles
            this.addStyles();
            
            // Close modal when clicking outside the content area
            document.getElementById('text-editor-modal').addEventListener('click', (e) => {
                if (e.target.id === 'text-editor-modal') {
                    this.close();
                }
            });

            // Event listeners
            document.querySelector('.text-editor-close').addEventListener('click', () => this.close());
            document.getElementById('text-editor-cancel').addEventListener('click', () => this.close());
            document.getElementById('text-editor-save').addEventListener('click', () => this.save());
            document.getElementById('text-editor-apply-format').addEventListener('click', () => this.applyFormatToSelection());
            document.getElementById('text-editor-bold').addEventListener('click', () => this.toggleBold());
            document.getElementById('text-editor-italic').addEventListener('click', () => this.toggleItalic());
        }
    }

    addStyles() {
        if (!document.getElementById('text-editor-modal-styles')) {
            const style = document.createElement('style');
            style.id = 'text-editor-modal-styles';
            style.textContent = `
                .text-editor-modal {
                    display: none;
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.5);
                    z-index: 10000;
                    align-items: center;
                    justify-content: center;
                }

                .text-editor-modal.active {
                    display: flex;
                }

                .text-editor-content {
                    background: white;
                    border-radius: 8px;
                    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
                    width: 90%;
                    max-width: 600px;
                    max-height: 80vh;
                    display: flex;
                    flex-direction: column;
                }

                .text-editor-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 16px 20px;
                    border-bottom: 1px solid #eee;
                }

                .text-editor-header h3 {
                    margin: 0;
                    font-size: 18px;
                }

                .text-editor-close {
                    background: none;
                    border: none;
                    font-size: 24px;
                    cursor: pointer;
                    color: #999;
                    padding: 0;
                    width: 30px;
                    height: 30px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .text-editor-close:hover {
                    color: #333;
                }

                .text-editor-toolbar {
                    padding: 12px 20px;
                    border-bottom: 1px solid #eee;
                    display: flex;
                    flex-wrap: wrap;
                    gap: 12px;
                    align-items: center;
                }

                .toolbar-section {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                }

                .toolbar-section label {
                    font-size: 13px;
                    font-weight: 500;
                    color: #555;
                }

                .toolbar-section input[type="color"] {
                    width: 40px;
                    height: 30px;
                    border: 1px solid #ddd;
                    border-radius: 4px;
                    cursor: pointer;
                }

                .toolbar-section select {
                    padding: 4px 8px;
                    border: 1px solid #ddd;
                    border-radius: 4px;
                    font-size: 12px;
                    cursor: pointer;
                }

                .format-btn {
                    padding: 6px 10px;
                    border: 1px solid #ddd;
                    background: white;
                    border-radius: 4px;
                    cursor: pointer;
                    min-width: 32px;
                    font-size: 13px;
                    transition: all 0.2s;
                }

                .format-btn:hover {
                    background: #f5f5f5;
                }

                .format-btn.active {
                    background: #333;
                    color: white;
                    border-color: #333;
                }

                .apply-format-btn {
                    padding: 6px 14px;
                    background: #2196F3;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 500;
                    transition: background 0.2s;
                }

                .apply-format-btn:hover {
                    background: #1976D2;
                }

                .text-editor-text-area {
                    flex: 1;
                    padding: 20px;
                    overflow: hidden;
                    min-height: 100px;
                }

                #text-editor-textarea {
                    width: 100%;
                    max-height: 400px;
                    border: 1px solid #ddd;
                    border-radius: 4px;
                    padding: 12px;
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    font-size: 14px;
                    box-sizing: border-box;
                    line-height: 1.6;
                    word-wrap: break-word;
                    white-space: pre-wrap;
                    user-select: text;
                    -webkit-user-select: text;
                    cursor: text;
                    overflow-y: auto;
                    outline: none;
                }

                #text-editor-textarea:focus {
                    outline: 2px solid #2196F3;
                    border-color: #2196F3;
                }

                #text-editor-textarea:empty:before {
                    content: attr(data-placeholder);
                    color: #999;
                    pointer-events: none;
                    user-select: none;
                }

                .text-editor-footer {
                    padding: 12px 20px;
                    border-top: 1px solid #eee;
                    background: #fafafa;
                }

                .text-editor-buttons {
                    padding: 16px 20px;
                    border-top: 1px solid #eee;
                    display: flex;
                    gap: 10px;
                    justify-content: flex-end;
                }

                .btn-save, .btn-cancel {
                    padding: 8px 20px;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 14px;
                    font-weight: 500;
                    transition: all 0.2s;
                }

                .btn-save {
                    background: #4CAF50;
                    color: white;
                }

                .btn-save:hover {
                    background: #45a049;
                }

                .btn-cancel {
                    background: #f0f0f0;
                    color: #333;
                }

                .btn-cancel:hover {
                    background: #e0e0e0;
                }
            `;
            document.head.appendChild(style);
        }
    }

    open(field, currentValue) {
        this.currentField = field;
        this.currentValue = currentValue || '';
        
        const editorDiv = document.getElementById('text-editor-textarea');
        editorDiv.textContent = this.currentValue;
        
        // Reset toolbar state
        document.getElementById('text-editor-bold').classList.remove('active');
        document.getElementById('text-editor-italic').classList.remove('active');
        document.getElementById('text-editor-color').value = '#000000';
        document.getElementById('text-editor-font-size').value = '';
        
        document.getElementById('text-editor-modal').classList.add('active');
        
        // Focus and select all text after modal is visible for better UX
        setTimeout(() => {
            editorDiv.focus();
            // Select all text in contenteditable
            const range = document.createRange();
            range.selectNodeContents(editorDiv);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        }, 50);
    }

    close() {
        document.getElementById('text-editor-modal').classList.remove('active');
        this.currentField = null;
    }

    save() {
        if (!this.currentField) return;
        
        const editorDiv = document.getElementById('text-editor-textarea');
        // Extract text while preserving line breaks from <br> elements
        const newValue = this.getTextWithLineBreaks(editorDiv);
        
        this.currentField.value = newValue;
        this.currentField.dispatchEvent(new Event('input', { bubbles: true }));
        
        this.close();
    }

    getTextWithLineBreaks(element) {
        let text = '';
        for (let node of element.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                text += node.textContent;
            } else if (node.nodeName === 'BR') {
                text += '\n';
            } else if (node.nodeName === 'DIV' || node.nodeName === 'P') {
                text += this.getTextWithLineBreaks(node) + '\n';
            } else {
                text += this.getTextWithLineBreaks(node);
            }
        }
        return text.trimEnd();
    }

    toggleBold() {
        const btn = document.getElementById('text-editor-bold');
        btn.classList.toggle('active');
    }

    toggleItalic() {
        const btn = document.getElementById('text-editor-italic');
        btn.classList.toggle('active');
    }

    applyFormatToSelection() {
        const editorDiv = document.getElementById('text-editor-textarea');
        const selection = window.getSelection();
        
        if (!selection.toString()) {
            alert('Please select some text first');
            return;
        }

        const selectedText = selection.toString();
        const color = document.getElementById('text-editor-color').value;
        const fontSize = document.getElementById('text-editor-font-size').value;
        const isBold = document.getElementById('text-editor-bold').classList.contains('active');
        const isItalic = document.getElementById('text-editor-italic').classList.contains('active');

        // Build format string
        let format = color;
        if (fontSize) format += '|' + fontSize;
        if (isBold) format += '|bold';
        if (isItalic) format += '|italic';

        // Create formatted text: "selectedText|format"
        const formattedText = `${selectedText}|${format}`;

        // Replace selected text with formatted version
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(formattedText);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        
        // Reset format controls
        document.getElementById('text-editor-bold').classList.remove('active');
        document.getElementById('text-editor-italic').classList.remove('active');
        document.getElementById('text-editor-color').value = '#000000';
        document.getElementById('text-editor-font-size').value = '';
    }
}

// Initialize modal when DOM is ready
const textEditorModal = new TextEditorModal();

// Setup contenteditable editor behavior
document.addEventListener('DOMContentLoaded', () => {
    const editorDiv = document.getElementById('text-editor-textarea');
    
    // Handle Enter key to insert <br> instead of creating block elements
    editorDiv.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const selection = window.getSelection();
            if (!selection.rangeCount) return;
            
            const range = selection.getRangeAt(0);
            const br = document.createElement('br');
            range.insertNode(br);
            
            // Ensure there's a text node after BR for cursor positioning
            if (!br.nextSibling) {
                br.parentNode.appendChild(document.createTextNode(''));
            }
            
            // Position cursor after BR
            range.setStartAfter(br);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
        }
    });
    
    // Handle paste to strip formatting and preserve line breaks
    editorDiv.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        const selection = window.getSelection();
        const range = selection.getRangeAt(0);
        range.deleteContents();
        
        // Split by newlines and insert with <br> elements
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
            if (i > 0) {
                const br = document.createElement('br');
                range.insertNode(br);
                range.setStartAfter(br);
            }
            const textNode = document.createTextNode(lines[i]);
            range.insertNode(textNode);
            range.setStartAfter(textNode);
        }
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
    });
    
    // Attach double-click handlers to text inputs
    const textInputs = ['speaker-name', 'speaker-position'];
    
    textInputs.forEach(inputId => {
        const input = document.getElementById(inputId);
        if (input) {
            input.addEventListener('dblclick', (e) => {
                textEditorModal.open(input, input.value);
            });
        }
    });
});
