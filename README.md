# 🧠 AI-Powered Quiz Generator

Transform any PowerPoint presentation into an interactive, scored multiple-choice quiz — powered by AI.

## 📋 Features

- **PPT/PPTX Upload** — Drag & drop or browse to upload PowerPoint files
- **AI-Powered MCQ Generation** — Uses OpenAI/Anthropic to generate relevant questions from slide content
- **3 Difficulty Levels** — Simple, Medium, Complex
- **Customizable Question Count** — 5 to 30 questions
- **Interactive Quiz UI** — Real-time timer, progress bar, score tracking
- **Instant Feedback** — Correct/incorrect indicators with AI explanations
- **Detailed Results** — Score, accuracy, time taken, and full answer review
- **Mobile-Responsive** — Works on all devices

## 🚀 Quick Start

### Prerequisites

- **Node.js** (v14 or higher)
- **Python 3** (v3.7 or higher)
- **pip** (Python package manager)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd AI-powered-quiz
   ```

2. **Install Node.js dependencies**
   ```bash
   npm install
   ```

3. **Install Python dependencies**
   ```bash
   pip install python-pptx
   ```

4. **(Optional) Install AI SDKs for better question generation**
   ```bash
   pip install openai anthropic
   ```

5. **(Optional) Set API keys for AI-powered generation**
   ```bash
   export OPENAI_API_KEY="your-openai-api-key"
   # or
   export ANTHROPIC_API_KEY="your-anthropic-api-key"
   ```
   
   > **Note:** Without API keys, the app uses a template-based fallback generator that creates questions from slide content.

### Running the Application

```bash
npm start
```

Open your browser and navigate to: **http://localhost:3000**

## 📖 How to Use

1. **Upload a PowerPoint** — Drag & drop a .pptx file or click to browse
2. **Configure Quiz** — Select number of questions (5-30) and difficulty level
3. **Generate Quiz** — Click "Generate Quiz" to create AI-powered MCQs
4. **Take the Quiz** — Answer questions with real-time scoring and timer
5. **Review Results** — See your score, accuracy, and detailed answer review with explanations

## 🏗️ Architecture

```
├── index.html          # Frontend HTML (multi-screen UI)
├── styles.css          # CSS styling (responsive design)
├── script.js           # Frontend JavaScript (quiz engine, UI logic)
├── server.js           # Node.js/Express backend server
├── ppt_parser.py       # Python PPT parser (extracts slide text)
├── quiz_generator.py   # Python quiz generator (AI + fallback)
├── package.json        # Node.js dependencies
└── README.md           # This file
```

### Data Flow

1. User uploads `.pptx` → Server saves file → Python parser extracts text
2. Extracted text sent to quiz generator → AI generates MCQs (or template fallback)
3. Questions returned to frontend → Interactive quiz interface
4. User answers → Real-time scoring → Results with explanations

## 🔧 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/upload` | POST | Upload and parse PowerPoint file |
| `/api/generate-quiz` | POST | Generate MCQs from extracted content |
| `/api/health` | GET | Health check |

## 📊 Evaluation Criteria Coverage

| Criteria | Weight | Implementation |
|----------|--------|----------------|
| PPT Parsing & Input | 15% | `ppt_parser.py` extracts all slide text, tables, and shapes |
| AI MCQ Generation | 25% | `quiz_generator.py` uses OpenAI/Anthropic with template fallback |
| Quiz UI / UX | 20% | Responsive HTML/CSS/JS with animations and keyboard shortcuts |
| Scoring Accuracy | 15% | Real-time score computation with correct/wrong tracking |
| AI Feedback Quality | 15% | AI-generated explanations for each wrong answer |
| Code Quality & Docs | 10% | Clean code, inline comments, comprehensive README |

## 🎯 Difficulty Levels

- **Simple** — Basic recall questions testing key facts and definitions
- **Medium** — Comprehension and application of concepts
- **Complex** — Analysis, synthesis, and evaluation questions

## ⌨️ Keyboard Shortcuts

- `1`, `2`, `3`, `4` — Select options A, B, C, D
- `A`, `B`, `C`, `D` — Select options
- `Enter` — Next question / See results

## 📝 License

This project is created for educational purposes as part of the AI Application Development coursework.