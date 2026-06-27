# AI Thumbnail Face Swap

A simple Node.js + Express web app that swaps a face/head from a portrait reference into a thumbnail image using Google's Gemini image editing model, `gemini-3-pro-image-preview`.

## Features

- Clean responsive upload page
- Drag-and-drop upload boxes for thumbnail and portrait images
- Local image previews before upload
- Optional extra instruction textarea
- Gemini image editing request from the backend only
- Generated image preview and download button
- File type validation for JPG, JPEG, PNG, and WEBP
- 10MB limit per uploaded image
- Temporary upload cleanup after each request
- Clear frontend and backend error messages

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file from the example:

   ```bash
   cp .env.example .env
   ```

3. Add your Gemini API key to `.env`:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   PORT=3000
   ```

4. Start the app:

   ```bash
   npm start
   ```

5. Open the app in your browser:

   ```text
   http://localhost:3000
   ```

## Usage

1. Upload the thumbnail image you want to edit.
2. Upload the portrait/head reference image.
3. Add optional guidance such as lighting, expression, or style preferences.
4. Click **Generate Face Swap**.
5. Preview and download the generated image.

## Project structure

```text
server.js
package.json
.env.example
public/
  index.html
  style.css
  script.js
  outputs/
uploads/
```

## Gemini API call notes

The API request lives in `server.js` near the REST `generateContent` fetch call. It uses the Gemini REST `generateContent` endpoint, sends both uploaded images as base64 inline data, requests image output with `responseModalities`, and saves the first generated image returned by Gemini into `public/outputs`.

If Google changes the preview model name, SDK response shape, or image-generation config keys, update the `MODEL_NAME` constant and the commented Gemini API call section in `server.js`.

## Security notes

- The Gemini API key is read only on the server through `process.env.GEMINI_API_KEY`.
- The API key is never sent to frontend JavaScript.
- Uploaded files are validated by MIME type and size.
- Temporary files in `uploads/` are deleted after processing.
- Generated outputs are stored under `public/outputs/` so they can be previewed and downloaded.
