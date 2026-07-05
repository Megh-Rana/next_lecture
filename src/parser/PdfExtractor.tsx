/**
 * PdfExtractor.ts
 *
 * Bridges React Native and pdf.js to extract positioned text from timetable PDFs.
 *
 * Architecture:
 *   React Native  ──(base64 PDF)──▶  WebView (pdf.js)
 *   React Native  ◀──(text items)──  WebView (pdf.js)
 *
 * We render a zero-size WebView that loads an inline HTML page containing pdf.js.
 * When extractTextFromPdf() is called, the PDF is read as base64, injected into
 * the WebView, and the parsed text items are returned via a Promise.
 *
 * Usage:
 *   1. Render <PdfParserWebView /> somewhere in your component tree (it's invisible).
 *   2. Call extractTextFromPdf(uri) to parse a PDF.
 */

import React, { useRef, useCallback, useEffect } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system';
import type { PdfTextItem } from '../types/timetable';

// ─── Constants ───────────────────────────────────────────────────────────────

/** Timeout for PDF parsing (ms). PDFs are typically small, 30s is generous. */
const PARSE_TIMEOUT_MS = 30_000;

// ─── Inline HTML ─────────────────────────────────────────────────────────────

/**
 * Self-contained HTML that loads pdf.js from CDN and provides the parsing bridge.
 * This is inlined as a string constant to avoid asset bundling issues in Expo/RN.
 *
 * The same content exists in pdf-worker.html for reference/testing.
 */
export const PDF_WORKER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PDF Worker</title>
  <style>
    html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  </style>
</head>
<body>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"><\/script>
  <script>
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    async function parsePdf(base64Data) {
      try {
        var raw = atob(base64Data);
        var uint8 = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) {
          uint8[i] = raw.charCodeAt(i);
        }
        var pdf = await pdfjsLib.getDocument({ data: uint8 }).promise;
        var allItems = [];
        var pageWidth = 0;
        var pageHeight = 0;

        for (var pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          var page = await pdf.getPage(pageNum);
          var viewport = page.getViewport({ scale: 1.0 });
          if (pageNum === 1) {
            pageWidth = viewport.width;
            pageHeight = viewport.height;
          }
          var textContent = await page.getTextContent();
          for (var j = 0; j < textContent.items.length; j++) {
            var item = textContent.items[j];
            if (!item.str || item.str.trim() === '') continue;
            allItems.push({
              text: item.str,
              x: Math.round(item.transform[4] * 100) / 100,
              y: Math.round(item.transform[5] * 100) / 100,
              width: Math.round(item.width * 100) / 100,
              height: Math.round(item.height * 100) / 100,
            });
          }
        }

        sendToRN({ type: 'result', items: allItems, pageWidth: pageWidth, pageHeight: pageHeight });
      } catch (err) {
        sendToRN({ type: 'error', message: 'PDF parse failed: ' + (err.message || String(err)) });
      }
    }

    function sendToRN(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    sendToRN({ type: 'ready' });

    document.addEventListener('message', handleMessage);
    window.addEventListener('message', handleMessage);

    function handleMessage(event) {
      try {
        var msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (msg && msg.type === 'parse' && msg.data) {
          parsePdf(msg.data);
        }
      } catch (e) {
        sendToRN({ type: 'error', message: 'Message handling error: ' + (e.message || String(e)) });
      }
    }
  <\/script>
</body>
</html>`;

// ─── Module-level state ──────────────────────────────────────────────────────

/**
 * We use a singleton pattern: the WebView ref and pending promise are stored
 * at module level so that the component and the extract function can coordinate.
 */
let webViewRef: WebView | null = null;
let isWebViewReady = false;

/**
 * Pending parse request. Only one parse can be in flight at a time.
 * If a second request comes in while one is pending, it will be queued.
 */
interface PendingRequest {
  resolve: (result: ExtractResult) => void;
  reject: (error: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

export interface ExtractResult {
  items: PdfTextItem[];
  pageWidth: number;
  pageHeight: number;
}

let pendingRequest: PendingRequest | null = null;
let readyResolve: (() => void) | null = null;
let readyPromise: Promise<void> | null = null;

/**
 * Creates (or resets) the promise that resolves when the WebView signals 'ready'.
 */
function resetReadyPromise(): void {
  readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
}

// Initialize on module load
resetReadyPromise();

// ─── PdfParserWebView Component ──────────────────────────────────────────────

/**
 * A hidden WebView that hosts pdf.js for text extraction.
 *
 * Render this component once in your app (e.g., in App.tsx or a layout).
 * It has zero dimensions and is not visible to the user.
 *
 * @example
 *   <PdfParserWebView />
 */
export const PdfParserWebView: React.FC = () => {
  const ref = useRef<WebView>(null);

  // Register/unregister the WebView ref at module level
  useEffect(() => {
    return () => {
      webViewRef = null;
      isWebViewReady = false;
      resetReadyPromise();
    };
  }, []);

  /**
   * Handle messages from the WebView (pdf.js responses).
   */
  const onMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);

      switch (msg.type) {
        case 'ready':
          // WebView and pdf.js are loaded and ready to accept PDFs
          webViewRef = ref.current;
          isWebViewReady = true;
          if (readyResolve) {
            readyResolve();
            readyResolve = null;
          }
          break;

        case 'result':
          // Successful parse — resolve the pending promise
          if (pendingRequest) {
            clearTimeout(pendingRequest.timeoutId);
            const items: PdfTextItem[] = (msg.items || []).map((item: any) => ({
              text: String(item.text),
              x: Number(item.x),
              y: Number(item.y),
              width: Number(item.width),
              height: Number(item.height),
            }));
            pendingRequest.resolve({
              items,
              pageWidth: Number(msg.pageWidth),
              pageHeight: Number(msg.pageHeight),
            });
            pendingRequest = null;
          }
          break;

        case 'error':
          // Parse error — reject the pending promise
          if (pendingRequest) {
            clearTimeout(pendingRequest.timeoutId);
            pendingRequest.reject(new Error(msg.message || 'Unknown PDF parse error'));
            pendingRequest = null;
          }
          break;

        default:
          console.warn('[PdfExtractor] Unknown message type:', msg.type);
      }
    } catch (e) {
      console.error('[PdfExtractor] Failed to parse WebView message:', e);
      if (pendingRequest) {
        clearTimeout(pendingRequest.timeoutId);
        pendingRequest.reject(
          new Error('Failed to parse WebView response: ' + String(e))
        );
        pendingRequest = null;
      }
    }
  }, []);

  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        ref={ref}
        source={{ html: PDF_WORKER_HTML }}
        style={styles.webview}
        originWhitelist={['*']}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        onMessage={onMessage}
        // Allow loading CDN scripts
        mixedContentMode="compatibility"
        // Prevent WebView from appearing
        allowsInlineMediaPlayback={true}
        // Improve performance
        cacheEnabled={true}
        // Handle load errors
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error('[PdfExtractor] WebView error:', nativeEvent.description);
        }}
        onHttpError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error(
            '[PdfExtractor] WebView HTTP error:',
            nativeEvent.statusCode,
            nativeEvent.url
          );
        }}
      />
    </View>
  );
};

// ─── extractTextFromPdf ──────────────────────────────────────────────────────

/**
 * Extract positioned text items from a PDF file.
 *
 * @param uri  File URI or path to the PDF (e.g., from document picker)
 * @returns    Array of PdfTextItem objects with text, x, y, width, height
 * @throws     If the WebView is not mounted, the file can't be read, or parsing fails
 *
 * @example
 *   const { items, pageWidth, pageHeight } = await extractTextFromPdf('file:///path/to/timetable.pdf');
 */
export async function extractTextFromPdf(uri: string): Promise<ExtractResult> {
  // Wait for WebView to be ready (with its own timeout)
  if (!isWebViewReady) {
    const readyTimeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(
        'PdfParserWebView is not ready. Make sure <PdfParserWebView /> is rendered in your component tree.'
      )), 10_000)
    );
    await Promise.race([readyPromise, readyTimeout]);
  }

  if (!webViewRef) {
    throw new Error(
      'PdfParserWebView is not mounted. Make sure <PdfParserWebView /> is rendered in your component tree.'
    );
  }

  // Reject if another parse is already in progress
  if (pendingRequest) {
    throw new Error('A PDF parse is already in progress. Please wait for it to complete.');
  }

  // ── Read the PDF file as base64 ──────────────────────────────────────────

  // Normalize the URI for expo-file-system
  let fileUri = uri;
  if (!fileUri.startsWith('file://') && !fileUri.startsWith('content://')) {
    fileUri = 'file://' + fileUri;
  }

  let base64Data: string;
  try {
    base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch (e) {
    throw new Error(
      `Failed to read PDF file: ${e instanceof Error ? e.message : String(e)}`
    );
  }

  if (!base64Data || base64Data.length === 0) {
    throw new Error('PDF file is empty or could not be read.');
  }

  // ── Send to WebView and wait for response ────────────────────────────────

  return new Promise<ExtractResult>((resolve, reject) => {
    // Set up timeout
    const timeoutId = setTimeout(() => {
      pendingRequest = null;
      reject(new Error(`PDF parsing timed out after ${PARSE_TIMEOUT_MS / 1000} seconds.`));
    }, PARSE_TIMEOUT_MS);

    // Store the pending request
    pendingRequest = { resolve, reject, timeoutId };

    // Inject the base64 data into the WebView
    // We use postMessage to send the data to the HTML page's message handler
    const js = `
      (function() {
        try {
          window.postMessage(JSON.stringify({
            type: 'parse',
            data: ${JSON.stringify(base64Data)}
          }), '*');
        } catch(e) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'error',
            message: 'Inject error: ' + e.message
          }));
        }
      })();
      true;
    `;

    webViewRef!.injectJavaScript(js);
  });
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    width: 0,
    height: 0,
    overflow: 'hidden',
    opacity: 0,
  },
  webview: {
    width: 0,
    height: 0,
  },
});
