// ============================================================
// AI-Powered Quiz Generator - Frontend Application
// ============================================================

// ============================================================
// State Management
// ============================================================

const state = {
    file: null,
    slideCount: 0,
    slideContent: '',
    slidesData: [],          // Array of { slide_number, text } from the server
    questions: [],
    currentQuestionIndex: 0,
    score: 0,
    answers: [],
    timer: null,
    seconds: 0,
    isAnswered: false,
    totalQuestions: 5,
    difficulty: 'simple',
    quizStarted: false
};

// ============================================================
// DOM Elements
// ============================================================

const screens = {
    upload:  document.getElementById('upload-screen'),
    quiz:    document.getElementById('quiz-screen'),
    results: document.getElementById('results-screen'),
    review:  document.getElementById('review-screen')
};

const elements = {
    // Upload screen
    uploadArea:          document.getElementById('upload-area'),
    fileInput:           document.getElementById('file-input'),
    fileInfo:            document.getElementById('file-info'),
    fileName:            document.getElementById('file-name'),
    fileSlides:          document.getElementById('file-slides'),
    removeFile:          document.getElementById('remove-file'),
    previewArea:         document.getElementById('preview-area'),
    previewContent:      document.getElementById('preview-content'),
    configSection:       document.getElementById('config-section'),
    questionCount:       document.getElementById('question-count'),
    decrementCount:      document.getElementById('decrement-count'),
    incrementCount:      document.getElementById('increment-count'),
    diffBtns:            document.querySelectorAll('.diff-btn'),
    generateBtn:         document.getElementById('generate-quiz'),
    generateBtnText:     document.querySelector('#generate-quiz .btn-text'),
    generateBtnLoader:   document.querySelector('#generate-quiz .btn-loader'),

    // Loading overlay (FIX 3)
    loadingOverlay:      document.getElementById('loading-overlay'),
    loadingMessage:      document.getElementById('loading-message'),

    // Quiz screen
    questionNumber:      document.getElementById('question-number'),
    progressFill:        document.getElementById('progress-fill'),
    progressBar:         document.getElementById('progress-bar'),
    scoreDisplay:        document.getElementById('score-display'),
    timerDisplay:        document.getElementById('timer-display'),
    topicBadge:          document.getElementById('topic-badge'),
    questionText:        document.getElementById('question-text'),
    optionsContainer:    document.getElementById('options-container'),
    feedbackContainer:   document.getElementById('feedback-container'),
    feedbackIcon:        document.getElementById('feedback-icon'),
    feedbackStatus:      document.getElementById('feedback-status'),
    feedbackExplanation: document.getElementById('feedback-explanation'),
    nextBtn:             document.getElementById('next-btn'),

    // Results screen
    finalScore:          document.getElementById('final-score'),
    totalScore:          document.getElementById('total-score'),
    correctCount:        document.getElementById('correct-count'),
    wrongCount:          document.getElementById('wrong-count'),
    accuracyDisplay:     document.getElementById('accuracy-display'),
    timeTaken:           document.getElementById('time-taken'),
    reviewBtn:           document.getElementById('review-btn'),
    retakeSameBtn:       document.getElementById('retake-same-btn'),   // FIX 4
    retakeBtn:           document.getElementById('retake-btn'),

    // Review screen
    reviewList:          document.getElementById('review-list'),
    backToResults:       document.getElementById('back-to-results')
};

// ============================================================
// Screen Navigation
// ============================================================

function showScreen(screenId) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
    // Move focus to the new screen for screen-reader users
    document.getElementById(screenId).focus();
}

// ============================================================
// Loading Overlay Helpers (FIX 3)
// ============================================================

function showLoadingOverlay(message = 'Generating your quiz…') {
    elements.loadingMessage.textContent = message;
    elements.loadingOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';   // prevent background scroll
}

function hideLoadingOverlay() {
    elements.loadingOverlay.classList.add('hidden');
    document.body.style.overflow = '';
}

// ============================================================
// File Upload Handling
// ============================================================

// Drag and drop
elements.uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    elements.uploadArea.classList.add('dragover');
});

elements.uploadArea.addEventListener('dragleave', () => {
    elements.uploadArea.classList.remove('dragover');
});

elements.uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    elements.uploadArea.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFile(files[0]);
});

// Click / keyboard activation
elements.uploadArea.addEventListener('click', () => {
    elements.fileInput.click();
});

elements.uploadArea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        elements.fileInput.click();
    }
});

elements.fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) handleFile(e.target.files[0]);
});

// Remove file
elements.removeFile.addEventListener('click', (e) => {
    e.stopPropagation();
    resetUpload();
});

// ============================================================
// File Processing
// ============================================================

async function handleFile(file) {
    // Validate file type
    if (!file.name.toLowerCase().endsWith('.pptx') && !file.name.toLowerCase().endsWith('.ppt')) {
        showToast('Please upload a valid PowerPoint file (.pptx or .ppt)', 'error');
        return;
    }

    // Validate file size (max 50 MB)
    if (file.size > 50 * 1024 * 1024) {
        showToast('File size must be less than 50 MB', 'error');
        return;
    }

    state.file = file;
    elements.fileName.textContent = file.name;
    elements.fileInfo.classList.remove('hidden');
    elements.previewArea.classList.add('hidden');
    elements.configSection.classList.add('hidden');
    elements.generateBtn.disabled = true;
    elements.generateBtn.setAttribute('aria-disabled', 'true');
    elements.generateBtnText.textContent = 'Processing PPT…';

    const formData = new FormData();
    formData.append('pptx', file);

    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });

        const text = await response.text();
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            throw new Error('Server returned an invalid response. Check the server is running.');
        }

        if (!response.ok) {
            throw new Error(data.error || 'Failed to process file');
        }

        state.slideCount = data.slideCount;
        state.slideContent = data.content;
        state.slidesData = data.slides || [];  // structured per-slide data

        // Update UI
        elements.fileSlides.textContent = `${data.slideCount} slides`;

        // FIX 6: Render structured HTML preview instead of plain text
        renderPreview(state.slidesData, data.preview);
        elements.previewArea.classList.remove('hidden');
        elements.configSection.classList.remove('hidden');
        elements.generateBtn.disabled = false;
        elements.generateBtn.setAttribute('aria-disabled', 'false');
        elements.generateBtnText.textContent = 'Generate Quiz';

        showToast(`Successfully parsed ${data.slideCount} slides!`, 'success');
    } catch (error) {
        console.error('Upload error:', error);
        showToast(error.message || 'Failed to process PowerPoint file', 'error');
        resetUpload();
    }
}

/**
 * FIX 6: Render per-slide structured preview instead of raw plain text.
 * @param {Array}  slidesData - Array of { slide_number, text } objects
 * @param {string} fallbackPreview - Plain text fallback when slidesData is unavailable
 */
function renderPreview(slidesData, fallbackPreview) {
    const container = elements.previewContent;
    container.innerHTML = '';

    if (slidesData && slidesData.length > 0) {
        // Show up to first 5 slides to keep the preview concise
        const previewSlides = slidesData.slice(0, 5);
        previewSlides.forEach((slide) => {
            const block = document.createElement('div');
            block.className = 'preview-slide';

            const title = document.createElement('div');
            title.className = 'preview-slide-title';
            title.textContent = `Slide ${slide.slide_number}`;

            const content = document.createElement('div');
            content.className = 'preview-slide-text';
            // Limit each slide preview to 300 chars to keep things compact
            const trimmed = (slide.text || '').slice(0, 300);
            content.textContent = trimmed + (slide.text && slide.text.length > 300 ? '…' : '');

            block.appendChild(title);
            block.appendChild(content);
            container.appendChild(block);
        });

        if (slidesData.length > 5) {
            const more = document.createElement('div');
            more.style.cssText = 'font-size:12px;color:var(--text-muted);padding-top:8px;text-align:center;';
            more.textContent = `… and ${slidesData.length - 5} more slide(s)`;
            container.appendChild(more);
        }
    } else {
        // Fallback to plain text
        const pre = document.createElement('div');
        pre.className = 'preview-slide-text';
        pre.textContent = fallbackPreview || 'No preview available.';
        container.appendChild(pre);
    }
}

function resetUpload() {
    state.file = null;
    state.slideCount = 0;
    state.slideContent = '';
    state.slidesData = [];
    elements.fileInput.value = '';
    elements.fileInfo.classList.add('hidden');
    elements.previewArea.classList.add('hidden');
    elements.configSection.classList.add('hidden');
    elements.generateBtn.disabled = true;
    elements.generateBtn.setAttribute('aria-disabled', 'true');
    elements.generateBtnText.textContent = 'Generate Quiz';
}

// ============================================================
// Quiz Configuration
// ============================================================

elements.decrementCount.addEventListener('click', () => {
    const val = parseInt(elements.questionCount.value, 10);
    if (val > 5) {
        elements.questionCount.value = val - 1;
        state.totalQuestions = val - 1;
    }
});

elements.incrementCount.addEventListener('click', () => {
    const val = parseInt(elements.questionCount.value, 10);
    if (val < 30) {
        elements.questionCount.value = val + 1;
        state.totalQuestions = val + 1;
    }
});

// Difficulty selection — also update aria-pressed (FIX 11)
elements.diffBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        elements.diffBtns.forEach(b => {
            b.classList.remove('active');
            b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        state.difficulty = btn.dataset.difficulty;
    });
});

// ============================================================
// Quiz Generation
// ============================================================

elements.generateBtn.addEventListener('click', generateQuiz);

async function generateQuiz() {
    if (!state.file || !state.slideContent) {
        showToast('Please upload a PowerPoint file first', 'error');
        return;
    }

    // Show loading overlay (FIX 3)
    elements.generateBtn.disabled = true;
    elements.generateBtnText.textContent = 'Generating Quiz…';
    elements.generateBtnLoader.classList.remove('hidden');
    showLoadingOverlay('Generating your quiz with AI…');

    try {
        const response = await fetch('/api/generate-quiz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                content: state.slideContent,
                slideCount: state.slideCount,
                numQuestions: state.totalQuestions,
                difficulty: state.difficulty
            })
        });

        const rawText = await response.text();
        let data;
        try {
            data = JSON.parse(rawText);
        } catch (e) {
            throw new Error('Server returned an invalid response.');
        }

        if (!response.ok) {
            throw new Error(data.error || 'Failed to generate quiz');
        }

        state.questions = data.questions;

        if (!state.questions || state.questions.length === 0) {
            throw new Error('No questions were generated. Please try again.');
        }

        state.totalQuestions = state.questions.length;
        hideLoadingOverlay();
        startQuiz();
    } catch (error) {
        console.error('Generation error:', error);
        hideLoadingOverlay();
        showToast(error.message || 'Failed to generate quiz questions', 'error');
        elements.generateBtn.disabled = false;
        elements.generateBtnText.textContent = 'Generate Quiz';
        elements.generateBtnLoader.classList.add('hidden');
    }
}

// ============================================================
// Quiz Engine
// ============================================================

function startQuiz() {
    // Reset quiz state
    state.currentQuestionIndex = 0;
    state.score = 0;
    state.answers = [];
    state.seconds = 0;
    state.quizStarted = true;

    // Update UI
    showScreen('quiz-screen');
    elements.scoreDisplay.textContent = '0';
    elements.timerDisplay.textContent = '00:00';
    elements.totalScore.textContent = `/${state.totalQuestions}`;

    // Start timer
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(updateTimer, 1000);

    showQuestion();
}

function showQuestion() {
    const q = state.questions[state.currentQuestionIndex];
    if (!q) return;

    state.isAnswered = false;

    // Update progress
    const progressPct = (state.currentQuestionIndex / state.totalQuestions) * 100;
    elements.questionNumber.textContent = `Question ${state.currentQuestionIndex + 1}/${state.totalQuestions}`;
    elements.progressFill.style.width = `${progressPct}%`;
    // Update ARIA progress bar attributes
    if (elements.progressBar) {
        elements.progressBar.setAttribute('aria-valuenow', Math.round(progressPct));
    }

    elements.topicBadge.textContent = q.topic || 'Quiz';
    elements.questionText.textContent = q.question;

    elements.optionsContainer.innerHTML = '';
    elements.feedbackContainer.classList.add('hidden');
    elements.nextBtn.classList.add('hidden');

    const labels = ['A', 'B', 'C', 'D'];
    q.options.forEach((option, index) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.setAttribute('aria-label', `Option ${labels[index]}: ${option}`);
        btn.dataset.index = index;
        btn.innerHTML = `
            <span class="option-label" aria-hidden="true">${labels[index]}</span>
            <span>${sanitizeText(option)}</span>
        `;
        btn.addEventListener('click', () => selectOption(index));
        elements.optionsContainer.appendChild(btn);
    });
}

/**
 * Basic text sanitization — strips HTML tags to prevent XSS when
 * inserting AI-generated content into the DOM.
 */
function sanitizeText(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function selectOption(index) {
    if (state.isAnswered) return;
    state.isAnswered = true;

    const q = state.questions[state.currentQuestionIndex];
    const options = elements.optionsContainer.querySelectorAll('.option-btn');
    const selectedOption = options[index];
    const correctIndex = q.correctAnswer;

    // Disable all options and update ARIA
    options.forEach(opt => {
        opt.classList.add('disabled');
        opt.setAttribute('aria-disabled', 'true');
    });

    selectedOption.classList.add('selected');

    const isCorrect = index === correctIndex;
    if (isCorrect) {
        state.score++;
        elements.scoreDisplay.textContent = state.score;
        selectedOption.classList.add('correct');
        showFeedback(true, q.explanation || 'Correct! Well done!');
    } else {
        selectedOption.classList.add('wrong');
        options[correctIndex].classList.add('correct');
        showFeedback(false, q.explanation || getDefaultExplanation(q, index));
    }

    state.answers.push({
        questionIndex: state.currentQuestionIndex,
        selected: index,
        correct: correctIndex,
        isCorrect
    });

    // FIX 2: Show 'Submit Quiz →' on the last question
    const isLastQuestion = state.currentQuestionIndex === state.totalQuestions - 1;
    elements.nextBtn.textContent = isLastQuestion ? 'Submit Quiz →' : 'Next Question →';
    elements.nextBtn.setAttribute('aria-label', isLastQuestion ? 'Submit quiz and see results' : 'Go to next question');
    elements.nextBtn.classList.remove('hidden');
}

function showFeedback(isCorrect, explanation) {
    elements.feedbackContainer.classList.remove('hidden', 'correct-feedback', 'wrong-feedback');
    elements.feedbackContainer.classList.add(isCorrect ? 'correct-feedback' : 'wrong-feedback');
    elements.feedbackIcon.textContent = isCorrect ? '✅' : '❌';
    elements.feedbackStatus.textContent = isCorrect ? 'Correct!' : 'Incorrect';
    elements.feedbackExplanation.textContent = explanation;
}

function getDefaultExplanation(q, selectedIndex) {
    const labels = ['A', 'B', 'C', 'D'];
    return `The correct answer was option ${labels[q.correctAnswer]}: "${q.options[q.correctAnswer]}". Review the slide content for more details on this topic.`;
}

// Next / Submit button
elements.nextBtn.addEventListener('click', () => {
    if (state.currentQuestionIndex < state.totalQuestions - 1) {
        state.currentQuestionIndex++;
        showQuestion();
    } else {
        endQuiz();
    }
});

// ============================================================
// Timer
// ============================================================

function updateTimer() {
    state.seconds++;
    elements.timerDisplay.textContent = formatTime(state.seconds);
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================
// Results
// ============================================================

function endQuiz() {
    if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
    }

    // Progress to 100%
    elements.progressFill.style.width = '100%';
    if (elements.progressBar) elements.progressBar.setAttribute('aria-valuenow', 100);

    const correct  = state.answers.filter(a => a.isCorrect).length;
    const wrong    = state.totalQuestions - correct;
    const accuracy = state.totalQuestions > 0
        ? Math.round((correct / state.totalQuestions) * 100)
        : 0;

    elements.finalScore.textContent   = correct;
    elements.totalScore.textContent   = `/${state.totalQuestions}`;
    elements.correctCount.textContent = correct;
    elements.wrongCount.textContent   = wrong;
    elements.accuracyDisplay.textContent = `${accuracy}%`;
    elements.timeTaken.textContent    = formatTime(state.seconds);

    showScreen('results-screen');
}

// ============================================================
// Review Answers
// ============================================================

elements.reviewBtn.addEventListener('click', showReview);
elements.backToResults.addEventListener('click', () => showScreen('results-screen'));

function showReview() {
    elements.reviewList.innerHTML = '';
    const labels = ['A', 'B', 'C', 'D'];

    state.questions.forEach((q, qIndex) => {
        const answer = state.answers[qIndex];
        if (!answer) return;

        const isCorrect  = answer.isCorrect;
        const icon       = isCorrect ? '✅' : '❌';
        const statusText = isCorrect ? 'Correct'   : 'Incorrect';
        const statusColor = isCorrect ? 'var(--success)' : 'var(--danger)';

        let answersHtml = '';
        q.options.forEach((opt, optIndex) => {
            let className = 'review-answer';
            let indicator = '';

            if (optIndex === answer.correct) {
                className += ' correct-answer';
                indicator = '✅';
            }
            if (optIndex === answer.selected) {
                if (isCorrect) {
                    className += ' selected-correct';
                } else {
                    className += ' selected-wrong';
                    indicator = '❌';
                }
            }

            answersHtml += `
                <div class="${className}" role="listitem">
                    <span class="review-answer-indicator" aria-hidden="true">${indicator}</span>
                    <span class="review-answer-text">${labels[optIndex]}. ${sanitizeText(opt)}</span>
                </div>
            `;
        });

        // FIX 5: Explanation shown for ALL answers, not just wrong ones
        const explanationHtml = `
            <div class="review-explanation">
                <strong>Explanation:</strong> ${sanitizeText(q.explanation || getDefaultExplanation(q, answer.selected))}
            </div>
        `;

        const item = document.createElement('div');
        item.className = 'review-item';
        item.setAttribute('role', 'listitem');
        item.innerHTML = `
            <div class="review-item-header">
                <span class="review-q-number">Q${qIndex + 1}</span>
                <span class="review-q-icon" aria-hidden="true">${icon}</span>
                <span style="font-size:13px;color:${statusColor};font-weight:600;" aria-label="${statusText}">${statusText}</span>
            </div>
            <div class="review-question">${sanitizeText(q.question)}</div>
            <div class="review-answers" role="list">${answersHtml}</div>
            ${explanationHtml}
        `;

        elements.reviewList.appendChild(item);
    });

    showScreen('review-screen');
}

// ============================================================
// Retake / New Quiz (FIX 4)
// ============================================================

// "Retake Quiz" — same questions, reset timer and answers only
elements.retakeSameBtn.addEventListener('click', () => {
    if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
    }
    // Keep state.questions — just reset quiz progress
    state.answers = [];
    state.score = 0;
    state.seconds = 0;
    state.currentQuestionIndex = 0;
    state.quizStarted = false;
    startQuiz();
});

// "Upload New PPT" — full reset back to upload screen
elements.retakeBtn.addEventListener('click', () => {
    if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
    }
    state.questions = [];
    state.answers = [];
    state.quizStarted = false;
    resetUpload();
    showScreen('upload-screen');
});

// ============================================================
// Toast Notifications
// ============================================================

function showToast(message, type = 'info') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Inject toast styles dynamically
const toastStyles = document.createElement('style');
toastStyles.textContent = `
    .toast {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%) translateY(100px);
        padding: 14px 24px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 500;
        color: white;
        z-index: 9999;
        opacity: 0;
        transition: all 0.3s ease;
        max-width: 90%;
        text-align: center;
        box-shadow: 0 8px 30px rgba(0,0,0,0.15);
    }
    .toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
    }
    .toast-success { background: var(--success); }
    .toast-error   { background: var(--danger); }
    .toast-info    { background: var(--primary); }
`;
document.head.appendChild(toastStyles);

// ============================================================
// Keyboard Shortcuts (FIX 1)
// ============================================================

document.addEventListener('keydown', (e) => {
    // FIX 1: Keyboard shortcuts are only active when the quiz screen is visible
    const onQuizScreen = screens.quiz.classList.contains('active');

    // Enter — advance to next question (only on quiz screen)
    if (e.key === 'Enter' && onQuizScreen && !elements.nextBtn.classList.contains('hidden')) {
        elements.nextBtn.click();
        return;
    }

    // Option-selection shortcuts — only valid on quiz screen when unanswered
    if (!onQuizScreen || state.isAnswered || !state.quizStarted) return;

    // Numeric shortcuts: 1–4
    if (e.key >= '1' && e.key <= '4') {
        selectOption(parseInt(e.key, 10) - 1);
        return;
    }

    // Alpha shortcuts: A–D (case-insensitive)
    const keyMap = { a: 0, b: 1, c: 2, d: 3 };
    const mapped = keyMap[e.key.toLowerCase()];
    if (mapped !== undefined) {
        selectOption(mapped);
    }
});

// ============================================================
// Boot
// ============================================================

console.log('🧠 AI-Powered Quiz Generator loaded successfully!');
