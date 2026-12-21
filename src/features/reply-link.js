// The headline, and the form that builds a reply link. The rules for a phrase and a
// laugh's number live in phrase.js, which the Pages Function shares. Anyone can write
// a phrase, so it only ever reaches the page through textContent.
import { TIERS, playClip, wakeAudio } from './laugh.js';
import { clipFromUrl, headlineFor, linkFor, phraseFromUrl, slugify, titleFor } from './phrase.js';

export function initReplyLink() {
  const phrase = phraseFromUrl(location.href);
  document.getElementById('headline').textContent = headlineFor(phrase);
  document.title = titleFor(phrase);

  const target = document.getElementById('laugh-target');
  const picker = document.getElementById('laugh-pick');
  const preview = document.getElementById('preview-url');
  const copyButton = document.getElementById('copy-link');
  const shareButton = document.getElementById('share-link');
  const status = document.getElementById('copy-status');
  let resetTimer = 0;

  // With nothing usable typed and no laugh picked, the link is to what the visitor
  // is looking at. The picker starts on the laugh this page plays.
  picker.value = String(clipFromUrl(location.href) || '');
  const updatePreview = () => {
    preview.textContent = linkFor(slugify(target.value) || phrase, Number(picker.value));
  };
  target.addEventListener('input', updatePreview);
  // A new pick plays at once: the laugh, or the first tier of the escalation.
  picker.addEventListener('pointerdown', wakeAudio);
  picker.addEventListener('change', () => {
    updatePreview();
    playClip(Number(picker.value) || TIERS[0].n);
  });
  updatePreview();

  copyButton.addEventListener('click', async () => {
    try {
      await copyText(preview.textContent);
    } catch {
      status.textContent = 'Copy failed. Select the link and copy it manually.';
      return;
    }
    copyButton.textContent = 'Copied!';
    status.textContent = 'Copied!';
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      copyButton.textContent = 'Copy Link';
      status.textContent = '';
    }, 1600);
  });

  if (navigator.share) {
    shareButton.hidden = false;
    shareButton.addEventListener('click', () => {
      const url = preview.textContent;
      navigator
        .share({ title: 'bahahaha.com', text: headlineFor(phraseFromUrl(url)), url })
        .catch(() => {
          /* the visitor closed the share sheet */
        });
    });
  }
}

// Some in-app browsers have no clipboard API.
async function copyText(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.append(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  if (!copied) throw new Error('copy failed');
}
