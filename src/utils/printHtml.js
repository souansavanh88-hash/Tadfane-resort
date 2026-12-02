/**
 * Safe standalone HTML printer (Safari macOS/iOS & Chrome compatible).
 * Prints inside an isolated iframe with automatic popup window fallback,
 * avoiding SPA modal overflow clipping and blank-page issues.
 */
export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openHtmlPrintWindow(html) {
  const pw = window.open('', '_blank', 'width=1024,height=720');
  if (!pw) {
    window.print();
    return;
  }
  try {
    pw.document.open();
    pw.document.write(html);
    pw.document.close();
    setTimeout(() => {
      try {
        pw.focus();
        pw.print();
      } catch {
        // ignore focus/print errors
      }
    }, 250);
  } catch {
    window.print();
  }
}

export function printHtmlDocument(html) {
  if (!html) return;
  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:10px;height:10px;border:none;opacity:0.01;z-index:-9999;pointer-events:none;'
  );
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        openHtmlPrintWindow(html);
      }
      setTimeout(() => {
        try {
          if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch {
          // ignore cleanup errors
        }
      }, 4500);
    }, 220);
  } catch {
    openHtmlPrintWindow(html);
  }
}
