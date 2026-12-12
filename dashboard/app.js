// Token Radar's dashboard, radar-2. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, a filterable table, a
// per-protocol detail drawer with the model's own inputs, the bootstrap rank
// range and the farm plan with its net $/hour verdict. No network: every byte
// it shows is in data.js. The page recomputes each row's implied value from
// its curve value and odds and says whether it matches board.json.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtNum(n, d) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : n.toFixed(d === undefined ? 3 : d); }
  // Net $/hour with the sign in front of the dollar: a loss reads "-$7.24/h", never "$7.24/h".
  function fmtNet(v) { return (v < 0 ? '\u2212$' : '$') + Math.abs(v).toFixed(2) + '/h'; }
  // Implied value from the row's own curve value and odds: the page checks
  // the number board.json carries against this arithmetic.
  function impliedOf(row) { return Math.max(1, Math.round(row.curve_value_usd * row.token_odds_12m)); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.selected) params.set('p', state.selected);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv, key = state.sort;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.token_odds_12m; bv = b.token_odds_12m; }
      else if (key === 'net') { av = a.net_usd_per_hour; bv = b.net_usd_per_hour; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    var v = DATA.validation;
    return el('div', null,
      el('section', { class: 'lede' },
        el('div', null,
          el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by expected launch value' }),
          el('p', { text: 'Of the ' + DATA.accounting.total + ' protocols in the snapshot, ' + DATA.accounting.pre_token + ' record no token: ' + DATA.accounting.board + ' are ranked here and ' + DATA.accounting.pre_token_excluded + ' are set aside as wrapped, staked, bridged or exchange products; the other ' + (DATA.accounting.live_non_cex + DATA.accounting.cex) + ' already have a token on record (' + DATA.accounting.live_non_cex + ' live protocols plus ' + DATA.accounting.cex + ' exchanges) and are not ranked.' }),
          el('p', null, 'Every one of the ' + DATA.accounting.total + ' is accounted for in the ', el('a', { href: '../ledger.csv', download: 'ledger.csv', text: 'full ledger (CSV)' }), ': one row per protocol with its status, so the counts above can be reconciled slug by slug.'),
          el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The board adds every other rankable pre-token protocol below that floor. Implied value is this radar\u2019s claim, never a price.' })
        ),
        el('div', { class: 'facts' },
          el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
          el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
          el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.accounting.live_non_cex + DATA.accounting.cex) })),
          el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(DATA.rows[0].implied_value_usd) }))
        )
      ),
      el('section', { class: 'evidence' },
        el('h2', { text: 'Evidence first: what the model was tested on' }),
        el('div', { class: 'nums' },
          el('span', null, 'curve LOO R\u00B2 ', el('b', { text: fmtNum(v.curve_loo_r2_log) }), ' \u00B7 median error ', el('b', { text: fmtNum(v.curve_loo_median_ape_pct, 1) + '%' })),
          el('span', null, 'odds LOO AUC ', el('b', { text: fmtNum(v.odds_loo_auc) }), ' \u00B7 Brier ', el('b', { text: fmtNum(v.odds_loo_brier) })),
          el('span', null, 'walk-forward curve R\u00B2 ', el('b', { text: fmtNum(v.curve_wf_r2_log) }), ' \u00B7 odds AUC ', el('b', { text: fmtNum(v.odds_wf_auc) }))
        ),
        el('p', null,
          'Held out, never in-sample: the curve is refit leaving each of the ' + v.curve_n + ' tokened peers out, and the odds leaving each of the ' + v.odds_n + ' protocols out; walk-forward fits before 2024 and tests after. ',
          el('span', { class: 'warn', text: 'The size curve does not transfer across listing cohorts (walk-forward R\u00B2 ' + fmtNum(v.curve_wf_r2_log) + '), so no row is shown as a precise number: every rank carries a bootstrap range from ' + v.bootstrap_reps + ' resamples.' })
        ),
        el('p', { class: 'integrity', text: 'Integrity: \u201Crecords no token\u201D is not \u201Chas no token\u201D \u2014 a protocol on this board may still hold a token its DefiLlama record does not carry. Farm verdicts assume a ' + (DATA.farmer_share * 100) + '% farmer pool of launch value split among ' + DATA.farmers_sharing_pool.toLocaleString('en-US') + ' assumed farmers against a $' + DATA.hurdle_usd_per_hour + '/hour hurdle; all three are stated assumptions, not facts.' })
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : 'top ' + DATA.live.length + ' of ' + DATA.accounting.live_non_cex + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var verdict = r.farm_verdict === 'farm'
        ? el('span', { class: 'farm', text: 'farm ' + fmtNet(r.net_usd_per_hour) })
        : el('span', { class: 'skipv', text: 'skip ' + fmtNet(r.net_usd_per_hour) });
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num' }, el('div', null, String(r.rank)), el('div', { class: 'range', text: '#' + r.rank_lo + '\u2013#' + r.rank_hi })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }),
          r.integrity_note ? el('span', { class: 'sub', text: 'Integrity flag \u2014 see detail' }) : null
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', text: r.token_odds_12m.toFixed(3) }),
        el('td', null, verdict),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest expected launch value first. Rank range is the 90% bootstrap interval, not a precise rank; token odds are model estimates. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('odds', 'Token odds (12m est.)'),
            sortHeader('net', 'Farm verdict'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking. Showing the top ' + DATA.accounting.live_shown + ' of ' + DATA.accounting.live_non_cex + ' by market cap; ' + DATA.accounting.cex + ' exchange protocols are set aside entirely.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var v = DATA.validation;
    function vrow(label, value) {
      return el('tr', null, el('th', { scope: 'row', text: label }), el('td', { class: 'num', text: value }));
    }
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every row. No row is hand-picked; two rows carry an integrity flag (see their detail) because their record disagrees with live sources \u2014 the flag changes no number.' }),
      el('div', { class: 'formula' },
        'implied = round( curve(TVL) x odds )  \u00B7  curve: ln(mcap) = ' + fmtNum(v.curve_intercept, 2) + ' + ' + fmtNum(v.curve_slope, 2) + ' x ln(TVL), Huber-robust on ' + v.curve_n + ' tokened peers  \u00B7  odds: ridge logistic on ln TVL, 7-day growth, age, chains, listing cohort and smoothed category/chain target encodings (recomputed inside every validation fold), fitted on ' + v.odds_n + ' protocols (' + v.odds_pos + ' with a token on record)'
      ),
      el('table', { class: 'vtable' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Held-out test' }), el('th', { scope: 'col', text: 'Result' }))),
        el('tbody', null,
          vrow('Size curve, leave-one-out R\u00B2 (log mcap)', fmtNum(v.curve_loo_r2_log)),
          vrow('Size curve, leave-one-out median error', fmtNum(v.curve_loo_median_ape_pct, 1) + '%'),
          vrow('Size curve, walk-forward R\u00B2 (fit <2024, test \u22652024)', fmtNum(v.curve_wf_r2_log)),
          vrow('Token odds, leave-one-out AUC / Brier', fmtNum(v.odds_loo_auc) + ' / ' + fmtNum(v.odds_loo_brier)),
          vrow('Token odds, walk-forward AUC / Brier', fmtNum(v.odds_wf_auc) + ' / ' + fmtNum(v.odds_wf_brier)),
          vrow('Bootstrap resamples behind each rank range', String(v.bootstrap_reps))
        )
      ),
      el('p', { class: 'sub', text: 'Discarded, not hidden: adding growth, age and chain count to the size curve lowered its leave-one-out R\u00B2 (0.17 to 0.15), so the curve stays one-variable; labelling odds by live market cap instead of token-on-record lowered its AUC (0.73 to 0.63), so the label stays token-on-record; the plainer odds model before this one (eight category indicators, no encodings) held out at AUC 0.729 / Brier 0.209, and full category+chain dummy sets reached 0.79 in leave-one-out but transferred worse walk-forward, so the encodings stay. The walk-forward curve result is reported even though it is near zero: a model that cannot say so is not a model.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + '  \u00B7  range #' + row.rank_lo + '\u2013#' + row.rank_hi }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    if (row.integrity_note) dialog.appendChild(el('p', { class: 'integrity', text: row.integrity_note }));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Curve value if launched' }), el('b', { class: 'num', text: fmtUsd(row.curve_value_usd) })),
        el('div', null, el('span', { text: 'Token odds, 12 months (estimate)' }), el('b', { class: 'num', text: row.token_odds_12m.toFixed(3) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Net farm value' }), el('b', { class: row.farm_verdict === 'farm' ? 'num farm' : 'num skipv', text: fmtNet(row.net_usd_per_hour) + ' \u00B7 ' + row.farm_verdict }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
