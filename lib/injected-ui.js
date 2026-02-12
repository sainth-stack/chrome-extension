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
    this.statusEl = this.shadow.getElementById("status-text");
    this.progressBar = this.shadow.getElementById("progress-bar");
    
    // Start minimized
    this.hide();
    
    // Setup event listeners
    this._setupEvents();
  }

  /**
   * Get HTML template with inline CSS (Simplify-style with tabs)
   */
  _getTemplate() {
    return `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .autofill-card {
          width: 380px;
          max-height: 520px;
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          box-shadow: 0 10px 40px rgba(0,0,0,0.12);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          cursor: default;
        }
        .autofill-card.collapsed { display: none; }
        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 14px;
          background: #fff;
          border-bottom: 1px solid #e5e7eb;
          cursor: move;
          user-select: none;
        }
        .card-header:active { cursor: grabbing; }
        .logo-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .logo-icon {
          width: 24px;
          height: 24px;
          background: linear-gradient(135deg, #38bdf8 0%, #0ea5e9 100%);
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          font-size: 14px;
          font-weight: 700;
        }
        .card-title {
          font-size: 16px;
          font-weight: 700;
          color: #111;
        }
        .head-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .head-btn {
          background: none;
          border: none;
          color: #6b7280;
          font-size: 12px;
          padding: 4px 8px;
          cursor: pointer;
        }
        .head-btn:hover { color: #111; }
        .close-btn {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          padding: 0;
          justify-content: center;
          font-size: 18px;
        }
        .tabs {
          display: flex;
          padding: 0 10px 0 14px;
          gap: 4px;
          border-bottom: 1px solid #e5e7eb;
          background: #fafafa;
        }
        .tab {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 10px 12px;
          font-size: 13px;
          font-weight: 500;
          color: #6b7280;
          background: none;
          border: none;
          border-bottom: 2px solid transparent;
          margin-bottom: -1px;
          cursor: pointer;
        }
        .tab:hover { color: #374151; }
        .tab.active {
          color: #0ea5e9;
          background: rgba(14, 165, 233, 0.08);
          border-bottom-color: #0ea5e9;
        }
        .tab svg { width: 16px; height: 16px; flex-shrink: 0; }
        .card-body {
          padding: 14px;
          overflow-y: auto;
          flex: 1;
        }
        .panel { display: none; }
        .panel.active { display: block; }
        .autofill-box {
          background: linear-gradient(135deg, #1d4ed8 0%, #2563eb 50%, #3b82f6 100%);
          border-radius: 10px;
          padding: 14px 16px;
          color: #fff;
          margin-bottom: 12px;
        }
        .autofill-box h3 {
          margin: 0 0 6px 0;
          font-size: 14px;
          font-weight: 600;
        }
        .autofill-box .status-text {
          color: rgba(255,255,255,0.95);
          margin-bottom: 8px;
          min-height: 18px;
          font-size: 13px;
        }
        .autofill-box .status-text.loading { color: #fef08a; }
        .autofill-box .status-text.success { color: #86efac; font-weight: 600; }
        .autofill-box .status-text.error { color: #fca5a5; font-weight: 600; }
        .progress-container {
          width: 100%;
          height: 4px;
          background: rgba(255,255,255,0.3);
          border-radius: 2px;
          margin-bottom: 10px;
          overflow: hidden;
        }
        .progress-bar {
          height: 100%;
          width: 0%;
          background: #fff;
          transition: width 0.3s ease;
        }
        .action-btn {
          width: 100%;
          padding: 10px 16px;
          background: #fff;
          color: #2563eb;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
        }
        .action-btn:hover { background: #f0fdfa; }
        .action-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .footer-links {
          display: flex;
          justify-content: space-between;
          margin-top: 12px;
          padding-top: 10px;
          border-top: 1px solid #e5e7eb;
        }
        .footer-link {
          background: none;
          border: none;
          color: #0ea5e9;
          font-size: 13px;
          cursor: pointer;
        }
        .footer-link:hover { text-decoration: underline; }
        .keywords-section { margin-bottom: 12px; }
        .keywords-section label { display: block; font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 6px; }
        .resume-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          background: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          margin-bottom: 10px;
        }
        .resume-row span { flex: 1; font-size: 13px; color: #374151; }
        .tailor-btn {
          width: 100%;
          padding: 10px;
          background: #e0f2fe;
          color: #0369a1;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          margin-bottom: 12px;
        }
        .keyword-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 12px 14px;
          margin-bottom: 12px;
        }
        .keyword-card h4 { margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #111; }
        .keyword-card .score-text { font-size: 12px; color: #6b7280; margin-bottom: 8px; }
        /* High/Low Priority sections - light blue bg (HireMateAI theme) */
        .kw-priority-section {
          margin-bottom: 14px;
          background: rgba(96, 165, 250, 0.04);
          border: 1px solid #C5CAD1;
          border-radius: 10px;
          overflow: hidden;
        }
        .kw-priority-section:last-child { margin-bottom: 0; }
        .kw-priority-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: rgba(96, 165, 250, 0.08);
          border-bottom: 1px solid #C5CAD1;
        }
        .kw-priority-title {
          font-size: 13px;
          font-weight: 600;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .kw-priority-count { font-size: 13px; font-weight: 600; color: #2563eb; }
        .kw-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px 14px;
          font-size: 12px;
          padding: 12px 14px;
        }
        .kw-item { display: flex; align-items: center; gap: 8px; }
        .kw-check {
          width: 16px;
          height: 16px;
          border-radius: 3px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          font-size: 10px;
          font-weight: bold;
        }
        .kw-check.kw-matched { background: #2563eb; }
        .kw-check.kw-unmatched { background: #6b7280; }
        .kw-matched { color: #2563eb; }
        .kw-unmatched { color: #6b7280; }
        .profile-cards {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-bottom: 12px;
        }
        .profile-card {
          background: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 12px;
          cursor: pointer;
        }
        .profile-card:hover { background: #f3f4f6; }
        .profile-card h4 { margin: 0 0 4px 0; font-size: 13px; color: #111; }
        .profile-card p { margin: 0; font-size: 11px; color: #6b7280; }
        .copy-tip {
          background: #e0f2fe;
          color: #0369a1;
          padding: 10px 12px;
          border-radius: 8px;
          font-size: 12px;
          margin-bottom: 12px;
        }
        .profile-section { padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
        .profile-section:last-child { border-bottom: none; }
        .profile-section h4 { margin: 0 0 6px 0; font-size: 12px; font-weight: 600; color: #374151; }
        .profile-section .value { font-size: 13px; color: #111; }
        .field-count { font-size: 11px; color: rgba(255,255,255,0.8); margin-bottom: 6px; }
        .mini-fab {
          position: fixed;
          bottom: 24px;
          right: 24px;
          width: 56px;
          height: 56px;
          background: linear-gradient(135deg, #2563eb 0%, #3b82f6 100%);
          color: white;
          border: none;
          border-radius: 50%;
          font-size: 18px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
          display: none;
          align-items: center;
          justify-content: center;
        }
        .mini-fab:hover { transform: scale(1.1); }
        .autofill-card.collapsed ~ .mini-fab { display: flex; }
      </style>
      <div class="autofill-card">
        <div class="card-header" id="drag-handle">
          <div class="logo-wrap">
            <div class="logo-icon"></div>
            <span class="card-title">HireMate</span>
          </div>
          <div class="head-actions">      
            <button type="button" class="close-btn head-btn" id="close-btn" title="Close">×</button>
          </div>
        </div>
        <div class="tabs">
          <button type="button" class="tab active" data-tab="autofill">Autofill</button>
          <button type="button" class="tab" data-tab="keywords">Keywords Score</button>
          <button type="button" class="tab" data-tab="profile">Profile</button>
        </div>
        <div class="card-body">
          <div class="panel active" id="panel-autofill">
            <div class="autofill-box">
              <h3>Autofill this job application!</h3>
              <div class="status-text" id="status-text">You have saved 0 minutes by autofilling so far</div>
              <div class="progress-container"><div class="progress-bar" id="progress-bar"></div></div>
              <div class="field-count" id="field-count"></div>
              <button type="button" class="action-btn" id="action-btn">Autofill this page</button>
            </div>
            <div class="footer-links">
              <button type="button" class="footer-link">Save Job Instead</button>
              <button type="button" class="footer-link">Get referrals →</button>
            </div>
          </div>
          <div class="panel" id="panel-keywords">
            <div class="keywords-section">
              <label>Resume</label>
              <div class="resume-row"><span>Default resume</span><button type="button">›</button></div>
              <button type="button" class="tailor-btn">Tailor Resume</button>
            </div>
            <div class="keyword-card">
              <h4>Keyword Match – Needs Work</h4>
              <p class="score-text">Your resume has 9 out of 24 (38%) keywords that appear in the job description.</p>
              <p style="font-size:11px;background:#fef9c3;padding:6px 8px;border-radius:6px;margin:0 0 12px 0;">Try to get your score above <strong>70%</strong> to increase your chances!</p>
              <div class="kw-priority-section">
                <div class="kw-priority-header">
                  <span class="kw-priority-title">High Priority Keywords ?</span>
                  <span class="kw-priority-count">8/20</span>
                </div>
                <div class="kw-grid">
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">Angular</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">MongoDB</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">JSON</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">JavaScript</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">Bootstrap</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">ReactJS</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">Python</span></div>
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">XML</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">Apigee</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">Cassandra</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">HBase</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">NoSQL</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">C#</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">HTML</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">Spring</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">DOM</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">jQuery</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">ZeroMQ</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">Java</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">Ruby</span></div>
                </div>
              </div>
              <div class="kw-priority-section">
                <div class="kw-priority-header">
                  <span class="kw-priority-title">Low Priority Keywords ?</span>
                  <span class="kw-priority-count">1/4</span>
                </div>
                <div class="kw-grid">
                  <div class="kw-item"><span class="kw-check kw-matched">✓</span><span class="kw-matched">API</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">user interface</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">machine learning</span></div>
                  <div class="kw-item"><span class="kw-check kw-unmatched">✓</span><span class="kw-unmatched">customer engagement</span></div>
                </div>
              </div>
            </div>
          </div>
          <div class="panel" id="panel-profile">
            <div class="profile-cards">
              <div class="profile-card"><h4>Job Matches</h4><p>Fill out my preferences →</p></div>
              <div class="profile-card"><h4>Job Tracker</h4><p>Add your first job! →</p></div>
            </div>
            <div class="copy-tip">Click any block of text below to copy it! Reference your profile to fill out your application.</div>
            <div class="profile-section"><h4>Personal Information</h4><p class="value">Add your profile in settings</p></div>
            <div class="profile-section"><h4>Education</h4><p class="value">No education provided.</p></div>
            <div class="profile-section"><h4>Experience</h4><p class="value">No experience provided.</p></div>
          </div>
        </div>
      </div>
      <button class="mini-fab" id="open-btn">S</button>
    `;
  }

  /**
   * Setup event listeners
   */
  _setupEvents() {
    const closeBtn = this.shadow.getElementById("close-btn");
    const openBtn = this.shadow.getElementById("open-btn");
    const actionBtn = this.shadow.getElementById("action-btn");
    const dragHandle = this.shadow.getElementById("drag-handle");

    closeBtn?.addEventListener("click", () => this.hide());
    openBtn?.addEventListener("click", () => this.show());

    if (dragHandle) {
      dragHandle.addEventListener("mousedown", (e) => this._startDrag(e));
    }
    document.addEventListener("mousemove", (e) => this._onDrag(e));
    document.addEventListener("mouseup", () => this._stopDrag());

    // Tab switching
    this.shadow.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.shadow.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
        this.shadow.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
        tab.classList.add("active");
        const panel = this.shadow.getElementById("panel-" + tab.dataset.tab);
        if (panel) panel.classList.add("active");
      });
    });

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
