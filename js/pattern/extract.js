// Gets the words out of a PDF or a photo of a written pattern: readPatternText(file) → {text, warnings}.
// Both are read here on the device; only the free reader libraries are downloaded, on first use,
// and nothing from the pattern is ever sent.
const JSD = 'https://cdn.jsdelivr.net/npm/';
// `var` so tests can point these elsewhere. Versions match package.json, which is what the tests run.
// The "legacy" pdf.js build is the one that still works on phones a few years old.
var PDFJS_URL = JSD + 'pdfjs-dist@6.5.438/legacy/build/pdf.min.mjs';
var PDFJS_WORKER_URL = JSD + 'pdfjs-dist@6.5.438/legacy/build/pdf.worker.min.mjs';
var TESS_URL = JSD + 'tesseract.js@7.0.0/dist/tesseract.min.js';
var TESS_OPTIONS = {
  workerPath: JSD + 'tesseract.js@7.0.0/dist/worker.min.js',
  corePath: JSD + 'tesseract.js-core@7.0.0',
  langPath: JSD + '@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
};

const NO_PDF_READER = "Couldn't open the PDF reader. Check you're online and try again.";
const NO_PHOTO_READER = "Couldn't open the photo reader. Check you're online and try again.";

let pdfLib = null, pdfFailures = 0;
async function loadPdfJs() {
  if (pdfLib) return pdfLib;
  try {
    // some browsers remember a failed import by its address, so a retry asks under a new one
    pdfLib = await import(PDFJS_URL + (pdfFailures ? '?retry=' + pdfFailures : ''));
  } catch (e) {
    pdfFailures++;
    throw new Error(NO_PDF_READER);
  }
  pdfLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
  return pdfLib;
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const fail = () => { s.remove(); reject(new Error(NO_PHOTO_READER)); };
    s.onload = () => window.Tesseract ? resolve(window.Tesseract) : fail();
    s.onerror = fail;
    s.src = TESS_URL;
    document.head.appendChild(s);
  });
}

// pdf.js gives scattered runs of text with positions. A change of height starts a new line; runs are kept
// in the file's own order so two columns don't get shuffled together.
function pdfLines(items) {
  const lines = [];
  let line = '', y = null, end = 0;
  for (const it of items) {
    if (!it.str) continue;
    const x = it.transform[4], iy = it.transform[5], h = it.height || 10;
    if (y !== null && Math.abs(iy - y) > h * .5) { lines.push(line); line = ''; y = null; }
    // words placed apart without a space character still need one
    if (line && x - end > h * .2 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
    line += it.str;
    if (y === null) y = iy;
    end = x + it.width;
  }
  lines.push(line);
  return lines.map(l => l.trim()).filter(Boolean);
}

async function readPdf(file) {
  const lib = await loadPdfJs();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise, lines = [];
    for (let n = 1; n <= doc.numPages; n++) {
      lines.push(...pdfLines((await (await doc.getPage(n)).getTextContent()).items));
    }
    const text = lines.join('\n');
    return { text, warnings: text ? [] : ['This PDF has pictures of pages and no text. Take a photo of the page instead.'] };
  } catch (e) {
    // pdf.js reports an unreachable worker file as a "fake worker" failure
    if (/worker/i.test(e && e.message)) throw new Error(NO_PDF_READER);
    throw new Error("Couldn't read that PDF. Try a photo of the pages, or paste the text.");
  } finally {
    await task.destroy();
  }
}

async function readPhoto(file) {
  const T = await loadTesseract();
  let worker;
  try {
    // without errorHandler the library throws load errors a second time, outside this try
    worker = await T.createWorker('eng', 1, { ...TESS_OPTIONS, errorHandler: () => {} });
  } catch (e) {
    throw new Error(NO_PHOTO_READER);
  }
  try {
    const { data } = await worker.recognize(file);
    return { text: data.text.trim(), warnings: ['Photos can be misread. Check the text before reading it.'] };
  } catch (e) {
    throw new Error("Couldn't read that photo. Try a sharper, flatter one, or paste the text.");
  } finally {
    await worker.terminate();
  }
}

function readPatternText(file) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? readPdf(file) : readPhoto(file);
}
