"use client";

import { useEffect, useRef, useState } from "react";
import {
  containsUrduOrRtl,
  downloadAsDocx,
  downloadAsTxt,
} from "@/lib/exportUtils";
import {
  formatFileSize,
  prepareImageForUpload,
  type PreparedImage,
} from "@/lib/imageUtils";

type TextDirection = "auto" | "ltr" | "rtl";

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [rawFile, setRawFile] = useState<File | null>(null);
  const [rotation, setRotation] = useState<number>(0);
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [isPreparing, setIsPreparing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [transcription, setTranscription] = useState<string>("");
  const [textDir, setTextDir] = useState<TextDirection>("auto");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [isExportingDocx, setIsExportingDocx] = useState<boolean>(false);

  // Clean up object URLs to avoid browser memory leaks.
  useEffect(() => {
    return () => {
      if (prepared?.previewUrl) {
        URL.revokeObjectURL(prepared.previewUrl);
      }
    };
  }, [prepared]);

  async function processSelectedFile(file: File, nextRotation: number) {
    setIsPreparing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const nextPrepared = await prepareImageForUpload(file, nextRotation);
      setPrepared(nextPrepared);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not load this image. Please try a JPG, PNG, or WEBP file.";
      setErrorMessage(message);
      setRawFile(null);
      setPrepared(null);
    } finally {
      setIsPreparing(false);
    }
  }

  async function handleFileSelect(file: File | undefined | null) {
    if (!file) return;
    setRawFile(file);
    setRotation(0);
    await processSelectedFile(file, 0);
  }

  async function handleRotate(deltaDegrees: number) {
    if (!rawFile || isPreparing || isTranscribing) return;
    const nextRotation = (rotation + deltaDegrees + 360) % 360;
    setRotation(nextRotation);
    await processSelectedFile(rawFile, nextRotation);
  }

  function handleClearImage() {
    setRawFile(null);
    setRotation(0);
    setPrepared(null);
    setErrorMessage(null);
    setStatusMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const droppedFile = event.dataTransfer.files?.[0];
    void handleFileSelect(droppedFile);
  }

  async function handleTranscribe() {
    if (!prepared || isTranscribing) return;

    setIsTranscribing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 65000);

    try {
      const formData = new FormData();
      formData.append("image", prepared.file);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const rawBody = await response.text();
      let data: { text?: string; error?: string } = {};
      try {
        data = JSON.parse(rawBody) as { text?: string; error?: string };
      } catch {
        // Handle non-JSON gateway/platform responses (e.g., 504 timeout) cleanly.
      }

      if (!response.ok) {
        if (response.status === 504 && !data.error) {
          throw new Error(
            "The server timed out while processing your note. Dense pages can take longer—please try again or crop into smaller sections."
          );
        }
        throw new Error(
          data.error ||
            `Request failed (HTTP ${response.status}). Please try again.`
        );
      }

      const resultText = data.text ?? "";
      setTranscription(resultText);

      if (!resultText) {
        setStatusMessage(
          "No readable handwriting was detected. Try rotating the image or taking a clearer photo."
        );
      } else {
        setStatusMessage("Transcription complete! You can edit the text below.");
        if (containsUrduOrRtl(resultText) && textDir === "auto") {
          setTextDir("auto");
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setErrorMessage(
          "The request timed out after 65 seconds. Dense notes can take longer—please try again or crop the photo into smaller sections."
        );
      } else if (err instanceof TypeError) {
        setErrorMessage(
          "Could not reach the server. Please check your internet connection and try again."
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "Something went wrong while transcribing your note. Please try again.";
        setErrorMessage(message);
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsTranscribing(false);
    }
  }

  async function handleCopy() {
    if (!transcription) return;
    try {
      await navigator.clipboard.writeText(transcription);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Could not copy automatically. Please select and copy manually.");
    }
  }

  function handleDownloadTxt() {
    if (!transcription) return;
    downloadAsTxt(transcription);
  }

  async function handleDownloadDocx() {
    if (!transcription || isExportingDocx) return;
    setIsExportingDocx(true);
    setErrorMessage(null);
    try {
      await downloadAsDocx(transcription);
    } catch {
      setErrorMessage("Failed to generate the Word (.docx) file. Please try again.");
    } finally {
      setIsExportingDocx(false);
    }
  }

  const wordCount = transcription.trim()
    ? transcription.trim().split(/\s+/).length
    : 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-stone-200 bg-white/90 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-stone-900">
                NoteScan
              </h1>
              <p className="text-xs sm:text-sm text-stone-500">
                Handwritten notes to editable digital text
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-stone-600 bg-stone-100 px-3 py-1.5 rounded-full">
            <span>English &amp; Urdu (RTL)</span>
            <span className="text-stone-300">•</span>
            <span>Auto-compressed &lt; 4 MB</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Friendly Error Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <svg
                className="h-5 w-5 text-red-500 shrink-0 mt-0.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-600 hover:text-red-800 font-medium text-xs shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Friendly Status Banner */}
        {statusMessage && !errorMessage && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-3"
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 font-medium text-xs shrink-0"
            >
              Hide
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Step 1: Upload & Preview */}
          <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-stone-900">
                1. Upload Note Photo
              </h2>
              <span className="text-xs text-stone-500">JPG, PNG, WEBP</span>
            </div>

            {/* Hidden File Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            />

            {!prepared ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                  isDragging
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-stone-300 bg-stone-50/70 hover:border-stone-400"
                }`}
              >
                <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <svg
                    className="h-6 w-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                </div>

                <p className="text-sm font-medium text-stone-800">
                  Drag and drop your handwritten note photo here
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Images larger than 4 MB are compressed automatically in your browser
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    Choose Image
                  </button>
                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    Use Camera
                  </button>
                </div>

                {isPreparing && (
                  <p className="mt-4 text-xs font-medium text-indigo-600">
                    Preparing and compressing image...
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Preview Box */}
                <div className="relative rounded-xl border border-stone-200 bg-stone-100 overflow-hidden flex items-center justify-center min-h-[260px] max-h-[420px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prepared.previewUrl}
                    alt="Uploaded handwritten note preview"
                    className="max-h-[400px] w-auto object-contain"
                  />
                  {isPreparing && (
                    <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-sm font-medium text-indigo-700">
                      Updating image...
                    </div>
                  )}
                </div>

                {/* File Size Info + Rotate & Clear Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
                  <div>
                    <span className="font-medium text-stone-800">
                      Ready: {formatFileSize(prepared.finalSize)}
                    </span>
                    {prepared.wasCompressed && (
                      <span className="ml-1.5 text-emerald-700">
                        (compressed from {formatFileSize(prepared.originalSize)})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRotate(-90)}
                      disabled={isPreparing || isTranscribing}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                      title="Rotate 90 degrees left"
                    >
                      ↺ Rotate Left
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRotate(90)}
                      disabled={isPreparing || isTranscribing}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                      title="Rotate 90 degrees right"
                    >
                      ↻ Rotate Right
                    </button>
                    <button
                      type="button"
                      onClick={handleClearImage}
                      disabled={isTranscribing}
                      className="inline-flex items-center rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {/* Convert Button */}
                <button
                  type="button"
                  onClick={() => void handleTranscribe()}
                  disabled={isPreparing || isTranscribing}
                  className="w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isTranscribing ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Reading handwriting...
                    </>
                  ) : (
                    "Convert to Text"
                  )}
                </button>
              </div>
            )}
          </section>

          {/* Step 2: Editable Result & Export */}
          <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-6 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-stone-900">
                2. Editable Digital Text
              </h2>

              {/* Text Direction Toggle for English / Urdu */}
              <div
                className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs"
                role="group"
                aria-label="Text direction"
              >
                {(["auto", "ltr", "rtl"] as const).map((dirOption) => (
                  <button
                    key={dirOption}
                    type="button"
                    onClick={() => setTextDir(dirOption)}
                    className={`px-2.5 py-1 rounded-md font-medium uppercase transition-colors cursor-pointer ${
                      textDir === dirOption
                        ? "bg-white text-indigo-700 shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {dirOption}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                dir={textDir}
                rows={13}
                placeholder="Your transcribed notes will appear here. You can freely edit the text before copying or downloading..."
                className="w-full rounded-xl border border-stone-300 bg-stone-50/50 p-4 text-sm sm:text-base leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y min-h-[280px]"
              />

              {isTranscribing && (
                <div className="absolute inset-0 rounded-xl bg-white/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-sm text-stone-700">
                  <span className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                  <span className="font-medium">Transcribing your handwritten notes...</span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-stone-500">
                {wordCount} {wordCount === 1 ? "word" : "words"} •{" "}
                {transcription.length} characters
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  disabled={!transcription}
                  className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {copied ? "✓ Copied!" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  disabled={!transcription}
                  className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Download .txt
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadDocx()}
                  disabled={!transcription || isExportingDocx}
                  className="rounded-lg bg-stone-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {isExportingDocx ? "Creating .docx..." : "Download .docx"}
                </button>
              </div>
            </div>

            <p className="mt-3 text-xs text-stone-500">
              Tip: Any word that could not be read clearly is marked as{" "}
              <code className="rounded bg-stone-100 px-1 py-0.5 font-mono text-stone-700">
                [unclear]
              </code>{" "}
              so you know what to review.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
