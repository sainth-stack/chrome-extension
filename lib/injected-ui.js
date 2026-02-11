/**
 * Draggable floating UI with Shadow DOM
 * Appears on extension icon click, minimizes to corner button
 */

class InjectedUI {
  constructor(options = {}) {
    this.containerId = options.containerId || "autofill-widget-root";
    this.zIndex = options.zIndex || 2147483647; // Max z-index
    
    this.container = null;
    this.shadow = null;
    this.card = null;
    this.statusEl = null;
    this.isDragging = false;
    this.dragOffset = { x: 0, y: 0 };
    
    this._init();
  }

  /**
   * Initialize shadow DOM and inject UI
   */
  _init() {
    // Check if already mounted
    if (document.getElementById(this.containerId)) {
      console.warn("[InjectedUI] Already mounted");
      return;
    }

    // Create container
    this.container = document.createElement("div");
    this.container.id = this.containerId;
    this.container.style.cssText = `
      position: fixed;
      top: 80px;
      right: 20px;
      z-index: ${this.zIndex};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;

    // Attach shadow DOM (isolates styles)
    this.shadow = this.container.attachShadow({ mode: "open" });
    
    // Inject HTML and CSS
    this.shadow.innerHTML = this._getTemplate();
    
    // Mount to page
    document.documentElement.appendChild(this.container);
    
    // Get references
    this.card = this.shadow.querySelector(".autofill-card");
    this.statusEl = this.shadow.querySelector(".status-text");
    this.progressBar = this.shadow.querySelector(".progress-bar");
    
    // Start minimized
    this.hide();
    
    // Setup event listeners
    this._setupEvents();
  }

  /**
   * Get HTML template with inline CSS
   */
  _getTemplate() {
    return `
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        
        .autofill-card {
          width: 360px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.15);
          overflow: hidden;
          transition: opacity 0.2s ease;
          cursor: default;
        }
        
        .autofill-card.collapsed {
          display: none;
        }
        
        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 18px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          cursor: move;
          user-select: none;
        }
        
        .card-header:active {
          cursor: grabbing;
        }
        
        .card-title {
          font-size: 18px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        
        .header-actions {
          display: flex;
          gap: 8px;
        }
        
        .minimize-btn,
        .close-btn {
          background: rgba(255, 255, 255, 0.2);
          border: none;
          color: white;
          font-size: 20px;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s;
        }
        
        .minimize-btn:hover,
        .close-btn:hover {
          background: rgba(255, 255, 255, 0.3);
        }
        
        .minimize-btn {
          font-size: 24px;
          line-height: 0;
        }
        
        .card-body {
          padding: 20px 18px;
        }
        
        .status-container {
          margin-bottom: 16px;
        }
        
        .status-text {
          font-size: 14px;
          color: #475569;
          margin-bottom: 8px;
          min-height: 20px;
        }
        
        .status-text.loading {
          color: #3b82f6;
        }
        
        .status-text.success {
          color: #10b981;
          font-weight: 600;
        }
        
        .status-text.error {
          color: #ef4444;
          font-weight: 600;
        }
        
        .progress-container {
          width: 100%;
          height: 4px;
          background: #e2e8f0;
          border-radius: 2px;
          overflow: hidden;
        }
        
        .progress-bar {
          height: 100%;
          width: 0%;
          background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
          transition: width 0.3s ease;
        }
        
        .action-btn {
          width: 100%;
          padding: 12px 16px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 10px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.1s, opacity 0.2s;
        }
        
        .action-btn:hover {
          transform: translateY(-1px);
        }
        
        .action-btn:active {
          transform: translateY(0);
        }
        
        .action-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
          transform: none;
        }
        
        .mini-fab {
          position: fixed;
          bottom: 24px;
          right: 24px;
          width: 64px;
          height: 64px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 50%;
          font-size: 28px;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(102, 126, 234, 0.4);
          transition: transform 0.2s;
          display: none;
          align-items: center;
          justify-content: center;
        }
        
        .mini-fab:hover {
          transform: scale(1.1);
        }
        
        .mini-fab:active {
          transform: scale(0.95);
        }
        
        .autofill-card.collapsed ~ .mini-fab {
          display: flex;
        }
        
        .field-count {
          font-size: 13px;
          color: #64748b;
          margin-bottom: 12px;
        }
      </style>
      
      <div class="autofill-card">
        <div class="card-header" id="drag-handle">
          <div class="card-title">✨ Auto-Fill Assistant</div>
          <div class="header-actions">
            <button class="minimize-btn" id="minimize-btn" title="Minimize">−</button>
            <button class="close-btn" id="close-btn" title="Close">×</button>
          </div>
        </div>
        <div class="card-body">
          <div class="status-container">
            <div class="status-text">Ready to auto-fill</div>
            <div class="progress-container">
              <div class="progress-bar"></div>
            </div>
          </div>
          <div class="field-count" id="field-count"></div>
          <button class="action-btn" id="action-btn">Scan & Fill Form</button>
        </div>
      </div>
      
      <button class="mini-fab" id="open-btn">✨</button>
    `;
  }

  /**
   * Setup event listeners
   */
  _setupEvents() {
    const closeBtn = this.shadow.getElementById("close-btn");
    const minimizeBtn = this.shadow.getElementById("minimize-btn");
    const openBtn = this.shadow.getElementById("open-btn");
    const actionBtn = this.shadow.getElementById("action-btn");
    const dragHandle = this.shadow.getElementById("drag-handle");
    
    // Close completely
    closeBtn?.addEventListener("click", () => {
      this.card.classList.add("collapsed");
    });
    
    // Minimize to corner button
    minimizeBtn?.addEventListener("click", () => {
      this.hide();
    });
    
    // Reopen from corner button
    openBtn?.addEventListener("click", () => {
      this.show();
    });
    
    // Dragging functionality
    if (dragHandle) {
      dragHandle.addEventListener("mousedown", (e) => this._startDrag(e));
    }
    
    document.addEventListener("mousemove", (e) => this._onDrag(e));
    document.addEventListener("mouseup", () => this._stopDrag());
    
    // Action button handler will be set externally
    this.actionBtn = actionBtn;
  }
  
  /**
   * Start dragging
   */
  _startDrag(e) {
    if (e.target.closest('button')) return; // Don't drag when clicking buttons
    
    this.isDragging = true;
    const rect = this.container.getBoundingClientRect();
    this.dragOffset = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }
  
  /**
   * Handle drag movement
   */
  _onDrag(e) {
    if (!this.isDragging) return;
    
    e.preventDefault();
    
    let x = e.clientX - this.dragOffset.x;
    let y = e.clientY - this.dragOffset.y;
    
    // Keep within viewport
    const maxX = window.innerWidth - this.container.offsetWidth;
    const maxY = window.innerHeight - this.container.offsetHeight;
    
    x = Math.max(0, Math.min(x, maxX));
    y = Math.max(0, Math.min(y, maxY));
    
    this.container.style.left = x + "px";
    this.container.style.top = y + "px";
    this.container.style.right = "auto";
  }
  
  /**
   * Stop dragging
   */
  _stopDrag() {
    this.isDragging = false;
  }

  /**
   * Set loading state
   */
  setLoading(message = "Processing...") {
    if (!this.statusEl) return;
    
    this.statusEl.textContent = message;
    this.statusEl.className = "status-text loading";
    
    if (this.actionBtn) this.actionBtn.disabled = true;
    if (this.progressBar) this.progressBar.style.width = "70%";
  }

  /**
   * Set success state
   */
  setSuccess(message = "Completed successfully!") {
    if (!this.statusEl) return;
    
    this.statusEl.textContent = message;
    this.statusEl.className = "status-text success";
    
    if (this.actionBtn) this.actionBtn.disabled = false;
    if (this.progressBar) this.progressBar.style.width = "100%";
    
    // Reset after delay
    setTimeout(() => {
      if (this.progressBar) this.progressBar.style.width = "0%";
    }, 2000);
  }

  /**
   * Set error state
   */
  setError(message = "Something went wrong") {
    if (!this.statusEl) return;
    
    this.statusEl.textContent = message;
    this.statusEl.className = "status-text error";
    
    if (this.actionBtn) this.actionBtn.disabled = false;
    if (this.progressBar) this.progressBar.style.width = "0%";
  }

  /**
   * Set field count
   */
  setFieldCount(count) {
    const el = this.shadow.getElementById("field-count");
    if (el) {
      el.textContent = count > 0 ? `${count} field${count === 1 ? "" : "s"} detected` : "";
    }
  }

  /**
   * Set progress percentage (0-100)
   */
  setProgress(percent) {
    if (this.progressBar) {
      this.progressBar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    }
  }

  /**
   * Hide the card (minimize to corner button)
   */
  hide() {
    if (this.card) {
      this.card.classList.add("collapsed");
    }
  }

  /**
   * Show the card
   */
  show() {
    if (this.card) {
      this.card.classList.remove("collapsed");
    }
  }
  
  /**
   * Toggle visibility
   */
  toggle() {
    if (this.card.classList.contains("collapsed")) {
      this.show();
    } else {
      this.hide();
    }
  }

  /**
   * Set custom text
   */
  setText(text) {
    if (this.statusEl) {
      this.statusEl.textContent = text;
      this.statusEl.className = "status-text";
    }
  }

  /**
   * Register action button click handler
   */
  onAction(callback) {
    if (this.actionBtn) {
      this.actionBtn.addEventListener("click", callback);
    }
  }

  /**
   * Destroy and remove from DOM
   */
  destroy() {
    if (this.container) {
      this.container.remove();
      this.container = null;
      this.shadow = null;
    }
  }
}

// Export for use in content script
export default InjectedUI;
