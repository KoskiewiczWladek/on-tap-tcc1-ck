(function () {
  'use strict';

  const THEME_KEY = 'toan_cuoi_ki_theme';
  const HISTORY_KEY = 'toan_cuoi_ki_history_v1';

  const rawData = window.QUIZ_DATA && typeof window.QUIZ_DATA === 'object' ? window.QUIZ_DATA : {};
  const QUIZ_DATA = {
    meta: rawData.meta || {},
    matrices: Array.isArray(rawData.matrices) ? rawData.matrices : [],
    topics: Array.isArray(rawData.topics) ? rawData.topics : [],
    theory: Array.isArray(rawData.theory) ? rawData.theory : [],
    questions: Array.isArray(rawData.questions) ? rawData.questions : []
  };

  const state = {
    activeTab: 'home',
    quiz: null, // { modeLabel, topicName, items, answers, flagged, submitted, filterMode, timeLimitSec, elapsedSec, timerId }
    lightbox: {
      slides: [],
      index: 0,
      title: ''
    },
    confirmCallback: null
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeSlidePath(path) {
    const clean = String(path || '').trim().replace(/^\/+/, '');
    if (!clean) return '';
    return clean.startsWith('./') ? clean : './' + clean;
  }

  function renderMath(el) {
    if (!el || typeof window.renderMathInElement !== 'function') return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
      });
    } catch (e) {
      // Ignore KaTeX edge errors gracefully
    }
  }

  function setMathHtml(el, text) {
    if (!el) return;
    el.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');
    renderMath(el);
  }

  function formatDuration(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec || 0));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(rem).padStart(2, '0');
    return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Theme management
  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}
  }

  // History management
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistoryEntry(entry) {
    const list = loadHistory();
    list.unshift(entry);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 100)));
    } catch (e) {}
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {}
    renderHistory();
    renderHomeStats();
  }

  // Modal helpers
  function openConfirm(title, message, okLabel, onOk) {
    $('confirm-modal-title').textContent = title;
    $('confirm-modal-message').textContent = message;
    $('confirm-modal-ok').textContent = okLabel || 'Đồng ý';
    state.confirmCallback = onOk;
    $('confirm-modal').classList.remove('hidden');
  }

  function closeConfirm() {
    $('confirm-modal').classList.add('hidden');
    state.confirmCallback = null;
  }

  // Lightbox helpers
  function openSlideLightbox(slides, title, startIndex) {
    const normalized = (slides || []).map(normalizeSlidePath).filter(Boolean);
    if (!normalized.length) return;
    state.lightbox = {
      slides: normalized,
      index: Math.max(0, Math.min(startIndex || 0, normalized.length - 1)),
      title: title || 'Ảnh slide gốc'
    };
    updateLightboxView();
    $('slide-modal').classList.remove('hidden');
  }

  function closeSlideLightbox() {
    $('slide-modal').classList.add('hidden');
  }

  function updateLightboxView() {
    const { slides, index, title } = state.lightbox;
    if (!slides.length) return;
    const currentPath = slides[index];
    $('slide-modal-title').textContent = title;
    $('slide-modal-img').src = currentPath;
    $('slide-modal-caption').textContent = `Ảnh ${index + 1} / ${slides.length} (${currentPath.replace('./', '')})`;
    $('slide-prev').disabled = slides.length <= 1;
    $('slide-next').disabled = slides.length <= 1;

    const thumbsEl = $('slide-modal-thumbs');
    thumbsEl.innerHTML = '';
    slides.forEach((_, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lightbox-thumb-btn' + (idx === index ? ' is-active' : '');
      btn.textContent = `Slide ${idx + 1}`;
      btn.addEventListener('click', () => {
        state.lightbox.index = idx;
        updateLightboxView();
      });
      thumbsEl.appendChild(btn);
    });
  }

  // View switching
  function switchTab(tabName) {
    state.activeTab = tabName;
    const isQuiz = tabName === 'quiz';

    $('main-header').classList.toggle('hidden', isQuiz);
    $('quiz-header').classList.toggle('hidden', !isQuiz);

    $('view-home').classList.toggle('hidden', tabName !== 'home');
    $('view-theory').classList.toggle('hidden', tabName !== 'theory');
    $('view-history').classList.toggle('hidden', tabName !== 'history');
    $('view-quiz').classList.toggle('hidden', tabName !== 'quiz');

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });

    if (tabName === 'home') renderHomeStats();
    if (tabName === 'history') renderHistory();
    if (tabName === 'theory') {
      renderMath($('view-theory'));
    }
  }

  // Render Home Stats & Topic Selects
  function renderHomeStats() {
    const history = loadHistory();
    const avgScore =
      history.length > 0
        ? (history.reduce((sum, h) => sum + Number(h.score10 || 0), 0) / history.length).toFixed(2)
        : '—';

    const stats = [
      { label: 'Tổng số câu hỏi', value: QUIZ_DATA.questions.length },
      { label: 'Số chủ đề', value: QUIZ_DATA.topics.length },
      { label: 'Tài liệu lý thuyết', value: QUIZ_DATA.theory.length },
      { label: 'Điểm trung bình', value: avgScore }
    ];

    const container = $('home-stats');
    container.innerHTML = stats
      .map(
        (s) => `
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(s.label)}</span>
        <strong class="stat-value">${escapeHtml(s.value)}</strong>
      </div>`
      )
      .join('');
  }

  function populateTopicSelectors() {
    const countByTopic = {};
    QUIZ_DATA.questions.forEach((q) => {
      const tid = q.topicId || 'other';
      countByTopic[tid] = (countByTopic[tid] || 0) + 1;
    });

    const practiceSelect = $('practice-topic');
    const theorySelect = $('theory-topic-filter');
    practiceSelect.innerHTML = `<option value="all">Tất cả chủ đề (${QUIZ_DATA.questions.length} câu)</option>`;
    theorySelect.innerHTML = `<option value="all">Tất cả chủ đề</option>`;

    QUIZ_DATA.topics.forEach((t) => {
      const qCount = countByTopic[t.id] || 0;
      const opt1 = document.createElement('option');
      opt1.value = t.id;
      opt1.textContent = `${t.name} (${qCount} câu)`;
      practiceSelect.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = t.id;
      opt2.textContent = t.name;
      theorySelect.appendChild(opt2);
    });
  }

  // Render Matrices & Theory
  function renderMatrices() {
    const container = $('matrices-container');
    container.innerHTML = '';

    if (!QUIZ_DATA.matrices.length) {
      container.innerHTML = '<div class="card matrix-card"><p class="card-desc">Chưa có dữ liệu ma trận đề thi.</p></div>';
      return;
    }

    QUIZ_DATA.matrices.forEach((m) => {
      const card = document.createElement('article');
      card.className = 'card matrix-card';

      const header = document.createElement('div');
      header.className = 'matrix-card-header';
      const titleEl = document.createElement('h3');
      setMathHtml(titleEl, m.title || 'Ma trận đề thi');
      header.appendChild(titleEl);

      if (Array.isArray(m.slides) && m.slides.length) {
        const slideBtn = document.createElement('button');
        slideBtn.type = 'button';
        slideBtn.className = 'btn btn-outline btn-sm';
        slideBtn.textContent = `Xem ảnh slide gốc (${m.slides.length} ảnh)`;
        slideBtn.addEventListener('click', () => openSlideLightbox(m.slides, m.title || 'Ma trận đề thi'));
        header.appendChild(slideBtn);
      }
      card.appendChild(header);

      const rows = Array.isArray(m.rows) ? m.rows : [];
      if (rows.length > 0 && typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
        const keys = Array.from(
          rows.reduce((set, row) => {
            Object.keys(row || {}).forEach((k) => set.add(k));
            return set;
          }, new Set())
        );
        const scroll = document.createElement('div');
        scroll.className = 'table-scroll';
        const table = document.createElement('table');
        table.className = 'data-table';

        const thead = document.createElement('thead');
        const trHead = document.createElement('tr');
        keys.forEach((k) => {
          const th = document.createElement('th');
          setMathHtml(th, k);
          trHead.appendChild(th);
        });
        thead.appendChild(trHead);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        rows.forEach((row) => {
          const tr = document.createElement('tr');
          keys.forEach((k) => {
            const td = document.createElement('td');
            const val = row[k];
            setMathHtml(td, Array.isArray(val) ? val.join(', ') : val ?? '');
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        scroll.appendChild(table);
        card.appendChild(scroll);
      } else if (rows.length > 0 && Array.isArray(rows[0])) {
        const scroll = document.createElement('div');
        scroll.className = 'table-scroll';
        const table = document.createElement('table');
        table.className = 'data-table';
        const tbody = document.createElement('tbody');
        rows.forEach((row, rIdx) => {
          const tr = document.createElement('tr');
          row.forEach((cell) => {
            const el = document.createElement(rIdx === 0 ? 'th' : 'td');
            setMathHtml(el, cell);
            tr.appendChild(el);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        scroll.appendChild(table);
        card.appendChild(scroll);
      } else if (rows.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'theory-bullets';
        rows.forEach((item) => {
          const li = document.createElement('li');
          setMathHtml(li, String(item));
          ul.appendChild(li);
        });
        card.appendChild(ul);
      }

      container.appendChild(card);
    });
  }

  function renderTheory(filterTopicId) {
    const container = $('theory-container');
    container.innerHTML = '';

    const topicMap = {};
    QUIZ_DATA.topics.forEach((t) => {
      topicMap[t.id] = t.name;
    });

    const filtered =
      !filterTopicId || filterTopicId === 'all'
        ? QUIZ_DATA.theory
        : QUIZ_DATA.theory.filter((item) => item.topicId === filterTopicId);

    if (!filtered.length) {
      container.innerHTML = '<div class="card theory-card"><p class="card-desc">Không có nội dung lý thuyết cho chủ đề này.</p></div>';
      return;
    }

    const groups = new Map();
    filtered.forEach((item) => {
      const gid = item.topicId || 'other';
      if (!groups.has(gid)) groups.set(gid, []);
      groups.get(gid).push(item);
    });

    groups.forEach((items, gid) => {
      const groupWrap = document.createElement('div');
      const groupTitle = document.createElement('h3');
      groupTitle.className = 'theory-group-title';
      groupTitle.textContent = topicMap[gid] || 'Chủ đề khác';
      groupWrap.appendChild(groupTitle);

      const grid = document.createElement('div');
      grid.className = 'theory-cards-grid';

      items.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'card theory-card';

        const h4 = document.createElement('h4');
        setMathHtml(h4, item.title || 'Kiến thức trọng tâm');
        card.appendChild(h4);

        if (Array.isArray(item.bullets) && item.bullets.length) {
          const ul = document.createElement('ul');
          ul.className = 'theory-bullets';
          item.bullets.forEach((b) => {
            const li = document.createElement('li');
            setMathHtml(li, b);
            ul.appendChild(li);
          });
          card.appendChild(ul);
        }

        if (Array.isArray(item.formulas) && item.formulas.length) {
          const formulasDiv = document.createElement('div');
          formulasDiv.className = 'theory-formulas';
          item.formulas.forEach((f) => {
            const box = document.createElement('div');
            box.className = 'formula-box';
            setMathHtml(box, f);
            formulasDiv.appendChild(box);
          });
          card.appendChild(formulasDiv);
        }

        if (Array.isArray(item.slides) && item.slides.length) {
          const footer = document.createElement('div');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-outline btn-sm';
          btn.textContent = `Xem ảnh slide gốc (${item.slides.length} ảnh)`;
          btn.addEventListener('click', () => openSlideLightbox(item.slides, item.title || 'Lý thuyết'));
          footer.appendChild(btn);
          card.appendChild(footer);
        }

        grid.appendChild(card);
      });

      groupWrap.appendChild(grid);
      container.appendChild(groupWrap);
    });
  }

  // Render History
  function renderHistory() {
    const container = $('history-container');
    const history = loadHistory();

    if (!history.length) {
      container.innerHTML =
        '<div class="card history-empty"><p>Chưa có lịch sử làm bài nào. Hãy bắt đầu một bài thi thử hoặc luyện tập nhé!</p></div>';
      return;
    }

    const scroll = document.createElement('div');
    scroll.className = 'card table-scroll';
    const table = document.createElement('table');
    table.className = 'data-table';
    table.innerHTML = `
      <thead>
        <tr>
          <th>Ngày giờ</th>
          <th>Chế độ</th>
          <th>Chủ đề</th>
          <th>Điểm (thang 10)</th>
          <th>Số câu đúng</th>
          <th>Thời gian</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = table.querySelector('tbody');

    history.forEach((item) => {
      const tr = document.createElement('tr');
      const dateStr = item.timestamp ? new Date(item.timestamp).toLocaleString('vi-VN') : '—';
      const scoreClass = Number(item.score10) >= 5 ? 'badge-success' : 'badge-danger';
      tr.innerHTML = `
        <td>${escapeHtml(dateStr)}</td>
        <td>${escapeHtml(item.mode || '')}</td>
        <td>${escapeHtml(item.topicName || 'Tất cả')}</td>
        <td><span class="badge ${scoreClass}">${escapeHtml(Number(item.score10 || 0).toFixed(2))}</span></td>
        <td>${escapeHtml(item.correct)}/${escapeHtml(item.total)}</td>
        <td>${escapeHtml(formatDuration(item.durationSeconds))}</td>
      `;
      tbody.appendChild(tr);
    });

    scroll.appendChild(table);
    container.innerHTML = '';
    container.appendChild(scroll);
  }

  // Quiz Engine
  function prepareQuizItems(sourceQuestions, shuffleQuestions, shuffleOptions) {
    let list = sourceQuestions.slice();
    if (shuffleQuestions) {
      list = shuffleArray(list);
    }

    return list.map((q) => {
      const origOptions = q.options || {};
      const keys = ['A', 'B', 'C', 'D'];
      let pairs = keys.map((k) => ({
        origKey: k,
        text: origOptions[k] !== undefined ? origOptions[k] : ''
      }));

      if (shuffleOptions) {
        pairs = shuffleArray(pairs);
      }

      const displayOptions = {};
      let displayCorrectAnswer = q.correctAnswer;
      pairs.forEach((pair, idx) => {
        const newKey = keys[idx];
        displayOptions[newKey] = pair.text;
        if (pair.origKey === q.correctAnswer) {
          displayCorrectAnswer = newKey;
        }
      });

      return {
        raw: q,
        displayOptions,
        displayCorrectAnswer
      };
    });
  }

  function startQuiz({ sourceQuestions, modeLabel, topicName, timeLimitMinutes, shuffleQuestions, shuffleOptions, instantFeedback = false }) {
    if (!sourceQuestions || !sourceQuestions.length) {
      openConfirm('Thông báo', 'Không có câu hỏi nào phù hợp để bắt đầu bài làm.', 'Đóng', closeConfirm);
      return;
    }

    stopQuizTimer();

    const items = prepareQuizItems(sourceQuestions, shuffleQuestions, shuffleOptions);
    const timeLimitSec = Math.max(0, Number(timeLimitMinutes || 0) * 60);

    state.quiz = {
      modeLabel,
      topicName,
      items,
      answers: {},
      flagged: {},
      submitted: false,
      instantFeedback: Boolean(instantFeedback),
      filterMode: 'all',
      timeLimitSec,
      elapsedSec: 0,
      timerId: null
    };

    $('quiz-mode-badge').textContent = modeLabel;
    $('quiz-topic-label').textContent = topicName;
    $('review-summary').classList.add('hidden');
    $('navigator-legend-review').classList.toggle('hidden', !state.quiz.instantFeedback);
    $('btn-submit-quiz').classList.remove('hidden');

    switchTab('quiz');
    renderQuizQuestions();
    renderNavigator();
    updateQuizProgress();
    updateTimerDisplay();
    startQuizTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startQuizTimer() {
    if (!state.quiz || state.quiz.submitted) return;
    stopQuizTimer();
    state.quiz.timerId = window.setInterval(() => {
      if (!state.quiz || state.quiz.submitted) return;
      state.quiz.elapsedSec += 1;
      updateTimerDisplay();

      if (state.quiz.timeLimitSec > 0 && state.quiz.elapsedSec >= state.quiz.timeLimitSec) {
        submitQuiz(true);
      }
    }, 1000);
  }

  function stopQuizTimer() {
    if (state.quiz && state.quiz.timerId) {
      window.clearInterval(state.quiz.timerId);
      state.quiz.timerId = null;
    }
  }

  function updateTimerDisplay() {
    if (!state.quiz) return;
    const pill = $('quiz-timer');
    const textEl = $('quiz-timer-text');
    if (state.quiz.timeLimitSec > 0) {
      const remaining = Math.max(0, state.quiz.timeLimitSec - state.quiz.elapsedSec);
      textEl.textContent = formatDuration(remaining);
      pill.classList.toggle('is-low', !state.quiz.submitted && remaining <= 60);
    } else {
      textEl.textContent = formatDuration(state.quiz.elapsedSec);
      pill.classList.remove('is-low');
    }
  }

  function updateQuizProgress() {
    if (!state.quiz) return;
    const total = state.quiz.items.length;
    const answered = Object.keys(state.quiz.answers).length;
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    $('quiz-progress-text').textContent = `Đã làm: ${answered}/${total}`;
    $('quiz-progress-fill').style.width = `${pct}%`;
  }

  function buildSolutionBox(item, index, userAns) {
    const q = item.raw;
    const isCorrect = userAns === item.displayCorrectAnswer;
    const isUnanswered = !userAns;

    const solBox = document.createElement('div');
    const statusClass = isCorrect ? 'is-correct' : isUnanswered ? 'is-unanswered' : 'is-wrong';
    solBox.className = `solution-box ${statusClass}`;

    const solHeader = document.createElement('div');
    solHeader.className = 'solution-header';

    const statusBadge = document.createElement('span');
    statusBadge.className =
      'badge ' + (isCorrect ? 'badge-success' : isUnanswered ? 'badge-neutral' : 'badge-danger');
    statusBadge.textContent = isCorrect ? 'Đúng' : isUnanswered ? 'Chưa trả lời' : 'Sai';

    const compareSpan = document.createElement('span');
    compareSpan.className = 'solution-answer-compare';
    compareSpan.textContent = userAns
      ? `Bạn chọn: ${userAns}  |  Đáp án đúng: ${item.displayCorrectAnswer}`
      : `Bạn chưa chọn  |  Đáp án đúng: ${item.displayCorrectAnswer}`;

    solHeader.appendChild(statusBadge);
    solHeader.appendChild(compareSpan);
    solBox.appendChild(solHeader);

    const steps = Array.isArray(q.solutionSteps) ? q.solutionSteps : [];
    if (steps.length) {
      const stepsLabel = document.createElement('strong');
      stepsLabel.textContent = 'Lời giải chi tiết:';
      solBox.appendChild(stepsLabel);

      const ol = document.createElement('ol');
      ol.className = 'solution-steps';
      steps.forEach((step) => {
        const li = document.createElement('li');
        setMathHtml(li, step);
        ol.appendChild(li);
      });
      solBox.appendChild(ol);
    }

    if (Array.isArray(q.slides) && q.slides.length) {
      const solFooter = document.createElement('div');
      solFooter.className = 'solution-footer';
      const slideBtn = document.createElement('button');
      slideBtn.type = 'button';
      slideBtn.className = 'btn btn-outline btn-sm';
      slideBtn.textContent = `Xem ảnh slide gốc (${q.slides.length} ảnh)`;
      slideBtn.addEventListener('click', () =>
        openSlideLightbox(q.slides, `Slide gốc — Câu ${index + 1}`)
      );
      solFooter.appendChild(slideBtn);
      solBox.appendChild(solFooter);
    }

    return solBox;
  }

  function renderQuizQuestions() {
    if (!state.quiz) return;
    const container = $('questions-list');
    container.innerHTML = '';

    const { items, answers, flagged, submitted, instantFeedback, filterMode } = state.quiz;
    let visibleCount = 0;

    items.forEach((item, index) => {
      const q = item.raw;
      const userAns = answers[index];
      const isCorrect = submitted && userAns === item.displayCorrectAnswer;
      const isRevealed = submitted || (Boolean(instantFeedback) && Boolean(userAns));

      if (submitted && filterMode === 'wrong' && isCorrect) {
        return;
      }
      visibleCount += 1;

      const card = document.createElement('article');
      card.className = 'card question-card';
      card.id = `question-card-${index}`;

      // Header
      const header = document.createElement('div');
      header.className = 'question-card-header';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'question-title-group';

      const numSpan = document.createElement('span');
      numSpan.className = 'question-number';
      numSpan.textContent = `Câu ${index + 1}`;
      titleGroup.appendChild(numSpan);

      if (q.label) {
        const labelBadge = document.createElement('span');
        labelBadge.className = 'badge badge-neutral';
        labelBadge.textContent = q.label;
        titleGroup.appendChild(labelBadge);
      }

      if (q.topicName) {
        const topicBadge = document.createElement('span');
        topicBadge.className = 'badge badge-primary';
        topicBadge.textContent = q.topicName;
        titleGroup.appendChild(topicBadge);
      }

      header.appendChild(titleGroup);

      const flagBtn = document.createElement('button');
      flagBtn.type = 'button';
      flagBtn.className = 'btn-flag' + (flagged[index] ? ' is-flagged' : '');
      flagBtn.textContent = flagged[index] ? '⚑ Đã gắn cờ' : '⚐ Gắn cờ xem lại';
      flagBtn.addEventListener('click', () => {
        if (!state.quiz) return;
        state.quiz.flagged[index] = !state.quiz.flagged[index];
        flagBtn.classList.toggle('is-flagged', state.quiz.flagged[index]);
        flagBtn.textContent = state.quiz.flagged[index] ? '⚑ Đã gắn cờ' : '⚐ Gắn cờ xem lại';
        renderNavigator();
      });
      header.appendChild(flagBtn);
      card.appendChild(header);

      // Question stem
      const stem = document.createElement('div');
      stem.className = 'question-stem';
      setMathHtml(stem, q.question || '');
      card.appendChild(stem);

      // Options
      const optionsList = document.createElement('div');
      optionsList.className = 'options-list';

      ['A', 'B', 'C', 'D'].forEach((optKey) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'option-btn';
        if (isRevealed) {
          btn.disabled = true;
          if (optKey === item.displayCorrectAnswer) {
            btn.classList.add('is-correct');
          } else if (userAns === optKey) {
            btn.classList.add('is-wrong');
          }
        } else if (userAns === optKey) {
          btn.classList.add('is-selected');
        }

        const letterSpan = document.createElement('span');
        letterSpan.className = 'option-letter';
        letterSpan.textContent = optKey;

        const contentSpan = document.createElement('span');
        contentSpan.className = 'option-content';
        setMathHtml(contentSpan, item.displayOptions[optKey] || '');

        btn.appendChild(letterSpan);
        btn.appendChild(contentSpan);

        if (!isRevealed) {
          btn.addEventListener('click', () => {
            if (!state.quiz || state.quiz.submitted) return;
            if (state.quiz.instantFeedback && state.quiz.answers[index]) return;

            state.quiz.answers[index] = optKey;

            if (state.quiz.instantFeedback) {
              const keys = ['A', 'B', 'C', 'D'];
              optionsList.querySelectorAll('.option-btn').forEach((b, bIdx) => {
                const k = keys[bIdx];
                b.disabled = true;
                b.classList.remove('is-selected');
                if (k === item.displayCorrectAnswer) {
                  b.classList.add('is-correct');
                } else if (k === optKey) {
                  b.classList.add('is-wrong');
                }
              });
              card.appendChild(buildSolutionBox(item, index, optKey));
            } else {
              optionsList.querySelectorAll('.option-btn').forEach((b, bIdx) => {
                b.classList.toggle('is-selected', ['A', 'B', 'C', 'D'][bIdx] === optKey);
              });
            }

            updateQuizProgress();
            renderNavigator();
          });
        }

        optionsList.appendChild(btn);
      });

      card.appendChild(optionsList);

      // Answer & Solution box directly below each question when submitted or answered in instantFeedback mode
      if (isRevealed) {
        card.appendChild(buildSolutionBox(item, index, userAns));
      }

      container.appendChild(card);
    });

    if (submitted && visibleCount === 0) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'card history-empty';
      emptyCard.innerHTML = '<p>Tuyệt vời! Bạn không có câu nào làm sai hoặc bỏ qua.</p>';
      container.appendChild(emptyCard);
    }
  }

  function renderNavigator() {
    if (!state.quiz) return;
    const grid = $('navigator-grid');
    grid.innerHTML = '';

    const { items, answers, flagged, submitted, instantFeedback } = state.quiz;
    items.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-num-btn';
      btn.textContent = String(index + 1);

      const userAns = answers[index];
      if (submitted || (instantFeedback && userAns)) {
        if (!userAns) {
          btn.classList.add('is-unanswered');
        } else if (userAns === item.displayCorrectAnswer) {
          btn.classList.add('is-correct');
        } else {
          btn.classList.add('is-wrong');
        }
      } else if (userAns) {
        btn.classList.add('is-answered');
      }

      if (flagged[index]) {
        btn.classList.add('is-flagged');
      }

      btn.addEventListener('click', () => {
        $('question-navigator').classList.remove('is-open');
        const target = $(`question-card-${index}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (state.quiz && state.quiz.submitted && state.quiz.filterMode === 'wrong') {
          state.quiz.filterMode = 'all';
          updateFilterButtons();
          renderQuizQuestions();
          const refreshed = $(`question-card-${index}`);
          if (refreshed) refreshed.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });

      grid.appendChild(btn);
    });
  }

  function updateFilterButtons() {
    if (!state.quiz) return;
    const isAll = state.quiz.filterMode === 'all';
    $('btn-filter-all').className = 'btn btn-sm ' + (isAll ? 'btn-primary' : 'btn-outline');
    $('btn-filter-wrong').className = 'btn btn-sm ' + (!isAll ? 'btn-primary' : 'btn-outline');
  }

  function handleSubmitClick() {
    if (!state.quiz || state.quiz.submitted) return;
    const total = state.quiz.items.length;
    const answered = Object.keys(state.quiz.answers).length;
    const unanswered = total - answered;

    if (unanswered > 0) {
      openConfirm(
        'Xác nhận nộp bài',
        `Bạn còn ${unanswered} câu chưa trả lời. Bạn có chắc chắn muốn nộp bài ngay bây giờ không?`,
        'Nộp bài ngay',
        () => {
          closeConfirm();
          submitQuiz(false);
        }
      );
    } else {
      submitQuiz(false);
    }
  }

  function submitQuiz(autoSubmitted) {
    if (!state.quiz || state.quiz.submitted) return;
    stopQuizTimer();
    state.quiz.submitted = true;
    state.quiz.filterMode = 'all';

    const { items, answers, elapsedSec, modeLabel, topicName } = state.quiz;
    const total = items.length;
    let correct = 0;
    let wrongOrSkipped = 0;

    items.forEach((item, index) => {
      if (answers[index] === item.displayCorrectAnswer) {
        correct += 1;
      } else {
        wrongOrSkipped += 1;
      }
    });

    const score10 = total > 0 ? (correct / total) * 10 : 0;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    saveHistoryEntry({
      id: Date.now(),
      timestamp: new Date().toISOString(),
      mode: autoSubmitted ? `${modeLabel} (Hết giờ)` : modeLabel,
      topicName,
      score10: Number(score10.toFixed(2)),
      correct,
      total,
      durationSeconds: elapsedSec
    });

    $('btn-submit-quiz').classList.add('hidden');
    $('navigator-legend-review').classList.remove('hidden');
    $('review-summary').classList.remove('hidden');

    $('summary-score-value').textContent = score10.toFixed(2);
    $('summary-correct-value').textContent = `${correct}/${total} câu`;
    $('summary-duration-value').textContent = formatDuration(elapsedSec);
    $('summary-accuracy-value').textContent = `${accuracy}%`;

    $('btn-filter-all').textContent = `Tất cả (${total})`;
    $('btn-filter-wrong').textContent = `Chỉ xem câu sai (${wrongOrSkipped})`;
    $('btn-retry-wrong').disabled = wrongOrSkipped === 0;

    updateFilterButtons();
    updateTimerDisplay();
    renderQuizQuestions();
    renderNavigator();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleExitQuiz() {
    if (!state.quiz || state.quiz.submitted) {
      stopQuizTimer();
      state.quiz = null;
      switchTab('home');
      return;
    }

    openConfirm(
      'Thoát bài làm',
      'Bài làm hiện tại chưa được nộp. Bạn có chắc chắn muốn quay lại trang chủ?',
      'Thoát',
      () => {
        closeConfirm();
        stopQuizTimer();
        state.quiz = null;
        switchTab('home');
      }
    );
  }

  // Event bindings
  function bindEvents() {
    $('theme-toggle-main').addEventListener('click', toggleTheme);
    $('theme-toggle-quiz').addEventListener('click', toggleTheme);

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('btn-start-mock').addEventListener('click', () => {
      const countVal = $('mock-count').value;
      const timerVal = Number($('mock-timer').value || 0);
      const shuffleQ = $('mock-shuffle-q').checked;
      const shuffleOpt = $('mock-shuffle-opt').checked;

      let pool = QUIZ_DATA.questions.slice();
      if (shuffleQ) pool = shuffleArray(pool);
      if (countVal !== 'all') {
        pool = pool.slice(0, Math.min(Number(countVal), pool.length));
      }

      startQuiz({
        sourceQuestions: pool,
        modeLabel: 'Thi thử',
        topicName: countVal === 'all' ? 'Toàn bộ đề' : `${pool.length} câu ngẫu nhiên`,
        timeLimitMinutes: timerVal,
        shuffleQuestions: false, // already shuffled above if requested
        shuffleOptions: shuffleOpt,
        instantFeedback: false
      });
    });

    $('btn-start-practice').addEventListener('click', () => {
      const topicId = $('practice-topic').value;
      const timerVal = Number($('practice-timer').value || 0);
      const shuffleQ = $('practice-shuffle-q').checked;
      const shuffleOpt = $('practice-shuffle-opt').checked;

      const pool =
        topicId === 'all'
          ? QUIZ_DATA.questions.slice()
          : QUIZ_DATA.questions.filter((q) => q.topicId === topicId);

      const selectedTopic = QUIZ_DATA.topics.find((t) => t.id === topicId);
      const topicName = topicId === 'all' ? 'Tất cả chủ đề' : selectedTopic ? selectedTopic.name : topicId;

      startQuiz({
        sourceQuestions: pool,
        modeLabel: 'Luyện tập',
        topicName,
        timeLimitMinutes: timerVal,
        shuffleQuestions: shuffleQ,
        shuffleOptions: shuffleOpt,
        instantFeedback: true
      });
    });

    $('theory-topic-filter').addEventListener('change', (e) => {
      renderTheory(e.target.value);
    });

    $('btn-clear-history').addEventListener('click', () => {
      if (!loadHistory().length) return;
      openConfirm('Xóa lịch sử làm bài', 'Bạn có chắc chắn muốn xóa toàn bộ lịch sử làm bài trên trình duyệt?', 'Xóa tất cả', () => {
        closeConfirm();
        clearHistory();
      });
    });

    $('btn-submit-quiz').addEventListener('click', handleSubmitClick);
    $('btn-exit-quiz').addEventListener('click', handleExitQuiz);

    $('btn-mobile-nav').addEventListener('click', () => {
      $('question-navigator').classList.add('is-open');
    });
    $('btn-close-mobile-nav').addEventListener('click', () => {
      $('question-navigator').classList.remove('is-open');
    });
    $('question-navigator').addEventListener('click', (e) => {
      if (e.target === $('question-navigator')) {
        $('question-navigator').classList.remove('is-open');
      }
    });

    $('btn-filter-all').addEventListener('click', () => {
      if (!state.quiz) return;
      state.quiz.filterMode = 'all';
      updateFilterButtons();
      renderQuizQuestions();
    });

    $('btn-filter-wrong').addEventListener('click', () => {
      if (!state.quiz) return;
      state.quiz.filterMode = 'wrong';
      updateFilterButtons();
      renderQuizQuestions();
    });

    $('btn-retry-wrong').addEventListener('click', () => {
      if (!state.quiz) return;
      const missed = state.quiz.items
        .filter((item, idx) => state.quiz.answers[idx] !== item.displayCorrectAnswer)
        .map((item) => item.raw);

      if (!missed.length) return;
      startQuiz({
        sourceQuestions: missed,
        modeLabel: 'Làm lại câu sai',
        topicName: `${missed.length} câu cần ôn lại`,
        timeLimitMinutes: 0,
        shuffleQuestions: true,
        shuffleOptions: false,
        instantFeedback: Boolean(state.quiz.instantFeedback)
      });
    });

    $('btn-new-quiz').addEventListener('click', () => {
      stopQuizTimer();
      state.quiz = null;
      switchTab('home');
    });

    // Confirm modal
    $('confirm-modal-cancel').addEventListener('click', closeConfirm);
    $('confirm-modal-ok').addEventListener('click', () => {
      if (typeof state.confirmCallback === 'function') {
        state.confirmCallback();
      } else {
        closeConfirm();
      }
    });

    // Lightbox modal
    $('slide-modal-close').addEventListener('click', closeSlideLightbox);
    $('slide-modal').addEventListener('click', (e) => {
      if (e.target === $('slide-modal')) closeSlideLightbox();
    });
    $('slide-prev').addEventListener('click', () => {
      const len = state.lightbox.slides.length;
      if (len <= 1) return;
      state.lightbox.index = (state.lightbox.index - 1 + len) % len;
      updateLightboxView();
    });
    $('slide-next').addEventListener('click', () => {
      const len = state.lightbox.slides.length;
      if (len <= 1) return;
      state.lightbox.index = (state.lightbox.index + 1) % len;
      updateLightboxView();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeConfirm();
        closeSlideLightbox();
        $('question-navigator').classList.remove('is-open');
      }
    });
  }

  function init() {
    if (QUIZ_DATA.meta && QUIZ_DATA.meta.title) {
      $('site-title').textContent = QUIZ_DATA.meta.title;
      document.title = QUIZ_DATA.meta.title;
    }

    const hasData =
      QUIZ_DATA.questions.length > 0 || QUIZ_DATA.theory.length > 0 || QUIZ_DATA.matrices.length > 0;
    $('data-warning').classList.toggle('hidden', hasData);

    populateTopicSelectors();
    renderHomeStats();
    renderMatrices();
    renderTheory('all');
    renderHistory();
    bindEvents();
    switchTab('home');

    // Re-run KaTeX once all deferred scripts finish loading
    window.addEventListener('load', () => {
      renderMath(document.body);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
