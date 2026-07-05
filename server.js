// ============================================================
// AI-Powered Quiz Generator - Backend Server
// ============================================================
// This server handles:
// 1. PPT file upload and parsing (via Python)
// 2. AI-based MCQ generation (via Python/OpenAI/Anthropic)
// 3. Serving the frontend application
//
// NOTE on rate limiting: For production deployments, add
// express-rate-limit to protect /api/generate-quiz from abuse:
//   npm install express-rate-limit@6.11.2
//   const rateLimit = require('express-rate-limit');
//   app.use('/api/generate-quiz', rateLimit({ windowMs: 60_000, max: 10 }));
// ============================================================

// FIX 14: Load environment variables from .env file (dotenv)
require('dotenv').config();

const express = require('express');
const multer  = require('multer');
const cors    = require('cors');
const path    = require('path');
const fs      = require('fs');
const os      = require('os');
const { spawn } = require('child_process');
const crypto  = require('crypto');

const app  = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// Middleware
// ============================================================

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '/')));

// ============================================================
// Multer — file upload configuration
// ============================================================

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.pptx' || ext === '.ppt') {
            cb(null, true);
        } else {
            cb(new Error('Only PowerPoint files (.pptx, .ppt) are allowed'));
        }
    },
    limits: { fileSize: 50 * 1024 * 1024 } // 50 MB
});

// ============================================================
// API Routes
// ============================================================

/**
 * POST /api/upload
 * Upload and parse a PowerPoint file
 */
app.post('/api/upload', (req, res) => {
    upload.single('pptx')(req, res, async (err) => {
        if (err) {
            console.error('Upload error:', err);
            return res.status(400).json({ error: err.message || 'Failed to upload file' });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const filePath = req.file.path;

        try {
            const result = await runPythonScript('ppt_parser.py', [filePath]);

            // Clean up uploaded file after parsing
            try { fs.unlinkSync(filePath); } catch (_) { /* ignore */ }

            if (!result.success) {
                return res.status(500).json({ error: result.error || 'Failed to parse PPT' });
            }

            res.json({
                slideCount: result.slideCount,
                content:    result.content,
                preview:    result.preview,
                slides:     result.slides || []   // per-slide structured data for UI preview
            });
        } catch (error) {
            try { fs.unlinkSync(filePath); } catch (_) { /* ignore */ }
            console.error('Parse error:', error);
            res.status(500).json({ error: 'Failed to process PowerPoint file' });
        }
    });
});

/**
 * POST /api/generate-quiz
 * Generate MCQs from extracted slide content.
 *
 * FIX 7: Content is written to a temp file and its path is passed to
 * the Python script instead of passing the raw content string as an
 * argv argument. This sidesteps the OS ~2 MB argv limit for large PPTs.
 */
app.post('/api/generate-quiz', async (req, res) => {
    const { content, slideCount, numQuestions, difficulty } = req.body;

    if (!content) {
        return res.status(400).json({ error: 'No content provided' });
    }

    // FIX 13: Basic sanitization — strip null bytes and limit length before
    // passing to AI prompt so injected control characters cannot escape the prompt.
    const sanitizedContent = content
        .replace(/\0/g, '')           // strip null bytes
        .slice(0, 100_000);           // hard cap at 100 k chars (~100 slides)

    const qCount = Math.max(5, Math.min(30, numQuestions || 5));
    const validDifficulties = ['simple', 'medium', 'complex'];
    const diff = validDifficulties.includes(difficulty) ? difficulty : 'simple';

    // Write content to a temporary file (FIX 7)
    const tmpFile = path.join(os.tmpdir(), `quiz-content-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.txt`);
    try {
        fs.writeFileSync(tmpFile, sanitizedContent, 'utf8');
    } catch (writeErr) {
        console.error('Failed to write temp content file:', writeErr);
        return res.status(500).json({ error: 'Internal server error' });
    }

    try {
        // Pass the file path instead of raw content (FIX 7)
        const result = await runPythonScript('quiz_generator.py', [
            tmpFile,
            String(qCount),
            diff
        ]);

        if (!result.questions || !Array.isArray(result.questions)) {
            return res.status(500).json({ error: 'Failed to generate questions' });
        }

        // Validate and normalize each question
        const questions = result.questions.map((q, idx) => ({
            question: String(q.question || `Question ${idx + 1}`),
            options: Array.isArray(q.options) && q.options.length === 4
                ? q.options.map(String)
                : ['Option A', 'Option B', 'Option C', 'Option D'],
            correctAnswer: (
                typeof q.correctAnswer === 'number' &&
                q.correctAnswer >= 0 &&
                q.correctAnswer <= 3
            ) ? q.correctAnswer : 0,
            explanation: String(q.explanation || 'Review the slide content for more details.'),
            topic: String(q.topic || 'General')
        }));

        res.json({ questions });
    } catch (error) {
        console.error('Quiz generation error:', error);
        res.status(500).json({ error: 'Failed to generate quiz questions' });
    } finally {
        // Always remove the temp file
        try { fs.unlinkSync(tmpFile); } catch (_) { /* ignore */ }
    }
});

/**
 * GET /api/health
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================================
// Utility Functions
// ============================================================

/**
 * Run a Python script and return parsed JSON output.
 * @param {string}   scriptName - File name of the Python script (relative to __dirname)
 * @param {string[]} args       - Arguments to pass to the script
 * @returns {Promise<Object>}   Parsed JSON result from stdout
 */
function runPythonScript(scriptName, args = []) {
    return new Promise((resolve, reject) => {
        const scriptPath = path.join(__dirname, scriptName);
        const pythonCmd  = process.platform === 'win32' ? 'python' : 'python3';

        const proc = spawn(pythonCmd, [scriptPath, ...args], {
            cwd: __dirname,
            env: { ...process.env }
        });

        let stdout = '';
        let stderr = '';

        proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
        proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

        proc.on('close', (code) => {
            if (code !== 0) {
                console.error(`Python script ${scriptName} exited with code ${code}`);
                console.error('STDERR:', stderr);
                reject(new Error(stderr || `Script exited with code ${code}`));
                return;
            }

            try {
                const parsed = extractJsonFromOutput(stdout);
                if (parsed !== null) {
                    resolve(parsed);
                } else {
                    reject(new Error('No JSON output from Python script'));
                }
            } catch (err) {
                console.error('Failed to parse Python output:', err);
                console.error('Raw output:', stdout);
                reject(new Error('Invalid output from Python script'));
            }
        });

        proc.on('error', (error) => {
            if (error.code === 'ENOENT') {
                // Try bare 'python' as a fallback (Windows / some Unix)
                tryPythonFallback('python', scriptPath, args, resolve, reject);
            } else {
                reject(error);
            }
        });

        // Hard timeout after 90 seconds
        const timeout = setTimeout(() => {
            proc.kill();
            reject(new Error('Python script timed out'));
        }, 90_000);

        proc.on('close', () => clearTimeout(timeout));
    });
}

/** Try running a Python script with a fallback python command. */
function tryPythonFallback(cmd, scriptPath, args, resolve, reject) {
    const fallback = spawn(cmd, [scriptPath, ...args], {
        cwd: __dirname,
        env: { ...process.env }
    });

    let out = '';
    fallback.stdout.on('data', (c) => { out += c.toString(); });
    fallback.on('close', (code) => {
        if (code !== 0) {
            reject(new Error('Python not found. Please install Python 3 and required packages.'));
            return;
        }
        try {
            const parsed = extractJsonFromOutput(out);
            if (parsed !== null) resolve(parsed);
            else reject(new Error('No JSON output from Python (fallback)'));
        } catch (_) {
            reject(new Error('Invalid Python output (fallback)'));
        }
    });
    fallback.on('error', (err) => reject(err));
}

/**
 * Find the last JSON object or array in multi-line Python output.
 * Ignores debug/info lines that Python scripts may print to stdout.
 */
function extractJsonFromOutput(output) {
    const lines = output.trim().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (line.startsWith('{') || line.startsWith('[')) {
            return JSON.parse(line);
        }
    }
    return null;
}

// ============================================================
// Start Server
// ============================================================

app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log('🧠 AI-Powered Quiz Generator');
    console.log('='.repeat(50));
    console.log(`Server running at:   http://localhost:${PORT}`);
    console.log(`Upload endpoint:     POST /api/upload`);
    console.log(`Quiz endpoint:       POST /api/generate-quiz`);
    console.log('='.repeat(50));
    console.log('\n📋 Requirements:');
    console.log('  Python 3 with:   pip install python-pptx');
    console.log('  Optional AI SDKs: pip install openai anthropic');
    console.log('  Set keys in .env: OPENAI_API_KEY or ANTHROPIC_API_KEY');
    console.log('='.repeat(50));
});
