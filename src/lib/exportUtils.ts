import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";

/**
 * Checks whether text contains Arabic/Urdu script characters.
 */
export function containsUrduOrRtl(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Downloads the transcribed text as a UTF-8 .txt file.
 * Includes a UTF-8 BOM so Urdu characters open cleanly in Windows Notepad.
 */
export function downloadAsTxt(
  text: string,
  filename = "notescan-transcription.txt"
): void {
  const blob = new Blob(["\uFEFF" + text], {
    type: "text/plain;charset=utf-8",
  });
  triggerDownload(blob, filename);
}

/**
 * Downloads the transcribed text as a Microsoft Word (.docx) document.
 * Automatically marks Urdu lines as right-to-left (bidirectional).
 */
export async function downloadAsDocx(
  text: string,
  filename = "notescan-transcription.docx"
): Promise<void> {
  const lines = text.split(/\r?\n/);

  const paragraphs = lines.map((line) => {
    const isRtlLine = containsUrduOrRtl(line);
    return new Paragraph({
      bidirectional: isRtlLine,
      alignment: isRtlLine ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: line,
          rightToLeft: isRtlLine,
          size: 24, // 12pt font
        }),
      ],
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: paragraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, filename);
}
