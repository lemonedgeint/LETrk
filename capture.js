/* Lemonedge attribution — CAPTURE. Loaded in Webflow head. Writes le_* to localStorage. */
;(function () {
  'use strict';

  var PREFIX = 'le_';
  var CONSENT_REQUIRED = false;        // flip to true to gate capture on consent
  function hasConsent() { return true; } // hook to the cookie banner when gating is on

  var TRACKING = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'gclid', 'gbraid', 'wbraid', 'msclkid',
  ];

  function makeStore(storage) {
    return {
      get: function (k) { try { return storage.getItem(PREFIX + k); } catch (e) { return null; } },
      set: function (k, v) { try { storage.setItem(PREFIX + k, v); } catch (e) {} },
    };
  }

  function runCapture(deps) {
    var params = deps.params, store = deps.store, session = deps.session;
    var nowISO = deps.nowISO, pathname = deps.pathname, referrer = deps.referrer;

    // Trimmed URL param, or null when absent/blank.
    function p(k) { var v = params.get(k); return (v && v.trim() !== '') ? v.trim() : null; }

    // 1) Last-touch tracking params — value + timestamp (timestamp drives expiry on read).
    TRACKING.forEach(function (k) {
      var v = p(k);
      if (v) store.set(k, JSON.stringify({ value: v, ts: nowISO }));
    });

    // Infer source/medium from ad click IDs when no explicit utm_source is set.
    // Google auto-tagging sends gclid/gbraid/wbraid with no utm_*; Microsoft sends msclkid.
    var effSource = p('utm_source');
    var effMedium = p('utm_medium');
    if (!effSource) {
      if (p('gclid') || p('gbraid') || p('wbraid')) { effSource = 'google'; effMedium = effMedium || 'cpc'; }
      else if (p('msclkid')) { effSource = 'bing'; effMedium = effMedium || 'cpc'; }
      // Synthesize the last-touch source/medium for click-ID-only ad traffic.
      if (effSource) {
        store.set('utm_source', JSON.stringify({ value: effSource, ts: nowISO }));
        store.set('utm_medium', JSON.stringify({ value: effMedium, ts: nowISO }));
      }
    }

    // 2) First-touch campaign — write once, on the first campaign touch
    //    (explicit utm_source, or an inferred ad click).
    if (effSource && !store.get('first_utm_source')) {
      store.set('first_utm_source', effSource);
      store.set('first_utm_medium', effMedium || '');
      store.set('first_utm_campaign', p('utm_campaign') || '');
    }

    // 3) First-touch context — write once on the first visit ever.
    if (!store.get('first_landing_page')) {
      store.set('first_landing_page', pathname);
      store.set('first_referrer', (referrer && referrer !== '') ? referrer : 'direct');
      store.set('first_visit_date', nowISO);
    }

    // 4) Once per session: bump visit_count and set last_landing_page (the entry page).
    try {
      if (session && !session.getItem(PREFIX + 'session_counted')) {
        var n = parseInt(store.get('visit_count') || '0', 10);
        store.set('visit_count', String((isNaN(n) ? 0 : n) + 1));
        store.set('last_landing_page', pathname);
        session.setItem(PREFIX + 'session_counted', '1');
      }
    } catch (e) { /* sessionStorage blocked — ignore */ }
  }

  function capture() {
    if (CONSENT_REQUIRED && !hasConsent()) return;
    runCapture({
      params: new URLSearchParams(window.location.search),
      store: makeStore(window.localStorage),
      session: window.sessionStorage,
      nowISO: new Date().toISOString(),
      pathname: window.location.pathname,
      referrer: document.referrer,
    });
  }

  // ---- exposed for tests; harmless in production ----
  var root = (typeof window !== 'undefined') ? window : globalThis;
  root.LEtrk = root.LEtrk || {};
  root.LEtrk.capture = capture;
  root.LEtrk._makeStore = makeStore;
  root.LEtrk._runCapture = runCapture;

  // Auto-run in the browser unless a test opts out.
  if (typeof window !== 'undefined' && root.LEtrk_AUTORUN !== false) {
    capture();
  }
})();
