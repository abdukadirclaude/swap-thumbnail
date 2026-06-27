const form = document.querySelector('#swapForm');
const generateBtn = document.querySelector('#generateBtn');
const statusEl = document.querySelector('#status');
const resultCard = document.querySelector('#resultCard');
const resultImage = document.querySelector('#resultImage');
const resultPlaceholder = document.querySelector('#resultPlaceholder');
const downloadBtn = document.querySelector('#downloadBtn');

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxSize = 10 * 1024 * 1024;

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('error', isError);
}

function validateFile(file) {
  if (!file) return 'Please choose an image.';
  if (!allowedTypes.includes(file.type)) return 'Only JPG, JPEG, PNG, and WEBP images are allowed.';
  if (file.size > maxSize) return 'Each image must be 10MB or smaller.';
  return '';
}

function wireDropZone(inputId, previewId) {
  const input = document.querySelector(`#${inputId}`);
  const preview = document.querySelector(`#${previewId}`);
  const zone = document.querySelector(`[data-input="${inputId}"]`);

  input.addEventListener('change', () => {
    const file = input.files[0];
    const error = validateFile(file);
    if (error) {
      input.value = '';
      preview.hidden = true;
      zone.classList.remove('has-preview');
      setStatus(error, true);
      return;
    }

    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
    zone.classList.add('has-preview');
    setStatus('');
  });

  ['dragenter', 'dragover'].forEach((eventName) => {
    zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    zone.addEventListener(eventName, (event) => {
      event.preventDefault();
      zone.classList.remove('dragover');
    });
  });

  zone.addEventListener('drop', (event) => {
    const file = event.dataTransfer.files[0];
    if (!file) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  });
}

wireDropZone('thumbnail', 'thumbnailPreview');
wireDropZone('portrait', 'portraitPreview');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  resultImage.hidden = true;
  resultPlaceholder.hidden = false;
  downloadBtn.classList.add('is-disabled');
  downloadBtn.setAttribute('aria-disabled', 'true');
  downloadBtn.removeAttribute('href');

  const thumbnail = document.querySelector('#thumbnail').files[0];
  const portrait = document.querySelector('#portrait').files[0];
  const validationError = validateFile(thumbnail) || validateFile(portrait);
  if (validationError) {
    setStatus(validationError, true);
    return;
  }

  generateBtn.disabled = true;
  generateBtn.textContent = 'Generating...';
  setStatus('Generating your face-swapped thumbnail. This can take a moment.');

  try {
    const formData = new FormData(form);
    const response = await fetch('/api/swap-face', { method: 'POST', body: formData });
    const payload = await response.json();

    if (!response.ok) throw new Error(payload.error || 'Generation failed.');

    resultImage.src = `${payload.imageUrl}?t=${Date.now()}`;
    resultImage.hidden = false;
    resultPlaceholder.hidden = true;
    downloadBtn.href = payload.imageUrl;
    downloadBtn.classList.remove('is-disabled');
    downloadBtn.setAttribute('aria-disabled', 'false');
    resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setStatus('Done! Your generated thumbnail is ready.');
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = 'Generate Face Swap';
  }
});
