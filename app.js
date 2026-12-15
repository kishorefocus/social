(() => {
  const tabBar = document.querySelector('.tab-bar');
  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  const tabPages = {
    custom: document.getElementById('page-custom'),
    samples: document.getElementById('page-samples')
  };
  const sampleFilters = document.getElementById('sampleFilters');
  const filterPills = Array.from(document.querySelectorAll('.filter-pill'));
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearch');
  const visibleCountEl = document.getElementById('visibleCount');
  const emptyState = document.getElementById('emptyState');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');

  const toast = document.getElementById('toast');
  const toastText = document.getElementById('toastText');
  let toastTimer = null;

  // Bottom sheet elements
  const sheetBackdrop = document.getElementById('previewSheet');
  const sheetClose = document.getElementById('sheetClose');
  const sheetImageWrap = document.getElementById('sheetImageWrap');
  const sheetImage = document.getElementById('sheetImage');
  const sheetTitle = document.getElementById('sheetTitle');
  const sheetModel = document.getElementById('sheetModel');
  const sheetMeta = document.getElementById('sheetMeta');
  const sheetCopyFull = document.getElementById('sheetCopyFull');
  let activeSheetCard = null;

  let activeTab = 'custom';
  let activeFilter = 'all';

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fallback below
      }
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  function showToast(message) {
    toastText.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2100);
  }

  function getCombinedPrompt(card) {
    const prompts = Array.from(card.querySelectorAll('.prompt-text')).map((el) =>
      el.textContent.trim()
    );
    return prompts.join('\n\n');
  }

  // Add "View Prompts" toggle bar below each card's image header (collapsed initially)
  document.querySelectorAll('.video-card').forEach((card) => {
    const promptList = card.querySelector('.prompt-list');
    if (!promptList) return;

    const count = promptList.querySelectorAll('.prompt-item').length;
    const toggleBar = document.createElement('div');
    toggleBar.className = 'prompt-toggle-bar';
    toggleBar.innerHTML = `
      <button class="prompt-toggle-btn" type="button" aria-expanded="false">
        <span class="prompt-toggle-left">
          <span class="prompt-toggle-text">View Prompts</span>
          <span class="prompt-toggle-count">${count} ${count === 1 ? 'prompt' : 'prompts'}</span>
        </span>
        <svg class="prompt-toggle-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
    `;

    card.insertBefore(toggleBar, promptList);

    const toggleBtn = toggleBar.querySelector('.prompt-toggle-btn');
    const toggleText = toggleBar.querySelector('.prompt-toggle-text');
    toggleBtn.addEventListener('click', () => {
      const isExpanded = card.classList.toggle('expanded');
      toggleBtn.setAttribute('aria-expanded', String(isExpanded));
      toggleText.textContent = isExpanded ? 'Hide Prompts' : 'View Prompts';
    });
  });

  // Individual prompt copy buttons
  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const promptItem = btn.closest('.prompt-item');
      const promptText = promptItem.querySelector('.prompt-text').textContent.trim();
      const labelEl = btn.querySelector('.copy-label');
      const tagName = promptItem.querySelector('.prompt-tag').textContent.trim();

      const copied = await copyToClipboard(promptText);
      if (!copied) {
        showToast('Could not access clipboard');
        return;
      }

      btn.classList.add('copied');
      promptItem.classList.add('just-copied');
      labelEl.textContent = 'Copied!';
      showToast(`Copied: ${tagName}`);

      clearTimeout(btn._resetTimer);
      btn._resetTimer = setTimeout(() => {
        btn.classList.remove('copied');
        promptItem.classList.remove('just-copied');
        labelEl.textContent = 'Copy';
      }, 1600);
    });
  });

  // Copy All pack button in each video header
  document.querySelectorAll('[data-copy-pack]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const card = btn.closest('.video-card');
      const title = card.querySelector('h2').textContent.trim();
      const combined = getCombinedPrompt(card);
      const span = btn.querySelector('span');

      const copied = await copyToClipboard(combined);
      if (!copied) {
        showToast('Could not access clipboard');
        return;
      }

      btn.classList.add('copied');
      span.textContent = 'Copied!';
      showToast(`Copied full "${title}" prompt`);

      clearTimeout(btn._resetTimer);
      btn._resetTimer = setTimeout(() => {
        btn.classList.remove('copied');
        span.textContent = 'Copy All';
      }, 1700);
    });
  });

  // Tab switching
  function switchTab(nextTab) {
    if (activeTab === nextTab) return;
    activeTab = nextTab;

    tabBar.setAttribute('data-active-tab', nextTab);
    tabBtns.forEach((btn) => {
      const isSelected = btn.dataset.tab === nextTab;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });

    Object.entries(tabPages).forEach(([key, page]) => {
      const isMatch = key === nextTab;
      page.hidden = !isMatch;
      page.classList.toggle('active', isMatch);
    });

    sampleFilters.hidden = nextTab !== 'samples';
    applyFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Filter + search logic scoped to active tab
  function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    clearSearchBtn.hidden = query.length === 0;

    const activePage = tabPages[activeTab];
    const cards = Array.from(activePage.querySelectorAll('.video-card'));

    let visible = 0;
    cards.forEach((card) => {
      const category = card.dataset.category || 'all';
      const matchesCat =
        activeTab !== 'samples' || activeFilter === 'all' || category === activeFilter;
      const matchesText = !query || card.textContent.toLowerCase().includes(query);
      const show = matchesCat && matchesText;

      if (show) {
        if (card.hidden) {
          card.hidden = false;
          card.classList.remove('filtering-in');
          void card.offsetWidth;
          card.classList.add('filtering-in');
        }
        visible += 1;
      } else {
        card.hidden = true;
      }
    });

    visibleCountEl.textContent = String(visible);
    emptyState.hidden = visible > 0;
  }

  filterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      filterPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      activeFilter = pill.dataset.filter;
      applyFilters();
    });
  });

  searchInput.addEventListener('input', applyFilters);

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchInput.focus();
    applyFilters();
  });

  resetFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    activeFilter = 'all';
    filterPills.forEach((p) => p.classList.toggle('active', p.dataset.filter === 'all'));
    applyFilters();
  });

  // Bottom sheet image preview
  function openSheet(card) {
    activeSheetCard = card;
    const img = card.querySelector('.card-header-media img');
    const title = card.querySelector('h2').textContent.trim();
    const model = card.querySelector('.model-badge').textContent.trim();
    const meta = card.querySelector('.meta-badge').textContent.trim();

    if (img) {
      sheetImageWrap.hidden = false;
      sheetImage.src = img.src;
      sheetImage.alt = img.alt;
    } else {
      sheetImageWrap.hidden = true;
    }

    sheetTitle.textContent = title;
    sheetModel.textContent = model;
    sheetMeta.textContent = meta;

    sheetBackdrop.hidden = false;
    sheetBackdrop.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      sheetBackdrop.classList.add('open');
    });
  }

  function closeSheet() {
    sheetBackdrop.classList.remove('open');
    sheetBackdrop.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      sheetBackdrop.hidden = true;
    }, 320);
  }

  document.querySelectorAll('.card-header-media').forEach((header) => {
    header.addEventListener('click', () => openSheet(header.closest('.video-card')));
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSheet(header.closest('.video-card'));
      }
    });
  });

  sheetClose.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', (e) => {
    if (e.target === sheetBackdrop) {
      closeSheet();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheetBackdrop.hidden) {
      closeSheet();
    }
  });

  sheetCopyFull.addEventListener('click', async () => {
    if (!activeSheetCard) return;
    const title = activeSheetCard.querySelector('h2').textContent.trim();
    const copied = await copyToClipboard(getCombinedPrompt(activeSheetCard));
    if (copied) {
      showToast(`Copied full "${title}" prompt`);
      closeSheet();
    }
  });
})();
