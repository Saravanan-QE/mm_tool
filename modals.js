/* One address per page: GitHub Pages also serves /sip and /index.html, so send
   those to the canonical URL. Query strings and #anchors are kept. */
(function () {
    var link = document.querySelector('link[rel="canonical"]');
    if (!link || location.hostname !== 'moneymindtool.com') return;
    var target = new URL(link.href);
    if (target.origin === location.origin && target.pathname !== location.pathname) {
        location.replace(target.pathname + location.search + location.hash);
    }
})();

function openModal(id) {
    document.getElementById(id).classList.add('show');
    if (typeof gtag === 'function') gtag('event', 'open_modal', { event_category: 'Modal', event_label: id });
}
function closeModal(id) {
    document.getElementById(id).classList.remove('show');
}
document.querySelectorAll('.mm-modal').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('show'); });
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.mm-modal.show').forEach(m => m.classList.remove('show'));
});

/* ── Trust signals: author byline + last-updated + About page link ──────────
   Reads the page's own JSON-LD (author + dateModified) and surfaces it under
   the H1, and points the footer "About" to the real /about.html page. Keeps a
   single source of truth so no per-page dates are hardcoded. */
(function () {
    // Path prefix so links work from both / and /blog/ pages.
    var prefix = /\/blog\//.test(location.pathname) ? '../' : '';
    var aboutHref = prefix + 'about.html';

    function schemaFacts() {
        var author = null, modified = null;
        var nodes = document.querySelectorAll('script[type="application/ld+json"]');
        for (var i = 0; i < nodes.length; i++) {
            var data;
            try { data = JSON.parse(nodes[i].textContent); } catch (e) { continue; }
            var items = Array.isArray(data) ? data : (data['@graph'] || [data]);
            for (var j = 0; j < items.length; j++) {
                var it = items[j];
                if (!it || typeof it !== 'object') continue;
                if (!modified && it.dateModified) modified = it.dateModified;
                if (!author && it.author && it.author.name) author = it.author.name;
            }
            if (author && modified) break;
        }
        return { author: author, modified: modified };
    }

    function fmtDate(iso) {
        var d = new Date(iso);
        if (isNaN(d)) return null;
        var m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return d.getDate() + ' ' + m[d.getMonth()] + ' ' + d.getFullYear();
    }

    function insertByline() {
        var main = document.querySelector('main.mm-main');
        if (!main) return;
        var h1 = main.querySelector('h1');
        if (!h1 || main.querySelector('.mm-byline')) return;

        var f = schemaFacts();
        var author = f.author || 'MoneyMindTool Editorial Team';
        var parts = [];
        parts.push('By <a href="' + aboutHref + '" rel="author">' + author + '</a>');
        parts.push('<span class="mm-verified">✓ Reviewed for FY 2026-27</span>');
        var when = f.modified && fmtDate(f.modified);
        if (when) parts.push('<span>Last updated ' + when + '</span>');

        var by = document.createElement('div');
        by.className = 'mm-byline';
        by.innerHTML = parts.join(' <span class="mm-byline-sep">·</span> ');
        h1.parentNode.insertBefore(by, h1.nextSibling);
    }

    function linkFooterAbout() {
        var btn = document.querySelector('.mm-footer button[onclick*="aboutModal"]');
        if (btn) {
            var a = document.createElement('a');
            a.href = aboutHref;
            a.textContent = 'About';
            if (btn.parentNode) btn.parentNode.replaceChild(a, btn);
        }
    }

    // Wide tables scroll sideways on phones; let keyboard users scroll them too.
    function focusableTables() {
        document.querySelectorAll('.mm-table-wrap, .schedule-wrap, main [style*="overflow-x"]').forEach(function (el, i) {
            if (el.hasAttribute('tabindex')) return;
            el.setAttribute('tabindex', '0');
            el.setAttribute('role', 'region');
            el.setAttribute('aria-label', 'Scrollable table ' + (i + 1));
        });
    }

    function run() { insertByline(); linkFooterAbout(); focusableTables(); }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run);
    } else {
        run();
    }
})();

/* ── Form delivery (contact.html, web-development.html) ─────────────────────
   Resolves only when the Google Apps Script confirms the row was saved. The
   Digicreature site shares this URL and its script replies `ok: true`, so both
   replies count. See apps-script-setup.gs.
   Sent as text/plain so the browser needs no preflight, which Apps Script
   cannot answer. */
function sendForm(payload) {
    // Hidden field that only bots fill in. The script checks it too, for posts that skip this page.
    if (payload.website) return Promise.reject(new Error('rejected'));
    var timeout = new AbortController();
    var timer = setTimeout(function () { timeout.abort(); }, 20000);
    return fetch('https://script.google.com/macros/s/AKfycbyUP784zh1p-F8PgsunZvzGX5hiLTyJlHflbDfrOREp586GtLTkpU1sAFIT030yrrjQ/exec', {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: timeout.signal
    })
    .then(function (res) { return res.json(); })
    .then(function (data) { if (data.result !== 'success' && data.ok !== true) throw new Error(data.error || 'not saved'); })
    .finally(function () { clearTimeout(timer); });
}
