const dialog = document.getElementById('printPreviewDialog');
const paper = document.getElementById('printPreviewPaper');
const canvas = document.getElementById('printPreviewCanvas');
const layout = document.getElementById('printPreviewLayout');
const hint = document.getElementById('printPreviewHint');
let sourceImage = null;

function fitImage(context, image, x, y, width, height) {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

function render() {
  if (!sourceImage?.naturalWidth) return;
  const selected = layout.value;
  const double = selected === 'solo-two';
  canvas.width = double || selected === 'together' ? 1200 : 600;
  canvas.height = 1800;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (double) {
    fitImage(context, sourceImage, 0, 0, 600, 1800);
    fitImage(context, sourceImage, 600, 0, 600, 1800);
    paper.dataset.page = 'photoPage';
    hint.textContent = 'Two copies on one 4 × 6 inch print.';
  } else if (selected === 'together') {
    fitImage(context, sourceImage, 0, 0, 1200, 1800);
    paper.dataset.page = 'photoPage';
    hint.textContent = 'Both people’s strips together on a 4 × 6 inch print.';
  } else {
    fitImage(context, sourceImage, 0, 0, 600, 1800);
    paper.dataset.page = 'stripPage';
    hint.textContent = 'One photo strip on a 2 × 6 inch print.';
  }
}

layout.addEventListener('change', render);
document.getElementById('printPreviewClose').addEventListener('click', () => dialog.close());
document.getElementById('printPreviewNow').addEventListener('click', () => window.print());

export async function openPrintPreview(kind) {
  const image = kind === 'together'
    ? document.getElementById('togetherPhoto')
    : document.querySelector('#photoPreview .instant-paper-window img, #photoPreview > img');
  if (!image?.src || image.classList.contains('instant-camera-art')) return;
  sourceImage = new Image();
  sourceImage.src = image.src;
  try { await sourceImage.decode(); }
  catch { return; }
  layout.replaceChildren();
  const options = kind === 'together'
    ? [['together', 'Both strips · 4 × 6 in']]
    : [['solo-single', 'One strip · 2 × 6 in'], ['solo-two', 'Two copies · 4 × 6 in']];
  options.forEach(([value, label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    layout.append(option);
  });
  layout.value = options[0][0];
  document.getElementById('printPreviewTitle').textContent = kind === 'together' ? 'Together print preview' : 'Solo print preview';
  render();
  dialog.showModal();
}
