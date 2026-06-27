require('dotenv').config();

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL_NAME = 'gemini-3-pro-image-preview';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const uploadsDir = path.join(__dirname, 'uploads');
const outputsDir = path.join(__dirname, 'public', 'outputs');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: 2 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !allowedExtensions.has(ext)) {
      cb(new Error('Only JPG, JPEG, PNG, and WEBP images are allowed.'));
      return;
    }
    cb(null, true);
  },
});

app.use(express.static(path.join(__dirname, 'public')));

async function ensureDirectories() {
  await Promise.all([
    fs.mkdir(uploadsDir, { recursive: true }),
    fs.mkdir(outputsDir, { recursive: true }),
  ]);
}

async function fileToInlineData(file) {
  const buffer = await fs.readFile(file.path);
  return {
    inlineData: {
      mimeType: file.mimetype,
      data: buffer.toString('base64'),
    },
  };
}

async function cleanupUploadedFiles(files = []) {
  await Promise.allSettled(
    files.filter(Boolean).map((file) => fs.unlink(file.path))
  );
}

function extractGeneratedImage(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts.find((part) => part.inlineData?.data && part.inlineData?.mimeType?.startsWith('image/'));
}

function extensionFromMimeType(mimeType = 'image/png') {
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  return 'png';
}

app.post('/api/swap-face', upload.fields([
  { name: 'thumbnail', maxCount: 1 },
  { name: 'portrait', maxCount: 1 },
]), async (req, res) => {
  const uploadedFiles = [req.files?.thumbnail?.[0], req.files?.portrait?.[0]].filter(Boolean);

  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Server is missing GEMINI_API_KEY. Add it to .env and restart.' });
    }

    const thumbnail = req.files?.thumbnail?.[0];
    const portrait = req.files?.portrait?.[0];

    if (!thumbnail || !portrait) {
      return res.status(400).json({ error: 'Please upload both a thumbnail image and a portrait/head image.' });
    }

    const instruction = String(req.body.instruction || '').trim().slice(0, 1000);
    const prompt = `Edit the thumbnail image by replacing the visible face/head with the face/head from the portrait reference image. Preserve the original thumbnail layout, background, body pose, clothing, lighting, colors, text, and overall style. Make the swapped face look natural and realistic. Match skin tone, angle, shadows, and expression as closely as possible. Do not change anything else unless requested. Extra user instruction: ${instruction || 'None.'}`;

    const thumbnailPart = await fileToInlineData(thumbnail);
    const portraitPart = await fileToInlineData(portrait);

    // Gemini image editing REST call. If Google updates model names, endpoint versions,
    // config keys, or response shape, MODEL_NAME and this section are the only parts
    // that should need changes. This keeps GEMINI_API_KEY on the server only.
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: 'Image 1 is the original thumbnail to edit.' },
              thumbnailPart,
              { text: 'Image 2 is the portrait/head reference to swap into Image 1.' },
              portraitPart,
              { text: prompt },
            ],
          }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
          },
        }),
      }
    );

    const response = await geminiResponse.json();
    if (!geminiResponse.ok) {
      const apiMessage = response?.error?.message || 'Gemini API request failed.';
      return res.status(geminiResponse.status).json({ error: apiMessage });
    }

    const imagePart = extractGeneratedImage(response);
    if (!imagePart) {
      const text = response?.text || 'Gemini did not return an image. Try a clearer portrait or thumbnail.';
      return res.status(502).json({ error: text });
    }

    const outputExt = extensionFromMimeType(imagePart.inlineData.mimeType);
    const outputName = `face-swap-${Date.now()}-${crypto.randomUUID()}.${outputExt}`;
    const outputPath = path.join(outputsDir, outputName);
    await fs.writeFile(outputPath, Buffer.from(imagePart.inlineData.data, 'base64'));

    res.json({ imageUrl: `/outputs/${outputName}` });
  } catch (error) {
    console.error('Face swap failed:', error);
    res.status(500).json({ error: error.message || 'Unable to generate the face swap. Please try again.' });
  } finally {
    await cleanupUploadedFiles(uploadedFiles);
  }
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Each image must be 10MB or smaller.'
      : error.message;
    return res.status(400).json({ error: message });
  }

  res.status(400).json({ error: error.message || 'Invalid upload request.' });
});

ensureDirectories()
  .then(() => app.listen(PORT, () => console.log(`Face swap app running at http://localhost:${PORT}`)))
  .catch((error) => {
    console.error('Failed to prepare app directories:', error);
    process.exit(1);
  });
