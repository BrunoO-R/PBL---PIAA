import { createRequire } from 'node:module';
import path from 'node:path';
import { OfficeParser } from 'officeparser';

const require = createRequire(import.meta.url);
const porLanguage = require('@tesseract.js-data/por') as { langPath: string };
const tesseractCorePath = path.dirname(require.resolve('tesseract.js-core/package.json'));
const tesseractWorkerPath = path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'dist', 'worker.min.js');
const MAX_EXTRACTED_CHARACTERS = 250_000;

export async function extractDocumentText(filePath: string, useLocalOcr = false): Promise<string> {
  const ast = await OfficeParser.parseOffice(filePath, {
    includeRawContent: false,
    extractAttachments: useLocalOcr,
    ocr: useLocalOcr,
    allowRemoteAssets: false,
    ...(useLocalOcr ? {
      ocrConfig: {
        language: 'por',
        workerPath: tesseractWorkerPath,
        corePath: tesseractCorePath,
        langPath: porLanguage.langPath,
        cacheMethod: 'write' as const,
      },
    } : {}),
  });
  const extracted = (await ast.to('text')).value.trim();
  return extracted.slice(0, MAX_EXTRACTED_CHARACTERS);
}

export function localOcrEnabled(): boolean {
  return process.env.LOCAL_OCR_ENABLED !== 'false';
}

export function configuredAiProvider(): string {
  return process.env.AI_PROVIDER?.trim().toLowerCase() || 'none';
}
