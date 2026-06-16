/* Lemonedge attribution — POPULATE. Loaded in Webflow footer. Reads le_*, fills hidden inputs. */
;(function () {
  'use strict';

  var PREFIX = 'le_';
  var EXPIRY_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
  var CONSENT_REQUIRED = false;
  function hasConsent() { return true; }

  // storage key -> hidden input name= on the Webflow form. submission_page is handled live.
  var FIELD_MAP = {
    utm_source: 'utm_source', utm_medium: 'utm_medium', utm_campaign: 'utm_campaign',
    utm_content: 'utm_content', utm_term: 'utm_term',
    first_utm_source: 'first_utm_source', first_utm_medium: 'first_utm_medium',
    first_utm_campaign: 'first_utm_campaign',
    gclid: 'gclid', gbraid: 'gbraid', wbraid: 'wbraid', msclkid: 'msclkid',
    first_landing_page: 'first_landing_page', first_referrer: 'first_referrer',
    first_visit_date: 'first_visit_date',
    last_landing_page: 'last_landing_page', visit_count: 'visit_count',
  };

  function makeStore(storage) {
    return { get: function (k) { try { return storage.getItem(PREFIX + k); } catch (e) { return null; } } };
  }

  // URL always wins; JSON-wrapped tracking params honour expiry; plain values pass through.
  function resolveValue(key, deps) {
    var url = deps.params.get(key);
    if (url && url.trim() !== '') return url.trim();
    var raw = deps.store.get(key);
    if (raw == null) return null;
    if (raw.charAt(0) !== '{') return raw; // plain value (first-touch, counts, pages)
    try {
      var o = JSON.parse(raw);
      if (o.ts && (deps.nowMs - new Date(o.ts).getTime()) > deps.expiryMs) return null;
      return o.value;
    } catch (e) { return raw; }
  }

  function setInput(form, name, val) {
    if (val == null) return;
    var input = form.querySelector('input[name="' + name + '"]');
    if (!input) return;
    input.value = val;
    input.setAttribute('value', val);
  }

  function populateForms(doc, deps) {
    var forms = doc.querySelectorAll('form');
    Array.prototype.forEach.call(forms, function (form) {
      Object.keys(FIELD_MAP).forEach(function (key) {
        setInput(form, FIELD_MAP[key], resolveValue(key, deps));
      });
      setInput(form, 'submission_page', deps.pathname); // live: the page the form sits on
    });
  }

  function buildDeps() {
    return {
      params: new URLSearchParams(window.location.search),
      store: makeStore(window.localStorage),
      nowMs: Date.now(),
      expiryMs: EXPIRY_MS,
      pathname: window.location.pathname,
    };
  }

  function populate() {
    if (CONSENT_REQUIRED && !hasConsent()) return;
    populateForms(document, buildDeps());
  }

  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', populate);
    } else {
      populate();
    }
    // Re-resolve at the moment of interaction, independent of script load order.
    document.addEventListener('focusin', function (e) {
      if (e.target && e.target.closest && e.target.closest('form')) populate();
    });
    document.addEventListener('submit', populate, true); // capture phase, before Webflow submits
    // Catch forms revealed late (tabs / popups / Webflow interactions), debounced so an
    // animation-heavy Webflow page doesn't re-run populate on every DOM mutation.
    var moTimer;
    new MutationObserver(function () {
      clearTimeout(moTimer);
      moTimer = setTimeout(populate, 100);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // ---- exposed for tests; harmless in production ----
  var root = (typeof window !== 'undefined') ? window : globalThis;
  root.LEtrk = root.LEtrk || {};
  root.LEtrk.populate = populate;
  root.LEtrk._makeStore = makeStore;
  root.LEtrk._resolveValue = resolveValue;
  root.LEtrk._populateForms = populateForms;

  // Auto-run in the browser unless a test opts out.
  if (typeof window !== 'undefined' && root.LEtrk_AUTORUN !== false) {
    init();
  }
})();
