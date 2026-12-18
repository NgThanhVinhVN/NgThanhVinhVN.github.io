const state = {
  mode: "flashcard",
  fcIndex: 0,
  quizIndex: 0,
  quizAnswers: JSON.parse(localStorage.getItem("lsd_quiz_answers") || "{}"),
  quizShuffleMap: JSON.parse(localStorage.getItem("lsd_quiz_shuffle_map") || "{}"),
  learned: JSON.parse(localStorage.getItem("lsd_learned") || "[]"),
  filter: "all",
  search: "",
  dark: localStorage.getItem("lsd_dark") === "1",
  shuffleAnswers: localStorage.getItem("lsd_shuffle_answers") === "1",
  shuffleQuestions: localStorage.getItem("lsd_shuffle_questions") === "1",
  questionOrder: JSON.parse(localStorage.getItem("lsd_question_order") || "null"),
  testSize: 10,
  testTime: 10,
  testQuestions: [],
  testIndex: 0,
  testAnswers: {},
  testTimeLeft: 0,
  testTimer: null,
  testFinished: false
};

const $ = id => document.getElementById(id);
const all = window.QUESTIONS.questions;
let filtered = [...all];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function save() {
  localStorage.setItem("lsd_quiz_answers", JSON.stringify(state.quizAnswers));
  localStorage.setItem("lsd_learned", JSON.stringify(state.learned));
  localStorage.setItem("lsd_quiz_shuffle_map", JSON.stringify(state.quizShuffleMap));
  updateStats();
}

function saveOrder() {
  if (state.shuffleQuestions && state.questionOrder) {
    localStorage.setItem("lsd_question_order", JSON.stringify(state.questionOrder));
  } else {
    localStorage.removeItem("lsd_question_order");
  }
}

function buildOrder() {
  const base = all.map(q => q.id);
  if (!state.shuffleQuestions) return base;
  const saved = state.questionOrder;
  if (Array.isArray(saved) && saved.length === base.length) {
    if (saved.every(id => base.includes(id))) return saved;
  }
  const mixed = shuffle(base);
  state.questionOrder = mixed;
  saveOrder();
  return mixed;
}

function rebuildFiltered() {
  const s = state.search.toLowerCase().trim();
  const order = buildOrder();
  const byId = Object.fromEntries(all.map(q => [q.id, q]));
  let list = order.map(id => byId[id]).filter(Boolean);
  list = list.filter(q => {
    const text = (q.question + " " + q.options.map(o => o.text).join(" ")).toLowerCase();
    return (!s || text.includes(s)) && (state.filter === "all" || q.id === Number(state.filter));
  });
  filtered = list;
  state.fcIndex = Math.min(state.fcIndex, Math.max(0, filtered.length - 1));
  state.quizIndex = Math.min(state.quizIndex, Math.max(0, filtered.length - 1));
  renderList();
}

function applyFilter() { rebuildFiltered(); }

function updateStats() {
  $("statTotal").textContent = all.length;
  $("statLearned").textContent = state.learned.length;
  const vals = Object.values(state.quizAnswers);
  const answered = vals.length;
  const correct = vals.filter(v => v.correct).length;
  $("statScore").textContent = answered ? Math.round(correct / answered * 100) + "%" : "0%";
  $("correctCount").textContent = correct;
  $("answeredCount").textContent = answered;
  $("accuracy").textContent = answered ? Math.round(correct / answered * 100) + "%" : "0%";
}

function currentFC() { return filtered[state.fcIndex] || filtered[0] || all[0]; }
function currentQuiz() { return filtered[state.quizIndex] || filtered[0] || all[0]; }

function getShuffledOptions(q) {
  if (!state.shuffleAnswers) {
    return q.options.map((o, i) => ({
      id: String.fromCharCode(65 + i),
      text: o.text,
      correct: o.correct,
      origId: o.id
    }));
  }
  let map = state.quizShuffleMap[q.id];
  if (!map || map.length !== q.options.length) {
    map = shuffle([...Array(q.options.length).keys()]);
    state.quizShuffleMap[q.id] = map;
    localStorage.setItem("lsd_quiz_shuffle_map", JSON.stringify(state.quizShuffleMap));
  }
  return map.map((origIdx, newIdx) => ({
    id: String.fromCharCode(65 + newIdx),
    text: q.options[origIdx].text,
    correct: q.options[origIdx].correct,
    origId: q.options[origIdx].id
  }));
}

/* ---------- Flashcard ---------- */

function renderFlashcard() {
  const q = currentFC();
  if (!q) return;
  $("fcCurrent").textContent = filtered.length ? state.fcIndex + 1 : 0;
  $("fcTotal").textContent = filtered.length;
  $("fcNum").textContent = q.id;
  $("fcQuestion").textContent = q.question;

  const opts = getShuffledOptions(q);
  $("fcOptions").innerHTML = opts.map(o =>
    `<div class="fc-option"><span class="fc-letter">${o.id}.</span>${escapeHtml(o.text)}</div>`
  ).join("");

  const correctShown = opts.find(o => o.correct);
  $("fcAnswer").textContent = correctShown ? correctShown.id : q.answer;
  $("fcAnswerText").textContent = correctShown ? correctShown.text : "";
  const expEl = $("fcExplanation");
  if (expEl) {
    expEl.innerHTML = q.explanation
      ? `<b>Giải thích:</b> ${escapeHtml(q.explanation)}`
      : "";
  }

  $("flashcard").classList.remove("flipped");
  $("fcRating").classList.add("hidden");
  // Dùng scaleX — không gây reflow như width
  $("fcProgress").style.transform = `scaleX(${filtered.length
    ? (state.fcIndex + 1) / filtered.length : 0})`;
}

function flip() {
  const card = $("flashcard");
  const nowFlipped = !card.classList.contains("flipped");
  card.classList.toggle("flipped", nowFlipped);
  $("fcRating").classList.toggle("hidden", !nowFlipped);
  const q = currentFC();
  if (nowFlipped && q && !state.learned.includes(q.id)) {
    state.learned.push(q.id);
    save();
  }
}

/* ---------- Quiz ---------- */

function renderQuiz() {
  const q = currentQuiz();
  if (!q) return;
  $("quizCurrent").textContent = filtered.length ? state.quizIndex + 1 : 0;
  $("quizTotal").textContent = filtered.length;
  $("quizNum").textContent = q.id;
  $("quizQuestion").textContent = q.question;

  const opts = getShuffledOptions(q);
  const chosenOrigId = state.quizAnswers[q.id]?.answer;

  $("options").innerHTML = opts.map(o => {
    let cls = "option";
    if (chosenOrigId) {
      if (o.correct) cls += " correct";
      if (o.origId === chosenOrigId && !o.correct) cls += " wrong";
      if (o.origId === chosenOrigId) cls += " chosen";
    }
    return `<button class="${cls}" data-answer="${o.id}">
      <span class="letter">${o.id}.</span><span>${escapeHtml(o.text)}</span>
    </button>`;
  }).join("");

  const fb = $("quizFeedback");
  if (chosenOrigId) {
    const chosenOpt = opts.find(o => o.origId === chosenOrigId);
    const correctOpt = opts.find(o => o.correct);
    const isCorrect = chosenOpt && chosenOpt.correct;
    fb.classList.remove("hidden");
    fb.className = "feedback " + (isCorrect ? "ok" : "bad");
    const msg = isCorrect
      ? "✓ Chính xác!"
      : `✗ Chưa đúng. Đáp án đúng là <b>${correctOpt.id}. ${escapeHtml(correctOpt.text)}</b>`;
    fb.innerHTML = `${msg}${q.explanation
      ? `<div class="explanation"><b>Giải thích:</b> ${escapeHtml(q.explanation)}</div>` : ""}
      <div class="retry-hint">· Nhấn đáp án khác để đổi lựa chọn</div>`;
  } else {
    fb.className = "feedback hidden";
    fb.innerHTML = "";
  }

  document.querySelectorAll(".option").forEach(btn => {
    btn.onclick = () => answerQuiz(q, btn.dataset.answer);
  });
}

function answerQuiz(q, displayAnswer) {
  const opts = getShuffledOptions(q);
  const chosen = opts.find(o => o.id === displayAnswer);
  if (!chosen) return;
  const origId = chosen.origId;
  const correct = origId === q.answer;
  state.quizAnswers[q.id] = { answer: origId, correct };
  if (!state.learned.includes(q.id)) state.learned.push(q.id);
  save();
  renderQuiz();
}

/* ---------- Test ---------- */

function startTest(size = state.testSize, minutes = state.testTime) {
  const pool = [...filtered];
  if (pool.length < size) {
    alert(`Hiện chỉ có ${pool.length} câu phù hợp, không đủ để tạo đề ${size} câu.`);
    return;
  }
  stopTestTimer();
  state.testSize = size;
  state.testTime = Math.max(1, Number(minutes) || 1);

  const selected = shuffle(pool).slice(0, size);
  state.testQuestions = selected.map(q => {
    const baseOpts = state.shuffleAnswers ? shuffle(q.options) : [...q.options];
    const newOptions = baseOpts.map((o, i) => ({
      id: String.fromCharCode(65 + i),
      text: o.text,
      correct: o.correct
    }));
    const newAnswer = newOptions.find(o => o.correct).id;
    return { ...q, options: newOptions, answer: newAnswer };
  });

  state.testIndex = 0;
  state.testAnswers = {};
  state.testFinished = false;
  state.testTimeLeft = state.testTime * 60;
  $("testReview").innerHTML = "";
  renderTest();
  startTestTimer();
}

function stopTestTimer() {
  if (state.testTimer) { clearInterval(state.testTimer); state.testTimer = null; }
}
function formatTestTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.max(0, sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
function updateTestTimer() {
  const el = $('testTimer');
  if (!el) return;
  el.textContent = formatTestTime(state.testTimeLeft);
  el.classList.toggle('warning', state.testTimeLeft <= 60 && state.testTimeLeft > 0);
  el.classList.toggle('danger', state.testTimeLeft <= 10);
}
function startTestTimer() {
  stopTestTimer();
  updateTestTimer();
  state.testTimer = setInterval(() => {
    if (state.testFinished || !state.testQuestions.length) return;
    state.testTimeLeft--;
    updateTestTimer();
    if (state.testTimeLeft <= 0) { stopTestTimer(); finishTest(true); }
  }, 1000);
}

function currentTest() { return state.testQuestions[state.testIndex]; }

function renderTest() {
  const hasTest = state.testQuestions.length > 0 && !state.testFinished;
  $("testSetup").classList.toggle("hidden", hasTest || state.testFinished);
  $("testBody").classList.toggle("hidden", !hasTest);
  $("testResult").classList.toggle("hidden", !state.testFinished);
  updateTestTimer();
  if (!hasTest) {
    $("testCurrent").textContent = 0;
    $("testTotal").textContent = state.testSize;
    return;
  }
  const q = currentTest();
  $("testCurrent").textContent = state.testIndex + 1;
  $("testTotal").textContent = state.testQuestions.length;
  $("testNum").textContent = q.id;
  $("testQuestion").textContent = q.question;

  const chosen = state.testAnswers[q.id];
  $("testOptions").innerHTML = q.options.map(o => `
    <button class="option ${chosen === o.id ? "selected" : ""}" data-test-answer="${o.id}">
      <span class="letter">${o.id}.</span><span>${escapeHtml(o.text)}</span>
    </button>
  `).join("");

  document.querySelectorAll("[data-test-answer]").forEach(btn => {
    btn.onclick = () => {
      state.testAnswers[q.id] = btn.dataset.testAnswer;
      renderTest();
    };
  });

  $("testPrev").disabled = state.testIndex === 0;
  $("testNext").classList.toggle("hidden", state.testIndex === state.testQuestions.length - 1);

  const answered = Object.keys(state.testAnswers).length;
  $("testAnswered").textContent = answered;
  $("testAnsweredTotal").textContent = state.testQuestions.length;
  // Dùng scaleX — không gây reflow
  $("testProgress").style.transform = `scaleX(${(state.testIndex + 1) / state.testQuestions.length})`;
}

function renderTestReview() {
  const html = state.testQuestions.map((q, idx) => {
    const userAns = state.testAnswers[q.id];
    const isCorrect = userAns === q.answer;
    const correctOpt = q.options.find(o => o.correct);

    let userHtml;
    if (!userAns) userHtml = `<span class="review-unanswered">Chưa trả lời</span>`;
    else {
      const uo = q.options.find(o => o.id === userAns);
      userHtml = `<span class="review-letter ${isCorrect ? 'ok' : 'bad'}">${userAns}.</span> ${escapeHtml(uo.text)}`;
    }

    const statusCls = isCorrect ? "ok" : (userAns ? "bad" : "skip");
    const statusText = isCorrect ? "✓ Đúng" : (userAns ? "✗ Sai" : "— Chưa trả lời");

    const correctLine = !isCorrect
      ? `<div class="review-line"><span class="review-label">Đáp án đúng:</span>
         <span class="review-letter ok">${q.answer}.</span> ${escapeHtml(correctOpt.text)}</div>`
      : "";

    return `
      <div class="review-item ${statusCls}">
        <div class="review-head">
          <span class="review-idx">Câu ${idx + 1}</span>
          <span class="review-status">${statusText}</span>
        </div>
        <div class="review-q">${escapeHtml(q.question)}</div>
        <div class="review-ans">
          <div class="review-line"><span class="review-label">Bạn chọn:</span>${userHtml}</div>
          ${correctLine}
          ${q.explanation ? `<div class="explanation"><b>Giải thích:</b> ${escapeHtml(q.explanation)}</div>` : ""}
        </div>
      </div>`;
  }).join("");
  $("testReview").innerHTML = html || `<div class="review-empty">Không có dữ liệu.</div>`;
}

function finishTest(auto = false) {
  if (state.testFinished) return;
  const unanswered = state.testQuestions.length - Object.keys(state.testAnswers).length;
  if (!auto && unanswered > 0) {
    if (!confirm(`Bạn còn ${unanswered} câu chưa trả lời. Vẫn nộp bài?`)) return;
  }
  stopTestTimer();
  state.testFinished = true;

  let score = 0;
  state.testQuestions.forEach(q => { if (state.testAnswers[q.id] === q.answer) score++; });

  $("testBody").classList.add("hidden");
  $("testResult").classList.remove("hidden");
  $("testScore").textContent = score;
  $("testScoreTotal").textContent = state.testQuestions.length;
  const percent = Math.round(score / state.testQuestions.length * 100);
  $("testResultText").textContent = auto
    ? `Hết giờ. Bạn đúng ${score}/${state.testQuestions.length} câu (${percent}%). ${unanswered ? `Có ${unanswered} câu chưa trả lời.` : "Bạn đã hoàn thành toàn bộ bài thi."}`
    : `Bạn đúng ${score}/${state.testQuestions.length} câu (${percent}%). ${unanswered ? `Có ${unanswered} câu chưa trả lời.` : "Bạn đã hoàn thành toàn bộ bài thi."}`;
  $("testTimeResult").textContent = auto ? "Hết giờ" : `Thời gian đã đặt: ${state.testTime} phút`;

  renderTestReview();
}

function resetTestToSetup() {
  stopTestTimer();
  state.testQuestions = [];
  state.testAnswers = {};
  state.testIndex = 0;
  state.testFinished = false;
  state.testTimeLeft = state.testTime * 60;
  $("testReview").innerHTML = "";
  renderTest();
}

/* ---------- List ---------- */

function renderList() {
  $("listCount").textContent = filtered.length + " câu";
  $("questionList").innerHTML = filtered.map(q => `
    <div class="list-item" data-id="${q.id}">
      <div class="list-top"><span>CÂU ${q.id}</span>${state.learned.includes(q.id) ? '<span class="learned">✓ Đã học</span>' : ''}</div>
      <div class="list-q">${escapeHtml(q.question)}</div>
    </div>
  `).join("") || `<div class="list-item">Không tìm thấy câu phù hợp.</div>`;
  document.querySelectorAll(".list-item[data-id]").forEach(el => {
    el.onclick = () => {
      const id = Number(el.dataset.id);
      const idx = filtered.findIndex(q => q.id === id);
      state.fcIndex = idx >= 0 ? idx : 0;
      switchMode("flashcard");
    };
  });
}

/* ---------- Mode ---------- */

function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.mode === mode));
  $("flashcardMode").classList.toggle("hidden", mode !== "flashcard");
  $("quizMode").classList.toggle("hidden", mode !== "quiz");
  $("listMode").classList.toggle("hidden", mode !== "list");
  $("testMode").classList.toggle("hidden", mode !== "test");
  if (mode === "flashcard") renderFlashcard();
  if (mode === "quiz") renderQuiz();
  if (mode === "list") renderList();
  if (mode === "test") renderTest();
}

function markCard(known) {
  const q = currentFC();
  if (!q) return;
  if (known) { if (!state.learned.includes(q.id)) state.learned.push(q.id); }
  else { state.learned = state.learned.filter(id => id !== q.id); }
  save();
  if (state.fcIndex < filtered.length - 1) state.fcIndex++;
  renderFlashcard();
}

function randomQuestion() {
  if (!filtered.length) return;
  if (state.mode === "quiz") {
    state.quizIndex = Math.floor(Math.random() * filtered.length);
    renderQuiz();
  } else {
    state.fcIndex = Math.floor(Math.random() * filtered.length);
    if (state.mode === "flashcard") renderFlashcard();
    else switchMode("flashcard");
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
}

/* ---------- Checkbox trộn ---------- */

function applyShuffleUI() {
  const cbs = $("shuffleQuestionsToggle");
  const cba = $("shuffleAnswersToggle");
  if (cbs) cbs.checked = state.shuffleQuestions;
  if (cba) cba.checked = state.shuffleAnswers;
  document.querySelectorAll(".checkbox-label").forEach(lbl => {
    const input = lbl.querySelector("input");
    lbl.classList.toggle("checked", input && input.checked);
  });
}

function toggleShuffleQuestions(e) {
  state.shuffleQuestions = e.target.checked;
  localStorage.setItem("lsd_shuffle_questions", state.shuffleQuestions ? "1" : "0");
  if (state.shuffleQuestions) {
    state.questionOrder = shuffle(all.map(q => q.id));
    saveOrder();
  } else {
    state.questionOrder = null;
    saveOrder();
  }
  state.fcIndex = 0;
  state.quizIndex = 0;
  rebuildFiltered();
  if (state.mode === "flashcard") renderFlashcard();
  if (state.mode === "quiz") renderQuiz();
  applyShuffleUI();
}

function toggleShuffleAnswers(e) {
  state.shuffleAnswers = e.target.checked;
  localStorage.setItem("lsd_shuffle_answers", state.shuffleAnswers ? "1" : "0");
  state.quizShuffleMap = {};
  localStorage.setItem("lsd_quiz_shuffle_map", "{}");
  if (state.mode === "flashcard") renderFlashcard();
  if (state.mode === "quiz") renderQuiz();
  applyShuffleUI();
}

/* ---------- Bindings ---------- */

document.querySelectorAll(".tab").forEach(t => t.onclick = () => switchMode(t.dataset.mode));
$("flashcard").onclick = flip;
$("flashcard").onkeydown = e => { if (e.key === "Enter" || e.key === " ") flip(); };
$("flipBtn").onclick = flip;
$("prevBtn").onclick = () => { if (state.fcIndex > 0) state.fcIndex--; renderFlashcard(); };
$("nextBtn").onclick = () => { if (state.fcIndex < filtered.length - 1) state.fcIndex++; renderFlashcard(); };
$("quizPrev").onclick = () => { if (state.quizIndex > 0) state.quizIndex--; renderQuiz(); };
$("quizNext").onclick = () => { if (state.quizIndex < filtered.length - 1) state.quizIndex++; renderQuiz(); };
$("randomBtn").onclick = randomQuestion;
$("forgotBtn").onclick = () => markCard(false);
$("knownBtn").onclick = () => markCard(true);

$("shuffleQuestionsToggle").onchange = toggleShuffleQuestions;
$("shuffleAnswersToggle").onchange = toggleShuffleAnswers;

document.querySelectorAll(".test-size").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".test-size").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.testSize = Number(btn.dataset.size);
    $("testTotal").textContent = state.testSize;
    $("testAnsweredTotal").textContent = state.testSize;
    const defaults = {10: 10, 20: 20, 30: 30, 75: 60};
    state.testTime = defaults[state.testSize] || state.testSize;
    $("testTime").value = state.testTime;
  };
});
$("testTime").oninput = () => {
  const value = Math.max(1, Math.min(180, Number($("testTime").value) || 1));
  $("testTime").value = value;
  state.testTime = value;
};
$("startTestBtn").onclick = () => startTest(state.testSize, state.testTime);
$("testPrev").onclick = () => { if (state.testIndex > 0) { state.testIndex--; renderTest(); } };
$("testNext").onclick = () => { if (state.testIndex < state.testQuestions.length - 1) { state.testIndex++; renderTest(); } };
$("submitTestBtn").onclick = () => finishTest(false);
$("cancelTestBtn").onclick = () => {
  if (confirm("Hủy bài thi? Tiến độ bài thi sẽ không được lưu.")) resetTestToSetup();
};
$("retryTestBtn").onclick = () => startTest(state.testSize, state.testTime);

$("search").oninput = e => {
  state.search = e.target.value;
  state.fcIndex = 0; state.quizIndex = 0;
  rebuildFiltered();
  if (state.mode === "flashcard") renderFlashcard();
  if (state.mode === "quiz") renderQuiz();
};

const category = $("category");
all.forEach(q => {
  const opt = document.createElement("option");
  opt.value = q.id;
  opt.textContent = `Câu ${q.id}`;
  category.appendChild(opt);
});
category.onchange = e => {
  state.filter = e.target.value;
  state.fcIndex = 0; state.quizIndex = 0;
  rebuildFiltered();
  if (state.mode === "flashcard") renderFlashcard();
  if (state.mode === "quiz") renderQuiz();
};

$("resetBtn").onclick = () => {
  if (confirm("Xóa toàn bộ tiến độ và kết quả trắc nghiệm?")) {
    state.learned = [];
    state.quizAnswers = {};
    state.quizShuffleMap = {};
    state.questionOrder = null;
    localStorage.setItem("lsd_quiz_shuffle_map", "{}");
    localStorage.removeItem("lsd_question_order");
    save();
    rebuildFiltered();
    renderFlashcard();
    renderQuiz();
    renderList();
  }
};

$("themeBtn").onclick = () => {
  state.dark = !state.dark;
  document.body.classList.toggle("dark", state.dark);
  localStorage.setItem("lsd_dark", state.dark ? "1" : "0");
};

document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    const modal = document.getElementById("noticeModal");
    if (modal && !modal.classList.contains("hidden")) { modal.classList.add("hidden"); return; }
  }
  if (state.mode === "test" && state.testQuestions.length) {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
    if (e.key === "ArrowLeft") { if (state.testIndex > 0) { state.testIndex--; renderTest(); } }
    else if (e.key === "ArrowRight") { if (state.testIndex < state.testQuestions.length - 1) { state.testIndex++; renderTest(); } }
    return;
  }
  if (state.mode !== "flashcard") return;
  if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
  if (e.key === "ArrowLeft") { if (state.fcIndex > 0) { state.fcIndex--; renderFlashcard(); } }
  else if (e.key === "ArrowRight") { if (state.fcIndex < filtered.length - 1) { state.fcIndex++; renderFlashcard(); } }
  else if (e.code === "Space") { e.preventDefault(); flip(); }
});

/* ---------- Init ---------- */

document.body.classList.toggle("dark", state.dark);
$("statTotal").textContent = all.length;
$("fcTotal").textContent = all.length;
$("quizTotal").textContent = all.length;
applyShuffleUI();
rebuildFiltered();
renderFlashcard();
renderQuiz();
updateStats();