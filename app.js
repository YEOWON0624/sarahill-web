/* ==========================================================================
   SARAHILL (사라힐 · 진리북스) Interactive Controller (2nd Upgrade)
   - 6-Scene Unboxed Navigation & Safe Swipe Transition
   - Scene 02 Top-Bottom Consulting Detail & Scene 03 7-Course Shopping-Mall Detail Pages
   - Universal One-Touch Inquiry Popup Modal (Auto Course Selection)
   - 0.7s (700ms) Fixed Visual Preload & Dual-Frame Reel Policy (NEVER 0.3s)
   - Smart Business Card Full-Surface 3D Flip + One-Touch .vcf Download
   - Step Font Scaling (가+ 큰글씨)
   - Direct In-Page Inline Text Edit Mode (관리자 서버 비밀번호 연동)
   ========================================================================== */

(function () {
  'use strict';

  const INLINE_STORAGE_KEY = 'sarahill_inline_edits_v8';
  const PREV_STORAGE_KEY = 'sarahill_inline_edits_v7';
  const ADMIN_PAGE_URL = '신청시스템-시안/admin.html';
  const REEL_INTERVAL_MS = 700; // Rule #10: Always 0.7s (700ms), NEVER 0.3s
  const BANK_ACCOUNT_COPY_TEXT = '기업은행 000-000000-00-000';

  let currentScene = 0;
  const totalScenes = 8;
  let activeProgDetail = null;
  let activeNewsId = null;
  let sessionUnlocked = false;
  let isEditing = false;
  let lastSubmittedInquiry = null;

  const inquiryModal = document.getElementById('inquiryModal');
  const inquiryFaqModal = document.getElementById('inquiryFaqModal');
  const paymentGuideModal = document.getElementById('paymentGuideModal');
  const bookDetailModal = document.getElementById('bookDetailModal');
  const noticeMiniModal = document.getElementById('noticeMiniModal');
  const pilsaLightboxModal = document.getElementById('pilsaLightboxModal');
  const ownerModal = document.getElementById('ownerModal');
  const adminModal = document.getElementById('adminModal');
  const legalPolicyModal = document.getElementById('legalPolicyModal');
  let activePolicyTab = 'terms';

  function isAnyModalOpen() {
    return Boolean(
      (inquiryModal && inquiryModal.classList.contains('open')) ||
      (inquiryFaqModal && inquiryFaqModal.classList.contains('open')) ||
      (paymentGuideModal && paymentGuideModal.classList.contains('open')) ||
      (bookDetailModal && bookDetailModal.classList.contains('open')) ||
      (noticeMiniModal && noticeMiniModal.classList.contains('open')) ||
      (pilsaLightboxModal && pilsaLightboxModal.classList.contains('open')) ||
      (ownerModal && ownerModal.classList.contains('open')) ||
      (adminModal && adminModal.classList.contains('open')) ||
      (legalPolicyModal && legalPolicyModal.classList.contains('open'))
    );
  }

  function openLegalPolicyModal(tabKey = 'terms') {
    if (!legalPolicyModal) return;
    activePolicyTab = (tabKey === 'privacy' || tabKey === 'refund') ? tabKey : 'terms';
    legalPolicyModal.querySelectorAll('[data-policy-tab]').forEach((btn) => {
      const on = btn.getAttribute('data-policy-tab') === activePolicyTab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    legalPolicyModal.querySelectorAll('[data-policy-pane]').forEach((pane) => {
      pane.classList.toggle('active', pane.getAttribute('data-policy-pane') === activePolicyTab);
    });
    const scrollBody = legalPolicyModal.querySelector('.legal-scroll-body');
    if (scrollBody) scrollBody.scrollTop = 0;
    legalPolicyModal.classList.add('open');
    syncBodyModalLock();
  }

  function copyTextSafe(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      return;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (_) {}
  }

  function syncBodyModalLock() {
    document.body.classList.toggle('modal-open', isAnyModalOpen());
  }

  function showToast(msg) {
    const el = document.getElementById('toastMsg');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function safeHrefUrl(u, fallback = '#') {
    if (window.SARAHILL_DATA && typeof window.SARAHILL_DATA.safeHref === 'function') {
      return window.SARAHILL_DATA.safeHref(u, fallback);
    }
    const raw = String(u == null ? '' : u).trim();
    if (!raw || /^[\u0000-\u001F\s]*(javascript|vbscript|data):/i.test(raw)) return fallback;
    return raw;
  }

  let isHistorySyncReady = false;
  let isRestoringHistory = false;

  function buildNavHref(scene, prog, newsId) {
    const url = new URL(window.location.href);
    url.searchParams.delete('scene');
    url.searchParams.delete('prog');
    url.searchParams.delete('news');
    if (scene === 2 && prog) {
      url.searchParams.set('prog', prog);
    } else if (scene === 7 && newsId) {
      url.searchParams.set('scene', '7');
      url.searchParams.set('news', newsId);
    } else if (scene > 0) {
      url.searchParams.set('scene', String(scene));
    }
    return url.pathname + url.search + url.hash;
  }

  function syncNavHistory(mode) {
    if (!isHistorySyncReady || isRestoringHistory) return;
    const state = { sarahillNav: true, scene: currentScene, prog: activeProgDetail || null, news: activeNewsId || null };
    const prev = history.state;
    if (
      mode === 'push' &&
      prev &&
      prev.sarahillNav &&
      prev.scene === state.scene &&
      prev.prog === state.prog &&
      prev.news === state.news
    ) {
      return;
    }
    try {
      const href = buildNavHref(state.scene, state.prog, state.news);
      if (mode === 'replace') history.replaceState(state, '', href);
      else history.pushState(state, '', href);
    } catch (_) {
      try {
        if (mode === 'replace') history.replaceState(state, '');
        else history.pushState(state, '');
      } catch (__) {}
    }
  }

  /* 1. Scene 03 Program List <-> 7 Shopping-Mall Detail Pages */
  const programListView = document.getElementById('programListView');
  const programDetailView = document.getElementById('programDetailView');
  const backToProgListBtn = document.getElementById('backToProgListBtn');

  const PROG_TITLE_MAP = {
    'prog-2': '이제 배워볼까? 책쓰기 (4주 입문)',
    'prog-3': '1인사업가 브랜드 책쓰기',
    'prog-8': '6주 실전 〈내 책을 만드는 법〉',
    'prog-9': '책쓰기 그룹코칭',
    'prog-5': '책쓰기 개인코칭 (1:1 출간)',
    'prog-1': '부지런한 글쓰기 (10주)',
    'prog-4': '사라힐 문학필사단',
    'prog-6': 'SNS · AI · 캔바 · 캡컷',
    'prog-7': '기업 · 기관 맞춤형 강연'
  };

  function openProgramDetail(progId, shouldScrollTop = true) {
    if (!programListView || !programDetailView || !progId) return;
    activeProgDetail = progId;
    programListView.hidden = true;
    programDetailView.hidden = false;

    document.querySelectorAll('.prog-sangse-page').forEach((page) => {
      const isTarget = page.getAttribute('data-prog-detail') === progId;
      page.classList.toggle('active', isTarget);
      if (isTarget) {
        // 기본 첫인상 탭을 항상 '커리큘럼(curri)'으로 초기화
        page.querySelectorAll('.sst-tab').forEach((t) => {
          t.classList.toggle('active', t.getAttribute('data-sst-tab') === 'curri');
        });
        page.querySelectorAll('.sst-panel').forEach((p) => {
          p.classList.toggle('active', p.getAttribute('data-sst-panel') === 'curri');
        });
      }
    });

    const crumbEl = document.querySelector('.prog-loc-crumb');
    if (crumbEl && PROG_TITLE_MAP[progId]) {
      crumbEl.textContent = '📖 ' + PROG_TITLE_MAP[progId];
    }

    document.querySelectorAll('[data-switch-prog]').forEach((tab) => {
      const isMatch = tab.getAttribute('data-switch-prog') === progId;
      tab.classList.toggle('active', isMatch);
      if (isMatch && typeof tab.scrollIntoView === 'function') {
        tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    syncNavHistory('push');
  }

  function closeProgramDetail(shouldScrollTop = true, pushHistory = true) {
    activeProgDetail = null;
    if (programDetailView) programDetailView.hidden = true;
    if (programListView) programListView.hidden = false;
    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (pushHistory) syncNavHistory('push');
  }

  document.querySelectorAll('.program-card[data-open-prog]').forEach((card) => {
    card.addEventListener('click', (e) => {
      const directApplyLink = e.target.closest('a.prog-direct-apply');
      if (directApplyLink) {
        if (isEditing) e.preventDefault();
        return;
      }
      const clickedCta = e.target.closest('button[data-open-prog]');
      if (isEditing && !clickedCta && e.target.closest('[data-edit-key]')) {
        return;
      }
      const progId = card.getAttribute('data-open-prog');
      openProgramDetail(progId, true);
    });
    card.addEventListener('keydown', (e) => {
      if (isEditing || e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openProgramDetail(card.getAttribute('data-open-prog'), true);
      }
    });
  });

  document.querySelectorAll('[data-switch-prog]').forEach((tab) => {
    tab.addEventListener('click', () => {
      openProgramDetail(tab.getAttribute('data-switch-prog'), true);
    });
  });

  if (backToProgListBtn) {
    backToProgListBtn.addEventListener('click', () => closeProgramDetail(true));
  }
  document.querySelectorAll('[data-close-prog-detail]').forEach((btn) => {
    btn.addEventListener('click', () => closeProgramDetail(true));
  });

  /* 17차 고도화: 2단 마스터 네비게이션 허브 (커리큘럼 · 교육신청 · 후기) */
  function switchEduTier(tierName) {
    document.querySelectorAll('[data-edu-tier]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-edu-tier') === tierName;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
    document.querySelectorAll('[data-tier-group]').forEach((grp) => {
      grp.classList.toggle('active', grp.getAttribute('data-tier-group') === tierName);
    });
  }

  document.querySelectorAll('[data-edu-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = btn.getAttribute('data-edu-tier');
      switchEduTier(tier);
      if (tier === 'reviews') {
        goToScene(5);
      } else {
        if (currentScene !== 2) goToScene(2);
        if (activeProgDetail) closeProgramDetail(false, false);
      }
    });
  });

  /* 26차 고도화: PC(마우스 호버) & 모바일(터치 시 아래로 서랍 펼침) 100% 통합 상단 메뉴 제어 */
  const mobileSubmenuDrawer = document.getElementById('mobileSubmenuDrawer');
  const mobileSubmenuBackdrop = document.getElementById('mobileSubmenuBackdrop');
  let openMobileDropdownKey = null;

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function closeMobileDrawer() {
    openMobileDropdownKey = null;
    if (mobileSubmenuDrawer) {
      mobileSubmenuDrawer.hidden = true;
      mobileSubmenuDrawer.innerHTML = '';
    }
    if (mobileSubmenuBackdrop) {
      mobileSubmenuBackdrop.hidden = true;
    }
  }

  function closeAllDropdowns(forceHideUnderCursor = false) {
    closeMobileDrawer();
    document.querySelectorAll('.nav-dropdown-item').forEach((item) => {
      item.classList.remove('is-open');
      if (forceHideUnderCursor) {
        item.classList.add('force-closed');
      }
      const trigger = item.querySelector('.has-dropdown');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function openMobileDrawerForItem(item) {
    if (!mobileSubmenuDrawer || !item) return;
    const key = item.getAttribute('data-dropdown') || '';
    const pane = item.querySelector('.dropdown-pane');
    const trigger = item.querySelector('.has-dropdown');
    if (!pane) return;

    if (openMobileDropdownKey === key && !mobileSubmenuDrawer.hidden) {
      closeAllDropdowns(false);
      return;
    }

    closeAllDropdowns(false);
    openMobileDropdownKey = key;
    item.classList.add('is-open');
    if (trigger) {
      trigger.setAttribute('aria-expanded', 'true');
      if (typeof trigger.scrollIntoView === 'function') {
        trigger.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    mobileSubmenuDrawer.innerHTML = pane.innerHTML +
      '<div class="mob-drawer-close-row"><button type="button" class="mob-drawer-close-btn" data-close-mob-drawer="true">메뉴 접기 ▴</button></div>';
    mobileSubmenuDrawer.hidden = false;
    if (mobileSubmenuBackdrop) mobileSubmenuBackdrop.hidden = false;
  }

  document.querySelectorAll('.nav-dropdown-item').forEach((item) => {
    const trigger = item.querySelector('.has-dropdown');
    if (!trigger) return;

    // PC: 마우스 커서 가만히 가져다 대면 하위 메뉴 스르륵 표시
    item.addEventListener('mouseenter', () => {
      if (isMobileViewport()) return;
      item.classList.remove('force-closed');
      item.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
    });

    item.addEventListener('mouseleave', () => {
      if (isMobileViewport()) return;
      item.classList.remove('is-open');
      item.classList.remove('force-closed');
      trigger.setAttribute('aria-expanded', 'false');
    });

    // 모바일(<=768px) 또는 터치 환경에서 상위 메뉴를 누르면 페이지 점프 대신 하위 메뉴를 아래로 펼침!
    trigger.addEventListener('click', (e) => {
      if (isMobileViewport()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openMobileDrawerForItem(item);
        return;
      }
      const isTouch = window.matchMedia && window.matchMedia('(hover: none)').matches;
      if (isTouch && !item.classList.contains('is-open')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeAllDropdowns(false);
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // 모바일 서랍 내부 항목 클릭 처리 (PC 하위 메뉴와 100% 동일 동작)
  if (mobileSubmenuDrawer) {
    mobileSubmenuDrawer.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-mob-drawer]')) {
        closeAllDropdowns(false);
        return;
      }
      const curriAll = e.target.closest('[data-curri-action="all"]');
      if (curriAll) {
        if (currentScene !== 2) goToScene(2);
        closeProgramDetail(true, true);
        closeAllDropdowns(true);
        return;
      }
      const openProg = e.target.closest('[data-open-prog]');
      if (openProg) {
        const progId = openProg.getAttribute('data-open-prog');
        if (currentScene !== 2) goToScene(2);
        openProgramDetail(progId, true);
        const jumpTab = openProg.getAttribute('data-jump-sangse-tab');
        if (jumpTab) switchSangseSubtab(jumpTab);
        closeAllDropdowns(true);
        return;
      }
      const jumpRev = e.target.closest('[data-jump-rev-major]');
      if (jumpRev) {
        const majorKey = jumpRev.getAttribute('data-jump-rev-major') || 'all';
        if (currentScene !== 5) goToScene(5);
        if (typeof selectReviewCategory === 'function') selectReviewCategory(majorKey, 'all');
        closeAllDropdowns(true);
        return;
      }
      const copyRev = e.target.closest('[data-copy-review-url]');
      if (copyRev) {
        if (typeof getShareableReviewUrl === 'function') {
          copyTextSafe(getShareableReviewUrl(true));
          showToast('🔗 후기 작성 URL이 복사되었습니다! 수강생분께 붙여넣어 보내주세요.');
        }
        closeAllDropdowns(true);
        return;
      }
      const openNewsBoardBtn = e.target.closest('[data-open-news-board]');
      if (openNewsBoardBtn) {
        if (typeof closeNewsDetail === 'function') closeNewsDetail(false, false);
        goToScene(7);
        closeAllDropdowns(true);
        return;
      }
      const sceneBtn = e.target.closest('[data-scene-tab]');
      if (sceneBtn) {
        goToScene(sceneBtn.getAttribute('data-scene-tab'));
        closeAllDropdowns(true);
        return;
      }
      const anchor = e.target.closest('a.dd-link');
      if (anchor) {
        closeAllDropdowns(true);
      }
    });
  }

  if (mobileSubmenuBackdrop) {
    mobileSubmenuBackdrop.addEventListener('click', () => {
      closeAllDropdowns(false);
    });
  }

  // 단독 상단 메뉴(사라힐 소개, 1:1 브랜딩 컨설팅, 문의) 클릭 시 열려 있던 모바일 서랍 닫기
  document.querySelectorAll('.desktop-tabs > .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeAllDropdowns(false);
    });
  });

  window.addEventListener('resize', () => {
    if (!isMobileViewport() && mobileSubmenuDrawer && !mobileSubmenuDrawer.hidden) {
      closeAllDropdowns(false);
    }
  });

  // PC 드롭다운 내부 링크 클릭 시 즉시 닫기
  document.querySelectorAll('.dropdown-pane .dd-link').forEach((link) => {
    link.addEventListener('click', () => {
      closeAllDropdowns(true);
    });
  });

  // 바깥 영역 클릭 또는 ESC 키로 닫기
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-dropdown-item') && !e.target.closest('#mobileSubmenuDrawer')) {
      closeAllDropdowns(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllDropdowns(true);
    }
  });

  // 하위 메뉴 [전체 커리큘럼 한눈에 보기] 클릭 시
  document.querySelectorAll('[data-curri-action="all"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (currentScene !== 2) goToScene(2);
      closeProgramDetail(true, true);
      closeAllDropdowns(true);
    });
  });

  // 하위 메뉴 및 페이지 버튼에서 [data-open-prog] 클릭 시 해당 과정 상세페이지 직행
  document.querySelectorAll('[data-open-prog]').forEach((btn) => {
    if (btn.classList.contains('program-card')) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const progId = btn.getAttribute('data-open-prog');
      if (currentScene !== 2) goToScene(2);
      openProgramDetail(progId, true);
      const jumpTab = btn.getAttribute('data-jump-sangse-tab');
      if (jumpTab) {
        switchSangseSubtab(jumpTab);
      }
      closeAllDropdowns(true);
    });
  });

  // 상단 PC 메뉴에서 data-nav-tier 연동
  document.querySelectorAll('.desktop-tabs [data-nav-tier]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const tier = tab.getAttribute('data-nav-tier');
      if (tier) switchEduTier(tier);
    });
  });

  // 17차 고도화: 라이브클래스식 상세페이지 3대 서브 탭 전환
  function switchSangseSubtab(tabKey) {
    const activePage = document.querySelector('.prog-sangse-page.active');
    if (!activePage) return;
    activePage.querySelectorAll('.sst-tab').forEach((t) => {
      t.classList.toggle('active', t.getAttribute('data-sst-tab') === tabKey);
    });
    activePage.querySelectorAll('.sst-panel').forEach((p) => {
      p.classList.toggle('active', p.getAttribute('data-sst-panel') === tabKey);
    });
  }

  document.querySelectorAll('.sst-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const tabKey = tab.getAttribute('data-sst-tab');
      switchSangseSubtab(tabKey);
    });
  });

  document.addEventListener('click', (e) => {
    const jumpBtn = e.target.closest('[data-jump-sst]');
    if (!jumpBtn) return;
    const tabKey = jumpBtn.getAttribute('data-jump-sst');
    if (!tabKey) return;
    switchSangseSubtab(tabKey);
    const activePage = document.querySelector('.prog-sangse-page.active');
    const bar = activePage && activePage.querySelector('.sangse-subtabs-bar');
    if (bar && typeof bar.scrollIntoView === 'function') {
      bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  /* 2. 6-Scene Switching */
  function goToScene(index) {
    const target = Math.max(0, Math.min(totalScenes - 1, Number(index) || 0));
    if (target === 2 && currentScene === 2 && activeProgDetail) {
      closeProgramDetail(true, true);
      return;
    }
    if (target !== 2 && activeProgDetail) {
      closeProgramDetail(false, false);
    }
    if (target === 7 && currentScene === 7 && activeNewsId) {
      if (typeof closeNewsDetail === 'function') closeNewsDetail(true, true);
      return;
    }
    if (target !== 7 && activeNewsId) {
      if (typeof closeNewsDetail === 'function') closeNewsDetail(false, false);
    }

    currentScene = target;
    document.body.setAttribute('data-active-scene', String(target));

    const deskVideo = document.getElementById('inquiryDeskVideo');
    const deskSoundBtn = document.getElementById('toggleInquirySoundBtn');
    if (target !== 6 && deskVideo && !deskVideo.muted) {
      deskVideo.muted = true;
      if (deskSoundBtn) {
        deskSoundBtn.textContent = '🔇 소리 켜기';
        deskSoundBtn.setAttribute('aria-pressed', 'false');
      }
    }

    document.querySelectorAll('.scene-panel').forEach((panel) => {
      panel.classList.toggle('active', Number(panel.dataset.scene) === target);
    });
    document.querySelectorAll('.desktop-tabs > .tab-btn, .desktop-tabs .nav-dropdown-item > .tab-btn').forEach((btn) => {
      const groupAttr = btn.getAttribute('data-nav-scenes');
      let isMatch = false;
      if (groupAttr) {
        const scenes = groupAttr.split(',').map((n) => Number(n.trim()));
        isMatch = scenes.includes(target);
      } else if (btn.hasAttribute('data-scene-tab')) {
        isMatch = Number(btn.dataset.sceneTab) === target;
      }
      btn.classList.toggle('active', isMatch);
      if (isMatch && isMobileViewport() && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
    document.querySelectorAll('.mobile-bottom-nav [data-scene-tab]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.sceneTab) === target);
    });

    if (target === 6 && deskVideo) {
      requestAnimationFrame(() => {
        if (deskVideo.readyState === 0) {
          try { deskVideo.load(); } catch (_) {}
        }
        const p = deskVideo.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            deskVideo.muted = true;
            deskVideo.play().catch(() => {});
          });
        }
      });
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    syncNavHistory('push');
  }

  document.querySelectorAll('[data-scene-tab]').forEach((btn) => {
    btn.addEventListener('click', () => goToScene(btn.dataset.sceneTab));
  });
  document.querySelectorAll('[data-goto-scene]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (isEditing && e.target.closest('[data-edit-key]')) return;
      goToScene(btn.dataset.gotoScene);
    });
  });

  /* 2-1. 다른 화면(모집 게시판 · 신청 화면)에서 상세페이지로 바로 들어오기
     예) index.html?prog=prog-1  → 교육 화면의 부지런한 글쓰기 상세
         index.html?scene=1      → 1:1 비즈니스 컨설팅 화면 */
  const initialPolicyParam = (() => {
    try { return new URLSearchParams(window.location.search).get('policy'); } catch (_) { return null; }
  })();

  const initialNewsParam = (() => {
    try { return new URLSearchParams(window.location.search).get('news'); } catch (_) { return null; }
  })();

  (function openFromAddress() {
    try {
      const params = new URLSearchParams(window.location.search);
      const prog = params.get('prog');
      const scene = params.get('scene');
      const newsParam = params.get('news');
      if (newsParam) {
        goToScene(7);
      } else if (prog && /^prog-\d+$/.test(prog) && document.querySelector(`[data-prog-detail="${prog}"]`)) {
        goToScene(2);
        openProgramDetail(prog, false);
      } else if (scene !== null && /^\d+$/.test(scene)) {
        goToScene(scene);
      }
    } catch (err) { /* 주소 해석 실패 시 첫 화면 유지 */ }
  })();
  isHistorySyncReady = true;
  syncNavHistory('replace');
  if (initialPolicyParam === 'terms' || initialPolicyParam === 'privacy' || initialPolicyParam === 'refund') {
    openLegalPolicyModal(initialPolicyParam);
  }

  window.addEventListener('popstate', (e) => {
    if (isAnyModalOpen()) {
      syncBookPopupEditsToRecord();
      [inquiryModal, inquiryFaqModal, paymentGuideModal, bookDetailModal, noticeMiniModal, pilsaLightboxModal, ownerModal, adminModal, legalPolicyModal].forEach((m) => {
        if (m) m.classList.remove('open');
      });
      syncBodyModalLock();
    }
    const st = e.state;
    if (!st || !st.sarahillNav) return;
    isRestoringHistory = true;
    try {
      const targetScene = Math.max(0, Math.min(totalScenes - 1, Number(st.scene) || 0));
      if (currentScene !== targetScene) {
        goToScene(targetScene);
      }
      if (targetScene === 2 && st.prog && document.querySelector(`[data-prog-detail="${st.prog}"]`)) {
        openProgramDetail(st.prog, true);
      } else if (activeProgDetail) {
        closeProgramDetail(true, false);
      }
      if (targetScene === 7 && st.news && typeof openNewsDetail === 'function') {
        openNewsDetail(st.news, true, false);
      } else if (activeNewsId && typeof closeNewsDetail === 'function') {
        closeNewsDetail(true, false);
      }
    } finally {
      isRestoringHistory = false;
    }
  });

  document.querySelectorAll('input[type="tel"], #inqContact').forEach((telInp) => {
    telInp.addEventListener('input', () => {
      if (window.SARAHILL_DATA && typeof window.SARAHILL_DATA.formatPhoneKR === 'function') {
        const formatted = window.SARAHILL_DATA.formatPhoneKR(telInp.value);
        if (telInp.value !== formatted) telInp.value = formatted;
      }
    });
  });

  /* 3. Universal Two-Step Application Popup Modal (STEP 1 Form -> STEP 2 Deposit Guide) */
  const inqServiceSelect = document.getElementById('inqService');
  const inqConsultTopicSelect = document.getElementById('inqConsultTopic');
  const consultingExtraFields = document.getElementById('consultingExtraFields');
  const consultingMemoGuide = document.getElementById('consultingMemoGuide');
  const inqScheduleInput = document.getElementById('inqSchedule');
  const inqScheduleLabel = document.getElementById('inqScheduleLabel');
  const inqSnsInput = document.getElementById('inqSns');
  const inqSnsLabel = document.getElementById('inqSnsLabel');
  const inqMemoInput = document.getElementById('inqMemo');
  const inqMemoLabel = document.getElementById('inqMemoLabel');
  const inquirySelectedBadge = document.getElementById('inquirySelectedBadge');
  const closeInquiryModalBtn = document.getElementById('closeInquiryModalBtn');

  function isConsultingService(val) {
    return Boolean(val && val.includes('1:1 비즈니스 컨설팅'));
  }

  function updateInquiryFormMode() {
    if (!inqServiceSelect) return;
    const val = inqServiceSelect.value || '상담 · 수강 신청';
    const isConsulting = isConsultingService(val);

    if (inquirySelectedBadge) {
      inquirySelectedBadge.textContent = `STEP 1 · 선택 과정: ${val}`;
    }
    if (consultingExtraFields) {
      consultingExtraFields.hidden = !isConsulting;
    }
    if (consultingMemoGuide) {
      consultingMemoGuide.hidden = !isConsulting;
    }
    if (isConsulting) {
      if (inqScheduleLabel) inqScheduleLabel.textContent = '4. 미팅 가능한 요일과 시간대 (2가지 정도) *';
      if (inqScheduleInput) {
        inqScheduleInput.required = true;
        inqScheduleInput.placeholder = '예: 화요일 오후 2시 / 목요일 오전 10시';
      }
      if (inqSnsLabel) inqSnsLabel.textContent = '5. 미팅 전 살펴볼 링크 · 자료 (선택)';
      if (inqSnsInput) inqSnsInput.placeholder = '예: 인스타그램 @계정, 블로그, 책 목차 등';
      if (inqMemoLabel) inqMemoLabel.textContent = '6. 현재 상황 · 가장 막히는 점 · 상담 후 원하는 결과 *';
      if (inqMemoInput) {
        inqMemoInput.placeholder = '현재 운영 중인 일이나 준비 중인 주제, 가장 막히는 고민, 추가로 원하는 도움을 자유롭게 적어주세요.';
      }
    } else {
      if (inqScheduleLabel) inqScheduleLabel.textContent = '4. 희망 일정 · 기수 문의';
      if (inqScheduleInput) {
        inqScheduleInput.required = false;
        inqScheduleInput.placeholder = '예: 다음 기수 오픈 알림 희망 / 평일 저녁 선호';
      }
      if (inqSnsLabel) inqSnsLabel.textContent = '5. SNS 계정 · 참고 링크 (선택)';
      if (inqSnsInput) inqSnsInput.placeholder = '예: @계정 또는 블로그 주소';
      if (inqMemoLabel) inqMemoLabel.textContent = '6. 궁금한 점 · 신청 메모 *';
      if (inqMemoInput) {
        inqMemoInput.placeholder = '수강 또는 출판과 관련하여 궁금한 점이나 현재 상황을 편하게 적어주세요.';
      }
    }
  }

  function openInquiryModal(serviceValue, consultTopicValue) {
    if (!inquiryModal) return;
    if (inqServiceSelect && serviceValue) {
      let matched = false;
      Array.from(inqServiceSelect.options).forEach((opt) => {
        if (opt.value === serviceValue) {
          inqServiceSelect.value = serviceValue;
          matched = true;
        }
      });
      if (!matched) {
        const firstMatch = Array.from(inqServiceSelect.options).find((opt) =>
          opt.value.includes(serviceValue.split('(')[0].trim())
        );
        if (firstMatch) inqServiceSelect.value = firstMatch.value;
      }
    }
    if (inqConsultTopicSelect && consultTopicValue) {
      Array.from(inqConsultTopicSelect.options).forEach((opt) => {
        if (opt.value === consultTopicValue) {
          inqConsultTopicSelect.value = consultTopicValue;
        }
      });
    }
    updateInquiryFormMode();
    inquiryModal.classList.add('open');
    syncBodyModalLock();
  }

  function closeInquiryModal() {
    if (!inquiryModal) return;
    inquiryModal.classList.remove('open');
    syncBodyModalLock();
  }

  if (inqServiceSelect) {
    inqServiceSelect.addEventListener('change', updateInquiryFormMode);
  }
  if (closeInquiryModalBtn) {
    closeInquiryModalBtn.addEventListener('click', closeInquiryModal);
  }

  document.querySelectorAll('[data-open-inquiry]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isEditing && e.target.closest('[data-edit-key]')) return;
      const svc = btn.getAttribute('data-open-inquiry');
      const topic = btn.getAttribute('data-consult-topic') || '';
      openInquiryModal(svc, topic);
    });
  });

  // Keyboard Left/Right Arrow Navigation (기본 0~6 코너 순환 · 소식 본문 열람 중에는 보호)
  document.addEventListener('keydown', (e) => {
    if (isEditing || isAnyModalOpen() || currentScene === 7) return;
    const tag = (e.target && e.target.tagName) || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || (e.target && e.target.isContentEditable)) return;
    const mainScenes = 7;
    if (e.key === 'ArrowRight') goToScene((currentScene + 1) % mainScenes);
    if (e.key === 'ArrowLeft') goToScene((currentScene - 1 + mainScenes) % mainScenes);
  });

  // Mobile Horizontal Touch Swipe (ignores horizontal tab scrollbars, open modals & news reader)
  let touchStartX = 0;
  let touchStartY = 0;
  let ignoreSwipe = false;
  const stage = document.getElementById('stageWrap');
  if (stage) {
    stage.addEventListener('touchstart', (e) => {
      if (isEditing || isAnyModalOpen() || currentScene === 7 || !e.touches || !e.touches[0]) return;
      ignoreSwipe = Boolean(e.target.closest('.prog-quick-tabs, .filter-pills, .news-cat-pills'));
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    stage.addEventListener('touchend', (e) => {
      if (ignoreSwipe || isEditing || isAnyModalOpen() || currentScene === 7 || !e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.7) {
        if (dx < 0 && currentScene < 6) goToScene(currentScene + 1);
        if (dx > 0 && currentScene > 0) goToScene(currentScene - 1);
      }
    }, { passive: true });
  }

  /* 4. 0.7s (700ms) Fixed Visual Preload & Detail Hero Reel Policy */
  const preloadImages = [
    'assets/author-sara-profile-bright.png',
    'assets/sarahill-scene1-book-pen-bg.jpg',
    'assets/sarahill-before-after.jpg',
    'assets/sarahill-consult-desk.jpg',
    'assets/sarahill-consult-roadmap.jpg',
    'assets/sarahill-hero-atelier-1.jpg',
    'assets/sarahill-hero-atelier-2.jpg',
    'assets/sarahill-prog-pilsa.jpg',
    'assets/sarahill-prog-digital.jpg',
    'assets/sarahill-prog-lecture.jpg',
    'assets/sarahill-macro-nib.jpg',
    'assets/sarahill-macro-spine.jpg'
  ];
  preloadImages.forEach((src) => {
    const img = new Image();
    img.src = src;
  });

  document.querySelectorAll('.pd-mist-frame[data-reel-images]').forEach((frame) => {
    const mainImg = frame.querySelector('.pd-main-img');
    const list = (frame.getAttribute('data-reel-images') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!mainImg || list.length < 2) return;

    let idx = 0;
    let timer = null;

    function startReel() {
      if (timer) return;
      timer = setInterval(() => {
        idx = (idx + 1) % list.length;
        mainImg.src = list[idx];
      }, REEL_INTERVAL_MS);
    }

    function stopReel() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      idx = 0;
      mainImg.src = list[0];
    }

    frame.addEventListener('mouseenter', startReel);
    frame.addEventListener('mouseleave', stopReel);
    frame.addEventListener('touchstart', () => {
      idx = (idx + 1) % list.length;
      mainImg.src = list[idx];
    }, { passive: true });
  });

  /* 5. Large Font Step Toggle (가+ 큰글씨) */
  const fontStepBtn = document.getElementById('fontStepBtn');
  const fontStepLabel = document.getElementById('fontStepLabel');
  let fontStep = 0;
  if (fontStepBtn) {
    fontStepBtn.addEventListener('click', () => {
      fontStep = (fontStep + 1) % 3;
      document.documentElement.setAttribute('data-font-step', String(fontStep));
      fontStepBtn.classList.toggle('active', fontStep > 0);
      const names = ['큰글씨', '한 단계 크게 ✓', '두 단계 크게 ✓'];
      if (fontStepLabel) fontStepLabel.textContent = names[fontStep];
      showToast(fontStep === 0 ? '기본 글자 크기로 돌아왔습니다.' : `글자 크기를 ${fontStep}단계 키웠습니다.`);
    });
  }

  /* 6. Smart Business Card Full-Surface 3D Flip & .vcf Contact Download */
  const bizcardInner = document.getElementById('bizcardInner');
  if (bizcardInner) {
    bizcardInner.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      if (isEditing && !e.target.closest('.bizcard-flip-cue')) {
        if (e.target.closest('[data-edit-key]')) return;
      }
      bizcardInner.classList.toggle('is-flipped');
    });
    bizcardInner.addEventListener('keydown', (e) => {
      if (isEditing || e.target !== bizcardInner) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        bizcardInner.classList.toggle('is-flipped');
      }
    });
  }

  function getCurrentOwnerEmail() {
    const el = document.querySelector('.js-owner-email');
    return (el && el.textContent ? el.textContent.trim() : '') || 'contact@sarahill-edu.example';
  }

  const downloadVcfBtn = document.getElementById('downloadVcfBtn');
  if (downloadVcfBtn) {
    downloadVcfBtn.addEventListener('click', () => {
      const ownerEmail = getCurrentOwnerEmail();
      const vcf = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:강;사라;;;',
        'FN:강사라 (사라힐 SARAHILL · 진리북스 대표)',
        'ORG:사라힐 SARAHILL / 진리북스',
        'TITLE:대표 · 출간 작가 · 책쓰기 교육 및 코칭',
        'TEL;TYPE=CELL:010-0000-0000',
        `EMAIL;TYPE=INTERNET:${ownerEmail}`,
        'URL:https://www.instagram.com/sarahill_mindset?obrf=djk5dXRxN2xpZnB4',
        'NOTE:글쓰기·책쓰기 교육, 1:1 비즈니스 컨설팅, 진리북스 출판',
        'END:VCARD'
      ].join('\r\n');

      const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '사라힐_강사라대표_명함.vcf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('강사라 대표님 연락처(.vcf) 파일을 저장했습니다.');
    });
  }

  /* 7. Program Category Filter (Scene 03 List View) */
  let currentProgFilter = 'all';
  let hasLiveSpecialCohorts = false;
  document.querySelectorAll('[data-prog-filter]').forEach((pill) => {
    pill.addEventListener('click', () => {
      const cat = pill.getAttribute('data-prog-filter') || 'all';
      currentProgFilter = cat;
      document.querySelectorAll('[data-prog-filter]').forEach((p) => p.classList.toggle('active', p === pill));
      document.querySelectorAll('#programCardsGrid .program-card').forEach((card) => {
        const match = cat === 'all' || card.getAttribute('data-prog-cat') === cat;
        card.style.display = match ? '' : 'none';
      });
      const specialWrap = document.getElementById('liveSpecialCohortsWrap');
      if (specialWrap) {
        specialWrap.hidden = !(hasLiveSpecialCohorts && currentProgFilter === 'all');
      }
    });
  });

  /* 8. FAQ Accordion (Scene 05) */
  document.querySelectorAll('.faq-q').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (isEditing && e.target.closest('[data-edit-key]')) {
        const parentItem = btn.closest('.faq-item');
        if (parentItem && !parentItem.classList.contains('open')) {
          parentItem.classList.add('open');
        }
        return;
      }
      const item = btn.closest('.faq-item');
      if (item) item.classList.toggle('open');
    });
  });

  /* 9. Two-Step Application Flow: STEP 1 Submit -> STEP 2 Bank Deposit Guide & SMS/Email Send */
  const payStepBadge = document.getElementById('payStepBadge');
  const payModalHeading = document.getElementById('payModalHeading');
  const payModalLead = document.getElementById('payModalLead');
  const paySummaryApplicant = document.getElementById('paySummaryApplicant');
  const payModalCourse = document.getElementById('payModalCourse');
  const payModalAmount = document.getElementById('payModalAmount');
  const payBankDepositBlock = document.getElementById('payBankDepositBlock');
  const payCustomQuoteBlock = document.getElementById('payCustomQuoteBlock');
  const copyBankAccountBtn = document.getElementById('copyBankAccountBtn');
  const paySendSmsBtn = document.getElementById('paySendSmsBtn');
  const paySendEmailBtn = document.getElementById('paySendEmailBtn');
  const closePaymentModalBtn = document.getElementById('closePaymentModalBtn');
  const backToStep1ModalBtn = document.getElementById('backToStep1ModalBtn');

  function getLiveConsultingPriceText() {
    const el = document.querySelector('.js-price-consulting');
    return (el && el.textContent ? el.textContent.trim() : '') || '170,000원';
  }

  function resolveCourseDepositInfo(serviceStr) {
    if (isConsultingService(serviceStr)) {
      const p = getLiveConsultingPriceText();
      return {
        isPriced: true,
        amountLabel: `${p} (정가 198,000원 → 특별 혜택가)`
      };
    }
    const priceMatch = (serviceStr || '').match(/([0-9]{1,3}(?:,[0-9]{3})*\s*원)/);
    if (priceMatch && priceMatch[1]) {
      return {
        isPriced: true,
        amountLabel: priceMatch[1].trim()
      };
    }
    return {
      isPriced: false,
      amountLabel: '개별 상담 후 맞춤 안내'
    };
  }

  function buildInquiryBody() {
    const name = (document.getElementById('inqName').value || '').trim();
    const contact = (document.getElementById('inqContact').value || '').trim();
    const service = (document.getElementById('inqService').value || '').trim();
    const schedule = (document.getElementById('inqSchedule').value || '미기재').trim();
    const sns = (document.getElementById('inqSns').value || '미기재').trim();
    const memo = (document.getElementById('inqMemo').value || '').trim();
    const isConsulting = isConsultingService(service);
    const topic = inqConsultTopicSelect ? (inqConsultTopicSelect.value || '').trim() : '';
    const checkedMeeting = document.querySelector('input[name="inqMeetingType"]:checked');
    const meetingType = checkedMeeting ? checkedMeeting.value : '줌(Zoom) 컨설팅 60분';
    const depositInfo = resolveCourseDepositInfo(service);

    const lines = isConsulting
      ? [
          '[사라힐 1:1 사업·콘텐츠·출판 컨설팅 신청서]',
          `1. 성함/상호: ${name}`,
          `2. 연락처: ${contact}`,
          `3. 신청 과정: ${service}`,
          `4. 가장 먼저 다룰 주제: ${topic}`,
          `5. 희망 미팅 방식: ${meetingType}`,
          `6. 가능 요일·시간대: ${schedule}`,
          `7. 참고 링크·자료: ${sns || '미기재'}`,
          `8. 현재 상황 및 상담 메모:\n${memo}`,
          `9. 안내 금액: ${depositInfo.amountLabel} (개인정보 수집·이용 동의 완료)`
        ]
      : [
          '[사라힐 홈페이지 교육 · 출판 상담 신청서]',
          `1. 성함/상호: ${name}`,
          `2. 연락처: ${contact}`,
          `3. 희망 과정: ${service}`,
          `4. 희망 일정/기수: ${schedule || '미기재'}`,
          `5. SNS/참고 링크: ${sns || '미기재'}`,
          `6. 신청 메모:\n${memo}`,
          '7. 개인정보 수집·이용 동의: 확인 완료'
        ];

    return {
      name,
      contact,
      service,
      isConsulting,
      topic,
      meetingType,
      depositInfo,
      body: lines.join('\n')
    };
  }

  function openPaymentGuideModal(data) {
    if (!paymentGuideModal || !data) return;
    lastSubmittedInquiry = data;

    if (paySummaryApplicant) {
      paySummaryApplicant.textContent = `${data.name} (${data.contact})`;
    }
    if (payModalCourse) {
      payModalCourse.textContent = data.isConsulting
        ? `${data.service} · ${data.meetingType}`
        : data.service;
    }

    if (data.depositInfo.isPriced) {
      if (payStepBadge) payStepBadge.textContent = 'STEP 2 · 신청서 작성 완료 & 입금 안내';
      if (payModalHeading) payModalHeading.textContent = '입금 안내 및 신청서 최종 전달';
      if (payModalLead) {
        payModalLead.textContent =
          '작성하신 신청서 내용이 기기에 자동 복사되었습니다. 아래 계좌로 비용을 입금하신 뒤, 편하신 단추(문자 또는 이메일)를 눌러 신청서를 보내주시면 접수가 완료됩니다.';
      }
      if (payBankDepositBlock) payBankDepositBlock.hidden = false;
      if (payCustomQuoteBlock) payCustomQuoteBlock.hidden = true;
      if (payModalAmount) payModalAmount.textContent = data.depositInfo.amountLabel;
      if (paySendSmsBtn) paySendSmsBtn.textContent = '💬 입금했어요 · 문자 메시지로 신청서 보내기';
    } else {
      if (payStepBadge) payStepBadge.textContent = 'STEP 2 · 맞춤 상담 신청서 작성 완료';
      if (payModalHeading) payModalHeading.textContent = '신청서 최종 전달 안내';
      if (payModalLead) {
        payModalLead.textContent =
          '작성하신 신청서 내용이 기기에 자동 복사되었습니다. 아래 편하신 단추(문자 또는 이메일)를 눌러 강사라 대표님께 신청 내용을 보내주시면 검토 후 연락드립니다.';
      }
      if (payBankDepositBlock) payBankDepositBlock.hidden = true;
      if (payCustomQuoteBlock) payCustomQuoteBlock.hidden = false;
      if (paySendSmsBtn) paySendSmsBtn.textContent = '💬 문자 메시지로 상담 신청서 보내기';
    }

    paymentGuideModal.classList.add('open');
    syncBodyModalLock();
  }

  function closePaymentGuideModal() {
    if (!paymentGuideModal) return;
    paymentGuideModal.classList.remove('open');
    syncBodyModalLock();
  }

  const inquiryForm = document.getElementById('sarahillInquiryForm');
  if (inquiryForm) {
    inquiryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = buildInquiryBody();
      copyTextSafe(data.body);

      // 관리자 화면(신청자 탭)에도 자동 기록되도록 공용 저장소에 동시 전달
      try {
        const D = window.SARAHILL_DATA;
        if (D && D.submitApplicationCloud) {
          const scheduleVal = (document.getElementById('inqSchedule')?.value || '').trim();
          const snsVal = (document.getElementById('inqSns')?.value || '').trim();
          const memoVal = (document.getElementById('inqMemo')?.value || '').trim();
          const ansMap = {
            name: String(data.name || '문의자').slice(0, 100),
            phone: String(data.contact || '').slice(0, 40)
          };
          if (scheduleVal) ansMap['희망 일정'] = scheduleVal.slice(0, 200);
          if (snsVal) ansMap['참고 링크'] = snsVal.slice(0, 200);
          if (data.isConsulting && data.topic) ansMap['상담 주제'] = String(data.topic).slice(0, 200);
          if (data.isConsulting && data.meetingType) ansMap['미팅 방식'] = String(data.meetingType).slice(0, 100);
          if (memoVal) ansMap['상담 메모'] = memoVal.slice(0, 1500);
          D.submitApplicationCloud({
            id: 'A' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            cohortId: data.isConsulting ? 'consult' : 'inquiry',
            cohortTitle: String(data.service || '홈페이지 빠른 문의').slice(0, 200),
            type: 'application',
            payMethod: data.depositInfo && data.depositInfo.isPriced ? 'bank' : 'none',
            payStatus: data.depositInfo && data.depositInfo.isPriced ? '입금대기' : '신청접수',
            from: 'homepage-modal',
            createdAt: new Date().toISOString(),
            answers: ansMap
          }, false).catch(() => {});

          if (D.canSendOwnerEmail && D.canSendOwnerEmail() && D.sendOwnerNotifyEmail) {
            const pairs = Object.keys(ansMap).map(k => ({
              label: k === 'name' ? '이름' : (k === 'phone' ? '연락처' : k),
              value: String(ansMap[k] || '')
            }));
            D.sendOwnerNotifyEmail({
              isNotify: false,
              cohortTitle: String(data.service || '홈페이지 빠른 문의'),
              applicantName: String(data.name || '문의자'),
              applicantPhone: String(data.contact || '-'),
              applicantEmail: '-',
              payStatusLine: data.depositInfo && data.depositInfo.isPriced ? '입금대기 (계좌입금)' : '신청접수',
              submittedAt: new Date().toLocaleString('ko-KR'),
              answerPairs: pairs
            }).catch(() => {});
          }
        }
      } catch (_) {}

      closeInquiryModal();
      openPaymentGuideModal(data);
      showToast(
        data.depositInfo.isPriced
          ? '1단계 작성 완료! 입금 계좌 안내 창이 열렸습니다.'
          : '작성 완료! 문자 또는 이메일로 신청서를 전달해 주세요.'
      );
    });
  }

  if (copyBankAccountBtn) {
    copyBankAccountBtn.addEventListener('click', () => {
      copyTextSafe(BANK_ACCOUNT_COPY_TEXT);
      showToast('입금 계좌(기업은행 000-000000-00-000 강사라)가 복사되었습니다.');
    });
  }

  if (paySendSmsBtn) {
    paySendSmsBtn.addEventListener('click', () => {
      const data = lastSubmittedInquiry || buildInquiryBody();
      const suffix = data.depositInfo && data.depositInfo.isPriced
        ? '\n\n✓ 안내 계좌(기업은행 강사라) 입금 완료 / 확인 부탁드립니다.'
        : '';
      const fullTxt = `${data.body}${suffix}`;
      copyTextSafe(fullTxt);
      const smsBody = encodeURIComponent(fullTxt);
      closePaymentGuideModal();
      window.location.href = `sms:010-0000-0000?body=${smsBody}`;
    });
  }

  let lastQuickMailSentAt = 0;
  if (paySendEmailBtn) {
    paySendEmailBtn.addEventListener('click', async () => {
      const data = lastSubmittedInquiry || buildInquiryBody();
      const D = window.SARAHILL_DATA;
      const ownerEmail = getCurrentOwnerEmail();
      const suffix = data.depositInfo && data.depositInfo.isPriced
        ? '\n\n✓ 안내 계좌(기업은행 강사라) 입금 확인 부탁드립니다.'
        : '';
      const fullTxt = `${data.body}${suffix}`;
      copyTextSafe(fullTxt);

      if (D && D.canSendOwnerEmail && D.canSendOwnerEmail() && D.sendOwnerNotifyEmail) {
        if (Date.now() - lastQuickMailSentAt < 15000) {
          showToast('이미 대표님 메일함으로 신청서를 보내드렸습니다 ✓');
          return;
        }
        const origLabel = paySendEmailBtn.textContent;
        paySendEmailBtn.disabled = true;
        paySendEmailBtn.textContent = '📨 메일 보내는 중…';
        try {
          const res = await D.sendOwnerNotifyEmail({
            isNotify: false,
            cohortTitle: String(data.service || '홈페이지 빠른 문의'),
            applicantName: String(data.name || '문의자'),
            applicantPhone: String(data.contact || '-'),
            applicantEmail: '-',
            payStatusLine: data.depositInfo && data.depositInfo.isPriced ? '입금 확인 요청' : '상담 문의',
            submittedAt: new Date().toLocaleString('ko-KR'),
            answerPairs: [{ label: '신청 내용 전문', value: fullTxt }]
          });
          if (res && res.ok) {
            lastQuickMailSentAt = Date.now();
            closePaymentGuideModal();
            showToast('메일 앱 없이 대표님 이메일로 신청서가 바로 발송되었습니다 ✓');
            return;
          }
        } catch (_) {
          // 자동 발송 실패 시 기존 메일 연결로 안전하게 이어짐
        } finally {
          paySendEmailBtn.disabled = false;
          paySendEmailBtn.textContent = origLabel;
        }
      }

      const subject = encodeURIComponent(`[사라힐 신청서] ${data.name}님 — ${data.service}`);
      const body = encodeURIComponent(fullTxt);
      closePaymentGuideModal();
      showToast('신청서 내용이 복사되었으며 이메일 창으로 연결됩니다.');
      window.location.href = `mailto:${ownerEmail}?subject=${subject}&body=${body}`;
    });
  }

  if (closePaymentModalBtn) {
    closePaymentModalBtn.addEventListener('click', closePaymentGuideModal);
  }
  if (backToStep1ModalBtn) {
    backToStep1ModalBtn.addEventListener('click', () => {
      closePaymentGuideModal();
      if (inquiryModal) {
        inquiryModal.classList.add('open');
        syncBodyModalLock();
      }
    });
  }

  /* 10. Direct In-Page Inline Text Editing Mode (수정모드 — 모든 상세페이지 연동) */
  const EDITABLE_SELECTORS = [
    '#editable-notice',
    '.bizcard-org-badge',
    '.bizcard-role',
    '.roadmap-title',
    '.roadmap-step-list li span:last-child',
    '.career-chip',
    '.js-owner-email',
    '.js-price-consulting',
    '.hero-eyebrow',
    '#editable-hero-title',
    '#editable-hero-sub',
    '.hero-epigraph',
    '#editable-greeting',
    '.poster-speech-pill',
    '.poster-main-title',
    '.poster-target-line',
    '.poster-quote',
    '.sangse-h3',
    '.sangse-sublead',
    '.chat-role-tag',
    '.chat-bubble-txt',
    '.ba-stage-kicker',
    '.ba-stage-title',
    '.capsule-before',
    '.capsule-after',
    '.c-photo-tag',
    '.c-photo-title',
    '.c-photo-desc',
    '.ct-title',
    '.ct-desc',
    '.worry-box-title',
    '.worry-box-sub',
    '.c-step-pill',
    '.c-step-title',
    '.c-step-desc',
    '.outcome-h4',
    '.outcome-title',
    '.outcome-desc',
    '.compare-head-title',
    '.compare-list li',
    '.mini-faq-heading',
    '.loupe-banner-copy strong',
    '.loupe-banner-copy p',
    '.checkout-title',
    '.checkout-sub',
    '.checkout-trust-pill',
    '.price-origin-strike',
    '.checkout-price-val',
    '.section-title',
    '.section-sub-hint',
    '.prog-cat',
    '.prog-title',
    '.prog-hook',
    '.prog-desc',
    '.prog-points li',
    '.prog-duration',
    '.prog-price',
    '.pd-kicker',
    '.pd-h1',
    '.pd-lead',
    '.pd-kpi-box strong',
    '.pd-kpi-box span',
    '.pd-loupe-badge strong',
    '.pd-loupe-badge span',
    '.pd-ba-box > strong',
    '.pd-ba-box ul li',
    '.pd-point-card strong',
    '.pd-point-card p',
    '.pd-slot-body',
    '.pub-track-badge',
    '.pub-track-title',
    '.pub-track-desc',
    '.pub-track-list li',
    '.pub-track-cond',
    '.pub-step-card strong',
    '.pub-step-card p',
    '.legal-footnote',
    '.bm-rec-badge',
    '.book-title',
    '.book-sub',
    '.book-desc',
    '.review-slot-card h4',
    '.review-slot-card p',
    '.faq-q > span:first-child',
    '.faq-a',
    '.direct-hub-sub',
    '.pd-field-h4',
    '.pd-field-sub',
    '.pd-field-title',
    '.pd-field-desc'
  ].join(', ');

  const editableNodes = [];
  const originalHTMLMap = {};
  const liveBaselineHTMLMap = {};
  let sessionSnapshotMap = {};

  function sanitizeHeroExclamation(map) {
    if (map && typeof map === 'object' && typeof map['id_editable-hero-title'] === 'string') {
      map['id_editable-hero-title'] = map['id_editable-hero-title']
        .replace(/연결하세요!{2,}(?:&nbsp;|\s)*/g, '연결하세요!');
    }
    return map;
  }

  function getSavedInlineMap() {
    try {
      const D = window.SARAHILL_DATA;
      const cloudSaved = D && typeof D.getInlineEdits === 'function' ? D.getInlineEdits() : null;
      if (cloudSaved && typeof cloudSaved === 'object') return sanitizeHeroExclamation(cloudSaved);
      const raw = localStorage.getItem(INLINE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed && typeof parsed === 'object') ? sanitizeHeroExclamation(parsed) : {};
    } catch (_) {
      return {};
    }
  }

  function isNodeOrAncestorManuallyEdited(el) {
    if (!el) return false;
    const saved = getSavedInlineMap();
    const target = el.hasAttribute('data-edit-key') ? el : (el.parentElement && el.parentElement.closest('[data-edit-key]'));
    if (!target) return false;
    const key = target.getAttribute('data-edit-key');
    return Boolean(key && saved && Object.prototype.hasOwnProperty.call(saved, key));
  }

  function updateLiveSyncedText(el, nextText) {
    if (!el || isEditing || isNodeOrAncestorManuallyEdited(el)) return;
    el.textContent = nextText;
    const target = el.hasAttribute('data-edit-key') ? el : (el.parentElement && el.parentElement.closest('[data-edit-key]'));
    if (target) {
      const key = target.getAttribute('data-edit-key');
      if (key) liveBaselineHTMLMap[key] = target.innerHTML;
    }
  }

  function restoreLiveSyncedOriginal(el) {
    if (!el || isEditing || isNodeOrAncestorManuallyEdited(el)) return;
    const target = el.hasAttribute('data-edit-key') ? el : (el.parentElement && el.parentElement.closest('[data-edit-key]'));
    if (!target) return;
    const key = target.getAttribute('data-edit-key');
    if (key && Object.prototype.hasOwnProperty.call(originalHTMLMap, key)) {
      target.innerHTML = originalHTMLMap[key];
      liveBaselineHTMLMap[key] = target.innerHTML;
    }
  }

  function initEditableRegistry() {
    const candidates = Array.from(document.querySelectorAll(EDITABLE_SELECTORS));
    let idx = 0;
    candidates.forEach((el) => {
      if (el.parentElement && el.parentElement.closest('[data-edit-key]')) return;
      const key = el.id ? `id_${el.id}` : `ed_${idx++}`;
      el.setAttribute('data-edit-key', key);
      editableNodes.push(el);
      originalHTMLMap[key] = el.innerHTML;
      liveBaselineHTMLMap[key] = el.innerHTML;

      if (el.classList.contains('js-owner-email')) {
        el.addEventListener('input', () => {
          const val = el.textContent.trim();
          document.querySelectorAll('.js-owner-email').forEach((peer) => {
            if (peer !== el) peer.textContent = val;
          });
          const mailLink = document.getElementById('directMailLink');
          if (mailLink && val) mailLink.href = `mailto:${val}`;
        });
      }
      if (el.classList.contains('js-price-consulting')) {
        el.addEventListener('input', () => {
          const val = el.textContent.trim();
          document.querySelectorAll('.js-price-consulting').forEach((peer) => {
            if (peer !== el) peer.textContent = val;
          });
        });
      }
    });
  }

  function sanitizeEditableHTML(rawHtml) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(rawHtml == null ? '' : rawHtml);
    tpl.content.querySelectorAll('script, iframe, object, embed, link, meta, style, svg, math, form, base, applet').forEach((n) => n.remove());
    tpl.content.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((attr) => {
        const nm = attr.name.toLowerCase();
        const val = String(attr.value || '').trim();
        if (
          nm.startsWith('on') ||
          nm === 'srcdoc' ||
          nm === 'formaction' ||
          nm === 'xlink:href' ||
          ((nm === 'href' || nm === 'src' || nm === 'action' || nm === 'srcset') && /^[\u0000-\u001F\s]*(javascript|vbscript|data):/i.test(val))
        ) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return tpl.innerHTML;
  }

  function applySavedInlineEdits() {
    try {
      const D = window.SARAHILL_DATA;
      const cloudSaved = D && typeof D.getInlineEdits === 'function' ? D.getInlineEdits() : null;
      const rawV3 = localStorage.getItem(INLINE_STORAGE_KEY);
      const saved = (cloudSaved && typeof cloudSaved === 'object')
        ? cloudSaved
        : (rawV3 ? JSON.parse(rawV3) : null);
      if (saved && typeof saved === 'object') {
        editableNodes.forEach((el) => {
          const key = el.getAttribute('data-edit-key');
          if (Object.prototype.hasOwnProperty.call(saved, key)) {
            el.innerHTML = sanitizeEditableHTML(saved[key]);
            liveBaselineHTMLMap[key] = el.innerHTML;
          } else if (key !== 'id_editable-notice' && Object.prototype.hasOwnProperty.call(originalHTMLMap, key)) {
            el.innerHTML = originalHTMLMap[key];
            liveBaselineHTMLMap[key] = originalHTMLMap[key];
          }
        });
      } else {
        const rawPrev = localStorage.getItem(PREV_STORAGE_KEY);
        if (rawPrev) {
          const prev = JSON.parse(rawPrev);
          ['id_editable-notice', 'id_editable-hero-title', 'id_editable-hero-sub', 'id_editable-greeting'].forEach((k) => {
            if (prev && prev[k]) {
              const node = document.querySelector(`[data-edit-key="${k}"]`);
              if (node) node.innerHTML = sanitizeEditableHTML(prev[k]);
            }
          });
        }
      }
      const mailLink = document.getElementById('directMailLink');
      if (mailLink) mailLink.href = `mailto:${getCurrentOwnerEmail()}`;
    } catch (_) {}
  }

  initEditableRegistry();
  applySavedInlineEdits();

  const toggleEditModeBtn = document.getElementById('toggleEditModeBtn');
  const inlineEditBar = document.getElementById('inlineEditBar');
  const ownerPinInput = document.getElementById('ownerPinInput');

  function captureCurrentSnapshot() {
    const snap = {};
    editableNodes.forEach((el) => {
      snap[el.getAttribute('data-edit-key')] = el.innerHTML;
    });
    return snap;
  }

  function enterInlineEditMode() {
    isEditing = true;
    sessionSnapshotMap = captureCurrentSnapshot();
    document.body.classList.add('is-inline-editing');
    if (inlineEditBar) inlineEditBar.classList.add('open');
    if (toggleEditModeBtn) {
      toggleEditModeBtn.classList.add('active');
      toggleEditModeBtn.textContent = '수정모드 켜짐';
    }
    editableNodes.forEach((el) => {
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'false');
    });
    showToast('수정모드가 켜졌습니다. 상세페이지 안의 글자도 직접 클릭해 수정할 수 있습니다.');
  }

  function exitInlineEditMode(revertToSnapshot) {
    if (revertToSnapshot) {
      editableNodes.forEach((el) => {
        const key = el.getAttribute('data-edit-key');
        if (Object.prototype.hasOwnProperty.call(sessionSnapshotMap, key)) {
          el.innerHTML = sessionSnapshotMap[key];
        }
      });
      const mailLink = document.getElementById('directMailLink');
      if (mailLink) mailLink.href = `mailto:${getCurrentOwnerEmail()}`;
    }
    isEditing = false;
    document.body.classList.remove('is-inline-editing');
    if (inlineEditBar) inlineEditBar.classList.remove('open');
    if (toggleEditModeBtn) {
      toggleEditModeBtn.classList.remove('active');
      toggleEditModeBtn.textContent = '수정모드';
    }
    editableNodes.forEach((el) => {
      el.removeAttribute('contenteditable');
    });
  }

  if (toggleEditModeBtn) {
    toggleEditModeBtn.addEventListener('click', () => {
      if (isEditing) {
        exitInlineEditMode(true);
        showToast('수정모드를 종료했습니다.');
        return;
      }
      if (sessionUnlocked) {
        enterInlineEditMode();
      } else if (ownerModal) {
        ownerModal.classList.add('open');
        syncBodyModalLock();
        if (ownerPinInput) {
          ownerPinInput.value = '';
          setTimeout(() => ownerPinInput.focus(), 60);
        }
      }
    });
  }

  async function verifyPinAndStart() {
    const pin = (ownerPinInput ? ownerPinInput.value : '').trim();
    if (!pin) {
      showToast('관리자 비밀번호를 입력해 주세요.');
      return;
    }
    const D = window.SARAHILL_DATA;
    if (!D || !D.loginAdmin) {
      showToast('인증 연결을 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    if (verifyPinBtn) {
      verifyPinBtn.disabled = true;
      verifyPinBtn.textContent = '확인 중…';
    }
    try {
      const res = await D.loginAdmin('owner', pin);
      if (res && res.ok) {
        sessionUnlocked = true;
        if (ownerPinInput) ownerPinInput.value = '';
        if (ownerModal) ownerModal.classList.remove('open');
        syncBodyModalLock();
        enterInlineEditMode();
      } else {
        showToast((res && res.message) || '비밀번호가 일치하지 않습니다. 다시 확인해 주세요.');
      }
    } catch (_) {
      showToast('비밀번호 확인 중 오류가 있었습니다. 다시 시도해 주세요.');
    } finally {
      if (verifyPinBtn) {
        verifyPinBtn.disabled = false;
        verifyPinBtn.textContent = '화면 직접 수정모드 켜기';
      }
    }
  }

  const verifyPinBtn = document.getElementById('verifyPinBtn');
  if (verifyPinBtn) verifyPinBtn.addEventListener('click', verifyPinAndStart);
  if (ownerPinInput) {
    ownerPinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        verifyPinAndStart();
      }
    });
  }

  const closeOwnerModalBtn = document.getElementById('closeOwnerModalBtn');
  if (closeOwnerModalBtn && ownerModal) {
    closeOwnerModalBtn.addEventListener('click', () => {
      ownerModal.classList.remove('open');
      syncBodyModalLock();
    });
  }

  const inlineFlipCardBtn = document.getElementById('inlineFlipCardBtn');
  if (inlineFlipCardBtn && bizcardInner) {
    inlineFlipCardBtn.addEventListener('click', () => {
      bizcardInner.classList.toggle('is-flipped');
    });
  }

  const saveInlineEditsBtn = document.getElementById('saveInlineEditsBtn');
  if (saveInlineEditsBtn) {
    saveInlineEditsBtn.addEventListener('click', () => {
      const prevSaved = getSavedInlineMap();
      const diffToSave = {};
      editableNodes.forEach((el) => {
        const key = el.getAttribute('data-edit-key');
        const wasManuallySaved = Boolean(prevSaved && Object.prototype.hasOwnProperty.call(prevSaved, key));
        const compareBase = wasManuallySaved
          ? originalHTMLMap[key]
          : (Object.prototype.hasOwnProperty.call(liveBaselineHTMLMap, key) ? liveBaselineHTMLMap[key] : originalHTMLMap[key]);
        if (el.innerHTML !== compareBase) {
          diffToSave[key] = el.innerHTML;
        }
      });
      try {
        localStorage.setItem(INLINE_STORAGE_KEY, JSON.stringify(diffToSave));
        const D = window.SARAHILL_DATA;
        const noticeNode = document.getElementById('editable-notice');
        if (D) {
          if (noticeNode && D.topBanner) {
            D.topBanner.text = noticeNode.textContent.trim();
          }
          if (D.saveInlineEditsCloud) {
            D.saveInlineEditsCloud(diffToSave).catch(() => {});
          } else {
            D.saveData();
          }
        }
      } catch (_) {}
      const mailLink = document.getElementById('directMailLink');
      if (mailLink) mailLink.href = `mailto:${getCurrentOwnerEmail()}`;
      exitInlineEditMode(false);
      showToast('수정한 본문 글자가 모든 기기 홈페이지에 저장되었습니다.');
    });
  }

  const resetInlineEditsBtn = document.getElementById('resetInlineEditsBtn');
  if (resetInlineEditsBtn) {
    resetInlineEditsBtn.addEventListener('click', () => {
      editableNodes.forEach((el) => {
        const key = el.getAttribute('data-edit-key');
        el.innerHTML = originalHTMLMap[key];
        liveBaselineHTMLMap[key] = originalHTMLMap[key];
      });
      try {
        localStorage.removeItem(INLINE_STORAGE_KEY);
        localStorage.removeItem(PREV_STORAGE_KEY);
        if (window.SARAHILL_DATA && window.SARAHILL_DATA.saveInlineEditsCloud) {
          window.SARAHILL_DATA.saveInlineEditsCloud({}).catch(() => {});
        }
      } catch (_) {}
      const mailLink = document.getElementById('directMailLink');
      if (mailLink) mailLink.href = `mailto:${getCurrentOwnerEmail()}`;
      isEditing = false;
      renderLiveProgramStatuses();
      isEditing = true;
      sessionSnapshotMap = captureCurrentSnapshot();
      showToast('모든 본문 문구가 처음 상태로 복원되었습니다.');
    });
  }

  const cancelInlineEditsBtn = document.getElementById('cancelInlineEditsBtn');
  if (cancelInlineEditsBtn) {
    cancelInlineEditsBtn.addEventListener('click', () => {
      exitInlineEditMode(true);
      showToast('저장하지 않고 수정모드를 종료했습니다.');
    });
  }

  /* 11. Admin Page Button */
  const openAdminBtn = document.getElementById('openAdminBtn');
  const closeAdminModalBtn = document.getElementById('closeAdminModalBtn');
  const confirmAdminModalBtn = document.getElementById('confirmAdminModalBtn');

  if (openAdminBtn) {
    openAdminBtn.addEventListener('click', () => {
      if (ADMIN_PAGE_URL) {
        window.open(ADMIN_PAGE_URL, '_blank', 'noopener');
        return;
      }
      if (adminModal) {
        adminModal.classList.add('open');
        syncBodyModalLock();
      }
    });
  }
  if (closeAdminModalBtn && adminModal) {
    closeAdminModalBtn.addEventListener('click', () => {
      adminModal.classList.remove('open');
      syncBodyModalLock();
    });
  }
  if (confirmAdminModalBtn && adminModal) {
    confirmAdminModalBtn.addEventListener('click', () => {
      adminModal.classList.remove('open');
      syncBodyModalLock();
    });
  }

  /* 12. Walnut Bookshelf Dynamic Render + Editorial Book Detail Popup (Scene 05) */
  const closeBookModalBtn = document.getElementById('closeBookModalBtn');
  const bmBadge = document.getElementById('bmBadge');
  const bmPubDate = document.getElementById('bmPubDate');
  const bmCoverFrame = document.getElementById('bmCoverFrame');
  const bmCoverImg = document.getElementById('bmCoverImg');
  const bmUpcomingCover = document.getElementById('bmUpcomingCover');
  const bmTitle = document.getElementById('bmTitle');
  const bmMeta = document.getElementById('bmMeta');
  const bmSub = document.getElementById('bmSub');
  const bmDesc = document.getElementById('bmDesc');
  const bmStoreLink = document.getElementById('bmStoreLink');
  const walnutBookcaseEl = document.getElementById('walnutBookcase');
  const shelfCountPillEl = document.getElementById('shelfCountPill');
  let currentBookRecordEl = null;
  let currentBookId = null;

  const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));

  function renderBookshelfFromData() {
    const D = window.SARAHILL_DATA;
    if (!D || !Array.isArray(D.books) || !walnutBookcaseEl) return;
    const sorted = D.sortBooksNewest(D.books.slice());
    if (shelfCountPillEl) {
      shelfCountPillEl.textContent = `출간 도서 ${sorted.length}권 · 표지 클릭`;
    }
    const tiers = [];
    for (let i = 0; i < sorted.length; i += 4) {
      tiers.push(sorted.slice(i, i + 4));
    }
    walnutBookcaseEl.innerHTML = tiers.map((tier) => `
      <div class="wood-shelf-tier${tier.length > 2 ? ' has-two-mobile-rows' : ''}">
        <div class="wood-shelf-books">
          ${tier.map((b) => {
            const imgSrc = D.resolveAsset(b.cover || 'assets/book-01-teen.jpg');
            const fitCls = (b.squareCrop ? ' is-square-crop' : '') + (b.ebookFit ? ' is-ebook-fit' : '');
            return `<button type="button" class="shelf-book-btn" data-open-book="${escHtml(b.id)}" aria-label="${escHtml(b.title)} 상세 정보 보기">
              <span class="shelf-book-3d${fitCls}">
                <img src="${escHtml(imgSrc)}" alt="${escHtml(b.title)} 표지" loading="lazy" />
              </span>
            </button>`;
          }).join('')}
        </div>
        <div class="wood-shelf-plank" aria-hidden="true"></div>
      </div>`).join('');
  }

  function openBookDetailModal(bookId) {
    if (!bookDetailModal || !bookId) return;
    const D = window.SARAHILL_DATA;
    const dataBook = D && Array.isArray(D.books) ? D.books.find((x) => x.id === bookId) : null;
    const rec = document.querySelector(`.book-metadata-store [data-book-record="${bookId}"]`);
    if (!dataBook && !rec) return;
    currentBookRecordEl = rec;
    currentBookId = bookId;

    const categoryKey = dataBook
      ? (dataBook.category === 'solo' ? 'solo' : 'coaching')
      : (rec.getAttribute('data-category') === 'solo' ? 'solo' : 'coaching');
    // 상단 태그: 반드시 '대표님 저서' 또는 '개인·그룹 코칭' 둘 중 하나로 깔끔하게 표기
    const badgeText = categoryKey === 'solo' ? '대표님 저서' : '개인·그룹 코칭';
    const titleText = dataBook ? (dataBook.title || '') : (rec.querySelector('.book-title')?.textContent || '');
    const metaText = dataBook ? (dataBook.author || '') : (rec.querySelector('.book-sub')?.textContent || '');
    const subText = dataBook ? (dataBook.sub || '') : (rec.querySelector('.book-quote')?.textContent || '');
    const descText = dataBook ? (dataBook.desc || '') : (rec.querySelector('.book-desc')?.textContent || '');
    const pubDateText = dataBook ? (dataBook.pubDate || '') : (rec.getAttribute('data-pubdate') || '');
    const publisherText = dataBook ? (dataBook.publisher || '') : (rec.getAttribute('data-publisher') || '');
    const coverSrc = dataBook ? D.resolveAsset(dataBook.cover || '') : (rec.getAttribute('data-cover') || '');
    const storeUrl = dataBook ? (dataBook.url || '') : (rec.getAttribute('data-url') || '');
    const storeName = dataBook ? (dataBook.storeName || '서점에서 도서 보러가기 ↗') : (rec.getAttribute('data-store-name') || '서점에서 도서 보러가기 ↗');
    const isSquareCrop = dataBook ? Boolean(dataBook.squareCrop) : (rec.getAttribute('data-square-crop') === 'true');
    const isEbookFit = dataBook ? Boolean(dataBook.ebookFit) : (rec.getAttribute('data-ebook-fit') === 'true');

    if (bmBadge) {
      bmBadge.textContent = badgeText;
      bmBadge.className = 'book-pub-pill book-badge-pill ' + (categoryKey === 'solo' ? 'is-solo' : 'is-coaching');
    }
    if (bmPubDate) {
      const metaPillParts = [];
      if (publisherText && !publisherText.includes('공식 판매')) metaPillParts.push(publisherText);
      if (pubDateText) metaPillParts.push(`${pubDateText} 출간`);
      bmPubDate.hidden = metaPillParts.length === 0;
      bmPubDate.textContent = metaPillParts.join(' · ');
    }
    if (bmTitle) bmTitle.textContent = dataBook ? titleText : (rec.querySelector('.book-title')?.textContent || '');
    if (bmMeta) bmMeta.textContent = dataBook ? metaText : (rec.querySelector('.book-sub')?.textContent || '');
    if (bmSub) {
      bmSub.hidden = !subText;
      bmSub.textContent = subText;
    }
    if (bmDesc) bmDesc.textContent = dataBook ? descText : (rec.querySelector('.book-desc')?.textContent || '');

    [bmBadge, bmTitle, bmMeta, bmSub, bmDesc].forEach((el) => {
      if (!el) return;
      if (isEditing) {
        el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'false');
      } else {
        el.removeAttribute('contenteditable');
      }
    });

    if (bmCoverFrame) {
      bmCoverFrame.classList.toggle('is-square-crop', isSquareCrop);
      bmCoverFrame.classList.toggle('is-ebook-fit', isEbookFit);
    }
    if (coverSrc && bmCoverImg) {
      bmCoverImg.src = coverSrc;
      bmCoverImg.alt = (bmTitle ? bmTitle.textContent.trim() : '도서') + ' 표지';
      bmCoverImg.hidden = false;
      if (bmUpcomingCover) bmUpcomingCover.hidden = true;
    } else {
      if (bmCoverImg) bmCoverImg.hidden = true;
      if (bmUpcomingCover) bmUpcomingCover.hidden = false;
    }

    if (bmStoreLink) {
      const safeStoreUrl = storeUrl ? safeHrefUrl(storeUrl, '') : '';
      if (safeStoreUrl) {
        bmStoreLink.href = safeStoreUrl;
        bmStoreLink.textContent = storeName;
        bmStoreLink.style.display = 'inline-flex';
      } else {
        bmStoreLink.removeAttribute('href');
        bmStoreLink.style.display = 'none';
      }
    }

    bookDetailModal.classList.add('open');
    syncBodyModalLock();
  }

  function syncBookPopupEditsToRecord() {
    if (!isEditing) return;
    if (currentBookRecordEl) {
      const badgeNode = currentBookRecordEl.querySelector('.bm-rec-badge');
      const titleNode = currentBookRecordEl.querySelector('.book-title');
      const metaNode = currentBookRecordEl.querySelector('.book-sub');
      const descNode = currentBookRecordEl.querySelector('.book-desc');
      if (badgeNode && bmBadge) badgeNode.textContent = bmBadge.textContent;
      if (titleNode && bmTitle) titleNode.textContent = bmTitle.textContent;
      if (metaNode && bmMeta) metaNode.textContent = bmMeta.textContent;
      if (descNode && bmDesc) descNode.textContent = bmDesc.textContent;
    }
    const D = window.SARAHILL_DATA;
    const b = D && currentBookId ? D.books.find((x) => x.id === currentBookId) : null;
    if (b) {
      if (bmTitle) b.title = bmTitle.textContent.trim() || b.title;
      if (bmMeta) b.author = bmMeta.textContent.trim();
      if (bmSub && !bmSub.hidden) b.sub = bmSub.textContent.trim();
      if (bmDesc) b.desc = bmDesc.textContent.trim();
      if (D.saveBookCloud) D.saveBookCloud(b).catch(() => {});
      else D.saveData();
      renderBookshelfFromData();
    }
  }

  [bmBadge, bmTitle, bmMeta, bmSub, bmDesc].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', syncBookPopupEditsToRecord);
  });

  function closeBookDetailModal() {
    if (!bookDetailModal) return;
    syncBookPopupEditsToRecord();
    bookDetailModal.classList.remove('open');
    syncBodyModalLock();
  }

  if (walnutBookcaseEl) {
    walnutBookcaseEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.shelf-book-btn[data-open-book]');
      if (btn) openBookDetailModal(btn.getAttribute('data-open-book'));
    });
  }
  if (closeBookModalBtn) closeBookModalBtn.addEventListener('click', closeBookDetailModal);

  /* 13. Top Notice Dynamic Sync (link / mini-popup / plain) */
  const topNoticeBar = document.getElementById('topNoticeBar');
  const topNoticeBadge = document.getElementById('topNoticeBadge');
  const topNoticeTextEl = document.getElementById('editable-notice');
  const topNoticeActionsEl = document.getElementById('topNoticeActions');
  const nmBadge = document.getElementById('nmBadge');
  const nmTitle = document.getElementById('nmTitle');
  const nmBody = document.getElementById('nmBody');
  const closeNoticeMiniBtn = document.getElementById('closeNoticeMiniBtn');
  const confirmNoticeMiniBtn = document.getElementById('confirmNoticeMiniBtn');

  function openNoticeMiniModal() {
    const D = window.SARAHILL_DATA;
    const tb = (D && D.topBanner) || {};
    if (!noticeMiniModal) return;
    if (nmBadge) nmBadge.textContent = tb.badge || '안내';
    if (nmTitle) nmTitle.textContent = tb.popupTitle || tb.text || '사라힐에서 전하는 안내';
    if (nmBody) nmBody.textContent = tb.popupBody || tb.text || '';
    noticeMiniModal.classList.add('open');
    syncBodyModalLock();
  }
  function closeNoticeMiniModal() {
    if (!noticeMiniModal) return;
    noticeMiniModal.classList.remove('open');
    syncBodyModalLock();
  }
  if (closeNoticeMiniBtn) closeNoticeMiniBtn.addEventListener('click', closeNoticeMiniModal);
  if (confirmNoticeMiniBtn) confirmNoticeMiniBtn.addEventListener('click', closeNoticeMiniModal);

  /* 문의 화면 자주 묻는 질문 팝업 & 작업실 영상 소리 토글 */
  const openInquiryFaqBtn = document.getElementById('openInquiryFaqBtn');
  const closeInquiryFaqBtn = document.getElementById('closeInquiryFaqBtn');
  const confirmInquiryFaqBtn = document.getElementById('confirmInquiryFaqBtn');
  const inquiryDeskVideo = document.getElementById('inquiryDeskVideo');
  const toggleInquirySoundBtn = document.getElementById('toggleInquirySoundBtn');

  function openInquiryFaqModal() {
    if (!inquiryFaqModal) return;
    inquiryFaqModal.classList.add('open');
    syncBodyModalLock();
  }
  function closeInquiryFaqModal() {
    if (!inquiryFaqModal) return;
    inquiryFaqModal.classList.remove('open');
    syncBodyModalLock();
  }
  if (openInquiryFaqBtn) openInquiryFaqBtn.addEventListener('click', openInquiryFaqModal);
  if (closeInquiryFaqBtn) closeInquiryFaqBtn.addEventListener('click', closeInquiryFaqModal);
  if (confirmInquiryFaqBtn) confirmInquiryFaqBtn.addEventListener('click', closeInquiryFaqModal);

  if (inquiryDeskVideo) {
    inquiryDeskVideo.addEventListener('canplay', () => {
      if (currentScene === 6 && inquiryDeskVideo.paused) {
        inquiryDeskVideo.play().catch(() => {});
      }
    });
    inquiryDeskVideo.addEventListener('click', () => {
      if (inquiryDeskVideo.paused) {
        inquiryDeskVideo.play().catch(() => {});
      }
    });
  }

  if (inquiryDeskVideo && toggleInquirySoundBtn) {
    toggleInquirySoundBtn.addEventListener('click', () => {
      inquiryDeskVideo.muted = !inquiryDeskVideo.muted;
      const soundOn = !inquiryDeskVideo.muted;
      if (soundOn && inquiryDeskVideo.paused) {
        inquiryDeskVideo.play().catch(() => {});
      }
      toggleInquirySoundBtn.textContent = soundOn ? '🔊 소리 끄기' : '🔇 소리 켜기';
      toggleInquirySoundBtn.setAttribute('aria-pressed', String(soundOn));
    });
  }

  function renderTopNotice() {
    const D = window.SARAHILL_DATA;
    if (!D || !D.topBanner || !topNoticeBar) return;
    const tb = D.topBanner;
    topNoticeBar.hidden = tb.enabled === false;
    if (topNoticeBadge) topNoticeBadge.textContent = tb.badge || '안내';
    if (topNoticeTextEl && tb.text) topNoticeTextEl.textContent = tb.text;

    topNoticeBar.classList.toggle('is-popup-clickable', tb.mode === 'popup');
    if (!topNoticeActionsEl) return;

    if (tb.mode === 'link') {
      const href = safeHrefUrl(D.bannerLinkHref(tb.linkTarget || 'board'), '신청시스템-시안/board.html');
      const isExternal = /^https?:/.test(href);
      topNoticeActionsEl.innerHTML = `<a class="notice-link-btn" href="${escHtml(href)}"${isExternal ? ' target="_blank" rel="noopener"' : ''}>${escHtml(tb.linkLabel || '자세히 보기 →')}</a>`;
    } else if (tb.mode === 'popup') {
      topNoticeActionsEl.innerHTML = `<button type="button" class="notice-popup-btn" id="openNoticeMiniBtn">${escHtml(tb.linkLabel || '자세히 보기 →')}</button>`;
    } else {
      topNoticeActionsEl.innerHTML = '';
    }
  }
  if (topNoticeBar) {
    topNoticeBar.addEventListener('click', (e) => {
      if (isEditing) return;
      const D = window.SARAHILL_DATA;
      if (!D || !D.topBanner) return;
      if (D.topBanner.mode === 'popup' || e.target.closest('#openNoticeMiniBtn')) {
        e.preventDefault();
        openNoticeMiniModal();
        return;
      }
      const linkEl = e.target.closest('a.notice-link-btn');
      if (linkEl) {
        const href = linkEl.getAttribute('href') || '';
        const mProg = href.match(/index\.html\?prog=(prog-\d+)/);
        const mScene = href.match(/index\.html\?scene=(\d+)/);
        if (mProg && document.querySelector(`[data-prog-detail="${mProg[1]}"]`)) {
          e.preventDefault();
          goToScene(2);
          openProgramDetail(mProg[1], true);
        } else if (mScene) {
          e.preventDefault();
          goToScene(Number(mScene[1]));
        }
      }
    });
  }

  /* 14. Scene 02 Consult Section Jump Bar & Pilsa Lightbox */
  document.querySelectorAll('.consult-jump-bar [data-jump-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-jump-target'));
      if (!target) return;
      const headerEl = document.querySelector('.site-header');
      const offset = (headerEl ? headerEl.getBoundingClientRect().height : 84) + 14;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
  });

  const plbImg = document.getElementById('plbImg');
  const plbCap = document.getElementById('plbCap');
  const closePilsaLbBtn = document.getElementById('closePilsaLbBtn');
  document.addEventListener('click', (e) => {
    if (isEditing && e.target.closest('[data-edit-key]')) return;
    const item = e.target.closest('[data-lightbox-src]');
    if (!item || !pilsaLightboxModal || !plbImg) return;
    const capTxt = item.getAttribute('data-lightbox-cap') || '현장 사진 및 후기 크게 보기';
    plbImg.src = item.getAttribute('data-lightbox-src');
    plbImg.alt = capTxt;
    if (plbCap) plbCap.textContent = capTxt;
    pilsaLightboxModal.classList.add('open');
    syncBodyModalLock();
  });
  if (closePilsaLbBtn && pilsaLightboxModal) {
    closePilsaLbBtn.addEventListener('click', () => {
      pilsaLightboxModal.classList.remove('open');
      syncBodyModalLock();
    });
  }

  /* 15. Scene 06 3대 대분류 × 세부 과정 필터 통합 후기 쇼케이스 (19차 고도화) */
  const reviewsDynamicWrap = document.getElementById('reviewsDynamicWrap');
  const revSubPillsBar = document.getElementById('revSubPillsBar');
  const reviewsPagerBar = document.getElementById('reviewsPagerBar');
  const writeReviewHeroBtn = document.getElementById('writeReviewHeroBtn');

  // 실제 완주 수강생 원문 후기 8편 (부지런한 글쓰기 · 할루시네이션 0% 검증 원문)
  const CURATED_WRITING_REVIEWS = [
    { id: 'cw-1', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '글쓰기 수업으로 작지만 글쓰기 결과물이 생겨서 의미가 있었어요. 글쓰는 재미가 붙고 제한된 시간 동안 글을 쓰기 위해 노력하면서 성장하는 걸 느낍니다. 소규모 그룹으로 인해 편안한 분위기에 각자의 개성을 나누는 재미는 덤입니다.' },
    { id: 'cw-2', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '뭔가 글을 배운다는 게 거창하게 느껴져서 신청하고도 할까 말까 고민하기도 했지만 결론은 잘했다 입니다. 글쓰기를 함으로써 나한테 온전히 집중할 수 있는 시간이었고, 같은 관심사를 가지고 있는 분들과 만날 수 있는 소중한 시간이기도 했습니다.' },
    { id: 'cw-3', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '서로 쓴 글을 함께 나누며 각자의 다름과 강점을 발견할 수 있어 좋았습니다. 서로에게 좋은 영향력을 주고, 한 걸음 더 나아갈 수 있는 계기가 생긴 것 같아 감사한 시간이었습니다.' },
    { id: 'cw-4', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '우연히 닿은 인연으로 글벗들을 만나게 되어 지금은 정말 글쓰는 날이 기다려집니다. 처음엔 뭘 쓰나 어떻게 써야 하나 단 한 줄로 나아가기 어려웠는데 지금은 쓸 말이 많아지고 시간이 부족하다고 말하는 제가 신기하네요^^' },
    { id: 'cw-5', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '내 머릿속에 마음속에 강렬했지만 지나간 그 순간들이 말로 했을 때도 좋았고, 글로 쓰니 더 좋았어요. 그때의 선택이나 결심을 다시 되새기고 초심으로 돌아가는 그 장면이 글로 새겨진다는 게 좋더라구요.' },
    { id: 'cw-6', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '낯설고 어색함을 피하고 싶은 마음이 있었는데, 작가님께서 따뜻한 환대로 공간을 편안하게 이끌어주셨습니다. 앞으로 글을 더 나누며 서로의 성장을 함께 할 거라 생각하니 글쓰기가 어렵다는 생각조차 가볍게 날아갑니다.' },
    { id: 'cw-7', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '하나의 주제로 의견을 나누며 사고를 확장하는 연습, 함께 앉아 글을 쓰고 진심 어린 피드백을 받는 모든 과정이 알차고 밀도 있는 경험이었어요. 단순히 스킬을 알려주는 수업이 아니라 다정한 이정표 같아요.' },
    { id: 'cw-8', program: 'prog-1', major: 'writing', programName: '부지런한 글쓰기 (10주)', meta: '수강생 완주 후기', text: '글쓰기를 시작하는 게 어려웠는데 모임을 통해서 나의 생각을 말하고 서로 의견을 자유롭게 나누는 과정에서 글쓰기의 영감을 많이 얻어 수월했어요. 서로의 열정과 마음이 연결되어 더 큰 에너지를 얻는 것 같아요.' }
  ];

  // 실제 문학필사단 참여자 카카오톡 익명 인증 9장
  const CURATED_PILSA_PROOFS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
    const num = String(n).padStart(2, '0');
    return {
      id: 'cp-' + num,
      kind: 'proof',
      program: 'prog-4',
      major: 'writing',
      programName: '사라힐 문학필사단',
      meta: '참여자 카카오톡 익명 인증 ' + num,
      src: 'assets/pilsa-reviews/pilsa-review-' + num + '.jpg',
      cap: '사라힐 문학필사단 실제 참여 소감 & 필사 인증 ' + num
    };
  });

  // 31차 고도화: 《이제 배워볼까? 책쓰기》 완결 후기 6편 + 《1:1 개인코칭》 11건 + 《책쓰기 그룹코칭》 29건 통합 연동
  const CURATED_PROG2_REVIEWS = [
    { id: 'cbk2-1', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "책을 쓰고 싶다는 마음만 있었지, 어디서부터 어떻게 시작해야 할지 막막했는데 사라작가님 책쓰기 기초반 수업을 들은 첫 날부터 참 든든했어요. 5주 동안 책쓰기의 큰 흐름을 배우며 핵심만 쏙쏙 뽑아 설명해주셔서 막연했던 책쓰기가 점점 구체적으로 그려졌어요. 책의 기획부터 구성, 목차, 글을 풀어가는 방법까지 차근차근 배울 수 있었고, 무엇보다 나도 책을 쓸 수 있겠구나! 하는 자신감이 생겼습니다^^ 수업이 끝난 지금 책을 쓰고 싶다는 욕구가 더 강해졌어요. 머릿속에 떠오르는 생각들을 글로 옮기는 과정이 참 어렵지만, 그만큼 설레고 재미있어요. 사라작가님~~ 좋은 강의 정말 감사합니다." },
    { id: 'cbk2-2', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "작년에 그림책 공부를 본격적으로 시작하면서 강사&작가에 대한 막연한 꿈을 그리게 되었어요. 내 인생에서 단 한번도 생각해보지 못한 일들을 요즘에 관심을 가지게 되고, 도전하게 되요. 그 중에 하나가 나만의 책을 쓰는 것! 그래서인지 자연스럽게 강사라 대표님을 알게 되었고, 책쓰기 기초반 수업을 끌리듯이 신청하게 됐어요. 강사라 대표님과 책쓰기 수업으로 함께 의미있게 시작했어요. 책쓰기라는 것에 전혀 기본 지식이 없는지라 강의를 잘 따라 갈 수 있을까? 걱정이 앞섰지만 짧은 5주라는 시간동안 어떤 것을 배울 수 있을까? 기대감과 설렘으로 수업을 들었어요. 매 시간마다 ‘우와’ 감탄사가 절로 나올 정도로 이해하기 쉽게 접근할 수 있는 방법들을 제시해주시고 알려주셔서 놀라웠던 것 같아요. 주차마다 미션을 주시고 피드백도 주셔서 배웠던 것들을 바로 적용해보고 실천해볼 수 있어서 유익했어요. 이번 강의로 인연이 되어 강사라 대표님과 함께 하고 싶다는 생각을 하게 됐어요. 책을 내는 그 날까지~~~ 도전은 계속됩니다.^^" },
    { id: 'cbk2-3', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "저는 스케줄 상 등록해 놓고도 한번도 줌을 참여하지 못했어요. 그래도 작가님이 공유해주신 파일 덕분에 혼자 끄적끄적 작가모드로 들어가봤습니다. 꼭! 낼 책이기에 하나하나가 다 필요한 정보였어요. 늘. 진심이신 작가님 감사합니다." },
    { id: 'cbk2-4', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "깔끔한 족집게 강의 같은 사라님의 수업은 다섯 번 모두를 이행하지 못한 저에게도 설레는 시간이었어요~~^^ 일단 끄적이고 숙제를 해야만 더 의미가 있는 것이라는 실행의 중요성도 깨달았고요. 후회만 남는 것이 아닌 이 나이에 다시 무언가를 열망하고 가슴 뛰는 순간을 만들어주셨고! 이것이 끝이 아닌 꼭 책 한 권 남기는 마무리 함께 하고 싶다는 생각이 들었던 시간이었어요. 더 가르쳐 주고 싶으셨던 마음에 부응하지 못해서 죄송하고 감사해요." },
    { id: 'cbk2-5', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "사라작가님의 책쓰기 수업은 어떻게 표현해야 할까요? 초보가 들어도 이해되고, 저같이 어설픈 작가 초년생이 들으면 깊이 뿌리를 내리게 되요. 세상에 많고 많은 책쓰기 강사가 있는데 그 많은 인연들 중에 사라작가님을 만난 건 복이 많아야 하는 듯해요. 수업내내 사라작가님만이 지닌 똑부러지고 리더십 있는 모습이 너무 좋았습니다." },
    { id: 'cbk2-6', program: 'prog-2', major: 'book', programName: '이제 배워볼까? 책쓰기 (입문)', meta: '이전 기수 완주 후기', text: "핵심만 콕콕 찝어주는 책쓰기 강사! 제게는 일단 믿고 따라 가보고 싶은 작가님입니다. 5주동안 금요일마다 졸린 눈으로 귀를 열어놓고 들었습니다. 또랑또랑한 작가님의 목소리를요. “9시에 줌에서 만나요~” 피곤해도 들을 때면 너무나 좋고 행복한 시간이었어요. 감사해요. 앞으로 멋진 작가가 되면 사라작가님 덕분이겠죠. ^^" }
  ];

  const CURATED_COACH_BOOK_PROOFS = [
    {
      id: 'cb-02',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: 'POD 출간 작가 (1:1 개인코칭)',
      meta: '《느림은 위로가 아니라 생존 전략이다》 출간 인증',
      footLabel: '개인코칭 → POD 종이책 출간 완료',
      src: 'assets/field/prog5-pod-author-kakao.jpg',
      cap: 'POD 출간 작가 (1:1 개인코칭) · 《느림은 위로가 아니라 생존 전략이다》 실물 도서 인증'
    },
    {
      id: 'cb-01',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: '책쓰기 개인코칭 완고 후기',
      footLabel: '1:1 책쓰기 개인코칭 실제 후기',
      src: 'assets/field/prog5-coaching-kakao-review.jpg',
      cap: '1:1 책쓰기 개인코칭 수강생 실제 카카오톡 후기'
    },
    {
      id: 'pc-01',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "주제 선정 · 목차 정리 코칭 소감",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-01.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 주제 선정 · 목차 정리 코칭 소감"
    },
    {
      id: 'pc-02',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "한 땀 한 땀 맞춤 목차 완성 소감",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-02.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 한 땀 한 땀 맞춤 목차 완성 소감"
    },
    {
      id: 'pc-03',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "1:1 방향성 제시 · 밀착 피드백 후기",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-03.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 1:1 방향성 제시 · 밀착 피드백 후기"
    },
    {
      id: 'pc-04',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "출력 원고 빨간펜 첨삭 · 과제 동행",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-04.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 출력 원고 빨간펜 첨삭 · 과제 동행"
    },
    {
      id: 'pc-05',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "장·꼭지별 원고 첨삭으로 글의 확신 회복",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-05.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 장·꼭지별 원고 첨삭으로 글의 확신 회복"
    },
    {
      id: 'pc-06',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "상세목차 · 출간기획서 · 출판사 투고 코칭",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-06.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 상세목차 · 출간기획서 · 출판사 투고 코칭"
    },
    {
      id: 'pc-07',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "출간기획서 1·2차 세밀 피드백 과정",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-07.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 출간기획서 1·2차 세밀 피드백 과정"
    },
    {
      id: 'pc-08',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "원고 투고 후 출판사 출간 제안 연락 성사!",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-08.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 원고 투고 후 출판사 출간 제안 연락 성사!"
    },
    {
      id: 'pc-09',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-5',
      major: 'coaching',
      programName: '1:1 책쓰기 · 출간 코칭',
      meta: "출판사 정식 출간 계약서 수령 인증!",
      footLabel: '1:1 개인코칭 익명 카톡 인증',
      src: 'assets/coach-reviews/coach-review-09.jpg',
      cap: "1:1 책쓰기 개인코칭 실제 후기 · 출판사 정식 출간 계약서 수령 인증!"
    }
  ];

  const CURATED_GROUP_COACH_PROOFS = [
    {
      id: 'gc-01',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "작가라는 막연한 꿈을 이루는 시간",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-01.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 작가라는 막연한 꿈을 이루는 시간 (01)"
    },
    {
      id: 'gc-02',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "15개 꼭지 목차 완성 & 전문가 카피 감동",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-02.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 15개 꼭지 목차 완성 & 전문가 카피 감동 (02)"
    },
    {
      id: 'gc-03',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "인터뷰를 통한 나만의 꼭지 제목 완성",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-03.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 인터뷰를 통한 나만의 꼭지 제목 완성 (03)"
    },
    {
      id: 'gc-04',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "4인 공저 각자의 색깔과 조화로운 목차",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-04.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 4인 공저 각자의 색깔과 조화로운 목차 (04)"
    },
    {
      id: 'gc-05',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "기초반에서 꿈만 꾸던 내 책 목차 완성",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-05.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 기초반에서 꿈만 꾸던 내 책 목차 완성 (05)"
    },
    {
      id: 'gc-06',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "꼭지별 빨간펜 원고 첨삭 피드백",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-06.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 꼭지별 빨간펜 원고 첨삭 피드백 (06)"
    },
    {
      id: 'gc-07',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "사례 보완 & 1차 수정본 밀착 점검",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-07.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 사례 보완 & 1차 수정본 밀착 점검 (07)"
    },
    {
      id: 'gc-08',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "코칭 중 외부 오프라인 강의 제안 성사!",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-08.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 코칭 중 외부 오프라인 강의 제안 성사! (08)"
    },
    {
      id: 'gc-09',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "든든한 기획력과 수월한 원고 작업 동행",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-09.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 든든한 기획력과 수월한 원고 작업 동행 (09)"
    },
    {
      id: 'gc-10',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "함께여서 영광이었던 그룹코칭 완주 인사",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-10.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 함께여서 영광이었던 그룹코칭 완주 인사 (10)"
    },
    {
      id: 'gc-11',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "실행력과 자신감을 끌어올린 공저 경험",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-11.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 실행력과 자신감을 끌어올린 공저 경험 (11)"
    },
    {
      id: 'gc-12',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "실물 책 배송 감동 · 작가 데뷔 감사 편지",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-12.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 실물 책 배송 감동 · 작가 데뷔 감사 편지 (12)"
    },
    {
      id: 'gc-13',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "또 하나의 가족이 된 공저방 작가 동료들",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-13.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 또 하나의 가족이 된 공저방 작가 동료들 (13)"
    },
    {
      id: 'gc-14',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "배송 온 책을 바라보며 나누는 출간 기쁨",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-14.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 배송 온 책을 바라보며 나누는 출간 기쁨 (14)"
    },
    {
      id: 'gc-15',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "공저 완주 후 단독 저서 도전 선언!",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-15.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 공저 완주 후 단독 저서 도전 선언! (15)"
    },
    {
      id: 'gc-16',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "추진력과 리더십으로 술술 풀리는 출간",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-16.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 추진력과 리더십으로 술술 풀리는 출간 (16)"
    },
    {
      id: 'gc-17',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "외롭지 않게 끝까지 함께 쓰는 기쁨",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-17.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 외롭지 않게 끝까지 함께 쓰는 기쁨 (17)"
    },
    {
      id: 'gc-18',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "꼼꼼한 원고 체크와 값진 퇴고 피드백",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-18.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 꼼꼼한 원고 체크와 값진 퇴고 피드백 (18)"
    },
    {
      id: 'gc-19',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "글쓰기로 마음 치유까지 경험한 시간",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-19.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 글쓰기로 마음 치유까지 경험한 시간 (19)"
    },
    {
      id: 'gc-20',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "퇴고부터 출간기획까지 뜻깊은 한 해 마무리",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-20.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 퇴고부터 출간기획까지 뜻깊은 한 해 마무리 (20)"
    },
    {
      id: 'gc-21',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "공동저자 과정으로 깨달은 아웃풋의 힘",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-21.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 공동저자 과정으로 깨달은 아웃풋의 힘 (21)"
    },
    {
      id: 'gc-22',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "따스한 지도로 첫 출간 마무리 단계 완주",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-22.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 따스한 지도로 첫 출간 마무리 단계 완주 (22)"
    },
    {
      id: 'gc-23',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "프롤로그와 내지 제작 과정의 설렘",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-23.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 프롤로그와 내지 제작 과정의 설렘 (23)"
    },
    {
      id: 'gc-24',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "내지 최종본 1교 확인 & 세심한 편집 감동",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-24.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 내지 최종본 1교 확인 & 세심한 편집 감동 (24)"
    },
    {
      id: 'gc-25',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "실물 도서 출간 임박의 떨림과 감사",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-25.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 실물 도서 출간 임박의 떨림과 감사 (25)"
    },
    {
      id: 'gc-26',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "책 완성까지 세심한 정성에 드리는 감사",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-26.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 책 완성까지 세심한 정성에 드리는 감사 (26)"
    },
    {
      id: 'gc-27',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "완성 결과물을 마주한 공동저자방 환호",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-27.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 완성 결과물을 마주한 공동저자방 환호 (27)"
    },
    {
      id: 'gc-28',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "예쁜 책이 세상에 나오기까지 따뜻한 동행",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-28.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 예쁜 책이 세상에 나오기까지 따뜻한 동행 (28)"
    },
    {
      id: 'gc-29',
      kind: 'proof',
      isTallProof: true,
      program: 'prog-9',
      major: 'coaching',
      programName: '책쓰기 그룹코칭',
      meta: "공동저서 출간 감격과 개인저서 새 꿈",
      footLabel: '공동저자 · 그룹코칭 익명 인증',
      src: 'assets/group-reviews/group-review-29.jpg',
      cap: "책쓰기 그룹코칭(공동저자 프로젝트) 실제 후기 · 공동저서 출간 감격과 개인저서 새 꿈 (29)"
    }
  ];

  // 32차 고도화: 위·아래 버튼 중복 0% 분리 (대분류=수업 방식, 소분류=실제 수업 이름만 표시, 전체 보기 땐 소분류 숨김)
  const REV_CATEGORY_TREE = {
    all: {
      label: '전체 후기',
      subs: []
    },
    writing: {
      label: '글쓰기 · 필사 모임',
      subs: [
        { key: 'all', label: '이 분야 전체' },
        { key: 'prog-1', label: '부지런한 글쓰기 (10주)' },
        { key: 'prog-4', label: '사라힐 문학필사단' }
      ]
    },
    book: {
      label: '책쓰기 정규 강의',
      subs: [
        { key: 'all', label: '이 분야 전체' },
        { key: 'prog-2', label: '이제 배워볼까? 책쓰기 (4주 입문)' },
        { key: 'prog-8', label: '내 책을 만드는 법 (6주 실전)' },
        { key: 'prog-3', label: '1인사업가 브랜드 책쓰기' }
      ]
    },
    coaching: {
      label: '개인 · 그룹 밀착 코칭',
      subs: [
        { key: 'all', label: '이 분야 전체' },
        { key: 'prog-5', label: '1:1 책쓰기 · 출간 코칭' },
        { key: 'prog-9', label: '책쓰기 그룹코칭 (공동저자)' },
        { key: 'consult', label: '1:1 브랜딩 컨설팅' },
        { key: 'prog-6', label: 'SNS · AI / 기업 강연' }
      ]
    }
  };

  const WAITING_BY_PROG = {
    'prog-2': { tag: '📖 후기 기다리는 중 · 책쓰기 입문', title: '《이제 배워볼까? 책쓰기》 첫 후기를 기다리고 있어요', desc: '4주 동안 내 책의 주제와 목차 뼈대를 세웠던 생생한 소감을 남겨 주세요.', href: '신청시스템-시안/review.html?prog=prog-2', cta: '책쓰기 입문 후기 남기기 →' },
    'prog-8': { tag: '📘 후기 기다리는 중 · 6주 실전 책쓰기', title: '〈내 책을 만드는 법〉 수강 후기를 기다리고 있어요', desc: '주제 발굴부터 샘플 원고·출간기획서까지 완주하신 이야기를 예비 작가님들께 들려주세요.', href: '신청시스템-시안/review.html?prog=prog-8', cta: '6주 책쓰기 후기 남기기 →' },
    'prog-3': { tag: '📕 후기 기다리는 중 · 브랜드 책쓰기', title: '《1인사업가 브랜드 책쓰기》 후기를 기다리고 있어요', desc: '내 사업을 대표하는 책을 기획하며 느낀 변화와 인사이트를 편하게 적어 주세요.', href: '신청시스템-시안/review.html?prog=prog-3', cta: '브랜드 책쓰기 후기 남기기 →' },
    'consult': { tag: '💬 후기 기다리는 중 · 1:1 비즈니스 컨설팅', title: '1:1 컨설팅 참여 후기를 기다리고 있어요', desc: '60분 맞춤 진단 이후 내 브랜드와 수익화 방향이 어떻게 또렷해졌는지 들려주세요.', href: '신청시스템-시안/review.html?prog=consult', cta: '컨설팅 후기 남기기 →' },
    'prog-5': { tag: '🎯 후기 기다리는 중 · 1:1 출간 코칭', title: '1:1 출간 코칭 저자님의 후기를 기다리고 있어요', desc: '원고 집필부터 정식 도서 출간까지 강사라 대표와 동행한 소감을 남겨 주세요.', href: '신청시스템-시안/review.html?prog=prog-5', cta: '1:1 코칭 후기 남기기 →' },
    'prog-9': { tag: '🤝 후기 기다리는 중 · 책쓰기 그룹코칭', title: '책쓰기 그룹코칭 후기를 기다리고 있어요', desc: '함께 쓰며 완주한 그룹코칭의 따뜻한 에너지를 나눠 주세요.', href: '신청시스템-시안/review.html?prog=prog-9', cta: '그룹코칭 후기 남기기 →' },
    'prog-6': { tag: '📱 후기 기다리는 중 · SNS · AI / 강연', title: '디지털 실습 & 초청 강연 후기를 기다리고 있어요', desc: 'SNS 콘텐츠·AI 실습 교육이나 기관 강연에 참여하신 소감을 남겨 주세요.', href: '신청시스템-시안/review.html?prog=prog-6', cta: '교육 · 강연 후기 남기기 →' }
  };

  let activeRevMajor = 'all';
  let activeRevSub = 'all';
  let activeRevPage = 1;
  const REV_PAGE_SIZE = 6;

  function majorOfProgram(progCode) {
    if (progCode === 'prog-1' || progCode === 'prog-4') return 'writing';
    if (progCode === 'prog-2' || progCode === 'prog-8' || progCode === 'prog-3' || progCode === 'publish') return 'book';
    return 'coaching';
  }

  function buildAllReviewItems() {
    const D = window.SARAHILL_DATA;
    const dynamicShown = (D && typeof D.getReviews === 'function')
      ? D.getReviews().filter((r) => r.status === 'shown').slice().reverse().map((r) => ({
          id: r.id,
          kind: 'user',
          program: r.program || 'prog-1',
          major: majorOfProgram(r.program || 'prog-1'),
          programName: r.programName || '수강생 후기',
          rating: r.rating || 5,
          masked: r.masked || '수강생',
          dateText: D.fmtDay(r.createdAt),
          text: r.text || ''
        }))
      : [];

    // 전체 보기(63건)에서 5개 핵심 과정 후기가 첫 페이지부터 골고루 교차 노출되도록 배치 (중복 0건)
    const pools = [
      CURATED_COACH_BOOK_PROOFS,
      CURATED_PROG2_REVIEWS,
      CURATED_GROUP_COACH_PROOFS,
      CURATED_WRITING_REVIEWS,
      CURATED_PILSA_PROOFS
    ];
    const interleavedCurated = [];
    const maxLen = Math.max(...pools.map((p) => p.length));
    for (let i = 0; i < maxLen; i++) {
      for (const pool of pools) {
        if (i < pool.length) interleavedCurated.push(pool[i]);
      }
    }
    return dynamicShown.concat(interleavedCurated);
  }

  function itemMatchesMajor(item, majorKey) {
    if (Array.isArray(item.majors)) return item.majors.includes(majorKey);
    return item.major === majorKey;
  }

  function countSubItems(allItems, majorKey, subKey) {
    if (subKey === 'all') {
      return allItems.filter((x) => itemMatchesMajor(x, majorKey)).length;
    }
    if (subKey === 'prog-6') {
      return allItems.filter((x) => x.program === 'prog-6' || x.program === 'prog-7' || x.program === 'custom-edu').length;
    }
    return allItems.filter((x) => x.program === subKey).length;
  }

  function renderRevSubPills(allItems) {
    if (!revSubPillsBar) return;
    if (activeRevMajor === 'all') {
      revSubPillsBar.hidden = true;
      revSubPillsBar.innerHTML = '';
      return;
    }
    const tree = REV_CATEGORY_TREE[activeRevMajor];
    if (!tree || !tree.subs || !tree.subs.length) {
      revSubPillsBar.hidden = true;
      revSubPillsBar.innerHTML = '';
      return;
    }
    revSubPillsBar.hidden = false;
    const list = allItems || buildAllReviewItems();
    revSubPillsBar.innerHTML = '<span class="rev-sub-label">수업 골라보기:</span>' + tree.subs.map((s) => {
      const cnt = countSubItems(list, activeRevMajor, s.key);
      const cntTxt = cnt > 0 ? ` (${cnt})` : '';
      return `
      <button type="button" class="rev-sub-pill${activeRevSub === s.key ? ' active' : ''}" data-rev-sub="${escHtml(s.key)}">
        ${escHtml(s.label + cntTxt)}
      </button>`;
    }).join('');
  }

  function renderPublicReviews() {
    const D = window.SARAHILL_DATA;
    if (!reviewsDynamicWrap) return;

    const allItems = buildAllReviewItems();
    // 상단 대분류 개수 배지 실시간 갱신
    const totalAll = allItems.length;
    const totalWriting = allItems.filter((x) => itemMatchesMajor(x, 'writing')).length;
    const totalBook = allItems.filter((x) => itemMatchesMajor(x, 'book')).length;
    const totalCoach = allItems.filter((x) => itemMatchesMajor(x, 'coaching')).length;

    const setCnt = (k, txt) => {
      const el = document.querySelector(`[data-rev-major-cnt="${k}"]`);
      if (el) el.textContent = txt;
    };
    setCnt('all', String(totalAll));
    setCnt('writing', String(totalWriting));
    setCnt('book', totalBook > 0 ? String(totalBook) : '출간 10권');
    setCnt('coaching', totalCoach > 0 ? String(totalCoach) : '상시');

    // 우측 상단 [후기 작성하기] 버튼도 현재 선택된 세부 과정으로 스마트 연결
    if (writeReviewHeroBtn) {
      const targetProg = (activeRevSub !== 'all' && !activeRevSub.endsWith('-group')) ? activeRevSub : '';
      writeReviewHeroBtn.href = targetProg ? `신청시스템-시안/review.html?prog=${encodeURIComponent(targetProg)}` : '신청시스템-시안/review.html';
    }

    // 현재 대분류 + 세부 과정 필터링
    let filtered = allItems.filter((item) => {
      if (activeRevMajor !== 'all' && !itemMatchesMajor(item, activeRevMajor)) return false;
      if (activeRevSub === 'all') return true;
      if (activeRevSub === 'book-group') return itemMatchesMajor(item, 'book');
      if (activeRevSub === 'coach-group') return itemMatchesMajor(item, 'coaching');
      if (activeRevSub === 'prog-6') return item.program === 'prog-6' || item.program === 'prog-7' || item.program === 'custom-edu';
      return item.program === activeRevSub;
    });

    // 대분류 탭 UI 동기화
    document.querySelectorAll('[data-rev-major]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-rev-major') === activeRevMajor;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
    renderRevSubPills(allItems);

    // 개인·그룹 밀착 코칭 탭 선택 시 코칭으로 실제 서점에 출간된 도서 10권 책장 연결 배너 제공
    const showBookShowcaseBanner = (activeRevMajor === 'coaching' && (activeRevSub === 'all' || activeRevSub === 'prog-5' || activeRevSub === 'prog-9'));
    const bannerHtml = showBookShowcaseBanner ? `
      <div class="rev-published-banner">
        <div>
          <strong>📚 사라힐 개인 · 그룹 코칭을 통해 실제 서점에 출간된 도서 10권</strong>
          <span>수강생·저자분들이 직접 완성해 예스24 · 부크크에 정식 출간한 책들을 책장에서 바로 만나보세요.</span>
        </div>
        <button type="button" class="btn-outline" data-goto-bookshelf="true">출간 도서 책장 보러가기 →</button>
      </div>` : '';

    // 만약 해당 과정에 아직 등록된 후기가 없다면 맞춤형 후기 초대 카드 표시
    if (filtered.length === 0) {
      let waitKeys = [];
      if (activeRevSub !== 'all' && WAITING_BY_PROG[activeRevSub]) {
        waitKeys = [activeRevSub];
      } else if (activeRevMajor === 'book' || activeRevSub === 'book-group') {
        waitKeys = ['prog-2', 'prog-8', 'prog-3'];
      } else if (activeRevMajor === 'coaching' || activeRevSub === 'coach-group') {
        waitKeys = ['consult', 'prog-5', 'prog-9', 'prog-6'];
      } else {
        waitKeys = ['consult', 'prog-2'];
      }
      const waitCardsHtml = waitKeys.map((k) => {
        const w = WAITING_BY_PROG[k];
        return `
          <article class="review-waiting-card">
            <span class="rw-wait-tag">${w.tag}</span>
            <h3 class="rw-wait-title">${w.title}</h3>
            <p class="rw-wait-desc">${w.desc}</p>
            <a class="rw-wait-link" href="${w.href}">${w.cta}</a>
          </article>`;
      }).join('');
      reviewsDynamicWrap.innerHTML = bannerHtml + waitCardsHtml;
      if (reviewsPagerBar) reviewsPagerBar.hidden = true;
      return;
    }

    // 6개 단위 페이지네이션 계산
    const totalPages = Math.max(1, Math.ceil(filtered.length / REV_PAGE_SIZE));
    if (activeRevPage > totalPages) activeRevPage = totalPages;
    if (activeRevPage < 1) activeRevPage = 1;
    const startIdx = (activeRevPage - 1) * REV_PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + REV_PAGE_SIZE);

    const cardsHtml = pageItems.map((item) => {
      if (item.kind === 'proof') {
        const tallCls = item.isTallProof ? ' is-tall-proof' : '';
        const footTxt = item.footLabel || '카카오톡 참여 소감 · 필사 인증';
        return `
          <button type="button" class="vr-proof-card${tallCls}" data-lightbox-src="${escHtml(item.src)}" data-lightbox-cap="${escHtml(item.cap)}">
            <div>
              <div class="vr-head" style="margin-bottom:8px;">
                <span class="vr-prog" style="margin-bottom:0;">${escHtml(item.programName)}</span>
                <span class="vr-meta">${escHtml(item.meta)}</span>
              </div>
              <div class="vr-proof-thumb">
                <img src="${escHtml(item.src)}" alt="${escHtml(item.cap)}" loading="lazy" />
              </div>
            </div>
            <div class="vr-proof-foot">
              <span>${escHtml(footTxt)}</span>
              <span>크게 보기 🔍</span>
            </div>
          </button>`;
      }
      const starsHtml = D && D.stars ? D.stars(item.rating || 5) : '★★★★★';
      const metaLabel = item.kind === 'user' ? `${item.masked} · ${item.dateText}` : item.meta;
      return `
        <article class="verified-review-card">
          <div class="vr-head">
            <span class="vr-stars" aria-label="별점 ${item.rating || 5}점">${starsHtml}</span>
            <span class="vr-meta">${escHtml(metaLabel)}</span>
          </div>
          <span class="vr-prog">${escHtml(item.programName)}</span>
          <p class="vr-text">“${escHtml(item.text)}”</p>
        </article>`;
    }).join('');

    reviewsDynamicWrap.innerHTML = bannerHtml + cardsHtml;

    if (reviewsPagerBar) {
      if (totalPages <= 1) {
        reviewsPagerBar.hidden = true;
        reviewsPagerBar.innerHTML = '';
      } else {
        reviewsPagerBar.hidden = false;
        let pagerBtns = `<button type="button" class="rev-page-btn" data-rev-page="${activeRevPage - 1}" ${activeRevPage <= 1 ? 'disabled' : ''}>← 이전</button>`;
        const pageNums = [];
        if (totalPages <= 7) {
          for (let p = 1; p <= totalPages; p++) pageNums.push(p);
        } else {
          pageNums.push(1);
          const startP = Math.max(2, activeRevPage - 1);
          const endP = Math.min(totalPages - 1, activeRevPage + 1);
          if (startP > 2) pageNums.push('...');
          for (let p = startP; p <= endP; p++) pageNums.push(p);
          if (endP < totalPages - 1) pageNums.push('...');
          pageNums.push(totalPages);
        }
        for (const p of pageNums) {
          if (p === '...') {
            pagerBtns += '<span class="rev-page-ellipsis" aria-hidden="true">…</span>';
          } else {
            pagerBtns += `<button type="button" class="rev-page-btn${p === activeRevPage ? ' active' : ''}" data-rev-page="${p}">${p}</button>`;
          }
        }
        pagerBtns += `<button type="button" class="rev-page-btn" data-rev-page="${activeRevPage + 1}" ${activeRevPage >= totalPages ? 'disabled' : ''}>다음 →</button>`;
        reviewsPagerBar.innerHTML = pagerBtns;
      }
    }
  }

  function selectReviewCategory(majorKey, subKey = 'all') {
    activeRevMajor = REV_CATEGORY_TREE[majorKey] ? majorKey : 'all';
    activeRevSub = subKey || 'all';
    activeRevPage = 1;
    renderPublicReviews();
  }

  // 대분류 탭 클릭
  document.querySelectorAll('[data-rev-major]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectReviewCategory(btn.getAttribute('data-rev-major'), 'all');
    });
  });

  // 세부 과정 알약 클릭 (이벤트 위임)
  if (revSubPillsBar) {
    revSubPillsBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-rev-sub]');
      if (!pill) return;
      activeRevSub = pill.getAttribute('data-rev-sub') || 'all';
      activeRevPage = 1;
      renderPublicReviews();
    });
  }

  // 페이지 넘김 클릭 & 출간 도서 책장 바로가기 클릭
  if (reviewsPagerBar) {
    reviewsPagerBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rev-page]');
      if (!btn || btn.disabled) return;
      activeRevPage = Number(btn.getAttribute('data-rev-page')) || 1;
      renderPublicReviews();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (reviewsDynamicWrap) {
    reviewsDynamicWrap.addEventListener('click', (e) => {
      const goShelf = e.target.closest('[data-goto-bookshelf]');
      if (goShelf) {
        goToScene(4);
      }
    });
  }

  // [🔗 후기 작성 URL 복사하기] 클릭 시 (현재 선택된 세부 과정이 있으면 맞춤 주소로 복사)
  function getShareableReviewUrl(forceGeneral = false) {
    const relHref = (!forceGeneral && writeReviewHeroBtn && writeReviewHeroBtn.getAttribute('href'))
      ? writeReviewHeroBtn.getAttribute('href')
      : 'review.html';
    const D = window.SARAHILL_DATA;
    if (D && typeof D.buildPublicUrl === 'function') {
      return D.buildPublicUrl(relHref);
    }
    const qIdx = relHref.indexOf('?');
    const q = qIdx >= 0 ? relHref.slice(qIdx) : '';
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return new URL('/review' + q, window.location.origin).href;
    }
    return 'https://sarahill-edu.kr/review' + q;
  }

  const copyReviewUrlBtn = document.getElementById('copyReviewUrlBtn');
  if (copyReviewUrlBtn) {
    copyReviewUrlBtn.addEventListener('click', () => {
      const url = getShareableReviewUrl(false);
      copyTextSafe(url);
      showToast('🔗 후기 작성 URL이 복사되었습니다! 수강생분께 붙여넣어 보내주세요.');
    });
  }

  document.querySelectorAll('[data-copy-review-url]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = getShareableReviewUrl(true);
      copyTextSafe(url);
      closeAllDropdowns(true);
      showToast('🔗 후기 작성 URL이 복사되었습니다! 수강생분께 붙여넣어 보내주세요.');
    });
  });

    // 상단 드롭다운 [⭐ 수강후기 ▾] 하위 항목 클릭 시 해당 대분류로 즉시 진입
  document.querySelectorAll('[data-jump-rev-major]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const majorKey = btn.getAttribute('data-jump-rev-major') || 'all';
      if (currentScene !== 5) goToScene(5);
      selectReviewCategory(majorKey, 'all');
      closeAllDropdowns(true);
    });
  });

  let specialReelTimers = [];
  const PRICE_KPI3_PROGS = new Set(['prog-1', 'prog-2', 'prog-3', 'prog-4', 'prog-8', 'prog-9']);

  // 9개 교육 상세페이지 상단에 [🔗 이 과정 공유] 단추 자동 부착 & 지인 공유 동선 연결
  document.querySelectorAll('.prog-sangse-page[data-prog-detail]').forEach((page) => {
    const progId = page.getAttribute('data-prog-detail');
    const heroBtns = page.querySelector('.pd-hero-btns');
    if (heroBtns && !heroBtns.querySelector('[data-share-prog]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-outline share-page-btn';
      btn.setAttribute('data-share-prog', progId);
      btn.textContent = '🔗 이 과정 공유';
      heroBtns.appendChild(btn);
    }
  });

  document.addEventListener('click', (e) => {
    const shareSceneBtn = e.target.closest('[data-share-scene]');
    const shareProgBtn = e.target.closest('[data-share-prog]');
    const shareSpecialBtn = e.target.closest('[data-share-special]');
    if (!shareSceneBtn && !shareProgBtn && !shareSpecialBtn) return;
    if (isEditing) return;

    const D = window.SARAHILL_DATA;
    const doShare = (opts) => {
      if (D && D.sharePage) {
        D.sharePage({
          title: opts.title,
          text: opts.text,
          url: opts.url,
          onCopied: () => showToast('지인에게 전할 안내와 주소를 복사했어요 ✓')
        });
      } else {
        copyTextSafe(`${opts.title}\n${opts.url}`);
        showToast('공유 주소를 복사했어요 ✓');
      }
    };

    if (shareSceneBtn) {
      const sc = shareSceneBtn.getAttribute('data-share-scene') || '0';
      const url = new URL(location.pathname, location.href);
      if (sc !== '0') url.searchParams.set('scene', sc);
      doShare({
        title: shareSceneBtn.getAttribute('data-share-title') || '사라힐 SARAHILL',
        text: shareSceneBtn.getAttribute('data-share-desc') || '',
        url: url.href
      });
      return;
    }

    if (shareProgBtn) {
      const progId = shareProgBtn.getAttribute('data-share-prog');
      const pInfo = D && D.programs && D.programs[progId];
      const c = D && D.pickCohortForProgram ? D.pickCohortForProgram(progId) : null;
      const url = new URL(location.pathname, location.href);
      url.searchParams.set('prog', progId);
      doShare({
        title: `[사라힐] ${(pInfo && pInfo.name) || '교육 과정 안내'}`,
        text: c ? `${c.period || ''} · ${D.priceOf(c)}`.replace(/^\s*·\s*/, '') : '사라힐 글쓰기 · 책쓰기 교육 상세 안내',
        url: url.href
      });
      return;
    }

    if (shareSpecialBtn && D) {
      const cid = shareSpecialBtn.getAttribute('data-share-special');
      const c = (D.cohorts || []).find((x) => x.id === cid);
      if (!c) return;
      const url = (D && typeof D.buildPublicUrl === 'function')
        ? D.buildPublicUrl('apply.html?id=' + encodeURIComponent(c.id))
        : new URL('/apply?id=' + encodeURIComponent(c.id), location.origin).href;
      doShare({
        title: `[사라힐] ${c.title}`,
        text: (c.summary && c.summary[0]) ? `${c.summary[0]} (${D.priceOf(c)})` : `${c.period || ''} · ${D.priceOf(c)}`,
        url
      });
    }
  });

  function renderSpecialCustomCohorts() {
    const D = window.SARAHILL_DATA;
    const wrap = document.getElementById('liveSpecialCohortsWrap');
    if (!D || !wrap) return;

    specialReelTimers.forEach((t) => clearInterval(t));
    specialReelTimers = [];

    const orderRank = { closing: 0, open: 1, always: 2, upcoming: 3 };
    const specials = (D.cohorts || [])
      .filter((c) => !c.hideOnBoard && c.program === 'custom-edu' && D.statusOf(c) !== 'closed')
      .sort((a, b) => (orderRank[D.statusOf(a)] ?? 9) - (orderRank[D.statusOf(b)] ?? 9));

    hasLiveSpecialCohorts = specials.length > 0;
    const allFilterBtn = document.querySelector('[data-prog-filter="all"]');
    if (allFilterBtn) {
      allFilterBtn.textContent = specials.length > 0 ? `전체 과정 (${9 + specials.length})` : '전체 과정 (9)';
    }

    if (!specials.length) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }

    wrap.hidden = currentProgFilter !== 'all';
    wrap.innerHTML = `
      <div class="special-cohorts-head">
        <div>
          <span class="special-kicker">✨ SPECIAL OPEN · 지금 신청 가능한 특별 강연 · 신규 모임</span>
          <p class="special-sub">대표님이 새로 개설한 특별 모집 과정입니다. 일정을 확인하고 바로 신청하실 수 있어요.</p>
        </div>
        <a class="special-more-link" href="신청시스템-시안/board.html">전체 모집 일정 보기 →</a>
      </div>
      <div class="special-cohorts-grid">
        ${specials.map((c) => {
          const st = D.statusOf(c);
          const dday = (st === 'open' || st === 'closing') && D.ddayText ? D.ddayText(c) : '';
          const badgeTxt = dday ? `${D.statusLabel[st] || '접수중'} · ${dday}` : (D.statusLabel[st] || '모집 안내');
          const primaryImg = D.resolveAsset ? D.resolveAsset(c.img || 'assets/sarahill-hero-atelier-1.jpg') : (c.img || 'assets/sarahill-hero-atelier-1.jpg');
          const secondImg = primaryImg.includes('atelier-1') ? 'assets/sarahill-hero-atelier-2.jpg' : 'assets/sarahill-hero-atelier-1.jpg';
          const sumItems = (c.summary || []).filter(Boolean).slice(0, 3);
          const seatInfo = (c.kind !== 'always' && c.seats > 0 && st !== 'upcoming')
            ? `정원 ${Number(c.seats)}명 중 ${Math.min(Number(c.applied) || 0, Number(c.seats))}명 신청`
            : '';
          const ctaText = st === 'upcoming' ? '오픈 알림 신청 →' : '바로 신청하기 →';
          return `
          <article class="special-cohort-card">
            <div class="special-cohort-visual" data-special-reel="${escHtml(primaryImg)}|${escHtml(secondImg)}">
              <img src="${escHtml(primaryImg)}" alt="${escHtml(c.title)}" loading="lazy" />
              <span class="prog-live-badge is-${escHtml(st)}">${escHtml(badgeTxt)}</span>
            </div>
            <div class="special-cohort-body">
              <span class="prog-cat">신규 개설 · 특별 과정</span>
              <h3 class="prog-title">${escHtml(c.title)}</h3>
              ${sumItems.length ? `<ul class="special-sum-list">${sumItems.map((s) => `<li>${escHtml(s)}</li>`).join('')}</ul>` : ''}
              <div class="prog-meta-row">
                <span class="prog-duration">${escHtml(c.period || (c.kind === 'always' ? '상시 진행' : '일정 상세 확인'))}${seatInfo ? ' · ' + escHtml(seatInfo) : ''}</span>
                <span class="prog-price">${D.priceHtmlOf ? D.priceHtmlOf(c) : escHtml(D.priceOf(c))}</span>
              </div>
              <div class="prog-card-actions">
                <a class="btn-primary prog-direct-apply" href="신청시스템-시안/apply.html?id=${encodeURIComponent(c.id)}">${escHtml(ctaText)}</a>
                <button type="button" class="btn-outline share-cohort-inline-btn" data-share-special="${escHtml(c.id)}">🔗 공유</button>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>`;

    // 0.7초(700ms) 화보 슬라이드 연결 (절대 0.3초 금지)
    wrap.querySelectorAll('[data-special-reel]').forEach((box) => {
      const imgEl = box.querySelector('img');
      const pair = (box.getAttribute('data-special-reel') || '').split('|').filter(Boolean);
      if (!imgEl || pair.length < 2) return;
      let rIdx = 0;
      let rTimer = null;
      const start = () => {
        if (rTimer) return;
        rTimer = setInterval(() => {
          rIdx = (rIdx + 1) % pair.length;
          imgEl.src = pair[rIdx];
        }, REEL_INTERVAL_MS);
        specialReelTimers.push(rTimer);
      };
      const stop = () => {
        if (rTimer) {
          clearInterval(rTimer);
          rTimer = null;
        }
        rIdx = 0;
        imgEl.src = pair[0];
      };
      box.addEventListener('mouseenter', start);
      box.addEventListener('mouseleave', stop);
      box.addEventListener('touchstart', () => {
        rIdx = (rIdx + 1) % pair.length;
        imgEl.src = pair[rIdx];
      }, { passive: true });
    });
  }

  function renderLiveRecruitingCountBadges() {
    const D = window.SARAHILL_DATA;
    if (!D || !D.countOpenPublicCohorts) return;
    const openCnt = D.countOpenPublicCohorts();

    // PC 상단 메뉴 [✍️ 교육신청 ▾] 배지 (화살표 앞에 깔끔하게 배치)
    const pcApplyTab = document.querySelector('.desktop-tabs [data-dropdown="apply"] > .tab-btn');
    if (pcApplyTab) {
      let badge = pcApplyTab.querySelector('.nav-live-count');
      if (openCnt > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'nav-live-count';
          const caret = pcApplyTab.querySelector('.dd-caret');
          if (caret) pcApplyTab.insertBefore(badge, caret);
          else pcApplyTab.appendChild(badge);
        }
        badge.textContent = `모집 ${openCnt}`;
        badge.hidden = false;
      } else if (badge) {
        badge.hidden = true;
      }
    }

    // 모바일 하단 메뉴 [교육] 숫자 점 배지
    const mobEduTab = document.querySelector('.mobile-bottom-nav [data-scene-tab="2"]');
    if (mobEduTab) {
      let dot = mobEduTab.querySelector('.mob-live-count');
      if (openCnt > 0) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'mob-live-count';
          mobEduTab.appendChild(dot);
        }
        dot.textContent = String(openCnt);
        dot.setAttribute('aria-label', `현재 모집 중 ${openCnt}건`);
        dot.hidden = false;
      } else if (dot) {
        dot.hidden = true;
      }
    }

    // 교육 화면 상단 [② 지금 모집 중인 교육 · 바로 신청] 카드 안내 문구
    const boardLinkSpan = document.querySelector('.edu-mode-pill.is-board-link span');
    if (boardLinkSpan) {
      boardLinkSpan.textContent = openCnt > 0
        ? `현재 접수 중인 교육 ${openCnt}건 · 일정과 잔여 정원 모아보기`
        : '현재 접수 중인 기수 일정 · 정원 모아보기';
    }
  }

  function renderLiveProgramStatuses() {
    const D = window.SARAHILL_DATA;
    if (!D || !D.pickCohortForProgram || !D.statusOf) return;
    const baseDefaults = D.baseProgramDefaults || {};
    const badgeLabels = {
      open: '모집 접수중',
      closing: '마감임박',
      always: '상시접수',
      upcoming: '오픈예정',
      closed: '이번 기수 마감'
    };

    // 0) 상단 [교육신청 ▾] 드롭다운 메뉴 할인중 배지 실시간 자동 연결 (관리자 정가 입력 시 자동 표시 · 삭제 시 자동 제거)
    document.querySelectorAll('a.dd-link[data-nav-apply-prog]').forEach((linkEl) => {
      const progId = linkEl.getAttribute('data-nav-apply-prog');
      const c = D.pickCohortForProgram(progId);
      const isDisc = Boolean(c && c.origPrice != null && c.price != null && Number(c.origPrice) > Number(c.price));
      let tagEl = linkEl.querySelector('.dd-disc-tag');
      if (isDisc) {
        if (!tagEl) {
          tagEl = document.createElement('span');
          tagEl.className = 'dd-disc-tag';
          linkEl.appendChild(tagEl);
        }
        tagEl.textContent = '할인중';
      } else if (tagEl) {
        tagEl.remove();
      }
    });

    // 1) 전체 교육 과정 카드 9개 실시간 모집 상태 배지 · 가격 · 기간 · 단추 문구 동기화
    document.querySelectorAll('.program-card[data-open-prog]').forEach((card) => {
      const progId = card.getAttribute('data-open-prog');
      const c = D.pickCohortForProgram(progId);
      const st = c ? D.statusOf(c) : null;
      const baseDef = baseDefaults[progId] || {};
      const priceChanged = Boolean(c && (c.price !== baseDef.price || (baseDef.priceText && D.priceOf(c) !== baseDef.priceText)));
      const periodChanged = Boolean(c && c.period && c.period !== baseDef.period);

      const catEl = card.querySelector('.prog-cat');
      let badgeEl = card.querySelector('.prog-live-badge');
      if (st && catEl && catEl.parentElement) {
        if (!badgeEl) {
          badgeEl = document.createElement('span');
          badgeEl.className = 'prog-live-badge';
          catEl.parentElement.insertBefore(badgeEl, catEl);
        }
        badgeEl.className = `prog-live-badge is-${st}`;
        const dday = (st === 'open' || st === 'closing') && D.ddayText ? D.ddayText(c) : '';
        badgeEl.textContent = dday ? `${badgeLabels[st] || st} · ${dday}` : (badgeLabels[st] || st);
      } else if (badgeEl) {
        badgeEl.remove();
      }

      const priceEl = card.querySelector('.prog-price');
      if (priceEl) {
        if (!priceEl.dataset.origHtml) priceEl.dataset.origHtml = priceEl.innerHTML;
        if (priceChanged) {
          if (D.priceHtmlOf && c && c.origPrice != null && c.price != null && Number(c.origPrice) > Number(c.price)) {
            priceEl.innerHTML = D.priceHtmlOf(c);
          } else {
            updateLiveSyncedText(priceEl, D.priceOf(c));
          }
        } else if (priceEl.dataset.origHtml) {
          priceEl.innerHTML = priceEl.dataset.origHtml;
        } else {
          restoreLiveSyncedOriginal(priceEl);
        }
      }
      const durEl = card.querySelector('.prog-duration');
      if (durEl) {
        if (periodChanged) updateLiveSyncedText(durEl, c.period);
        else restoreLiveSyncedOriginal(durEl);
      }

      const ctaBtn = card.querySelector('button[data-open-prog]');
      if (ctaBtn) {
        if (!ctaBtn.dataset.origLabel) ctaBtn.dataset.origLabel = ctaBtn.textContent.trim();
        ctaBtn.textContent = ctaBtn.dataset.origLabel;
      }

      const applyLink = card.querySelector('a.prog-direct-apply');
      if (applyLink) {
        if (!applyLink.dataset.origLabel) applyLink.dataset.origLabel = applyLink.textContent.trim();
        applyLink.classList.remove('is-upcoming-apply', 'is-closed-apply');
        if (st === 'open' || st === 'closing') {
          applyLink.textContent = '바로 신청 →';
        } else if (st === 'upcoming') {
          applyLink.textContent = '오픈 알림 →';
          applyLink.classList.add('is-upcoming-apply');
        } else if (st === 'closed') {
          applyLink.textContent = '마감 · 알림 →';
          applyLink.classList.add('is-closed-apply');
        } else {
          applyLink.textContent = applyLink.dataset.origLabel === '오픈 알림 →' ? '바로 신청 →' : applyLink.dataset.origLabel;
        }
      }
    });

    // 2) 개별 상세페이지 9개 상단 배지 · 수강료/기간 · 상하단 신청 단추 문구 동기화
    document.querySelectorAll('.prog-sangse-page[data-prog-detail]').forEach((page) => {
      const progId = page.getAttribute('data-prog-detail');
      const c = D.pickCohortForProgram(progId);
      const st = c ? D.statusOf(c) : null;
      const baseDef = baseDefaults[progId] || {};
      const priceChanged = Boolean(c && (c.price !== baseDef.price || (baseDef.priceText && D.priceOf(c) !== baseDef.priceText)));
      const periodChanged = Boolean(c && c.period && c.period !== baseDef.period);

      const kickerEl = page.querySelector('.pd-kicker');
      let badgeEl = page.querySelector('.prog-live-badge.is-detail-badge');
      if (st && kickerEl && kickerEl.parentElement) {
        if (!badgeEl) {
          badgeEl = document.createElement('span');
          badgeEl.className = 'prog-live-badge is-detail-badge';
          kickerEl.parentElement.insertBefore(badgeEl, kickerEl);
        }
        badgeEl.className = `prog-live-badge is-detail-badge is-${st}`;
        let extra = '';
        if ((st === 'open' || st === 'closing') && D.ddayText) extra = D.ddayText(c);
        else if (st === 'upcoming' && c && c.applyStart && D.fmtDay) extra = D.fmtDay(c.applyStart) + ' 오픈';
        badgeEl.textContent = extra ? `${badgeLabels[st] || st} · ${extra}` : (badgeLabels[st] || st);
      } else if (badgeEl) {
        badgeEl.remove();
      }

      const checkoutPriceEl = page.querySelector('.sangse-checkout-card .checkout-price-val');
      if (checkoutPriceEl) {
        if (priceChanged || periodChanged) {
          const perTxt = c && c.period ? c.period : '';
          const prTxt = c ? D.priceOf(c) : '';
          updateLiveSyncedText(checkoutPriceEl, perTxt && prTxt ? `${perTxt} / ${prTxt}` : (prTxt || perTxt));
        } else {
          restoreLiveSyncedOriginal(checkoutPriceEl);
        }
      }

      if (PRICE_KPI3_PROGS.has(progId) || (c && c.price != null && priceChanged)) {
        const kpi3Box = page.querySelector('.pd-kpi-row .pd-kpi-box:nth-child(3)');
        const kpi3Strong = kpi3Box ? kpi3Box.querySelector('strong') : null;
        const kpi3Span = kpi3Box ? kpi3Box.querySelector('span') : null;
        if (kpi3Strong) {
          const opts = (c && D.normalizePriceOptions) ? D.normalizePriceOptions(c.priceOptions) : [];
          if (opts.length >= 2) {
            updateLiveSyncedText(kpi3Strong, `${opts[0].label} ${D.won(opts[0].price)}`);
            if (kpi3Span) {
              updateLiveSyncedText(
                kpi3Span,
                opts.length === 2
                  ? `${opts[1].label} ${D.won(opts[1].price)}`
                  : `외 옵션 ${opts.length - 1}종 선택`
              );
            }
          } else if (priceChanged) {
            updateLiveSyncedText(kpi3Strong, D.priceOf(c));
            if (kpi3Span) restoreLiveSyncedOriginal(kpi3Span);
          } else {
            restoreLiveSyncedOriginal(kpi3Strong);
            if (kpi3Span) restoreLiveSyncedOriginal(kpi3Span);
          }
        }
      }

      page.querySelectorAll('a[href*="apply.html?prog="]').forEach((linkEl) => {
        if (!linkEl.dataset.origLabel) linkEl.dataset.origLabel = linkEl.textContent.trim();
        if (st === 'open' || st === 'closing') {
          linkEl.textContent = '지금 바로 신청하기 →';
        } else if (st === 'upcoming') {
          linkEl.textContent = '오픈 알림 먼저 신청하기 →';
        } else if (st === 'closed') {
          linkEl.textContent = '이번 기수 마감 · 다음 기수 알림 받기 →';
        } else {
          linkEl.textContent = linkEl.dataset.origLabel;
        }
      });
    });

    // 3) 1:1 비즈니스 컨설팅 가격 · 상태 & 출판 투고 상담 상태 실시간 동기화
    const consultCohort = D.pickCohortForProgram('consult');
    const consultSt = consultCohort ? D.statusOf(consultCohort) : 'always';
    const baseConsult = baseDefaults.consult || { price: 170000 };
    const consultPriceChanged = Boolean(consultCohort && consultCohort.price !== baseConsult.price);
    document.querySelectorAll('.js-price-consulting').forEach((node) => {
      if (consultPriceChanged) {
        updateLiveSyncedText(node, consultCohort.price ? D.won(consultCohort.price) : '상담 후 안내');
      } else {
        restoreLiveSyncedOriginal(node);
      }
    });

    document.querySelectorAll('a[href*="apply.html?prog=consult"]').forEach((linkEl) => {
      if (linkEl.closest('#topNoticeBar')) return;
      if (!linkEl.dataset.origLabel) linkEl.dataset.origLabel = linkEl.textContent.trim();
      const inBizCard = Boolean(linkEl.closest('.bizcard-actions'));
      if (consultSt === 'closed') {
        linkEl.textContent = inBizCard ? '상담 알림 신청' : '일시 마감 · 오픈 알림 신청하기 →';
      } else if (consultSt === 'upcoming') {
        linkEl.textContent = inBizCard ? '오픈 알림 신청' : '오픈 알림 먼저 신청하기 →';
      } else {
        linkEl.textContent = linkEl.dataset.origLabel;
      }
    });

    const pubCohort = D.pickCohortForProgram('publish');
    const pubSt = pubCohort ? D.statusOf(pubCohort) : 'always';
    document.querySelectorAll('a[href*="apply.html?prog=publish"]').forEach((linkEl) => {
      if (linkEl.closest('#topNoticeBar')) return;
      if (!linkEl.dataset.origLabel) linkEl.dataset.origLabel = linkEl.textContent.trim();
      if (pubSt === 'closed') linkEl.textContent = '일시 마감 · 오픈 알림 신청하기 →';
      else if (pubSt === 'upcoming') linkEl.textContent = '오픈 알림 먼저 신청하기 →';
      else linkEl.textContent = linkEl.dataset.origLabel;
    });

    // 4) 신규 특강 · 모임('custom-edu') 실시간 자동 진열 및 상·하단 메뉴 모집 숫자 배지 갱신
    renderSpecialCustomCohorts();
    renderLiveRecruitingCountBadges();
  }

  /* ==========================================================================
     41차 추가: 사라힐 소식 게시판 (정통 목록 ↔ 본문 열람 전환 · 카톡 공유 · 8건 페이지 넘김)
     ========================================================================== */
  const NEWS_PAGE_SIZE = 8;
  let activeNewsCat = 'all';
  let activeNewsPage = 1;
  let newsSearchQuery = '';
  let pendingInitialNewsId = initialNewsParam || null;

  const newsListView = document.getElementById('newsListView');
  const newsDetailView = document.getElementById('newsDetailView');
  const newsTableBody = document.getElementById('newsTableBody');
  const newsEmptyBox = document.getElementById('newsEmptyBox');
  const newsPagerBar = document.getElementById('newsPagerBar');
  const newsSearchInput = document.getElementById('newsSearchInput');

  function fmtNewsDotDate(raw) {
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, '.');
    if (window.SARAHILL_DATA && window.SARAHILL_DATA.fmtDay) return window.SARAHILL_DATA.fmtDay(s);
    return s;
  }

  function getNewsShareBaseUrl() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      return new URL(location.pathname, location.href).href;
    }
    return 'https://sarahill-edu.kr/';
  }

  function getSortedNewsList() {
    const D = window.SARAHILL_DATA;
    if (!D || !Array.isArray(D.news)) return [];
    const list = D.news.slice();
    if (D.sortNewsPosts) D.sortNewsPosts(list);
    return list;
  }

  function computeGlobalNewsSerialMap(allPosts) {
    // 최신순 목록에서 가장 오래된 글이 1번, 새 글이 올라올수록 2, 3, 4... 연번 부여
    const map = new Map();
    const total = allPosts.length;
    allPosts.forEach((p, idx) => {
      map.set(p.id, Math.max(1, total - idx));
    });
    return map;
  }

  function renderHeroLatestNews() {
    const bar = document.getElementById('heroLatestNewsBar');
    const btn = document.getElementById('heroLatestNewsBtn');
    const badge = document.getElementById('heroLatestNewsBadge') || (bar ? bar.querySelector('.hln-badge') : null);
    if (!bar || !btn) return;
    const D = window.SARAHILL_DATA;
    const allPosts = getSortedNewsList();
    if (!allPosts.length) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const latest = allPosts[0];
    const mode = (D && D.newsConfig && D.newsConfig.mode === 'pinned') ? 'pinned' : 'latest';
    if (badge) {
      badge.textContent = (mode === 'pinned' && latest.pinned) ? '📌 주요 소식' : '💌 최신 소식';
    }
    const dt = fmtNewsDotDate(latest.date);
    btn.textContent = dt ? `${latest.title} (${dt})` : latest.title;
    btn.dataset.newsId = latest.id;
  }

  function renderPublicNewsBoard() {
    renderHeroLatestNews();
    const D = window.SARAHILL_DATA;
    if (!D || !newsTableBody) return;
    const esc = D.esc || ((s) => String(s == null ? '' : s));
    const cats = D.newsCategories || {
      lecture: { label: '강연 · 특강', icon: '🎤' },
      book: { label: '출판 · 도서', icon: '📚' },
      letter: { label: '사라힐 편지', icon: '💌' },
      notice: { label: '공지 · 안내', icon: '📢' }
    };

    const allPosts = getSortedNewsList();
    const serialMap = computeGlobalNewsSerialMap(allPosts);

    // 분류별 개수 갱신
    const cntAllEl = document.querySelector('[data-news-cnt="all"]');
    if (cntAllEl) cntAllEl.textContent = String(allPosts.length);
    ['lecture', 'book', 'letter', 'notice'].forEach((k) => {
      const el = document.querySelector(`[data-news-cnt="${k}"]`);
      if (el) el.textContent = String(allPosts.filter((p) => p.category === k).length);
    });

    const q = newsSearchQuery.trim().toLowerCase();
    const filtered = allPosts.filter((p) => {
      if (activeNewsCat !== 'all' && p.category !== activeNewsCat) return false;
      if (!q) return true;
      const hay = [p.title, p.bodyText, p.author, p.eventDate, p.eventPlace].join(' ').toLowerCase();
      return hay.includes(q);
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / NEWS_PAGE_SIZE));
    if (activeNewsPage > totalPages) activeNewsPage = totalPages;
    if (activeNewsPage < 1) activeNewsPage = 1;

    if (!filtered.length) {
      newsTableBody.innerHTML = '';
      if (newsEmptyBox) {
        newsEmptyBox.textContent = q
          ? `‘${newsSearchQuery.trim()}’ 검색어와 일치하는 소식이 없습니다.`
          : '아직 등록된 해당 분류의 소식이 없습니다.';
        newsEmptyBox.hidden = false;
      }
      if (newsPagerBar) newsPagerBar.hidden = true;
    } else {
      if (newsEmptyBox) newsEmptyBox.hidden = true;
      const startIdx = (activeNewsPage - 1) * NEWS_PAGE_SIZE;
      const slice = filtered.slice(startIdx, startIdx + NEWS_PAGE_SIZE);

      newsTableBody.innerHTML = slice.map((p) => {
        const serial = serialMap.get(p.id) || 1;
        const catInfo = cats[p.category] || { label: '소식', icon: '💌' };
        const hasPhoto = Boolean(p.coverImg || /<img\b/i.test(p.bodyHtml || ''));
        const dateTxt = fmtNewsDotDate(p.date);
        const authorTxt = p.author || '강사라 대표';
        return `
          <button type="button" class="news-row-btn${p.pinned ? ' is-pinned' : ''}" role="listitem" data-open-news-id="${esc(p.id)}">
            <span class="nr-num">${serial}</span>
            <span class="nr-main">
              ${p.pinned ? '<span class="nr-pin-badge">📌 주요소식</span>' : ''}
              <span class="nr-cat-badge">${esc(catInfo.icon)} ${esc(catInfo.label)}</span>
              <span class="nr-title-txt">${esc(p.title)}</span>
              ${hasPhoto ? '<span class="nr-photo-ico" title="사진 포함" aria-label="사진 포함">📷</span>' : ''}
            </span>
            <span class="nr-date">${esc(dateTxt)}</span>
            <span class="nr-author">${esc(authorTxt)}</span>
            <span class="nr-mobile-meta">${esc(dateTxt)} · ${esc(authorTxt)}</span>
          </button>`;
      }).join('');

      if (newsPagerBar) {
        if (totalPages <= 1) {
          newsPagerBar.hidden = true;
          newsPagerBar.innerHTML = '';
        } else {
          newsPagerBar.hidden = false;
          const nums = [];
          for (let i = 1; i <= totalPages; i += 1) {
            nums.push(`<button type="button" class="rev-page-num${i === activeNewsPage ? ' active' : ''}" data-news-page="${i}" ${i === activeNewsPage ? 'aria-current="page"' : ''}>${i}</button>`);
          }
          newsPagerBar.innerHTML = `
            <button type="button" class="rev-page-arrow" data-news-page="${activeNewsPage - 1}" ${activeNewsPage <= 1 ? 'disabled' : ''}>← 이전</button>
            <div class="rev-page-nums">${nums.join('')}</div>
            <button type="button" class="rev-page-arrow" data-news-page="${activeNewsPage + 1}" ${activeNewsPage >= totalPages ? 'disabled' : ''}>다음 →</button>
          `;
        }
      }
    }

    // 열려 있는 본문이 수정되었거나 초기 직통 링크(?news=...)로 접속한 경우 반영
    if (pendingInitialNewsId) {
      const found = allPosts.find((x) => x.id === pendingInitialNewsId);
      if (found) {
        const targetId = pendingInitialNewsId;
        pendingInitialNewsId = null;
        openNewsDetail(targetId, false, false);
        syncNavHistory('replace');
      }
    } else if (activeNewsId) {
      const stillExists = allPosts.find((x) => x.id === activeNewsId);
      if (stillExists) {
        renderNewsDetailContent(stillExists, allPosts, serialMap);
      } else {
        closeNewsDetail(false, false);
      }
    }
  }

  function renderNewsDetailContent(post, allPosts, serialMap) {
    const D = window.SARAHILL_DATA;
    if (!D || !post) return;
    const esc = D.esc || ((s) => String(s == null ? '' : s));
    const cats = D.newsCategories || {};
    const catInfo = cats[post.category] || { label: '사라힐 소식', icon: '💌' };
    const serial = serialMap.get(post.id) || 1;

    const badgesEl = document.getElementById('ndBadges');
    if (badgesEl) {
      badgesEl.innerHTML =
        (post.pinned ? '<span class="nr-pin-badge">📌 주요소식</span>' : '') +
        `<span class="nr-cat-badge">${esc(catInfo.icon)} ${esc(catInfo.label)}</span>`;
    }
    const titleEl = document.getElementById('ndTitle');
    if (titleEl) titleEl.textContent = post.title || '';
    const authorEl = document.getElementById('ndAuthor');
    if (authorEl) authorEl.textContent = post.author || '강사라 대표';
    const dateEl = document.getElementById('ndDate');
    if (dateEl) dateEl.textContent = fmtNewsDotDate(post.date);
    const numEl = document.getElementById('ndNum');
    if (numEl) numEl.textContent = String(serial);

    const eventBox = document.getElementById('ndEventBox');
    const edRow = document.getElementById('ndEventDateRow');
    const epRow = document.getElementById('ndEventPlaceRow');
    const edSpan = document.getElementById('ndEventDate');
    const epSpan = document.getElementById('ndEventPlace');
    const hasEd = Boolean(post.eventDate && String(post.eventDate).trim());
    const hasEp = Boolean(post.eventPlace && String(post.eventPlace).trim());
    if (eventBox) {
      eventBox.hidden = !(hasEd || hasEp);
      if (edRow) edRow.hidden = !hasEd;
      if (epRow) epRow.hidden = !hasEp;
      if (edSpan) edSpan.textContent = hasEd ? String(post.eventDate).trim() : '';
      if (epSpan) epSpan.textContent = hasEp ? String(post.eventPlace).trim() : '';
    }

    const bodyEl = document.getElementById('ndBody');
    if (bodyEl) {
      const ff = ['sans', 'batang', 'dodum', 'maru'].includes(post.fontFamily) ? post.fontFamily : 'sans';
      const ta = ['left', 'center', 'right'].includes(post.textAlign) ? post.textAlign : 'left';
      const lh = ['1.6', '1.9', '2.2'].includes(String(post.lineHeight)) ? String(post.lineHeight) : '1.9';
      bodyEl.className = `news-article-body is-font-${ff} is-align-${ta}`;
      bodyEl.style.lineHeight = lh;
      const safeHtml = D.sanitizeNewsHtml
        ? D.sanitizeNewsHtml(post.bodyHtml || '', { mode: 'render' })
        : '';
      if (safeHtml) {
        bodyEl.innerHTML = safeHtml;
      } else {
        bodyEl.innerHTML = '<p>' + esc(post.bodyText || '').replace(/\r?\n/g, '<br />') + '</p>';
      }
    }

    const pnBar = document.getElementById('ndPrevNextBar');
    if (pnBar) {
      const idx = allPosts.findIndex((x) => x.id === post.id);
      const newerPost = idx > 0 ? allPosts[idx - 1] : null;
      const olderPost = (idx >= 0 && idx < allPosts.length - 1) ? allPosts[idx + 1] : null;
      const rows = [];
      if (newerPost) {
        rows.push(`
          <button type="button" class="npn-row" data-open-news-id="${esc(newerPost.id)}">
            <span class="npn-dir">▲ 다음 소식</span>
            <span class="npn-title">${esc(newerPost.title)}</span>
            <span class="npn-date">${esc(fmtNewsDotDate(newerPost.date))}</span>
          </button>`);
      }
      if (olderPost) {
        rows.push(`
          <button type="button" class="npn-row" data-open-news-id="${esc(olderPost.id)}">
            <span class="npn-dir">▼ 이전 소식</span>
            <span class="npn-title">${esc(olderPost.title)}</span>
            <span class="npn-date">${esc(fmtNewsDotDate(olderPost.date))}</span>
          </button>`);
      }
      pnBar.hidden = !rows.length;
      pnBar.innerHTML = rows.join('');
    }
  }

  function openNewsDetail(newsId, shouldScrollTop = true, pushHistory = true) {
    const allPosts = getSortedNewsList();
    const post = allPosts.find((x) => x.id === newsId);
    if (!post || !newsListView || !newsDetailView) return;
    if (currentScene !== 7) {
      goToScene(7);
    }
    activeNewsId = post.id;
    newsListView.hidden = true;
    newsDetailView.hidden = false;
    const serialMap = computeGlobalNewsSerialMap(allPosts);
    renderNewsDetailContent(post, allPosts, serialMap);
    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (pushHistory) syncNavHistory('push');
  }

  function closeNewsDetail(shouldScrollTop = true, pushHistory = true) {
    activeNewsId = null;
    if (newsDetailView) newsDetailView.hidden = true;
    if (newsListView) newsListView.hidden = false;
    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (pushHistory) syncNavHistory('push');
  }

  function shareCurrentNews(postId) {
    const D = window.SARAHILL_DATA;
    if (!D || !D.sharePage) return;
    const base = getNewsShareBaseUrl();
    if (!postId) {
      const boardUrl = base + '?scene=7';
      D.sharePage({
        title: '사라힐 SARAHILL | 공식 소식 게시판',
        text: '강사라 대표의 강연 초청과 출간 소식, 사라힐의 오늘을 전해 드립니다.',
        url: boardUrl,
        onCopied: () => showToast('🔗 사라힐 소식판 주소가 복사되었습니다! 단톡방에 붙여넣어 보세요.')
      });
      return;
    }
    const post = getSortedNewsList().find((x) => x.id === postId);
    if (!post) return;
    const postUrl = base + '?scene=7&news=' + encodeURIComponent(post.id);
    const summaryLine = post.eventDate
      ? `📅 일시: ${post.eventDate}${post.eventPlace ? ' · 장소: ' + post.eventPlace : ''}`
      : (post.bodyText || '').slice(0, 72);
    D.sharePage({
      title: `[사라힐 소식] ${post.title}`,
      text: summaryLine,
      url: postUrl,
      onCopied: () => showToast('🔗 이 소식 주소가 복사되었습니다! 카톡 단톡방에 바로 붙여넣어 공유해 보세요.')
    });
  }

  // 소식판 관련 클릭 이벤트 연결
  document.addEventListener('click', (e) => {
    const openBoardBtn = e.target.closest('[data-open-news-board]');
    if (openBoardBtn) {
      if (isEditing && e.target.closest('[data-edit-key]')) return;
      e.stopPropagation();
      closeNewsDetail(false, false);
      goToScene(7);
      closeAllDropdowns(true);
      return;
    }
    const openRow = e.target.closest('[data-open-news-id]');
    if (openRow) {
      openNewsDetail(openRow.getAttribute('data-open-news-id'), true, true);
      return;
    }
    const catBtn = e.target.closest('[data-news-cat]');
    if (catBtn) {
      activeNewsCat = catBtn.getAttribute('data-news-cat') || 'all';
      activeNewsPage = 1;
      document.querySelectorAll('[data-news-cat]').forEach((b) => {
        const on = b.getAttribute('data-news-cat') === activeNewsCat;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderPublicNewsBoard();
      return;
    }
    const pageBtn = e.target.closest('[data-news-page]');
    if (pageBtn && !pageBtn.disabled) {
      activeNewsPage = Number(pageBtn.getAttribute('data-news-page')) || 1;
      renderPublicNewsBoard();
      const wrap = document.querySelector('.news-stage-wrap');
      if (wrap && typeof wrap.scrollIntoView === 'function') {
        wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  });

  const heroLatestNewsBtn = document.getElementById('heroLatestNewsBtn');
  if (heroLatestNewsBtn) {
    heroLatestNewsBtn.addEventListener('click', () => {
      const nid = heroLatestNewsBtn.dataset.newsId;
      if (nid) openNewsDetail(nid, true, true);
      else goToScene(7);
    });
  }
  const backToNewsListBtn = document.getElementById('backToNewsListBtn');
  if (backToNewsListBtn) {
    backToNewsListBtn.addEventListener('click', () => closeNewsDetail(true, true));
  }
  const shareNewsBoardBtn = document.getElementById('shareNewsBoardBtn');
  if (shareNewsBoardBtn) {
    shareNewsBoardBtn.addEventListener('click', () => shareCurrentNews(null));
  }
  ['shareNewsPostBtn', 'ndBottomShareBtn'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', () => shareCurrentNews(activeNewsId));
  });
  if (newsSearchInput) {
    let newsSearchUnlocked = false;
    const unlockNewsSearch = () => {
      newsSearchUnlocked = true;
      if (newsSearchInput.hasAttribute('readonly')) {
        newsSearchInput.removeAttribute('readonly');
      }
    };
    const clearAutofilledNewsSearch = () => {
      if (newsSearchUnlocked) return;
      if (newsSearchInput.value) {
        newsSearchInput.value = '';
        newsSearchQuery = '';
        activeNewsPage = 1;
        renderPublicNewsBoard();
      }
    };
    ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach((ev) => {
      newsSearchInput.addEventListener(ev, unlockNewsSearch, { passive: true });
    });
    newsSearchInput.addEventListener('focus', () => {
      unlockNewsSearch();
    });
    newsSearchInput.addEventListener('input', (e) => {
      if (!newsSearchUnlocked && (!e || !e.isTrusted)) {
        clearAutofilledNewsSearch();
        return;
      }
      newsSearchQuery = newsSearchInput.value || '';
      activeNewsPage = 1;
      renderPublicNewsBoard();
    });
    // Edge·Chrome 비밀번호 자동채우기가 뒤늦게 검색창에 이메일을 넣는 현상 원천 차단
    window.addEventListener('pageshow', clearAutofilledNewsSearch);
    setTimeout(clearAutofilledNewsSearch, 200);
    setTimeout(clearAutofilledNewsSearch, 800);
  }

  function syncAllFromSharedData() {
    if (window.SARAHILL_DATA && window.SARAHILL_DATA.reloadData) {
      window.SARAHILL_DATA.reloadData();
    }
    if (!isEditing) {
      applySavedInlineEdits();
    }
    renderTopNotice();
    renderBookshelfFromData();
    renderPublicReviews();
    renderLiveProgramStatuses();
    renderPublicNewsBoard();
  }

  renderTopNotice();
  renderBookshelfFromData();
  renderPublicReviews();
  renderLiveProgramStatuses();
  renderPublicNewsBoard();
  window.addEventListener('sarahill:sync', () => {
    if (!isEditing) syncAllFromSharedData();
  });
  window.addEventListener('storage', syncAllFromSharedData);
  window.addEventListener('focus', () => {
    if (!isEditing) syncAllFromSharedData();
  });


  // 33차 고도화: 하단 [서비스 이용약관 | 개인정보처리방침 | 환불 · 변경 규정] 열람 및 약관 URL 복사
  document.addEventListener('click', (e) => {
    const openPol = e.target.closest('[data-open-policy]');
    if (openPol) {
      openLegalPolicyModal(openPol.getAttribute('data-open-policy') || 'terms');
      return;
    }
    const tabPol = e.target.closest('[data-policy-tab]');
    if (tabPol) {
      openLegalPolicyModal(tabPol.getAttribute('data-policy-tab') || 'terms');
    }
  });
  ['closeLegalPolicyBtn', 'confirmLegalPolicyBtn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn && legalPolicyModal) {
      btn.addEventListener('click', () => {
        legalPolicyModal.classList.remove('open');
        syncBodyModalLock();
      });
    }
  });
  const copyPolicyUrlBtn = document.getElementById('copyPolicyUrlBtn');
  if (copyPolicyUrlBtn) {
    copyPolicyUrlBtn.addEventListener('click', () => {
      const base = (location.protocol === 'http:' || location.protocol === 'https:')
        ? new URL(location.pathname, location.href).href
        : 'https://sarahill-edu.kr/';
      const shareUrl = base + '?policy=' + encodeURIComponent(activePolicyTab);
      copyTextSafe(shareUrl);
      showToast('🔗 약관 바로가기 주소가 복사되었습니다!');
    });
  }

  // Close modals on backdrop click or Escape key
  [inquiryModal, inquiryFaqModal, paymentGuideModal, bookDetailModal, noticeMiniModal, pilsaLightboxModal, ownerModal, adminModal, legalPolicyModal].forEach((modal) => {
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (modal === bookDetailModal) syncBookPopupEditsToRecord();
        modal.classList.remove('open');
        syncBodyModalLock();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isAnyModalOpen()) {
      syncBookPopupEditsToRecord();
      [inquiryModal, inquiryFaqModal, paymentGuideModal, bookDetailModal, noticeMiniModal, pilsaLightboxModal, ownerModal, adminModal, legalPolicyModal].forEach((m) => {
        if (m) m.classList.remove('open');
      });
      syncBodyModalLock();
    }
  });
})();

/* 2026-11-13 후기 넘겨 보기: 상세페이지 후기 칸마다 단추 · 손가락 밀기로 쪽 넘김 */
(function initReviewPagers() {
  document.querySelectorAll('.real-review-wrap').forEach((wrap) => {
    const cards = [...wrap.querySelectorAll('[data-review-page]')];
    const pageBtns = [...wrap.querySelectorAll('[data-review-go]')];
    const total = pageBtns.length;
    if (!total) return;
    let page = 1;
    function show(p) {
      page = ((p - 1 + total) % total) + 1;
      cards.forEach((c) => { c.hidden = Number(c.dataset.reviewPage) !== page; });
      pageBtns.forEach((b) => {
        const on = Number(b.dataset.reviewGo) === page;
        b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    }
    wrap.addEventListener('click', (e) => {
      const go = e.target.closest('[data-review-go]');
      const step = e.target.closest('[data-review-step]');
      if (go) show(Number(go.dataset.reviewGo));
      if (step) show(page + Number(step.dataset.reviewStep));
    });
    let sx = null;
    wrap.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    wrap.addEventListener('touchend', (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 50) { e.stopPropagation(); show(page + (dx < 0 ? 1 : -1)); }
    });
  });
})();