/* Forasteiros – camada de dados oficial (Supabase).
   Sem FO_CONFIG preenchido, roda o app em modo demonstração. */
(() => {
  const C = window.FO_CONFIG || {};
  const K = 'fo_demo_v1';
  const loadApp = () => new Promise(r => { const s = document.createElement('script'); s.src = 'app.js'; s.onload = r; document.body.appendChild(s); });
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) { addEventListener('DOMContentLoaded', loadApp); return; }

  const sb = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  window.foSb = sb;
  const css = document.createElement('style');
  css.textContent = '.demo,#phbtn,#phone,[data-act=phOpen],[data-act=ifSim]{display:none!important}';
  document.head.appendChild(css);

  /* ---------- mapeamento tabela <-> estado do app ---------- */
  const M = {
    cardapio: { key: 'card', to: r => ({ id: r.id, nome: r.nome, cat: r.cat, preco: +r.preco, custo: +r.custo, pausado: r.pausado }),
      from: c => ({ id: c.id, nome: c.nome, cat: c.cat, preco: c.preco, custo: c.custo ?? 0, pausado: !!c.pausado }) },
    entregadores: { key: 'ent', to: r => ({ id: r.id, nome: r.nome, tel: r.tel || '', por: +r.por, trk: r.trk, on: r.online, lat: r.lat, lon: r.lon, visto: r.visto_em }),
      from: e => ({ id: e.id, nome: e.nome, tel: e.tel, por: e.por, trk: e.trk, online: !!e.on }) },
    pedidos: { key: 'ped', to: r => ({ id: r.id, num: r.num, data: +r.data, origem: r.origem, tipo: r.tipo, cliente: r.cliente, tel: r.tel || '', end: r.endereco || '', itens: r.itens || [], manual: +r.manual, taxa: +r.taxa, ent: r.ent_id || '', forma: r.forma, pago: r.pago, status: r.status, obs: r.obs || '', anuncio: r.anuncio, prio: r.prio, aceito: r.aceito, ifid: r.ifood_id, ifd: r.ifood || null, hist: r.hist || {} }),
      from: p => ({ id: p.id, num: p.num, data: p.data, origem: p.origem, tipo: p.tipo, cliente: p.cliente, tel: p.tel, endereco: p.end, itens: p.itens, manual: p.manual || 0, taxa: p.taxa || 0, ent_id: p.ent || null, forma: p.forma, pago: !!p.pago, status: p.status, obs: p.obs, anuncio: p.anuncio || null, prio: !!p.prio, aceito: p.aceito !== false, ifood_id: p.ifid || null, ifood: p.ifd || null, hist: p.hist || {} }) },
    lancamentos: { key: 'lanc', to: r => ({ id: r.id, data: +r.data, tipo: r.tipo, desc: r.descr, cat: r.cat, valor: +r.valor, entId: r.ent_id || undefined }),
      from: l => ({ id: l.id, data: l.data, tipo: l.tipo, descr: l.desc, cat: l.cat, valor: l.valor, ent_id: l.entId || null }) },
    promocoes: { key: 'promos', to: r => ({ id: r.id, nome: r.nome, desc: r.descr, ativo: r.ativo }),
      from: x => ({ id: x.id, nome: x.nome, descr: x.desc, ativo: !!x.ativo }) },
    conversas: { key: 'conv', to: r => ({ id: r.id, nome: r.nome, tel: r.tel || '', nao: r.nao, ped: r.ped, dono: r.dono, msgs: r.msgs || [] }),
      from: c => ({ id: c.id, nome: c.nome, tel: c.tel, nao: c.nao || 0, ped: c.ped || 0, dono: !!c.dono, msgs: c.msgs }) }
  };
  const get = (S, k) => k === 'conv' ? S.wa.conv : S[k];
  let base = {}, me = null, muted = false, newUsersBase = new Set();

  async function loadAll() {
    const out = {};
    await Promise.all(Object.keys(M).map(async t => {
      const { data, error } = await sb.from(t).select('*'); if (error) throw error;
      out[t] = data.map(M[t].to);
    }));
    const { data: cfg } = await sb.from('config').select('dados').eq('id', 1).maybeSingle();
    const { data: perfis } = await sb.from('perfis').select('*');
    const d = (cfg && cfg.dados) || {};
    return {
      v: 1, cfg: d.cfg || { taxa: 5 }, resg: d.resg || {}, iflog: d.iflog || [], ag: [],
      seq: Math.max(1000, d.seq || 0, ...out.pedidos.map(p => p.num)),
      users: (perfis || []).map(u => ({ id: u.id, u: u.login, nome: u.nome, role: u.role, entId: u.ent_id || undefined })),
      card: out.cardapio, ent: out.entregadores, ped: out.pedidos, lanc: out.lancamentos, promos: out.promocoes,
      wa: { on: true, conv: out.conversas }
    };
  }
  const snap = S => { const b = {}; for (const t in M) b[t] = Object.fromEntries(get(S, M[t].key).map(x => [x.id, JSON.stringify(M[t].from(x))])); b.config = JSON.stringify({ cfg: S.cfg, resg: S.resg, iflog: S.iflog, seq: S.seq }); return b; };

  /* ---------- envio de alterações ---------- */
  let timer = null;
  function schedule() { if (muted) return; clearTimeout(timer); timer = setTimeout(push, 600); }
  async function push() {
    const fo = window.__fo; if (!fo) return; const S = fo.S;
    // mensagens novas da loja -> WhatsApp de verdade
    for (const c of S.wa.conv) c.msgs.forEach((m, i) => { if (m.de === 'e' && !m.sent && !m.err) { m.sent = true; sb.functions.invoke('enviar-whatsapp', { body: { conversa_id: c.id, idx: i, tel: c.tel, texto: m.t, audio_url: m.audio && m.audio.url } }).catch(() => { m.err = true; }); } });
    const now = snap(S);
    for (const t in M) {
      const up = [], del = [];
      for (const id in now[t]) if (now[t][id] !== (base[t] || {})[id]) up.push(JSON.parse(now[t][id]));
      for (const id in (base[t] || {})) if (!(id in now[t])) del.push(id);
      if (up.length) { const { error } = await sb.from(t).upsert(up); if (error) fo.toast('Erro ao salvar: ' + error.message); }
      if (del.length) await sb.from(t).delete().in('id', del);
      // iFood: mudança de status de pedido iFood -> API do iFood
      if (t === 'pedidos') up.filter(p => p.origem === 'ifood').forEach(p => { const old = base[t][p.id] && JSON.parse(base[t][p.id]); const k = q => q && JSON.stringify([q.status, q.aceito, q.ifood && q.ifood.pronto, q.ifood && q.ifood.cancel, q.ifood && q.ifood.disputa && q.ifood.disputa.resp]); if (!old || k(old) !== k(p)) sb.functions.invoke('ifood-acao', { body: { pedido_id: p.id } }).then(({ data, error }) => { if (error || (data && data.ok === false)) fo.toast('iFood: ' + ((data && data.erro) || (error && error.message) || 'falha ao sincronizar')); }); });
    }
    if (now.config !== base.config) { // mescla com o que o servidor gravou (logs do iFood, controle do relatório etc.)
      const { data: atual } = await sb.from('config').select('dados').eq('id', 1).maybeSingle();
      const cur = (atual && atual.dados) || {}; const mine = JSON.parse(now.config);
      const vistos = new Set(); const iflog = [...(cur.iflog || []), ...(mine.iflog || [])].filter(l => { const k = l.h + l.t; if (vistos.has(k)) return false; vistos.add(k); return true; }).sort((x, y) => y.h - x.h).slice(0, 50);
      await sb.from('config').upsert({ id: 1, dados: { ...cur, ...mine, iflog, seq: Math.max(cur.seq || 0, mine.seq || 0) } });
    }
    // usuários criados na tela Usuários
    for (const u of S.users) if (!newUsersBase.has(u.id) && u.p) { newUsersBase.add(u.id); const { error } = await sb.functions.invoke('criar-usuario', { body: { nome: u.nome, login: u.u, senha: u.p, role: u.role, ent_id: u.entId || null } }); fo.toast(error ? 'Erro ao criar usuário' : 'Usuário criado no servidor'); delete u.p; }
    base = now;
  }
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { _set(k, v); if (k === K && me) schedule(); };

  // vínculo e status da loja no iFood
  const ifCmd = async (body) => { await push(); const { data, error } = await sb.functions.invoke('ifood-acao', { body }); if (error || !data || data.ok === false) throw new Error((data && data.erro) || (error && error.message) || 'falha'); return data; };
  window.__foIf = {
    status: async () => { const { data, error } = await sb.rpc('ifood_status'); if (error) throw error; return data; },
    vincular: () => ifCmd({ cmd: 'vincular', pedido_id: null }),
    codigo: (codigo) => ifCmd({ cmd: 'codigo', codigo, pedido_id: null }),
    loja: () => ifCmd({ cmd: 'loja', pedido_id: null }),
  };
  // motivos de cancelamento vindos do iFood (tela de cancelar)
  window.__foIfMotivos = async (p) => { await push(); const { data, error } = await sb.functions.invoke('ifood-acao', { body: { pedido_id: p.id, cmd: 'motivos' } }); if (error || !data || data.ok === false) throw new Error((data && data.erro) || (error && error.message) || 'falha'); return data.motivos || []; };

  /* ---------- recebimento em tempo real ---------- */
  let rt = null;
  // conexão do WhatsApp por QR code (ponte)
  async function waStatus() { const { data } = await sb.from('wa_status').select('*').eq('id', 1).maybeSingle(); if (data) { window.__foWa = data; const fo = window.__fo; if (fo && /whatsapp/.test(location.hash) && !document.activeElement?.matches?.('input,textarea')) fo.render(); } }
  window.__foWaCmd = async (c) => { const { error } = await sb.from('wa_status').update({ comando: c }).eq('id', 1); if (error) window.__fo.toast('Erro: ' + error.message); };
  function listen() {
    waStatus();
    sb.channel('fo-wa').on('postgres_changes', { event: '*', schema: 'public', table: 'wa_status' }, waStatus).subscribe();
    const ch = sb.channel('fo');
    [...Object.keys(M), 'config', 'perfis'].forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => { clearTimeout(rt); rt = setTimeout(refresh, 400); }));
    ch.subscribe();
  }
  async function refresh() {
    const fo = window.__fo; if (!fo) return;
    const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !document.getElementById('modal').hidden;
    if (busy) { rt = setTimeout(refresh, 2000); return; }
    clearTimeout(timer); await push();
    const S = await loadAll(); const keep = fo.S;
    S.ag = keep.ag; S.agPend = keep.agPend; S.wa.on = true;
    fo.S = S; base = snap(S); muted = true; _set(K, JSON.stringify(S)); muted = false; fo.render(); mapas();
    const novo = S.ped.find(p => p.origem === 'ifood' && !p.aceito && p.status === 'novo' && !keep.ped.some(q => q.id === p.id));
    if (novo) fo.A.ifOpen(novo.id); // alerta sonoro de pedido iFood
  }

  /* ---------- mapas reais (Leaflet + OpenStreetMap) ---------- */
  let LF = null;
  function leaflet() { if (LF) return LF; LF = new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'; s.onload = r; document.head.appendChild(s); }); return LF; }
  async function mapas() {
    const fo = window.__fo; if (!fo) return;
    const box = document.getElementById('livemap') || document.getElementById('trkmap'); if (!box) return;
    await leaflet(); const S = fo.S; const loja = [S.cfg.lojaLat || -22.8858, S.cfg.lojaLon || -47.0700];
    const id = box.id; box.id = id + '-real'; box.innerHTML = ''; box.style.height = '340px';
    const m = L.map(box).setView(loja, 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    L.marker(loja).addTo(m).bindTooltip('Forasteiros', { permanent: true });
    const pts = [loja];
    S.ent.filter(e => e.lat && e.lon && (id === 'livemap' || S.ped.some(p => p.ent === e.id))).forEach(e => {
      L.circleMarker([e.lat, e.lon], { radius: 11, color: '#fff', weight: 3, fillColor: e.on ? '#3b82f6' : '#71717a', fillOpacity: 1 }).addTo(m).bindTooltip(e.nome, { permanent: true }); pts.push([e.lat, e.lon]);
    });
    if (pts.length > 1) m.fitBounds(pts, { padding: [40, 40] });
  }
  new MutationObserver(() => { if (document.getElementById('livemap') || document.getElementById('trkmap')) mapas(); }).observe(document.body, { childList: true, subtree: true });

  /* ---------- gravação de áudio real ---------- */
  function audioReal() {
    const A = window.__fo.A; let rec = null, chunks = [], t0 = 0, iv = null;
    const bar = () => { const b = document.getElementById('recbar'), f = document.getElementById('wsend'); if (!b) return; if (!rec) { b.hidden = true; if (f) f.hidden = false; return; } const s = (Date.now() - t0) / 1000; b.hidden = false; if (f) f.hidden = true; b.innerHTML = `<button type="button" class="wib" data-act="recCancel">🗑</button><span class="rdot"></span><b>${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}</b><div class="wv live" style="flex:1"></div><button type="button" class="wib snd on" data-act="recSend">➤</button>`; };
    A.recStart = async () => { try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); rec = new MediaRecorder(st); chunks = []; rec.ondataavailable = e => chunks.push(e.data); rec.start(); t0 = Date.now(); iv = setInterval(bar, 300); bar(); } catch (e) { window.__fo.toast('Permita o microfone para gravar áudio'); } };
    const stop = () => new Promise(r => { if (!rec) return r(null); rec.onstop = () => r(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); rec.stop(); rec.stream.getTracks().forEach(t => t.stop()); });
    A.recCancel = async () => { await stop(); rec = null; clearInterval(iv); bar(); };
    A.recSend = async () => { const dur = (Date.now() - t0) / 1000; const blob = await stop(); rec = null; clearInterval(iv); bar(); if (!blob) return;
      const fo = window.__fo, S = fo.S, sel = document.querySelector('.wc.on'); const c = S.wa.conv.find(x => x.id === (sel && sel.dataset.id)); if (!c) return;
      const path = `${c.id}/${Date.now()}.${blob.type.includes('ogg') ? 'ogg' : 'webm'}`;
      const { error } = await sb.storage.from('audios').upload(path, blob, { contentType: blob.type }); if (error) return fo.toast('Erro ao enviar áudio');
      const url = sb.storage.from('audios').getPublicUrl(path).data.publicUrl;
      c.msgs.push({ de: 'e', t: '', h: Date.now(), audio: { dur: Math.max(1, Math.round(dur)), url } }); fo.save(); fo.render(); };
    const play0 = A.aPlay; A.aPlay = k => { const [cid, i] = k.split('_'); const c = window.__fo.S.wa.conv.find(x => x.id === cid); const m = c && c.msgs[+i]; if (m && m.audio && m.audio.url) new Audio(m.audio.url).play().catch(() => {}); play0(k); };
    A.logout = async () => { await sb.auth.signOut(); localStorage.removeItem('fo_user'); location.reload(); };
  }

  /* ---------- início ---------- */
  async function start() {
    const tk = location.hash.match(/^#pedido-(\d+)$/);
    const { data: { session } } = await sb.auth.getSession();
    if (!session && tk) return publico(+tk[1]);
    if (!session) return loginForm();
    const { data: p } = await sb.from('perfis').select('*').eq('id', session.user.id).maybeSingle();
    if (!p) { alertLogin('Usuário sem perfil. Peça ao administrador para cadastrar.'); return; }
    me = p; const S = await loadAll(); base = snap(S);
    muted = true; _set(K, JSON.stringify(S)); _set('fo_user', p.login); muted = false;
    await loadApp();
    newUsersBase = new Set(window.__fo.S.users.map(u => u.id));
    if (C.SITE_URL) window.__fo.S.cfg.site = C.SITE_URL;
    window.__fo.S.wa.conv.forEach(c => c.msgs.forEach(m => { m.sent = true; })); // nada antigo é reenviado
    audioReal(); listen(); schedule();
  }
  function alertLogin(t) { const e = document.getElementById('lerr'); if (e) e.textContent = t; }
  function loginForm() {
    document.getElementById('login').hidden = false;
    document.getElementById('lf').addEventListener('submit', async e => {
      e.preventDefault(); e.stopImmediatePropagation();
      const f = e.target; let u = f.elements.u.value.trim(); if (!u.includes('@')) u += '@forasteiros.app';
      const { error } = await sb.auth.signInWithPassword({ email: u, password: f.elements.p.value });
      if (error) return alertLogin('Usuário ou senha incorretos.');
      location.reload();
    }, true);
  }
  async function publico(num) {
    const run = async first => {
      const { data, error } = await sb.rpc('rastrear', { p_num: num });
      const S = { v: 1, cfg: { taxa: 5, cidade: 'Campinas - SP', site: C.SITE_URL || '' }, users: [], card: [], ent: [], ped: [], lanc: [], promos: [], resg: {}, iflog: [], ag: [], wa: { on: true, conv: [] }, seq: 1000 };
      if (!error && data) { S.ped = [M.pedidos.to(data.pedido)]; if (data.entregador) S.ent = [M.entregadores.to(data.entregador)]; }
      muted = true; _set(K, JSON.stringify(S)); localStorage.removeItem('fo_user'); muted = false;
      if (first) await loadApp(); else { window.__fo.S = S; window.__fo.render(); }
    };
    await run(true); setInterval(() => run(false), 15000);
  }
  addEventListener('DOMContentLoaded', start);
})();
