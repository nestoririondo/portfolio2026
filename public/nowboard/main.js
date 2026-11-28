// Theme switcher and the Copy button. Motion lives in motion.js.

const root = document.documentElement;
const select = document.getElementById('theme-select');

function setTheme(id, { save = true } = {}) {
  if (!select.querySelector(`option[value="${id}"]`)) return;
  root.dataset.theme = id;
  select.value = id;
  const radio = document.querySelector(`input[name="theme"][value="${id}"]`);
  if (radio) radio.checked = true;
  // Every screenshot has a version per theme: assets/<theme>/<shot>.webp.
  document.querySelectorAll('img[data-shot]').forEach((img) => (img.src = `assets/${id}/${img.dataset.shot}.webp`));
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.dispatchEvent(new Event('themechange'));
  if (save) try { localStorage.setItem('nowboard-theme', id); } catch {}
}

// The swatches mirror the header's grouped dropdown, so the list lives in one place.
const swatches = document.getElementById('swatches');
for (const group of select.querySelectorAll('optgroup')) {
  const row = document.createElement('div');
  row.className = 'family';
  row.innerHTML = `<span>${group.label}</span><div></div>`;
  for (const opt of group.querySelectorAll('option')) {
    const id = `swatch-${opt.value}`;
    row.lastElementChild.insertAdjacentHTML('beforeend',
      `<span class="swatch"><input type="radio" name="theme" id="${id}" value="${opt.value}">` +
      `<label for="${id}"><span class="chipdots" data-theme="${opt.value}" aria-hidden="true"><i></i><i></i><i></i></span>${opt.textContent}</label></span>`);
  }
  swatches.append(row);
}
swatches.addEventListener('change', (e) => setTheme(e.target.value));
select.addEventListener('change', () => setTheme(select.value));

const copy = document.getElementById('copy');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('query-text').textContent);
    copy.textContent = 'Copied';
  } catch {
    copy.textContent = 'Select and copy';
  }
  setTimeout(() => (copy.textContent = 'Copy'), 1600);
});

let saved = null;
try { saved = localStorage.getItem('nowboard-theme'); } catch {}
setTheme(saved || 'casestudy', { save: false });
