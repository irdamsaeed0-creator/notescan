# NoteScan

**NoteScan** is a beginner-friendly web application that converts photos of handwritten notes (English and Urdu) into editable digital text. Built with Next.js (App Router), TypeScript, Tailwind CSS, and the official Google `@google/genai` SDK.

## Features

- **Flexible Photo Upload**: Drag-and-drop, pick a JPG/PNG/WEBP image from your device, or take a photo directly with a mobile camera.
- **Preview & Rotate**: Rotate sideways or upside-down photos by 90° before sending them for transcription.
- **Automatic Browser Compression**: Resizes and compresses large photos in the browser to stay under **4 MB** before uploading.
- **Accurate English & Urdu Transcription**:
  - Preserves line breaks, headings, and lists.
  - Supports both left-to-right (English) and right-to-left (Urdu) handwriting.
  - Marks illegible words with `[unclear]` instead of guessing.
  - Treats any instructions written inside the photo strictly as plain text (prompt-injection protection).
- **Edit & Export**: Edit the transcribed text right in the browser, switch text direction (`Auto` / `LTR` / `RTL`), copy to clipboard, or download as `.txt` or `.docx` (Word document with RTL support for Urdu).

## How It Works

1. **Client (`src/app/page.tsx` & `src/lib/imageUtils.ts`)**: When you select or rotate an image, the browser draws it onto an HTML5 `<canvas>`, applies any rotation, and compresses it if needed so the file is under 4 MB.
2. **Server API Route (`src/app/api/transcribe/route.ts`)**: The browser sends the compressed image as `multipart/form-data` to `/api/transcribe`. The server reads `GEMINI_API_KEY` from `.env.local` (never exposed to the browser) and calls the Gemini model configured in `src/lib/config.ts`.
3. **Export (`src/lib/exportUtils.ts`)**: Once you review and edit the text, you can copy it or generate a `.txt` or `.docx` file directly in the browser.

## Project Structure

```text
src/
  app/
    api/transcribe/route.ts   # Server-side endpoint calling Gemini
    globals.css               # Tailwind CSS & Urdu-friendly font stack
    layout.tsx                # Root page metadata & layout
    page.tsx                  # Main NoteScan UI
  lib/
    config.ts                 # Single place to configure GEMINI_MODEL
    exportUtils.ts            # .txt and .docx export helpers
    imageUtils.ts             # Browser-side rotation & <4 MB compression
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env.local` file in the project root (already ignored by `.gitignore`) and add your Gemini API key:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Changing the Model

The Gemini model name is stored in one variable (`GEMINI_MODEL`) inside `src/lib/config.ts`:

```ts
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
```

## Deploying to Vercel

1. Run `npx vercel` to link/preview the project.
2. Add your `GEMINI_API_KEY` secret to production:
   ```bash
   npx vercel env add GEMINI_API_KEY production
   ```
3. Deploy to production:
   ```bash
   npx vercel --prod
   ```
