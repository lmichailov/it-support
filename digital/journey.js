(() => {
  const header = document.querySelector('body > header');
  const menu = document.querySelector('.page-agenda nav');
  const picker = document.getElementById('current-section');
  const stageLabels = document.querySelectorAll('[data-journey-stage]');
  const hint = document.getElementById('wayfinder-text');
  const topLink = document.querySelector('.to-top');
  const frame = document.getElementById('energy-frame');
  const frameDetails = frame.closest('details');
  const bars = [...document.querySelectorAll('.journey-progress')];
  const siteEntries = [...menu.querySelectorAll('a')].map(link => ({
    id: link.hash.slice(1), link, hint: link.dataset.hint,
    target: document.getElementById(link.hash.slice(1)),
  }));
  const steps = [...document.querySelectorAll('.demo-journey a')].map(link => ({
    id: link.hash.slice(1), link, demo: link.closest('nav').dataset.demo,
    target: document.getElementById(link.hash.slice(1)),
  }));
  const previews = [...document.querySelectorAll('.case-preview[data-open]')];
  const energySteps = steps.filter(step => step.demo === 'energy-demo');
  const sectionById = new Map([...siteEntries, ...steps].map(entry => [entry.id, entry]));
  let observer;
  let resizeFrameObserver;
  let observedFrameDocument;
  let offset = 0;
  let readingLine = 0;
  let updateQueued = false;
  let routeFrame = 0;
  let pendingFrameTarget;

  function isVisible(target) {
    return target?.getClientRects().length && target.getBoundingClientRect().height > 0;
  }

  function topOf(entry) {
    return entry.target.getBoundingClientRect().top + (entry.demo === 'energy-demo'
      ? frame.getBoundingClientRect().top : 0);
  }

  function currentEntry(entries) {
    let active;
    for (const entry of entries) {
      if (!isVisible(entry.target) || (entry.demo === 'energy-demo' && !frameDetails.open)) continue;
      if (topOf(entry) <= readingLine + 1) active = entry;
    }
    return active;
  }

  function updateLocation() {
    const bottom = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const section = (bottom ? siteEntries.at(-1) : currentEntry(siteEntries)) || siteEntries[0];
    const demoSteps = steps.filter(entry => entry.demo === section.id);
    const step = currentEntry(demoSteps) || (section.id === 'email-demo' ? demoSteps[0] : undefined);
    for (const entry of siteEntries) {
      if (entry === section) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    }
    for (const entry of steps) {
      if (entry === step) entry.link.setAttribute('aria-current', 'step');
      else entry.link.removeAttribute('aria-current');
    }
    if (picker.value !== section.id) picker.value = section.id;
    const introStage = section.id === 'email-demo' ? 'Postfach' : section.id === 'energy-demo' ? 'Einstieg' : '';
    for (const label of stageLabels) label.textContent = step?.link.textContent || introStage;
    hint.textContent = step?.link.dataset.hint || section.hint;
  }

  function updateProgress() {
    const distance = document.documentElement.scrollHeight - innerHeight;
    const value = distance > 0 ? Math.max(0, Math.min(100, Math.round(100 * scrollY / distance))) : 0;
    for (const bar of bars) bar.value = value;
    topLink.hidden = scrollY < 350;
  }

  function scheduleLocation() {
    if (updateQueued) return;
    updateQueued = true;
    requestAnimationFrame(() => {
      updateQueued = false;
      updateLocation();
      updateProgress();
    });
  }

  function observeSections() {
    offset = Math.ceil(header.getBoundingClientRect().height) + 10;
    readingLine = Math.min(innerHeight - 2, offset + 24);
    document.documentElement.style.setProperty('--nav-offset', offset + 'px');
    observer?.disconnect();
    observer = new IntersectionObserver(scheduleLocation, {
      rootMargin: `-${Math.max(0, readingLine - 4)}px 0px -${Math.max(0, innerHeight - readingLine)}px 0px`,
    });
    for (const entry of [...siteEntries, ...steps]) {
      if (entry.target) observer.observe(entry.target);
    }
    scheduleLocation();
  }

  function openAncestors(target) {
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
      if (parent.matches('details')) parent.open = true;
    }
  }

  function positionTarget(target, insideFrame, focus) {
    const top = target.getBoundingClientRect().top + (insideFrame ? frame.getBoundingClientRect().top : 0);
    window.scrollTo({ top: scrollY + top - offset, behavior: 'instant' });
    if (focus) {
      if (!target.matches('a, button, input, select, textarea, summary, [tabindex]')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    scheduleLocation();
  }

  function navigate(id, focus = false) {
    pendingFrameTarget = null;
    const entry = sectionById.get(id);
    const insideFrame = entry?.demo === 'energy-demo' || id === 'sensor-detail';
    if (insideFrame) frameDetails.open = true;
    const target = insideFrame ? observedFrameDocument?.getElementById(id) : document.getElementById(id);
    if (!target) {
      if (insideFrame) pendingFrameTarget = { id, focus };
      return;
    }
    openAncestors(target);
    if (target.matches('details.case-details, #energy-modell')) target.open = true;
    if (target.id === 'energy') frameDetails.open = true;
    resizeFrame();
    cancelAnimationFrame(routeFrame);
    routeFrame = requestAnimationFrame(() => positionTarget(target, insideFrame, focus));
  }

  function follow(id) {
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    navigate(id, true);
  }

  function followLink(event, insideFrame = false) {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = link.hash.slice(1);
    if (!id || (insideFrame && !sectionById.has(id)) ||
        (!insideFrame && !sectionById.has(id) && !document.getElementById(id))) return;
    event.preventDefault();
    follow(id);
  }

  function resizeFrame() {
    const main = observedFrameDocument?.querySelector('main');
    if (!main || !frameDetails.open) return;
    const height = Math.ceil(main.getBoundingClientRect().height + 4);
    if (height > 4 && frame.style.height !== height + 'px') frame.style.height = height + 'px';
    scheduleLocation();
  }

  function initializeFrame() {
    const doc = frame.contentDocument;
    const main = doc?.querySelector('main');
    if (!main || observedFrameDocument === doc) return;
    observedFrameDocument = doc;
    for (const entry of energySteps) entry.target = doc.getElementById(entry.id);
    doc.addEventListener('click', event => followLink(event, true));
    doc.getElementById('xai-jump')?.addEventListener('click', () => follow('sensor-detail'));
    resizeFrameObserver?.disconnect();
    resizeFrameObserver = new ResizeObserver(resizeFrame);
    resizeFrameObserver.observe(main);
    resizeFrame();
    observeSections();
    if (pendingFrameTarget) navigate(pendingFrameTarget.id, pendingFrameTarget.focus);
  }

  function syncDemos() {
    for (const link of previews) {
      const demo = document.getElementById(link.dataset.open);
      link.setAttribute('aria-expanded', String(demo.open));
    }
    resizeFrame();
    scheduleLocation();
  }

  function followLocation() {
    if (location.hash) navigate(location.hash.slice(1));
    else scheduleLocation();
  }

  document.addEventListener('click', event => followLink(event));
  picker.addEventListener('change', () => follow(picker.value));
  addEventListener('popstate', followLocation);
  addEventListener('hashchange', followLocation);
  addEventListener('resize', observeSections);
  addEventListener('scrollend', scheduleLocation);
  addEventListener('scroll', () => {
    updateProgress();
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 3 || bars[0].value < 2) {
      scheduleLocation();
    }
  }, { passive: true });
  new ResizeObserver(observeSections).observe(header);
  frame.addEventListener('load', initializeFrame);
  document.querySelectorAll('details').forEach(details => details.addEventListener('toggle', syncDemos));
  document.body.classList.add('compact-demo-entry');
  observeSections();
  initializeFrame();
  syncDemos();
  followLocation();
})();
