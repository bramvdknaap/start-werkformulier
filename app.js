import { PDFDocument, StandardFonts, rgb } from 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';

const TEMPLATE_URL = './Start en werkbespreking.pdf';

const formEl = document.getElementById('form');
const msgEl = document.getElementById('msg');
const makeBtn = document.getElementById('makePdfBtn');

const formCard = document.getElementById('formCard');
const thanksCard = document.getElementById('thanksCard');
const downloadLink = document.getElementById('downloadLink');
const previewPdfBtn = document.getElementById('previewPdfBtn');
const backToFormBtn = document.getElementById('backToFormBtn');
const pdfPreview = document.getElementById('pdfPreview');
const newFormBtn = document.getElementById('newFormBtn');

const canvas = document.getElementById('sig');
const clearSigBtn = document.getElementById('clearSig');
const ctx = canvas.getContext('2d');

const DARK_BLUE_HEX = '#0b2a5b';
const DARK_BLUE = rgb(0.043, 0.165, 0.357); // approx #0b2a5b
 


let isDrawing = false;
let last = null;
let lastBlobUrl = null;

// Simple signature drawing (touch + mouse)
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const touch = e.touches && e.touches[0];
  const clientX = touch ? touch.clientX : e.clientX;
  const clientY = touch ? touch.clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height)
  };
}

function startDraw(e) {
  isDrawing = true;
  last = getPos(e);
  e.preventDefault();
}
function moveDraw(e) {
  if (!isDrawing) return;
  const p = getPos(e);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = DARK_BLUE_HEX;
  ctx.beginPath();
  ctx.moveTo(last.x, last.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  last = p;
  e.preventDefault();
}
function endDraw(e) {
  isDrawing = false;
  last = null;
  e.preventDefault();
}

canvas.addEventListener('mousedown', startDraw);
canvas.addEventListener('mousemove', moveDraw);
window.addEventListener('mouseup', endDraw);

canvas.addEventListener('touchstart', startDraw, { passive: false });
canvas.addEventListener('touchmove', moveDraw, { passive: false });
canvas.addEventListener('touchend', endDraw, { passive: false });

clearSigBtn.addEventListener('click', () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
});

function hasSignature() {
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  // check if any non-transparent-ish pixel exists
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] > 0) return true;
  }
  return false;
}

function toDutchDate(isoDate) {
  if (!isoDate) return '';
  // iso yyyy-mm-dd -> dd-mm-yyyy
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}-${m}-${y}`;
}

function sanitizeFilename(name) {
  return name
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
}

function getFormData() {
  const fd = new FormData(formEl);
  const data = Object.fromEntries(fd.entries());
  // checkboxes -> booleans
  formEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    data[cb.name] = cb.checked;
  });
  return data;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function setError(message) {
  msgEl.className = 'error';
  msgEl.textContent = message;
}

function clearMsg() {
  msgEl.textContent = '';
  msgEl.classList.remove('error');
}

function showError(msg) {
  msgEl.textContent = msg;
  msgEl.classList.add('error');
}

function clearInvalid() {
  formEl.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  formEl.querySelectorAll('.group-invalid').forEach(el => el.classList.remove('group-invalid'));
}

function addStar(node) {
  if (!node || node.dataset.reqStar === '1') return;
  const s = document.createElement('span');
  s.className = 'req-star';
  s.textContent = '*';
  node.appendChild(s);
  node.dataset.reqStar = '1';
}

function markRequiredUI() {
  // Non-radio required fields: add star in their label
  const req = formEl.querySelectorAll('input[required], select[required], textarea[required]');
  req.forEach(ctrl => {
    if (ctrl.type === 'radio') return;
    const label = ctrl.closest('label');
    if (!label) return;

    if (ctrl.type === 'checkbox') {
      const span = label.querySelector('span') || label;
      addStar(span);
    } else {
      if (label.dataset.reqStar === '1') return;
      const star = document.createElement('span');
      star.className = 'req-star';
      star.textContent = '*';
      label.insertBefore(star, ctrl);
      label.dataset.reqStar = '1';
    }
  });

  // Required radio groups: mark their group title (<strong>)
  const radioReq = formEl.querySelectorAll('input[type="radio"][required]');
  const names = new Set(Array.from(radioReq).map(r => r.name));
  names.forEach(name => {
    const any = formEl.querySelector(`input[type="radio"][name="${CSS.escape(name)}"]`);
    if (!any) return;
    const row = any.closest('.row');
    const strong = row ? row.querySelector('strong') : null;
    if (strong) addStar(strong);
  });
}

function validateForm() {
  clearMsg();
  clearInvalid();

  let ok = formEl.checkValidity();

  if (!hasSignature()) ok = false;

  if (ok) return true;

  // Mark invalid controls
  const requiredControls = formEl.querySelectorAll('input[required], select[required], textarea[required]');
  requiredControls.forEach(ctrl => {
    if (ctrl.type === 'radio') return;
    if (!ctrl.checkValidity()) ctrl.classList.add('invalid');
  });

  // Mark invalid radio groups
  const radioReq = formEl.querySelectorAll('input[type="radio"][required]');
  const names = new Set(Array.from(radioReq).map(r => r.name));
  names.forEach(name => {
    const group = formEl.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`);
    const anyChecked = Array.from(group).some(r => r.checked);
    if (!anyChecked) {
      const row = group[0]?.closest('.row');
      if (row) row.classList.add('group-invalid');
    }
  });

  if (!hasSignature()) {
    const sigBox = document.querySelector('.sigbox');
    if (sigBox) sigBox.classList.add('group-invalid');
  }

  const firstInvalid = formEl.querySelector('.invalid') || formEl.querySelector('.group-invalid');
  if (firstInvalid?.scrollIntoView) firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });

  showError('Vul alle verplichte velden in (gemarkeerd met *).');
  return false;
}

document.addEventListener('DOMContentLoaded', () => {
  markRequiredUI();
});


async function fetchTemplate() {
  const res = await fetch(TEMPLATE_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error('Kan PDF-template niet laden. Controleer of de PDF in dezelfde map staat.');
  return await res.arrayBuffer();
}

function setBlueAppearances(form, font) {
  // Best-effort: give all fields a dark-blue appearance (viewers differ).
  try {
    for (const f of form.getFields()) {
      try {
        if (typeof f.updateAppearances === 'function') {
          f.updateAppearances(font, { textColor: DARK_BLUE });
        }
      } catch (_) {}
    }
  } catch (_) {}
}

function trySetText(form, name, value) {
  try {
    form.getTextField(name).setText(value ?? '');
  } catch (_) {}
}
function trySetCheck(form, name, checked) {
  try {
    const cb = form.getCheckBox(name);
    if (checked) cb.check(); else cb.uncheck();
  } catch (_) {}
}
function trySetRadio(form, name, value) {
  try {
    const rg = form.getRadioGroup(name);
    rg.select(value);
  } catch (_) {}
}

async function embedSignature(pdfDoc, page, pageHeight) {
  if (!hasSignature()) return;

  // Convert canvas to PNG
  const dataUrl = canvas.toDataURL('image/png');
  const pngBytes = await fetch(dataUrl).then(r => r.arrayBuffer());
  const png = await pdfDoc.embedPng(pngBytes);

  // Signature rect from the existing PDF field 'Signature1' (measured)
  // Rect (top-left origin): x0=181.9156, y0=449.7322, x1=349.2249, y1=482.4883
  const x0 = 181.9156;
  const y0_top = 449.7322;
  const x1 = 349.2249;
  const y1_top = 482.4883;

  const width = x1 - x0;
  const height = y1_top - y0_top;

  // Convert to PDF-lib coords (bottom-left origin)
  const yPdf = pageHeight - y1_top;

  page.drawImage(png, { x: x0, y: yPdf, width, height });
}

formEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMsg();
  makeBtn.disabled = true;

  try {
    const data = getFormData();

    if (!validateForm()) {
      makeBtn.disabled = false;
      return;
    }

const ingevuldIso = todayIso();

    const pdfBytes = await fetchTemplate();
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const form = pdfDoc.getForm();
    const page = pdfDoc.getPages()[0];
    const { height: pageHeight } = page.getSize();

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // ===== Werknemer-velden invullen (PDF field names zijn uit jullie template gehaald) =====
    trySetText(form, 'Naam onderaannemer', data.naamOnderaannemer);
    trySetRadio(form, '1e verantwoordelijke', data.eersteVerantwoordelijke); // 'Nee' / 'Ja'

    trySetText(form, 'Voornaam', data.voornaam);
    trySetText(form, 'Achternaam', data.achternaam);
    trySetText(form, 'Date1', toDutchDate(data.geboortedatum)); // Geboortedatum

    // Identificatie radio values in template: 'Paspoort', 'ID kaart', 'rijbewijs'
    const idVal = (data.idMiddel === 'Paspoort') ? 'Paspoort'
      : (data.idMiddel === 'ID kaart') ? 'ID kaart'
      : 'rijbewijs';
    trySetRadio(form, 'ID bewijs', idVal);

    trySetText(form, 'Text6', data.idNummer); // Nr
    trySetText(form, 'Date2', data.idGeldigTot ? toDutchDate(data.idGeldigTot) : ''); // Geldig tot

    // Arbeidsverhouding radio values: 'Loondienst' or 'Choice2' (ZZP)
    const arbeidVal = (data.arbeidsverhouding === 'Loondienst') ? 'Loondienst' : 'Choice2';
    trySetRadio(form, 'Arbeidsverhouding', arbeidVal);

    // Training checkboxes
    trySetCheck(form, 'VCA Basis', !!data.vcaBasis);
    trySetCheck(form, 'VCA VOL', !!data.vcaVol);
    trySetCheck(form, 'BHV', !!data.bhv);
    trySetCheck(form, 'EHBO', !!data.ehbo);
    trySetCheck(form, 'Hoogwerkercertificaat', !!data.hoogwerker);

    // Hijsbewijs checkbox + categorie (checkbox 'Check Box6' + text 'Text12')
    trySetCheck(form, 'Check Box6', !!data.hijsbewijs);
    trySetText(form, 'Text12', data.hijsCategorie || '');

    // PBM checkboxes
    trySetCheck(form, 'Helm', !!data.pbmHelm);
    trySetCheck(form, 'gehoorbescherming', !!data.pbmGehoor);
    trySetCheck(form, 'schoenen', !!data.pbmSchoenen);
    trySetCheck(form, 'laarzen', !!data.pbmLaarzen);
    trySetCheck(form, 'valgordel', !!data.pbmValgordel);
    trySetCheck(form, 'bril', !!data.pbmBril);
    trySetCheck(form, 'Check Box12', !!data.pbmHandschoenen);

    // Verklaring gebruik
    trySetCheck(form, 'GebruikPBM:', !!data.verklaringGebruik);

    // Ondertekening datum (field 'Date3') -> automatisch vandaag
    trySetText(form, 'Date3', toDutchDate(ingevuldIso));

    // Embed signature (does NOT flatten other fields; uitvoerder-velden blijven invulbaar)
    await embedSignature(pdfDoc, page, pageHeight);

    // Update appearance where supported (some viewers)
    try { form.updateFieldAppearances(font); } catch (_) {}
    setBlueAppearances(form, font);

    const outBytes = await pdfDoc.save(); // NOT flattened
    const fileName = sanitizeFilename(`${data.naamOnderaannemer}_${data.achternaam}.pdf`);

    // Create download
    const blob = new Blob([outBytes], { type: 'application/pdf' });
    if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
    lastBlobUrl = URL.createObjectURL(blob);

    downloadLink.href = lastBlobUrl;
    downloadLink.download = fileName;
    downloadLink.textContent = `Download PDF (${fileName})`;

    // Auto preview in-page (avoids popup blockers)
    if (pdfPreview) pdfPreview.src = lastBlobUrl;

    // Show thanks
    formCard.classList.add('hidden');
    thanksCard.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });

  } catch (err) {
    setError(err?.message || 'Er ging iets mis bij het maken van de PDF.');
  } finally {
    makeBtn.disabled = false;
  }
});

// Show today's date on the form (read-only display)
const datumDisplay = document.getElementById('datumIngevuldDisplay');
if (datumDisplay) datumDisplay.value = toDutchDate(todayIso());

newFormBtn.addEventListener('click', () => {
  // reset
  if (lastBlobUrl) {
    URL.revokeObjectURL(lastBlobUrl);
    lastBlobUrl = null;
  }
  formEl.reset();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  clearMsg();

  thanksCard.classList.add('hidden');
  formCard.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});


previewPdfBtn.addEventListener('click', () => {
  if (!lastBlobUrl) return alert('Maak eerst de PDF aan.');
  window.open(lastBlobUrl, '_blank', 'noopener,noreferrer');
});

backToFormBtn.addEventListener('click', () => {
  // go back without resetting so user can correct fields
  thanksCard.classList.add('hidden');
  formCard.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
