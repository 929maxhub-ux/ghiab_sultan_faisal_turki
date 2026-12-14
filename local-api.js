/* بديل server.js داخل المتصفح: يحفظ البيانات في localStorage */
(function () {
  const K = n => 'ws_' + n, USER = /^[a-z0-9._-]{1,60}$/i, DATE = /^\d{4}-\d{2}-\d{2}$/;
  const load = n => { try { const v = localStorage.getItem(K(n)); if (v) return JSON.parse(v); } catch (e) {} return JSON.parse(JSON.stringify(WS_SEED[n])); };
  const save = (n, v) => localStorage.setItem(K(n), JSON.stringify(v));
  const now = () => new Date().toISOString();
  const clean = v => String(v == null ? '' : v).normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff<>|]/g, '').replace(/\s+/g, ' ').trim();
  const res = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const bad = (m, s = 400) => res({ error: m }, s);
  const teacherName = v => { const u = String(v || '').toLowerCase(); return USER.test(u) && u !== 'admin' ? u : ''; };

  function api(path, q, b) {
    const post = b !== null;
    if (path === 'attendance') {
      const all = load('attendance');
      if (!post) { const d = q.get('date'); return res(d ? Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(d + '|'))) : all); }
      const f = ['date', 'grade', 'cls', 'teacher', 'period'].map(x => String(b[x] || ''));
      if (!DATE.test(f[0]) || f.some(x => !x || x.length > 60 || x.includes('|')) || !/^[1-8]$/.test(f[4]) || !b.records) return bad('bad request');
      const records = {};
      Object.entries(b.records).slice(0, 200).forEach(([n, s]) => { if (n.length <= 120 && ['present', 'absent', 'late', 'full'].includes(s)) records[n] = s; });
      all[f.join('|')] = { savedAt: now(), records }; save('attendance', all);
      const u = teacherName(f[3]);
      if (u) { const p = load('presence'); p[u] = { ...p[u], lastRecordAt: Date.now(), lastRecord: { date: f[0], grade: f[1], cls: f[2], period: f[4] } }; save('presence', p); }
      return res({ ok: true });
    }
    if (path === 'profiles') return res({ profiles: load('profiles') });
    if (path === 'profile') {
      const u = teacherName(b.username), name = clean(b.name), all = load('profiles');
      if (!u) return bad('bad username');
      if (name && (name.length < 2 || name.length > 60)) return bad('bad name');
      if (name) all[u] = { name, updatedAt: now() }; else delete all[u];
      save('profiles', all); return res({ ok: true, name });
    }
    if (path === 'presence') {
      const all = load('presence'), t = Date.now();
      const on = p => p.online !== false && !!p.lastSeen && t - p.lastSeen <= 90000;
      if (post) {
        const u = teacherName(b.username); if (!u) return bad('bad username');
        const old = all[u] || {}, rec = b.activity === 'recording' && !b.offline, was = on(old);
        all[u] = b.offline === true
          ? { ...old, lastSeen: t, online: false, activity: 'idle', grade: '', cls: '', period: '', visible: false, lastLogout: t }
          : { ...old, lastSeen: t, online: true, activity: rec ? 'recording' : 'idle', visible: b.visible !== false,
              grade: rec ? String(b.grade || '') : '', cls: rec ? String(b.cls || '') : '', period: rec ? String(b.period || '') : '',
              sessionStart: was && old.sessionStart || t, lastLogin: was && old.lastLogin || t };
        save('presence', all); return res({ ok: true });
      }
      const out = {};
      for (const [u, p] of Object.entries(all)) {
        const o = on(p);
        out[u] = { online: o, activity: o ? p.activity : 'idle', visible: o && p.visible !== false, grade: o ? p.grade : '', cls: o ? p.cls : '', period: o ? p.period : '',
          lastSeen: p.lastSeen || null, sessionStart: o ? p.sessionStart : null, lastLogin: p.lastLogin || null, lastLogout: p.lastLogout || null, lastRecordAt: p.lastRecordAt || null, lastRecord: p.lastRecord || null };
      }
      return res({ now: t, presence: out });
    }
    if (path === 'prefs') {
      const all = load('prefs'); if (!post) return res({ prefs: all });
      const u = teacherName(b.username), subject = clean(b.subject);
      if (!u || subject.length > 60) return bad('bad request');
      const days = [...new Set(b.reserveDays || [])].filter(d => ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].includes(d));
      if (subject || days.length) all[u] = { subject, reserveDays: days, updatedAt: now() }; else delete all[u];
      save('prefs', all); return res({ ok: true, prefs: all[u] || { subject: '', reserveDays: [] } });
    }
    const list = load('reserves');
    if (path === 'reserves' && !post) {
      const t = (q.get('teacher') || '').toLowerCase(), from = q.get('from') || '';
      return res({ reserves: list.filter(r => (!t || r.teacher === t) && (!from || r.date >= from)) });
    }
    if (path === 'reserves') {
      const u = teacherName(b.teacher), gradeClass = clean(b.gradeClass), note = clean(b.note), time = v => /^\d{2}:\d{2}$/.test(v) ? v : '';
      if (!u || !b.id || !DATE.test(b.date) || !/^[1-8]$/.test(b.period) || !gradeClass || note.length > 200) return bad('bad request');
      if (!list.some(r => r.id === String(b.id))) list.push({ id: String(b.id), date: b.date, day: clean(b.day), period: String(b.period), teacher: u, gradeClass, startTime: time(b.startTime), endTime: time(b.endTime), note, status: 'active', createdAt: now() });
    } else if (path === 'reserves/cancel') {
      const r = list.find(x => x.id === String(b.id)); if (!r) return bad('not found', 404);
      if (r.status !== 'cancelled') { r.status = 'cancelled'; r.cancelledAt = now(); }
    } else if (path === 'reserves/seen') {
      const u = String(b.username || '').toLowerCase(), ids = (b.ids || []).map(String);
      list.forEach(r => { if (r.teacher === u && ids.includes(r.id)) { const k = r.status === 'cancelled' ? 'cancelSeenAt' : 'seenAt'; r[k] = r[k] || now(); } });
    } else return bad('not found', 404);
    save('reserves', list); return res({ ok: true });
  }

  const realFetch = window.fetch && window.fetch.bind(window);
  window.fetch = async function (input, opt) {
    const url = String(input), [path, query] = url.split('?'), name = path.replace(/^\.?\//, '');
    if (name.startsWith('api/')) {
      try { return api(name.slice(4), new URLSearchParams(query), opt && opt.method === 'POST' ? JSON.parse(opt.body) : null); }
      catch (e) { return bad('write failed', 500); }
    }
    if (name in WS_FILES) return res(WS_FILES[name]);
    return realFetch(input, opt);
  };
  navigator.sendBeacon = function (url, blob) {
    // يُستخدم عند إغلاق الصفحة فقط، لذلك يجب أن ينفذ فوراً
    try { const u = JSON.parse(localStorage.getItem('workstationAuth')).username; api('presence', null, { username: u, offline: true }); } catch (e) {}
    return true;
  };

  /* نقل البيانات بين الأجهزة */
  const NAMES = ['attendance', 'presence', 'profiles', 'prefs', 'reserves'];
  const stamp = x => x ? Math.max(...['savedAt', 'updatedAt', 'createdAt', 'cancelledAt', 'seenAt', 'cancelSeenAt', 'lastSeen', 'lastRecordAt'].map(k => +new Date(x[k] || 0))) : -1;
  const byId = (a, b) => { const m = new Map(a.map(x => [x.id, x])); b.forEach(x => { if (stamp(x) > stamp(m.get(x.id))) m.set(x.id, x); }); return [...m.values()]; };
  const history = () => JSON.parse(localStorage.getItem('workstationScheduleHistory') || '[]');
  function exportData() {
    const d = { history: history() }; NAMES.forEach(n => d[n] = load(n));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
    a.download = 'workstation-' + now().slice(0, 10) + '.json'; a.click();
  }
  async function importData(file) {
    try {
      const d = JSON.parse(await file.text());
      NAMES.forEach(n => {
        if (!d[n]) return;
        const cur = load(n);
        if (n === 'reserves') return save(n, byId(cur, d[n]));
        for (const [k, v] of Object.entries(d[n])) if (stamp(v) > stamp(cur[k])) cur[k] = v;
        save(n, cur);
      });
      if (d.history) localStorage.setItem('workstationScheduleHistory', JSON.stringify(byId(history(), d.history)));
      alert('تم دمج البيانات'); location.reload();
    } catch (e) { alert('تعذر استيراد الملف'); }
  }
  addEventListener('DOMContentLoaded', () => {
    if (!/(index|admin)\.html$/.test(location.pathname)) return;
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;gap:8px;justify-content:center;padding:16px';
    const btn = (text, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'button secondary'; x.textContent = text; x.onclick = fn; box.append(x); };
    const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.json'; pick.onchange = () => pick.files[0] && importData(pick.files[0]);
    btn('تصدير البيانات', exportData); btn('استيراد ودمج', () => pick.click());
    document.body.append(box);
  });
})();
