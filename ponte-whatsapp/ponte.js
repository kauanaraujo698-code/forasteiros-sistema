// Ponte WhatsApp por QR code (WhatsApp Web) para o sistema Forasteiros.
// Fica ligada 24h num computador/servidor. Não precisa de porta aberta: só faz conexões de saída.
//  - mostra o QR code no sistema (tabela wa_status)
//  - mensagens recebidas  -> função whatsapp-webhook do Supabase
//  - mensagens a enviar   <- fila wa_saida (preenchida pelas funções do Supabase)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import QRCode from 'qrcode';
import { createClient } from '@supabase/supabase-js';
import http from 'node:http';
import { makeWASocket, DisconnectReason, downloadMediaMessage, fetchLatestBaileysVersion, initAuthCreds, BufferJSON, proto } from '@whiskeysockets/baileys';

const DIR = path.dirname(fileURLToPath(import.meta.url));
// lê .env sem dependências
for (const l of (fs.existsSync(path.join(DIR, '.env')) ? fs.readFileSync(path.join(DIR, '.env'), 'utf8') : '').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const { SUPABASE_URL, SUPABASE_SERVICE_KEY, PONTE_CHAVE } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !PONTE_CHAVE) { console.error('Preencha o arquivo .env (veja .env.exemplo)'); process.exit(1); }

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const log = pino({ level: 'warn' });
// endereço de saúde (abre antes de tudo): servidores como o Render exigem uma porta; o Supabase "cutuca" aqui para a ponte não dormir
const saude = { conectado: false };
http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, ...saude })); }).listen(process.env.PORT || 3000);
/* ---- tudo que precisa sobreviver a reinícios fica no Supabase (tabela wa_sessao) ----
 * Assim a ponte roda em servidores grátis com disco temporário (ex.: Render) sem pedir QR de novo. */
const lerKV = async (id) => { const { data } = await db.from('wa_sessao').select('dados').eq('id', id).maybeSingle(); return data ? JSON.parse(data.dados, BufferJSON.reviver) : null; };
const gravarKV = (id, v) => db.from('wa_sessao').upsert({ id, dados: JSON.stringify(v, BufferJSON.replacer), atualizado: new Date().toISOString() }).then(({ error }) => error && console.error('wa_sessao:', error.message));
const apagarSessao = () => db.from('wa_sessao').delete().like('id', 'auth:%');
async function authSupabase() {
  const creds = (await lerKV('auth:creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const out = {};
          const { data } = await db.from('wa_sessao').select('id,dados').in('id', ids.map((i) => `auth:${type}-${i}`));
          for (const r of data || []) { let v = JSON.parse(r.dados, BufferJSON.reviver); if (type === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v); out[r.id.slice(`auth:${type}-`.length)] = v; }
          return out;
        },
        set: async (data) => {
          const up = [], del = [];
          for (const type in data) for (const id in data[type]) { const v = data[type][id]; const k = `auth:${type}-${id}`; v ? up.push({ id: k, dados: JSON.stringify(v, BufferJSON.replacer) }) : del.push(k); }
          if (up.length) await db.from('wa_sessao').upsert(up);
          if (del.length) await db.from('wa_sessao').delete().in('id', del);
        },
      },
    },
    saveCreds: () => gravarKV('auth:creds', creds),
  };
}
let mapa = (await lerKV('contatos')) || {}; // número -> jid (contas que chegam como @lid)
let tMapa = null; const salvaMapa = () => { clearTimeout(tMapa); tMapa = setTimeout(() => gravarKV('contatos', mapa), 2000); };
let sock = null, conectado = false;

/* ================= TRAVA ANTIBLOQUEIO =================
 * Reduz (não zera) o risco de restrição: o WhatsApp bloqueia principalmente
 * quem manda mensagem para quem nunca falou com o número, em volume, rápido e repetido.
 */
const TRAVA = {
  intervaloMin: 4000, intervaloMax: 9000,   // espera aleatória entre envios
  porMinuto: 8, porHora: 120, porDia: 600,  // tetos de envio
  janelaContatoDias: 30,                    // só envia para quem mandou mensagem nos últimos 30 dias
  marketingPorDia: 40,                      // promoções/disparos por dia
  marketingHoras: [9, 21],                  // promoções só entre 9h e 21h
  mesmoTextoMaxContatos: 15,                // mesmo texto para muitos contatos = cara de spam
};
let tv = { ultimaFala: {}, envios: [], textos: {}, mkt: {}, dia: '', ...((await lerKV('trava')) || {}) };
let tTv = null; const salvaTv = () => { clearTimeout(tTv); tTv = setTimeout(() => gravarKV('trava', tv), 2000); };
const hojeStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const horaSP = () => +new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false });
function novoDia() { const d = hojeStr(); if (tv.dia !== d) { tv.dia = d; tv.textos = {}; tv.mkt = {}; } }
const hash = (t) => { let h = 0; for (const c of t.trim().toLowerCase()) h = (h * 31 + c.charCodeAt(0)) | 0; return String(h); };
let ultimoEnvio = 0;
function travaBloqueia(row, texto) {
  novoDia(); const c = row.corpo || {}; const d = dig(row.para); const agora = Date.now();
  if (c.cat !== 'dono') {
    const ult = tv.ultimaFala[d] || 0;
    if (agora - ult > TRAVA.janelaContatoDias * 864e5) return 'contato não mandou mensagem para a loja nos últimos 30 dias';
  }
  tv.envios = tv.envios.filter((t) => agora - t < 864e5);
  if (tv.envios.filter((t) => agora - t < 6e4).length >= TRAVA.porMinuto) return 'espera';
  if (tv.envios.filter((t) => agora - t < 36e5).length >= TRAVA.porHora) return 'espera';
  if (tv.envios.length >= TRAVA.porDia) return 'limite diário de envios atingido';
  if (c.cat === 'marketing') {
    const h = horaSP(); if (h < TRAVA.marketingHoras[0] || h >= TRAVA.marketingHoras[1]) return 'promoções só entre 9h e 21h';
    if ((tv.mkt.n || 0) >= TRAVA.marketingPorDia) return 'limite diário de promoções atingido';
  }
  if (texto && texto.length > 25 && c.cat !== 'dono') {
    const k = hash(texto); const l = tv.textos[k] || [];
    if (!l.includes(d) && l.length >= TRAVA.mesmoTextoMaxContatos) return 'mesmo texto enviado para muitos contatos hoje';
  }
  return null;
}
function travaRegistra(row, texto) {
  const d = dig(row.para); tv.envios.push(Date.now()); ultimoEnvio = Date.now();
  if (row.corpo?.cat === 'marketing') tv.mkt.n = (tv.mkt.n || 0) + 1;
  if (texto && texto.length > 25) { const k = hash(texto); tv.textos[k] = [...new Set([...(tv.textos[k] || []), d])]; }
  salvaTv();
}
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
async function comoHumano(jid, texto) { // espera, "digitando..." proporcional ao tamanho do texto
  const falta = ultimoEnvio + TRAVA.intervaloMin + Math.random() * (TRAVA.intervaloMax - TRAVA.intervaloMin) - Date.now();
  if (falta > 0) await dorme(falta);
  try { await sock.presenceSubscribe(jid); await sock.sendPresenceUpdate('composing', jid); } catch {}
  await dorme(Math.min(6000, 800 + (texto?.length || 20) * 35));
  try { await sock.sendPresenceUpdate('paused', jid); } catch {}
}

const status = (s) => db.from('wa_status').upsert({ id: 1, atualizado: new Date().toISOString(), ...s }).then(({ error }) => error && console.error('wa_status:', error.message));
const dig = (t = '') => String(t).replace(/\D/g, '');
const jidDe = (para) => para.includes('@') ? para : (mapa[dig(para)] || `${dig(para)}@s.whatsapp.net`);

function textoDe(msg = {}) {
  const m = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg;
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption
    || m.buttonsResponseMessage?.selectedDisplayText || m.listResponseMessage?.title || m.templateButtonReplyMessage?.selectedDisplayText || '';
}

async function recebida(m) {
  const rj = m.key.remoteJid || '';
  if (m.key.fromMe || rj.endsWith('@g.us') || rj === 'status@broadcast' || rj.endsWith('@newsletter')) return;
  // número real do contato (contas novas chegam como @lid)
  const pnJid = rj.endsWith('@s.whatsapp.net') ? rj : (m.key.senderPn || m.key.remoteJidAlt || m.key.participantPn || '');
  const de = dig((pnJid || rj).split('@')[0].split(':')[0]);
  if (!pnJid || mapa[de] !== rj) { mapa[de] = rj; salvaMapa(); }
  tv.ultimaFala[de] = Date.now(); salvaTv(); // libera a trava para responder este contato
  try { await sock.readMessages([m.key]); } catch {} // marca como lida, como uma pessoa faria
  const corpo = { ponte: true, id: m.key.id, de, nome: m.pushName || '', texto: textoDe(m.message), h: Number(m.messageTimestamp) * 1000 || Date.now() };
  const au = m.message?.audioMessage || m.message?.ephemeralMessage?.message?.audioMessage;
  if (au) {
    try { const buf = await downloadMediaMessage(m, 'buffer', {}, { logger: log, reuploadRequest: sock.updateMediaMessage }); corpo.audio_b64 = buf.toString('base64'); corpo.mime = au.mimetype || 'audio/ogg'; corpo.dur = au.seconds || 0; }
    catch (e) { console.error('áudio:', e.message); }
  }
  if (!corpo.texto && !corpo.audio_b64) return;
  const r = await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ponte-chave': PONTE_CHAVE }, body: JSON.stringify(corpo) }).catch((e) => ({ ok: false, statusText: e.message }));
  if (!r.ok) console.error('webhook:', r.status, r.statusText);
}

async function envia(row) {
  if (!conectado) return; // fica na fila até conectar
  const c = row.corpo || {}; const jid = jidDe(row.para);
  const texto = c.type === 'template' ? (c.template?.components?.[0]?.parameters?.map((p) => p.text).join(' ') || c.texto || '') : (c.text?.body ?? c.texto ?? '');
  const motivo = travaBloqueia(row, texto);
  if (motivo === 'espera') return 'espera';
  if (motivo) { await db.from('wa_saida').update({ erro: 'Trava antibloqueio: ' + motivo }).eq('id', row.id); return; }
  try {
    await comoHumano(jid, texto);
    if (c.type === 'audio') await sock.sendMessage(jid, { audio: { url: c.audio?.link }, mimetype: /\.ogg/.test(c.audio?.link || '') ? 'audio/ogg; codecs=opus' : 'audio/mp4', ptt: true });
    else if (texto) await sock.sendMessage(jid, { text: texto });
    travaRegistra(row, texto);
    await db.from('wa_saida').update({ enviado: new Date().toISOString(), erro: null }).eq('id', row.id).is('enviado', null);
  } catch (e) { await db.from('wa_saida').update({ erro: String(e.message || e) }).eq('id', row.id); }
}
let ocupado = false;
async function filaPendente() {
  if (ocupado || !conectado) return; ocupado = true;
  try {
    const desde = new Date(Date.now() - 6 * 3600e3).toISOString(); // não manda mensagens velhas demais
    const { data } = await db.from('wa_saida').select('*').is('enviado', null).is('erro', null).gte('criado', desde).order('id').limit(50);
    for (const row of data || []) { if ((await envia(row)) === 'espera') break; } // passou do ritmo: continua no próximo ciclo
  } finally { ocupado = false; }
}

let tentativas = 0, qrCiclos = 0, pausado = false;
async function conectar() {
  const { state, saveCreds } = await authSupabase();
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  sock = makeWASocket({ auth: state, logger: log, version, browser: ['Forasteiros', 'Chrome', '1.0'], markOnlineOnConnect: false, syncFullHistory: false });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) { await status({ status: 'qr', qr: await QRCode.toDataURL(qr, { margin: 1, width: 320 }) }); console.log('QR code novo: abra o sistema > WhatsApp > Conexão e escaneie.'); }
    if (connection === 'open') { conectado = true; saude.conectado = true; tentativas = 0; qrCiclos = 0; await status({ status: 'conectado', qr: null, numero: dig(sock.user?.id?.split(':')[0]) }); console.log('WhatsApp conectado:', sock.user?.id); filaPendente(); }
    if (connection === 'close') {
      conectado = false; saude.conectado = false; const cod = lastDisconnect?.error?.output?.statusCode;
      if (cod === DisconnectReason.loggedOut) { await apagarSessao(); qrCiclos = 0; pausado = true; await status({ status: 'pausado', qr: null, numero: null }); console.log('Sessão encerrada no celular. QR pausado: gere um novo pelo sistema.'); return; }
      // ninguém escaneou o QR: depois de 2 rodadas pausa (não fica gerando QR à toa) até pedirem pelo sistema
      if (!sock.authState?.creds?.registered) {
        qrCiclos++;
        if (qrCiclos >= 2) { pausado = true; await status({ status: 'pausado', qr: null }); console.log('QR pausado. Clique em "Gerar QR code" no sistema.'); return; }
        setTimeout(conectar, 2000); return;
      }
      await status({ status: 'reconectando' });
      tentativas++; setTimeout(conectar, Math.min(300000, 3000 * 2 ** Math.min(tentativas, 7))); // não insiste em reconectar sem parar
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => { if (type !== 'notify') return; for (const m of messages) await recebida(m).catch((e) => console.error('recebida:', e.message)); });
}

// fila de envio e comandos em tempo real (com verificação periódica de reserva)
db.channel('ponte')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wa_saida' }, () => filaPendente())
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'wa_status' }, async ({ new: n }) => {
    if (n.comando === 'qr') { await db.from('wa_status').update({ comando: null }).eq('id', 1); if (!conectado && pausado) { pausado = false; qrCiclos = 0; setTimeout(conectar, 500); } return; }
    if (n.comando === 'desconectar') { await db.from('wa_status').update({ comando: null }).eq('id', 1); try { await sock.logout(); } catch { await apagarSessao(); setTimeout(conectar, 1000); } }
  }).subscribe();
setInterval(filaPendente, 15000);
setInterval(() => { if (!conectado) return; novoDia(); const a = Date.now(); status({ status: 'conectado', info: { enviadosHoje: tv.envios.filter((t) => a - t < 864e5).length, limiteDia: TRAVA.porDia, promocoesHoje: tv.mkt.n || 0, limitePromocoes: TRAVA.marketingPorDia } }); }, 60000); // sinal de vida

console.log('Ponte WhatsApp Forasteiros iniciando...');
conectar();
