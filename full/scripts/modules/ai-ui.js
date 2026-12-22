/* ============================================================
   ai-ui.js — واجهة المساعد الذكي EGYCODE Brain
   ============================================================
   Chat-like interface مع:
     - رسائل user و assistant
     - اقتراحات أسئلة شائعة
     - عرض جداول واحصائيات تفاعلية
     - تأثيرات حركية لإحساس "الذكاء"
   ============================================================ */
'use strict';

const AIUIModule = {
  _messages: [],

  render: () => {
    const suggestions = AIBrain.getSuggestions();
    const suggestionsByCategory = {};
    suggestions.forEach(s => {
      if (!suggestionsByCategory[s.category]) suggestionsByCategory[s.category] = [];
      suggestionsByCategory[s.category].push(s);
    });

    let suggestionsHtml = '';
    Object.entries(suggestionsByCategory).forEach(([cat, items]) => {
      const catIcon = { 'مبيعات': '📊', 'عملاء': '👥', 'منتجات': '📦', 'مالية': '💰', 'مخزون': '💎', 'مصروفات': '💸', 'تحليل': '📈' }[cat] || '✨';
      suggestionsHtml += `
        <div style="margin-bottom: 14px;">
          <div style="font-size: 12px; font-weight: 800; color: var(--text-secondary); margin-bottom: 6px;">${catIcon} ${cat}</div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            ${items.map(s => `
              <button class="ai-suggestion-chip" onclick="AIUIModule.ask('${s.text.replace(/'/g, "\\'")}')">
                ${s.icon} ${s.text}
              </button>
            `).join('')}
          </div>
        </div>`;
    });

    document.getElementById('page-ai').innerHTML = `
      <div class="ai-container">
        <!-- Header -->
        <div class="ai-header">
          <div class="ai-header-icon">🤖</div>
          <div style="flex: 1;">
            <h2 style="font-size: 24px; font-weight: 900; margin: 0; background: linear-gradient(135deg, #FF6B35, #FF9A56); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">EGYCODE Brain</h2>
            <p style="font-size: 12px; color: var(--text-secondary); margin: 2px 0 0;">المساعد الذكي للأعمال • أوفلاين 100% • نتائج فورية ودقيقة</p>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="AIUIModule.clear()">🗑️ مسح المحادثة</button>
        </div>

        <!-- Welcome / Messages -->
        <div id="ai-messages" class="ai-messages">
          ${AIUIModule._messages.length === 0 ? `
            <div class="ai-welcome">
              <div class="ai-welcome-bot">
                <div class="ai-bubble assistant">
                  <div style="font-size: 14px; line-height: 1.8;">
                    أهلاً يا فندم! 👋 أنا <strong>EGYCODE Brain</strong>، مساعدك الذكي اللي مذاكر البرنامج كله.
                    <br><br>
                    أقدر أعملك 3 حاجات:
                    <br>
                    📊 <strong>أحلّل وأجاوب:</strong> "بعنا بكام؟"، "مين أكبر مدين؟"، "اعرض أسماء العملاء"
                    <br>
                    ⚡ <strong>أنفّذ أوامر:</strong> "ادفع 2000 لبدر"، "حصلت 500 من أحمد" (بعد تأكيدك)
                    <br>
                    🧭 <strong>أوصّلك لأي صفحة:</strong> "افتح المبيعات"، "ودّيني للتقارير"
                    <br><br>
                    وكل ده في حدود صلاحياتك. اكتب طلبك بالعامي وأنا أفهمك. 🤖
                  </div>
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Suggestions -->
        <div id="ai-suggestions" class="ai-suggestions">
          <div style="font-size: 13px; font-weight: 800; margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
            💡 <span>أسئلة شائعة تقدر تسألني عنها:</span>
          </div>
          ${suggestionsHtml}
        </div>

        <!-- Input -->
        <div class="ai-input-area">
          <input type="text" id="ai-question" class="ai-input"
                 placeholder="اكتب سؤالك هنا... مثلاً: بعنا بكام النهارده؟"
                 onkeydown="if(event.key==='Enter') AIUIModule.submit()">
          <button class="ai-send-btn" onclick="AIUIModule.submit()">
            📤 اسأل
          </button>
        </div>
      </div>
    `;

    // إعادة عرض الرسائل لو موجودة
    if (AIUIModule._messages.length > 0) {
      AIUIModule._renderMessages();
    }
  },

  /* ============================================================
     submit — إرسال السؤال من الـ input
     ============================================================ */
  submit: () => {
    const input = document.getElementById('ai-question');
    if (!input) return;
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    AIUIModule.ask(q);
  },

  /* ============================================================
     ask — السؤال الفعلي + الرد
     ============================================================ */
  ask: (question) => {
    // أضف سؤال المستخدم
    AIUIModule._messages.push({ role: 'user', content: question, timestamp: Date.now() });
    AIUIModule._renderMessages();

    // إخفاء الاقتراحات بعد أول سؤال
    const sugg = document.getElementById('ai-suggestions');
    if (sugg) sugg.style.display = 'none';

    // مؤشر التفكير
    AIUIModule._showThinking();

    // محاكاة بسيطة للتفكير (200-500ms لإحساس استجابة طبيعية)
    setTimeout(() => {
      const result = AIBrain.ask(question);
      AIUIModule._hideThinking();
      AIUIModule._messages.push({
        role: 'assistant',
        content: result,
        timestamp: Date.now()
      });
      AIUIModule._renderMessages();
      AIUIModule._scrollToBottom();
    }, 300 + Math.random() * 400);
  },

  /* ============================================================
     _renderMessages — رسم الرسائل
     ============================================================ */
  _renderMessages: () => {
    const container = document.getElementById('ai-messages');
    if (!container) return;
    let html = '';

    AIUIModule._messages.forEach(msg => {
      if (msg.role === 'user') {
        html += `
          <div class="ai-message-row user">
            <div class="ai-bubble user">
              ${UI.esc(msg.content)}
            </div>
            <div class="ai-avatar user">👤</div>
          </div>`;
      } else {
        html += `
          <div class="ai-message-row assistant">
            <div class="ai-avatar assistant">🤖</div>
            <div class="ai-bubble assistant">
              ${AIUIModule._renderResult(msg.content)}
            </div>
          </div>`;
      }
    });

    container.innerHTML = html;
    AIUIModule._scrollToBottom();
  },

  /* ============================================================
     _renderResult — تحويل نتيجة AIBrain لـ HTML
     ============================================================ */
  _renderResult: (result) => {
    let html = `<div class="ai-result-title">${UI.esc(result.title)}</div>`;
    // دعم newlines في الـ narrative
    html += `<div class="ai-result-narrative">${UI.esc(result.narrative).replace(/\n/g, '<br>')}</div>`;

    if (result.type === 'metric') {
      html += `<div class="ai-main-metric">
        <div class="ai-main-label">${UI.esc(result.mainLabel)}</div>
        <div class="ai-main-value">${typeof result.mainValue === 'number' ? UI.cur(result.mainValue) : UI.esc(result.mainValue)}</div>
      </div>`;
      if (result.cards && result.cards.length > 0) {
        html += `<div class="ai-cards-grid">`;
        result.cards.forEach(card => {
          const colorClass = {
            'green': 'ai-card-green',
            'red': 'ai-card-red',
            'blue': 'ai-card-blue',
            'gold': 'ai-card-gold'
          }[card.color] || 'ai-card-gold';
          html += `
            <div class="ai-card ${colorClass}">
              <div class="ai-card-label">${UI.esc(card.label)}</div>
              <div class="ai-card-value">${card.isMoney || typeof card.value === 'number' ? (card.isMoney ? UI.cur(card.value) : card.value) : UI.esc(String(card.value))}</div>
            </div>`;
        });
        html += `</div>`;
      }
    }

    if (result.type === 'table' && result.rows && result.rows.length > 0) {
      if (result.summary) {
        html += '<div class="ai-summary">';
        Object.entries(result.summary).forEach(([key, val]) => {
          html += `<div class="ai-summary-item"><span>${UI.esc(key)}:</span> <strong>${UI.esc(String(val))}</strong></div>`;
        });
        html += '</div>';
      }
      html += '<div class="ai-table-wrap"><table class="ai-table"><thead><tr>';
      result.headers.forEach(h => html += `<th>${UI.esc(h)}</th>`);
      html += '</tr></thead><tbody>';
      result.rows.forEach(row => {
        html += '<tr>';
        row.forEach(cell => html += `<td>${UI.esc(String(cell))}</td>`);
        html += '</tr>';
      });
      html += '</tbody></table></div>';
    }

    if ((result.type === 'help' || result.type === 'unknown') && result.examples) {
      html += '<div class="ai-examples">';
      html += '<div style="font-size:12px;font-weight:800;margin-bottom:8px;color:var(--text-secondary);">جرّب تسأل:</div>';
      result.examples.forEach(ex => {
        html += `<button class="ai-suggestion-chip" onclick="AIUIModule.ask('${ex.replace(/'/g, "\\'")}')">${UI.esc(ex)}</button>`;
      });
      html += '</div>';
    }

    // 🤔 عرض الاحتمالات الـ 3 (clarify)
    if (result.type === 'clarify' && result.options) {
      html += '<div class="ai-clarify-options">';
      result.options.forEach(opt => {
        const safeIntent = opt.intent.replace(/'/g, "\\'");
        const safeExample = (opt.example || '').replace(/'/g, "\\'");
        html += `<button class="ai-clarify-btn" onclick="AIUIModule.chooseIntent('${safeIntent}', '${safeExample}')">
          <span style="font-weight:800;">${UI.esc(opt.label)}</span>
          <span style="font-size:11px;opacity:0.7;display:block;margin-top:2px;">مثال: ${UI.esc(opt.example || '')}</span>
        </button>`;
      });
      html += '</div>';
    }

    // ⚡ كارت تأكيد الأمر (actionConfirm)
    if (result.type === 'actionConfirm' && result.actionData) {
      html += `<div class="ai-action-confirm">`;
      if (result.currentInfo) {
        html += `<div class="ai-action-info">📊 ${UI.esc(result.currentInfo)}</div>`;
      }
      const dataStr = encodeURIComponent(JSON.stringify(result.actionData));
      html += `<div class="ai-action-buttons">
        <button class="ai-action-cancel" onclick="AIUIModule.cancelAction(this)">إلغاء</button>
        <button class="ai-action-confirm-btn" onclick="AIUIModule.confirmAction('${dataStr}', this)">${UI.esc(result.confirmLabel || '✅ تأكيد')}</button>
      </div>`;
      html += `</div>`;
    }

    // 🔀 توجيه لصفحة (actionRedirect)
    if (result.type === 'actionRedirect' && result.redirectPage) {
      html += `<div class="ai-action-confirm">
        <button class="ai-action-confirm-btn" style="width:100%;" onclick="App.renderPage('${result.redirectPage}')">${UI.esc(result.redirectLabel || 'اذهب')}</button>
      </div>`;
    }

    return html;
  },

  /* ============================================================
     _showThinking — مؤشر تفكير
     ============================================================ */
  _showThinking: () => {
    const container = document.getElementById('ai-messages');
    if (!container) return;
    const thinking = document.createElement('div');
    thinking.id = 'ai-thinking';
    thinking.className = 'ai-message-row assistant';
    thinking.innerHTML = `
      <div class="ai-avatar assistant">🤖</div>
      <div class="ai-bubble assistant ai-thinking">
        <div class="ai-thinking-dots">
          <span></span><span></span><span></span>
        </div>
        <span style="font-size:12px;color:var(--text-secondary);">جاري التحليل...</span>
      </div>`;
    container.appendChild(thinking);
    AIUIModule._scrollToBottom();
  },

  _hideThinking: () => {
    const el = document.getElementById('ai-thinking');
    if (el) el.remove();
  },

  _scrollToBottom: () => {
    setTimeout(() => {
      const container = document.getElementById('ai-messages');
      if (container) container.scrollTop = container.scrollHeight;
    }, 50);
  },

  /* ============================================================
     ⚡ confirmAction — تنفيذ الأمر بعد التأكيد
     ============================================================ */
  confirmAction: (dataStr, btnEl) => {
    let actionData;
    try {
      actionData = JSON.parse(decodeURIComponent(dataStr));
    } catch (e) {
      UI.toast('خطأ في بيانات الأمر', 'error');
      return;
    }
    // عطّل الأزرار
    const container = btnEl.closest('.ai-action-confirm');
    if (container) container.innerHTML = '<div style="text-align:center;padding:8px;color:var(--text-secondary);">⏳ جاري التنفيذ...</div>';

    setTimeout(() => {
      const result = AIBrain.executeAction(actionData);
      AIUIModule._messages.push({ role: 'assistant', content: result, timestamp: Date.now() });
      AIUIModule._renderMessages();
      AIUIModule._scrollToBottom();
    }, 300);
  },

  cancelAction: (btnEl) => {
    const container = btnEl.closest('.ai-action-confirm');
    if (container) container.innerHTML = '<div style="text-align:center;padding:8px;color:var(--text-secondary);">❌ تم الإلغاء</div>';
  },

  /* ============================================================
     🎯 chooseIntent — لما المستخدم يختار من الاحتمالات الـ 3
     ============================================================ */
  chooseIntent: (intentName, originalQuestion) => {
    AIUIModule._showThinking();
    setTimeout(() => {
      const result = AIBrain.askDirect(intentName, originalQuestion);
      AIUIModule._hideThinking();
      AIUIModule._messages.push({ role: 'assistant', content: result, timestamp: Date.now() });
      AIUIModule._renderMessages();
      AIUIModule._scrollToBottom();
    }, 250);
  },

  /* ============================================================
     clear — مسح المحادثة
     ============================================================ */
  clear: () => {
    AIUIModule._messages = [];
    AIUIModule.render();
  }
};
