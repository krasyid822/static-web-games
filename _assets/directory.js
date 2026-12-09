(() => {
  'use strict';

  const DEFAULT_CONFIG = {
    owner: 'krasyid822',
    repo: 'static-web-games',
    branch: 'main',
    path: '',
    brand: '',
    title: 'Direktori Proyek Web Statis',
    subtitle: 'Kumpulan proyek web statis berbasis HTML, CSS, dan Vanilla JavaScript. Berjalan 100% di browser tanpa instalasi.',
    footerText: 'Dibangun dengan HTML, CSS, dan Vanilla JavaScript.',
    fallbackFolders: [],
    ignoredDirs: ['css', 'js', 'assets', '_assets', '_site', 'node_modules'],
    cacheTtlMs: 5 * 60 * 1000,
    mountSelector: '#directory-app'
  };

  const ACCENT_PALETTE = [
    { color: '#2563eb', soft: 'rgba(37, 99, 235, 0.12)' },
    { color: '#059669', soft: 'rgba(5, 150, 105, 0.12)' },
    { color: '#d97706', soft: 'rgba(217, 119, 6, 0.12)' },
    { color: '#7c3aed', soft: 'rgba(124, 58, 237, 0.12)' },
    { color: '#db2777', soft: 'rgba(219, 39, 119, 0.12)' },
    { color: '#0891b2', soft: 'rgba(8, 145, 178, 0.12)' }
  ];

  const PREVIEW_DESKTOP_WIDTH = 1280;
  const THEME_STORAGE_KEY = 'dir_theme';

  function prettifySlug(slug) {
    return String(slug || '')
      .split(/[-_]+/)
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function detectRepoFromLocation(fallbackOwner, fallbackRepo) {
    const { hostname, pathname } = window.location;
    if (hostname.endsWith('.github.io')) {
      const owner = hostname.split('.')[0];
      const segments = pathname.split('/').filter(Boolean);
      const repo = segments[0] || fallbackRepo;
      return { owner, repo };
    }
    return { owner: fallbackOwner, repo: fallbackRepo };
  }

  function readDatasetConfig(mountEl) {
    if (!mountEl || !mountEl.dataset) return {};
    const { owner, repo, branch, path, brand, title, subtitle, footerText, fallbackFolders, ignoredDirs } = mountEl.dataset;
    const result = {};
    if (owner) result.owner = owner;
    if (repo) result.repo = repo;
    if (branch) result.branch = branch;
    if (path) result.path = path;
    if (brand) result.brand = brand;
    if (title) result.title = title;
    if (subtitle) result.subtitle = subtitle;
    if (footerText) result.footerText = footerText;
    if (fallbackFolders) {
      result.fallbackFolders = fallbackFolders.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (ignoredDirs) {
      result.ignoredDirs = ignoredDirs.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return result;
  }

  function resolveConfig(customConfig) {
    const mountSelector = (customConfig && customConfig.mountSelector)
      || (window.DIRECTORY_CONFIG && window.DIRECTORY_CONFIG.mountSelector)
      || DEFAULT_CONFIG.mountSelector;
    const mountEl = document.querySelector(mountSelector);
    const datasetConfig = readDatasetConfig(mountEl);

    const merged = {
      ...DEFAULT_CONFIG,
      ...(window.DIRECTORY_CONFIG || {}),
      ...datasetConfig,
      ...(customConfig || {})
    };

    const detected = detectRepoFromLocation(merged.owner, merged.repo);
    merged.owner = (customConfig && customConfig.owner)
      || (window.DIRECTORY_CONFIG && window.DIRECTORY_CONFIG.owner)
      || datasetConfig.owner
      || detected.owner;
    merged.repo = (customConfig && customConfig.repo)
      || (window.DIRECTORY_CONFIG && window.DIRECTORY_CONFIG.repo)
      || datasetConfig.repo
      || detected.repo;

    if (!merged.brand) {
      merged.brand = prettifySlug(merged.repo);
    }

    merged.path = String(merged.path || '').replace(/^\/+|\/+$/g, '');

    const ignoredSet = new Set(DEFAULT_CONFIG.ignoredDirs);
    if (Array.isArray(merged.ignoredDirs)) {
      merged.ignoredDirs.forEach((dir) => ignoredSet.add(dir));
    }
    merged.ignoredSet = ignoredSet;
    merged.mountEl = mountEl;

    return merged;
  }

  function renderShell(mountEl, config) {
    const repoUrl = `https://github.com/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    mountEl.innerHTML = `
      <div class="bg-glow" aria-hidden="true"></div>

      <header class="site-header">
        <div class="container header-inner">
          <div class="header-top">
            <span class="brand-badge">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
              </svg>
              ${escapeHtml(config.brand)}
            </span>
            <button id="theme-toggle" class="icon-btn" type="button" aria-label="Ubah tema tampilan" title="Ubah tema (Terang / Gelap)">
              <svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
              </svg>
              <svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
            </button>
          </div>

          <h1>${escapeHtml(config.title)}</h1>
          <p class="subtitle">${escapeHtml(config.subtitle)}</p>

          <div class="meta-bar" aria-live="polite">
            <span id="project-count" class="meta-pill">Memuat daftar folder...</span>
            <span id="source-indicator" class="meta-pill meta-pill--muted">Sumber: GitHub API</span>
          </div>
        </div>
      </header>

      <main class="container main-content">
        <section class="controls-bar" aria-label="Pencarian dan kontrol">
          <div class="search-wrap">
            <label for="search-input" class="sr-only">Cari proyek atau folder</label>
            <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              id="search-input"
              type="search"
              placeholder="Cari nama folder, judul, atau deskripsi..."
              autocomplete="off"
            >
            <button id="clear-search" class="clear-btn" type="button" aria-label="Hapus pencarian" hidden>
              &times;
            </button>
          </div>

          <button id="refresh-btn" class="action-btn" type="button" title="Muat ulang daftar folder dari GitHub">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10"></polyline>
              <polyline points="1 20 1 14 7 14"></polyline>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            <span>Segarkan</span>
          </button>
        </section>

        <div id="status-banner" class="status-banner" role="status" hidden></div>

        <section aria-labelledby="projects-heading">
          <h2 id="projects-heading" class="sr-only">Daftar Proyek</h2>
          <div id="project-grid" class="project-grid">
            <div class="card card--skeleton" aria-hidden="true">
              <div class="skeleton-line skeleton-badge"></div>
              <div class="skeleton-line skeleton-title"></div>
              <div class="skeleton-line skeleton-text"></div>
              <div class="skeleton-line skeleton-text short"></div>
            </div>
            <div class="card card--skeleton" aria-hidden="true">
              <div class="skeleton-line skeleton-badge"></div>
              <div class="skeleton-line skeleton-title"></div>
              <div class="skeleton-line skeleton-text"></div>
              <div class="skeleton-line skeleton-text short"></div>
            </div>
            <div class="card card--skeleton" aria-hidden="true">
              <div class="skeleton-line skeleton-badge"></div>
              <div class="skeleton-line skeleton-title"></div>
              <div class="skeleton-line skeleton-text"></div>
              <div class="skeleton-line skeleton-text short"></div>
            </div>
          </div>

          <div id="empty-state" class="empty-state" hidden>
            <h3>Tidak ada proyek yang cocok</h3>
            <p>Coba kata kunci lain atau hapus filter pencarian.</p>
          </div>
        </section>
      </main>

      <footer class="site-footer">
        <div class="container footer-inner">
          <p>${escapeHtml(config.footerText)}</p>
          <a href="${repoUrl}" target="_blank" rel="noopener noreferrer">
            Lihat Repositori di GitHub &rarr;
          </a>
        </div>
      </footer>

      <div id="preview-modal" class="preview-modal" role="dialog" aria-modal="true" aria-labelledby="preview-modal-title" hidden>
        <div class="preview-modal-backdrop" data-close-preview></div>
        <div class="preview-modal-dialog">
          <header class="preview-modal-header">
            <div class="preview-modal-title-wrap">
              <h2 id="preview-modal-title" class="preview-modal-title">Pratinjau Proyek</h2>
              <span id="preview-modal-slug" class="card-slug"></span>
            </div>
            <div class="preview-modal-controls">
              <div class="preview-viewport-group" role="group" aria-label="Ukuran layar pratinjau">
                <button type="button" class="viewport-btn is-active" data-viewport="desktop">Desktop</button>
                <button type="button" class="viewport-btn" data-viewport="tablet">Tablet</button>
                <button type="button" class="viewport-btn" data-viewport="mobile">Mobile</button>
              </div>
              <a id="preview-modal-open" class="preview-modal-open" href="#" target="_blank" rel="noopener noreferrer">
                Buka Penuh &#8599;
              </a>
              <button id="preview-modal-close" class="preview-modal-close" type="button" aria-label="Tutup pratinjau">
                &times;
              </button>
            </div>
          </header>
          <div class="preview-modal-body">
            <div id="preview-modal-stage" class="preview-modal-stage" data-viewport="desktop">
              <div id="preview-modal-loading" class="preview-modal-loading">Memuat pratinjau...</div>
              <iframe id="preview-modal-frame" class="preview-modal-frame" title="Pratinjau proyek"></iframe>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
  }

  function getAccentForSlug(slug) {
    let hash = 0;
    for (let i = 0; i < slug.length; i += 1) {
      hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
    }
    return ACCENT_PALETTE[hash % ACCENT_PALETTE.length];
  }

  function init(customConfig) {
    const config = resolveConfig(customConfig);
    if (!config.mountEl) return;

    initTheme();
    renderShell(config.mountEl, config);

    const cacheKey = `dir_folders_cache_v1:${config.owner}/${config.repo}${config.path ? '/' + config.path : ''}`;
    const elements = {
      grid: document.getElementById('project-grid'),
      emptyState: document.getElementById('empty-state'),
      searchInput: document.getElementById('search-input'),
      clearSearch: document.getElementById('clear-search'),
      refreshBtn: document.getElementById('refresh-btn'),
      projectCount: document.getElementById('project-count'),
      sourceIndicator: document.getElementById('source-indicator'),
      statusBanner: document.getElementById('status-banner'),
      themeToggle: document.getElementById('theme-toggle'),
      previewModal: document.getElementById('preview-modal'),
      previewModalTitle: document.getElementById('preview-modal-title'),
      previewModalSlug: document.getElementById('preview-modal-slug'),
      previewModalOpen: document.getElementById('preview-modal-open'),
      previewModalClose: document.getElementById('preview-modal-close'),
      previewModalStage: document.getElementById('preview-modal-stage'),
      previewModalFrame: document.getElementById('preview-modal-frame'),
      previewModalLoading: document.getElementById('preview-modal-loading')
    };

    const previewObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const previewBtn = entry.target;
        const iframe = previewBtn.querySelector('.card-preview-frame');
        if (iframe && !iframe.src && iframe.dataset.src) {
          iframe.src = iframe.dataset.src;
        }
        observer.unobserve(previewBtn);
      });
    }, { rootMargin: '150px' });

    const previewResizeObserver = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        const width = entry.contentRect.width;
        if (width > 0) {
          entry.target.style.setProperty('--preview-scale', (width / PREVIEW_DESKTOP_WIDTH).toFixed(4));
        }
      });
    });

    let allProjects = [];

    function readCachedFolders() {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.timestamp > config.cacheTtlMs) return null;
        return parsed.folders;
      } catch {
        return null;
      }
    }

    function writeCachedFolders(folders) {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({
          timestamp: Date.now(),
          folders
        }));
      } catch {
        // Ignore storage quota errors
      }
    }

    async function fetchFoldersFromGitHub(bypassCache = false) {
      if (!bypassCache) {
        const cached = readCachedFolders();
        if (cached) {
          return { folders: cached, source: 'GitHub API (Cache)' };
        }
      }

      const encodedPath = config.path
        ? config.path.split('/').map((seg) => encodeURIComponent(seg)).join('/')
        : '';
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encodedPath}`;
      const response = await fetch(apiUrl, {
        headers: { Accept: 'application/vnd.github+json' }
      });

      if (!response.ok) {
        throw new Error(`GitHub API error: ${response.status}`);
      }

      const items = await response.json();
      const folders = items
        .filter((item) => item.type === 'dir' && !item.name.startsWith('.') && !config.ignoredSet.has(item.name))
        .map((item) => item.name)
        .sort((a, b) => a.localeCompare(b));

      writeCachedFolders(folders);
      return { folders, source: 'GitHub API' };
    }

    async function fetchFolderMetadata(folder) {
      const fallback = {
        slug: folder,
        title: prettifySlug(folder),
        description: `Buka proyek ${folder} di browser.`
      };

      if (window.location.protocol === 'file:') {
        return fallback;
      }

      try {
        const res = await fetch(`./${encodeURIComponent(folder)}/index.html`);
        if (!res.ok) return fallback;

        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const title = doc.querySelector('title')?.textContent?.trim();
        const description = doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim();

        return {
          slug: folder,
          title: title || fallback.title,
          description: description || fallback.description
        };
      } catch {
        return fallback;
      }
    }

    function setPreviewViewport(mode) {
      elements.previewModalStage.setAttribute('data-viewport', mode);
      document.querySelectorAll('.viewport-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.viewport === mode);
      });
    }

    function openPreviewModal(project) {
      const projectUrl = `./${encodeURIComponent(project.slug)}/`;
      elements.previewModalTitle.textContent = project.title;
      elements.previewModalSlug.textContent = `${project.slug}/`;
      elements.previewModalOpen.href = projectUrl;
      elements.previewModalLoading.hidden = false;
      setPreviewViewport('desktop');
      elements.previewModalFrame.src = projectUrl;
      elements.previewModal.hidden = false;
      document.body.style.overflow = 'hidden';
      elements.previewModalClose.focus();
    }

    function closePreviewModal() {
      if (elements.previewModal.hidden) return;
      elements.previewModal.hidden = true;
      elements.previewModalFrame.src = 'about:blank';
      document.body.style.overflow = '';
    }

    function createProjectCard(project) {
      const accent = getAccentForSlug(project.slug);
      const card = document.createElement('article');
      card.className = 'card';
      card.style.setProperty('--card-accent', accent.color);
      card.style.setProperty('--card-accent-soft', accent.soft);

      const header = document.createElement('div');
      header.className = 'card-header';

      const iconWrap = document.createElement('span');
      iconWrap.className = 'card-icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
      `;

      const slugBadge = document.createElement('span');
      slugBadge.className = 'card-slug';
      slugBadge.textContent = `${project.slug}/`;

      header.append(iconWrap, slugBadge);

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'card-preview';
      previewBtn.setAttribute('aria-label', `Pratinjau ${project.title}`);

      const previewSkeleton = document.createElement('div');
      previewSkeleton.className = 'card-preview-skeleton';
      previewSkeleton.setAttribute('aria-hidden', 'true');

      const previewIframe = document.createElement('iframe');
      previewIframe.className = 'card-preview-frame';
      previewIframe.dataset.src = `./${encodeURIComponent(project.slug)}/index.html`;
      previewIframe.loading = 'lazy';
      previewIframe.tabIndex = -1;
      previewIframe.title = `Pratinjau ${project.title}`;
      previewIframe.addEventListener('load', () => {
        previewBtn.classList.add('is-loaded');
      });

      const previewOverlay = document.createElement('div');
      previewOverlay.className = 'card-preview-overlay';
      previewOverlay.setAttribute('aria-hidden', 'true');
      previewOverlay.innerHTML = '<span class="card-preview-badge">Pratinjau Interaktif</span>';

      previewBtn.append(previewSkeleton, previewIframe, previewOverlay);
      previewBtn.addEventListener('click', () => openPreviewModal(project));

      previewObserver.observe(previewBtn);
      previewResizeObserver.observe(previewBtn);

      const body = document.createElement('div');
      const title = document.createElement('h3');
      title.className = 'card-title';
      title.textContent = project.title;

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = project.description;

      body.append(title, desc);

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const primaryLink = document.createElement('a');
      primaryLink.className = 'card-link-primary';
      primaryLink.href = `./${encodeURIComponent(project.slug)}/`;
      primaryLink.textContent = 'Buka Aplikasi \u2192';

      const actionsRight = document.createElement('div');
      actionsRight.className = 'card-actions-right';

      const previewActionBtn = document.createElement('button');
      previewActionBtn.type = 'button';
      previewActionBtn.className = 'card-preview-btn';
      previewActionBtn.textContent = 'Pratinjau';
      previewActionBtn.addEventListener('click', () => openPreviewModal(project));

      const secondaryLink = document.createElement('a');
      secondaryLink.className = 'card-link-secondary';
      secondaryLink.href = `https://github.com/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/tree/${encodeURIComponent(config.branch)}/${encodeURIComponent(project.slug)}`;
      secondaryLink.target = '_blank';
      secondaryLink.rel = 'noopener noreferrer';
      secondaryLink.textContent = 'Kode';

      actionsRight.append(previewActionBtn, secondaryLink);
      actions.append(primaryLink, actionsRight);
      card.append(previewBtn, header, body, actions);

      return card;
    }

    function renderProjects(projects) {
      previewObserver.disconnect();
      previewResizeObserver.disconnect();
      elements.grid.innerHTML = '';

      if (projects.length === 0) {
        elements.emptyState.hidden = false;
        return;
      }

      elements.emptyState.hidden = true;
      const fragment = document.createDocumentFragment();
      projects.forEach((project) => {
        fragment.appendChild(createProjectCard(project));
      });
      elements.grid.appendChild(fragment);
    }

    function applySearchFilter() {
      const query = elements.searchInput.value.trim().toLowerCase();
      elements.clearSearch.hidden = query.length === 0;

      if (!query) {
        renderProjects(allProjects);
        return;
      }

      const filtered = allProjects.filter((p) => (
        p.slug.toLowerCase().includes(query) ||
        p.title.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query)
      ));
      renderProjects(filtered);
    }

    async function loadDirectory(bypassCache = false) {
      elements.refreshBtn.disabled = true;
      elements.statusBanner.hidden = true;

      let folders = [];
      let sourceLabel = 'GitHub API';

      try {
        const result = await fetchFoldersFromGitHub(bypassCache);
        folders = result.folders;
        sourceLabel = result.source;
      } catch {
        folders = [...config.fallbackFolders];
        sourceLabel = 'Daftar Lokal (Fallback)';
        elements.statusBanner.textContent = 'Tidak dapat terhubung ke GitHub API. Menampilkan daftar folder bawaan.';
        elements.statusBanner.hidden = false;
      }

      const projects = await Promise.all(folders.map(fetchFolderMetadata));
      allProjects = projects;

      elements.projectCount.textContent = `${projects.length} Folder Proyek`;
      elements.sourceIndicator.textContent = `Sumber: ${sourceLabel}`;
      elements.refreshBtn.disabled = false;

      applySearchFilter();
    }

    elements.themeToggle.addEventListener('click', toggleTheme);
    elements.searchInput.addEventListener('input', applySearchFilter);
    elements.clearSearch.addEventListener('click', () => {
      elements.searchInput.value = '';
      applySearchFilter();
      elements.searchInput.focus();
    });
    elements.refreshBtn.addEventListener('click', () => loadDirectory(true));
    elements.previewModalClose.addEventListener('click', closePreviewModal);
    elements.previewModal.querySelectorAll('[data-close-preview]').forEach((el) => {
      el.addEventListener('click', closePreviewModal);
    });
    elements.previewModalFrame.addEventListener('load', () => {
      if (!elements.previewModal.hidden) {
        elements.previewModalLoading.hidden = true;
      }
    });
    document.querySelectorAll('.viewport-btn').forEach((btn) => {
      btn.addEventListener('click', () => setPreviewViewport(btn.dataset.viewport));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !elements.previewModal.hidden) {
        closePreviewModal();
      }
    });

    loadDirectory();
  }

  window.StaticWebDirectory = { init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }
})();
