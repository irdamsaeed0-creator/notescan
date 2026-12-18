import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  TARGET_COMPRESSED_BYTES,
} from "./config";

export interface PreparedImage {
  file: File;
  previewUrl: string;
  originalSize: number;
  finalSize: number;
  wasCompressed: boolean;
}

export function isSupportedImageType(mimeType: string): boolean {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(mimeType);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read this image file. Please try another photo."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to process image in browser."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function drawRotatedImage(
  img: HTMLImageElement,
  rotationDegrees: number,
  maxDimension: number
): HTMLCanvasElement {
  const normalizedRotation = ((rotationDegrees % 360) + 360) % 360;
  const swapAxes = normalizedRotation === 90 || normalizedRotation === 270;

  let drawWidth = img.naturalWidth;
  let drawHeight = img.naturalHeight;

  const largestSide = Math.max(drawWidth, drawHeight);
  if (largestSide > maxDimension) {
    const scale = maxDimension / largestSide;
    drawWidth = Math.round(drawWidth * scale);
    drawHeight = Math.round(drawHeight * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = swapAxes ? drawHeight : drawWidth;
  canvas.height = swapAxes ? drawWidth : drawHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Your browser could not initialize the image canvas.");
  }

  // White background prevents transparent PNGs from turning black when saved as JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRotation * Math.PI) / 180);
  ctx.drawImage(img, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

  return canvas;
}

/**
 * Validates, rotates, and compresses an uploaded note photo in the browser
 * so that the final file is guaranteed to be under 4 MB.
 */
export async function prepareImageForUpload(
  file: File,
  rotationDegrees: number
): Promise<PreparedImage> {
  if (!isSupportedImageType(file.type)) {
    throw new Error("Unsupported file type. Please upload a JPG, PNG, or WEBP image.");
  }

  const normalizedRotation = ((rotationDegrees % 360) + 360) % 360;

  // If no rotation is needed and the file is already comfortably under 4 MB, keep it as-is.
  if (normalizedRotation === 0 && file.size <= TARGET_COMPRESSED_BYTES) {
    return {
      file,
      previewUrl: URL.createObjectURL(file),
      originalSize: file.size,
      finalSize: file.size,
      wasCompressed: false,
    };
  }

  const img = await loadImageElement(file);
  const dimensionSteps = [2400, 1920, 1600, 1280, 1024];
  const qualitySteps = [0.9, 0.82, 0.72, 0.62, 0.5];

  let bestBlob: Blob | null = null;

  for (const maxDim of dimensionSteps) {
    const canvas = drawRotatedImage(img, normalizedRotation, maxDim);
    for (const quality of qualitySteps) {
      const blob = await canvasToBlob(canvas, "image/jpeg", quality);
      bestBlob = blob;
      if (blob.size <= TARGET_COMPRESSED_BYTES) {
        break;
      }
    }
    if (bestBlob && bestBlob.size <= TARGET_COMPRESSED_BYTES) {
      break;
    }
  }

  if (!bestBlob || bestBlob.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      "This image could not be compressed below 4 MB. Please try cropping it or taking a closer photo."
    );
  }

  const baseName = file.name.replace(/\.[^/.]+$/, "") || "handwritten-note";
  const processedFile = new File([bestBlob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });

  return {
    file: processedFile,
    previewUrl: URL.createObjectURL(processedFile),
    originalSize: file.size,
    finalSize: processedFile.size,
    wasCompressed: processedFile.size < file.size,
  };
}
