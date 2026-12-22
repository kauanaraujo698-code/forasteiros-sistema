
{
const K='fo_demo_v1';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl=n=>(+n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const hm=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const dm=d=>pad(d.getDate())+'/'+pad(d.getMonth()+1);
const uid=()=>Math.random().toString(36).slice(2,10);
const sum=a=>a.reduce((s,x)=>s+(+x||0),0);
const DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const FORMAS={pix:'Pix',credito:'Crédito',debito:'Débito',dinheiro:'Dinheiro'};
const STATUS={novo:'Novo',preparo:'Em preparo',saiu:'Saiu p/ entrega',entregue:'Concluído (entregue/retirado)',cancelado:'Cancelado'};
const ORIG={whatsapp:'WhatsApp',casa:'Casa',ifood:'iFood'};
const TIPOS={marmita:'Lanche',buffet:'Combo',encomenda:'Encomenda/festa'};const TIPOS_IF={entrega:'Entrega iFood',retirada:'Retirada iFood',local:'Consumo no local'};const tipoLbl=p=>TIPOS[p.tipo]||TIPOS_IF[p.tipo]||p.tipo;
const ROLES={admin:'Administrador',financeiro:'Financeiro',funcionario:'Funcionário',entregador:'Entregador'};
const ALL=['admin','financeiro','funcionario'];
const MENU=[['painel','Painel',ALL],['pedidos','Pedidos',ALL],['whatsapp','WhatsApp',['admin','funcionario']],['entregas','Entregas',ALL],['financeiro','Financeiro',['admin','financeiro']],['cardapio','Cardápio',['admin']],['usuarios','Usuários',['admin']],['rota','Minhas entregas',['entregador']],['ifood','iFood',['admin','funcionario']],['marketing','Marketing',['admin','funcionario']]];
const opts=(o,sel)=>Object.entries(o).map(([k,v])=>`<option value="${k}" ${k==sel?'selected':''}>${esc(v)}</option>`).join('');
const tot=p=>sum(p.itens.map(i=>i.qtd*i.preco))+(+p.manual||0)+(+p.taxa||0);

function seed(){
  const now=new Date();
  const card=[['Forasteiro Clássico',32,'Burgers'],['Cheddar Bacon',38,'Burgers'],['Smash Duplo',36,'Burgers'],['Forasteiro Monstro',46,'Burgers'],['Combo Casal',89,'Combos'],['Combo Clássico',45,'Combos'],['Batata frita',18,'Porções'],['Onion rings',22,'Porções'],['Milkshake',19,'Bebidas'],['Refrigerante lata',6,'Bebidas'],['Refrigerante 2L',14,'Bebidas'],['Suco natural',9,'Bebidas']].map(([nome,preco,cat])=>({id:uid(),nome,preco,cat}));
  const ent=[{id:uid(),nome:'Marcos',tel:'(19) 98888-1111',por:4},{id:uid(),nome:'Juliana',tel:'(19) 97777-2222',por:4},{id:uid(),nome:'Rafael',tel:'(19) 96666-3333',por:5}];
  const nomes=['Ana Souza','Carlos Lima','Fernanda Rocha','João Pedro','Mariana Alves','Paulo Henrique','Rita Campos','Lucas Martins','Beatriz Nunes','Sérgio Dias','Patrícia Melo','Gustavo Reis'];
  const ruas=['Rua das Palmeiras','Av. Brasil','Rua Barão de Jaguara','Rua José Paulino','Av. Orosimbo Maia'];
  const ped=[];let num=1000;
  for(let d=6;d>=0;d--){
    const n=d==0?9:6+((d*3)%5);
    for(let i=0;i<n;i++){
      const dt=new Date(now);dt.setDate(now.getDate()-d);dt.setHours(11+(i%4),(i*13)%60,0,0);
      if(d==0&&dt>now)dt.setTime(now.getTime()-(n-i)*18*60000);
      const tipo=i%5==4?'buffet':i%7==6?'encomenda':'marmita';
      const origem=i%3==0?'casa':'whatsapp';
      const itens=[];
      if(tipo=='marmita'){const m=card[(i+d)%4];itens.push({nome:m.nome,qtd:1+(i%3),preco:m.preco});if(i%2)itens.push({nome:'Refrigerante lata',qtd:1,preco:6})}
      else if(tipo=='buffet')itens.push({nome:'Combo Casal',qtd:1+(i%2),preco:89});
      else itens.push({nome:'Smash Duplo',qtd:10,preco:36});
      const entrega=origem=='whatsapp';
      const e=entrega?ent[(i+d)%3]:null;
      let status=d>0?'entregue':['novo','preparo','saiu','entregue'][i%4];
      if(!entrega&&status=='saiu')status='entregue';
      ped.push({id:uid(),num:++num,data:dt.getTime(),origem,tipo,cliente:nomes[(i*5+d)%nomes.length],tel:'(19) 9'+(8100+i*37+d*11)+'-'+(2000+i*113+d*7),end:entrega?ruas[(i+d)%5]+', '+(100+i*7)+' – Campo Belo':'',itens,manual:0,taxa:entrega?5:0,ent:e?e.id:'',forma:['pix','credito','debito','dinheiro'][(i+d)%4],pago:d>0?((i+d)%6!=0):(i%3!=1),status,obs:''});
    }
  }
  const lanc=[];
  const L=(dd,h,tipo,desc,cat,valor)=>{const dt=new Date(now);dt.setDate(now.getDate()-dd);dt.setHours(h,0,0,0);lanc.push({id:uid(),data:dt.getTime(),tipo,desc,cat,valor})};
  [6,4,2,0].forEach(d=>L(d,8,'saida','Compra de carne e pães','Insumos',380+d*20));
  L(5,9,'saida','Gás (2 botijões)','Insumos',240);L(3,9,'saida','Queijos e bacon','Insumos',150);L(1,10,'saida','Embalagens de lanche','Insumos',95);L(2,15,'entrada','Venda de bebidas no balcão (avulso)','Venda avulsa',84);
  const m=x=>now.getTime()-x*60000;
  const conv=[
    {id:uid(),nome:'Ana Souza',tel:'(19) 98123-4410',nao:1,ped:0,msgs:[{de:'c',t:'Boa noite! Já estão abertos?',h:m(42)},{de:'e',t:'Boa noite, Ana! Sim, das 18h às 23h 🍔',h:m(40)},{de:'c',t:'Então quero 2 Cheddar Bacon e 1 refri lata. Entrega na Rua das Palmeiras, 120 – Campo Belo',h:m(6)}]},
    {id:uid(),nome:'Rafa – Aniversário',tel:'(19) 99654-2201',nao:2,ped:0,msgs:[{de:'c',t:'Oi! Preciso de 10 Smash Duplo pra um aniversário sábado às 20h.',h:m(30)},{de:'c',t:'Pagamento no Pix. Entrega na Av. Brasil, 900',h:m(29)}]},
    {id:uid(),nome:'Roberto',tel:'(19) 99201-7788',nao:0,ped:0,msgs:[{de:'c',t:'Oi, dá pra reservar mesa pra 8 pessoas no sábado à noite?',h:m(95)},{de:'e',t:'Dá sim, Roberto! Mesa reservada às 20h.',h:m(90)}]},
    {id:uid(),nome:'Diego',tel:'(19) 98877-6655',nao:0,ped:1008,msgs:[{de:'c',t:'Já saiu meu pedido?',h:m(130)},{de:'e',t:'Saiu agora há pouco com o Marcos! 🚗',h:m(128)}]}
  ];
  return {v:1,cfg:{taxa:5},users:[{id:uid(),u:'admin',p:'admin123',nome:'Administrador',role:'admin'},{id:uid(),u:'financeiro',p:'fin123',nome:'Camila Financeiro',role:'financeiro'},{id:uid(),u:'funcionario',p:'func123',nome:'Pedro Atendimento',role:'funcionario'}],card,ent,ped,lanc,wa:{on:false,conv},seq:num};
}

let S=null;try{S=JSON.parse(localStorage.getItem(K))}catch(e){}
if(!S||!S.ped)S=seed();
const MSG0={novo:'Olá, {nome}! Recebemos seu pedido #{num} ✅ Total: {total}. Já já começamos a preparar.',preparo:'{nome}, seu pedido #{num} já está na chapa 🔥',saiu:'Seu pedido #{num} saiu para entrega com {entregador} 🛵 Chega em breve!',entregue:'Pedido #{num} entregue! Obrigado pela preferência, {nome} 🙌 Forasteiros Hamburgueria',cancelado:'{nome}, seu pedido #{num} foi cancelado. Qualquer dúvida, é só chamar aqui.',pago:'Pagamento do pedido #{num} confirmado ({forma}: {total}). Obrigado!'};
S.cfg.msgs=Object.assign({},MSG0,S.cfg.msgs||{});if(S.cfg.auto==null)S.cfg.auto=true;S.wa.on=true;
if(!S.iflog)S.iflog=[];
if(!S.cfg.cidade)S.cfg.cidade='Campinas - SP';
if(!S.users.some(u=>u.role=='entregador'))S.ent.forEach(e=>S.users.push({id:uid(),u:e.nome.toLowerCase().normalize('NFD').replace(/[^a-z]/g,''),p:'123',nome:e.nome,role:'entregador',entId:e.id}));
const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}};
let U=null;try{const u=localStorage.getItem('fo_user');U=S.users.find(x=>x.u===u)||null}catch(e){}
const can=v=>{const m=MENU.find(x=>x[0]==v);return !!(U&&m&&m[2].includes(U.role))};
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),2200)}
function range(per){const n=new Date();const a=new Date(n.getFullYear(),n.getMonth(),n.getDate());if(per=='7d')a.setDate(a.getDate()-6);if(per=='mes')a.setDate(1);return per=='tudo'?0:a.getTime()}
const perSeg=(cur,act)=>`<div class="seg">${[['hoje','Hoje'],['7d','7 dias'],['mes','Mês'],['tudo','Tudo']].map(([k,v])=>`<button class="${k==cur?'on':''}" data-act="${act}" data-id="${k}">${v}</button>`).join('')}</div>`;
const I={painel:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',pedidos:'<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',whatsapp:'<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2-5.2A8.5 8.5 0 1 1 21 11.5z"/>',entregas:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',financeiro:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.6-.6-3-1.6M12 6.5v11"/>',cardapio:'<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14"/>',usuarios:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5 6.5-5s5.7 1.5 6.5 5M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 15.3c1.6.8 2.6 2.4 3 4.7"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',plus:'<path d="M12 5v14M5 12h14"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',bike:'<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M5.5 17 9 9h5l4.5 8M9 9l3.5 8M14 6h2.5l2 3"/>',send:'<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',out:'<path d="M9 21H4V3h5M16 17l5-5-5-5M21 12H9"/>',fila:'<path d="M4 6h16M4 12h16M4 18h10"/>',pin:'<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'};I.rota=I.entregas;I.ifood='<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>';
const ic=(n,c)=>`<svg class="ic ${c||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]||''}</svg>`;
const kpi=(l,v,s,c,i,ic2)=>`<div class="kpi ${c||''}">${i?ic(i,ic2):''}<span>${l}</span><b>${v}</b><small>${s}</small></div>`;
const bar=(n,v,mx,money=true)=>`<div class="bar"><span>${esc(n)}</span><div><i style="width:${mx?v/mx*100:0}%"></i></div><b>${money?brl(v):v}</b></div>`;
const naoLidas=()=>sum(S.wa.conv.map(c=>c.nao));
const quando=t=>{const d=new Date(t);return DIAS[d.getDay()].slice(0,3)+' '+dm(d)+' · '+hm(d)};
const pagoChip=p=>`<button class="chip ${p.pago?'ok':'no'}" data-act="pago" data-id="${p.id}" title="Alternar pagamento">${p.pago?'Pago':'Pendente'}</button>`;
const miniPed=p=>`<div class="mi mp"><b>#${p.num}</b><span>${esc(p.cliente)} <span class="tag ${p.origem}">${ORIG[p.origem]}</span><br><span class="mut">${quando(p.data)}</span></span><b class="mv">${brl(tot(p))}</b><span class="st pill">${STATUS[p.status]}</span>${pagoChip(p)}</div>`;

/* ---------- views ---------- */
const V={};
V.painel=()=>{
  const a=range('hoje');const hoje=S.ped.filter(p=>p.data>=a&&p.status!='cancelado');
  const aberto=S.ped.filter(p=>!p.pago&&p.status!='cancelado');
  const rota=S.ped.filter(p=>p.status=='saiu');const fila=hoje.filter(p=>p.status=='novo'||p.status=='preparo');
  const wa=hoje.filter(p=>p.origem=='whatsapp').length;
  const dias=[];for(let i=6;i>=0;i--){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-i);const e=d.getTime()+864e5;dias.push([d,sum(S.ped.filter(p=>p.data>=d.getTime()&&p.data<e&&p.pago&&p.status!='cancelado').map(tot))])}
  const mx=Math.max(...dias.map(x=>x[1]),1);
  const fm=Object.keys(FORMAS).map(k=>[FORMAS[k],sum(hoje.filter(p=>p.forma==k&&p.pago).map(tot))]);const fmx=Math.max(...fm.map(x=>x[1]),1);
  const h=new Date().getHours();
  return `<section class="hero"><div><h1>${h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'}, ${esc(U.nome.split(' ')[0])}</h1><p>${ic('cal')}${DIAS[new Date().getDay()]}, ${new Date().toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'})}</p></div><button class="pri" data-act="novoPed">${ic('plus')}Novo pedido</button></section>
  <div class="kpis">${kpi('Pedidos hoje',hoje.length,`${wa} WhatsApp · ${hoje.length-wa} casa`,'hot','pedidos')}
  ${U.role=='funcionario'?kpi('Na fila',fila.length,'novos e em preparo','','fila'):kpi('Recebido hoje',brl(sum(hoje.filter(p=>p.pago).map(tot))),'pedidos já pagos','','check','g')}
  ${kpi('Em aberto',brl(sum(aberto.map(tot))),aberto.length+' pedidos sem pagamento','warn','clock')}
  ${kpi('Em rota',rota.length,'saíram para entrega','','bike')}</div>
  <div class="g2c">${U.role!='funcionario'?`<div class="card"><h3>Recebido nos últimos 7 dias</h3><div class="cols">${dias.map(([d,v])=>`<div class="col"><span class="cv">${Math.round(v)}</span><i style="height:${v/mx*85}%"></i><span>${DIAS[d.getDay()].slice(0,3)}</span></div>`).join('')}</div></div>
  <div class="card"><h3>Recebido hoje por forma de pagamento</h3>${(()=>{const T=sum(fm.map(x=>x[1]))||1,C=['#22c55e','#3b82f6','#f97316','#facc15'];return fm.map(([n,v],i)=>`<div class="pb"><div><span>${n}</span><span>${brl(v)} · ${Math.round(v/T*100)}%</span></div><div class="pbt"><i style="width:${v/T*100}%;background:${C[i]}"></i></div></div>`).join('')})()}</div>`:''}</div>
  <div class="card"><div class="ch"><h3>Últimos pedidos</h3><a href="#pedidos">Ver todos</a></div><div class="mini">${[...S.ped].sort((a,b)=>b.data-a.data).slice(0,7).map(miniPed).join('')}</div></div>`;
};

let F={dia:ymd(new Date()),origem:'',status:'',pg:'',q:''};
V.pedidos=()=>`<section class="hero"><div><h1>Pedidos</h1><p>WhatsApp e casa, com pagamento, status e entregador.</p></div><button class="pri" data-act="novoPed">${ic('plus')}Novo pedido</button></section>
<div class="filt"><label>Dia<input type="date" id="f-dia" value="${F.dia}"></label><label>Origem<select id="f-origem"><option value="">Todas</option><option value="whatsapp">WhatsApp</option><option value="casa">Casa</option><option value="ifood">iFood</option></select></label><label>Status<select id="f-status"><option value="">Todos</option>${opts(STATUS)}</select></label><label>Pagamento<select id="f-pg"><option value="">Todos</option><option value="1">Pago</option><option value="0">Pendente</option></select></label><label class="grow">Buscar<input id="f-q" placeholder="Cliente, telefone ou nº" value="${esc(F.q)}"></label></div>
<div class="card"><div id="psum" class="psum"></div><table class="stack"><thead><tr><th>Nº</th><th>Quando</th><th>Cliente</th><th>Origem</th><th>Entregador</th><th>Total</th><th>Pagamento</th><th>Status</th><th></th></tr></thead><tbody id="ptb"></tbody></table></div>`;
function drawPed(){
  ['origem','status','pg'].forEach(k=>$('#f-'+k).value=F[k]);
  let a=0,b=Infinity;if(F.dia){const d=new Date(F.dia+'T00:00');a=d.getTime();b=a+864e5}
  const q=F.q.trim().toLowerCase();
  const l=S.ped.filter(p=>p.data>=a&&p.data<b&&(!F.origem||p.origem==F.origem)&&(!F.status||p.status==F.status)&&(F.pg===''||String(+p.pago)==F.pg)&&(!q||(p.cliente+' '+p.tel+' '+p.num).toLowerCase().includes(q))).sort((x,y)=>y.data-x.data);
  const ok=l.filter(p=>p.status!='cancelado');
  $('#psum').innerHTML=`<span><b>${l.length}</b> pedidos</span><span>Total <b>${brl(sum(ok.map(tot)))}</b></span><span>Pago <b>${brl(sum(ok.filter(p=>p.pago).map(tot)))}</b></span><span>Pendente <b style="color:var(--no)">${brl(sum(ok.filter(p=>!p.pago).map(tot)))}</b></span>`;
  $('#ptb').innerHTML=l.length?l.map(p=>{const e=S.ent.find(x=>x.id==p.ent);return `<tr><td><b>#${p.num}</b></td><td>${quando(p.data)}</td><td>${esc(p.cliente)}<div class="mut">${esc(p.tel)}</div></td><td><span class="tag ${p.origem}">${ORIG[p.origem]}</span> <span class="mut">${tipoLbl(p)}</span></td><td>${e?esc(e.nome):'—'}</td><td class="num"><b>${brl(tot(p))}</b></td><td>${FORMAS[p.forma]} ${pagoChip(p)}</td><td><select data-ch="status" data-id="${p.id}" aria-label="Status">${opts(STATUS,p.status)}</select></td><td><button class="lnk" data-act="editPed" data-id="${p.id}">Abrir</button></td></tr>`}).join(''):`<tr><td colspan="9" class="empty">Nenhum pedido com esses filtros.</td></tr>`;
}

let WS='';
const last=c=>c.msgs[c.msgs.length-1];
function qr(){let s=7,r='';const R=()=>(s=(s*9301+49297)%233280)/233280;for(let y=0;y<25;y++)for(let x=0;x<25;x++){const f=(x<7&&y<7)||(x>17&&y<7)||(x<7&&y>17);let on;if(f){const lx=x>17?x-18:x,ly=y>17?y-18:y;on=lx==0||lx==6||ly==0||ly==6||(lx>1&&lx<5&&ly>1&&ly<5)}else on=R()>.52;if(on)r+=`<rect x="${x}" y="${y}" width="1" height="1"/>`}return `<svg viewBox="-2 -2 29 29" role="img" aria-label="QR code de exemplo"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/><g fill="#111">${r}</g></svg>`}
V.whatsapp=()=>{
  if(!S.wa.on)return `<section class="hero"><div><h1>WhatsApp</h1><p>Conecte o número da hamburgueria para ver todas as conversas aqui.</p></div></section>
  <div class="card qrbox"><div class="qr">${qr()}</div><div><ol><li>Abra o WhatsApp no celular da hamburgueria</li><li>Toque em <b>Aparelhos conectados</b> → <b>Conectar um aparelho</b></li><li>Aponte a câmera para este QR code</li></ol><button class="pri" data-act="waConnect">Simular leitura do QR code</button><p class="mut">Demonstração: a conexão aqui é simulada. Na versão de produção, um servidor mantém a sessão do WhatsApp e puxa as conversas em tempo real.</p></div></div>`;
  const c=[...S.wa.conv].sort((a,b)=>last(b).h-last(a).h);const sel=S.wa.conv.find(x=>x.id==WS);
  return `<section class="hero"><div><h1>WhatsApp</h1><p><span class="dot"></span>WhatsApp demo · (19) 99014-5626 · pronto para usar, sem QR code</p></div><div class="row"><button data-act="waSim">Simular mensagem recebida</button><button data-act="phOpen">Celular do cliente</button></div></section>
  <div class="wa ${sel?'sel':''}"><div class="wl"><div class="wsrch"><input placeholder="Pesquisar ou começar uma nova conversa" aria-label="Pesquisar conversas" data-ch="wq"></div>${c.map(x=>`<button class="wc ${x.id==WS?'on':''}" data-act="waSel" data-id="${x.id}">${wav(x)}<b>${esc(x.nome)}</b><span class="${x.nao?'un':''}">${hm(new Date(last(x).h))}</span><small>${last(x).de=='e'?'<i class="tk2">✓✓</i> ':''}${last(x).audio?'🎤 Áudio ('+fdur(last(x).audio.dur)+')':esc(last(x).t)}</small>${x.nao?`<em>${x.nao}</em>`:'<span></span>'}${x.ped?`<i class="pc">Pedido #${x.ped}</i>`:''}</button>`).join('')}</div>
  <div class="wchat">${sel?`<div class="wh"><button class="lnk back" data-act="waBack">←</button>${wav(sel)}<div><b>${esc(sel.nome)}</b><small>${esc(sel.tel)}</small></div><button data-act="phOpen" data-id="${sel.id}">Celular do cliente</button><button class="pri" data-act="waPed" data-id="${sel.id}">${sel.ped?'Outro pedido':'Gerar pedido'}</button></div>
  <div class="msgs" id="msgs">${sel.msgs.map((m,i)=>`<div class="m ${m.de}">${m.auto?'<small class="au">Automática</small>':''}${m.audio?abub(m,sel.id+'_'+i):`<p>${esc(m.t)}</p>`}<span>${hm(new Date(m.h))}${m.de=='e'?' <i class="tk2">✓✓</i>':''}</span></div>`).join('')}</div>
  <form id="wsend" class="wsend"><button type="button" class="wib" data-act="waFile" title="Anexar áudio" aria-label="Anexar áudio">📎</button><input name="t" placeholder="Digite uma mensagem" autocomplete="off" aria-label="Mensagem"><button type="button" class="wib mic" data-act="recStart" title="Gravar áudio" aria-label="Gravar áudio">${ic('mic')}</button><button class="wib snd" aria-label="Enviar">➤</button></form><div id="recbar" hidden></div><input type="file" id="wafile" accept="audio/*" hidden>`:'<p class="empty">Escolha uma conversa para ler e gerar o pedido.</p>'}</div></div>
  <div class="card" style="margin-top:18px"><div class="hero" style="margin-bottom:12px"><div><h3 style="margin:0">Mensagens automáticas</h3><p class="mut">Enviadas ao cliente quando o status do pedido muda. Use {nome}, {num}, {total}, {entregador} e {forma}.</p></div><label class="chk"><input type="checkbox" data-ch="auto" ${S.cfg.auto?'checked':''} ${U.role=='admin'?'':'disabled'}> Ativadas</label></div>
  <div class="g2">${Object.keys(MSG0).map(k=>`<label>${k=='pago'?'Pagamento confirmado':STATUS[k]}<textarea rows="3" data-ch="msg" data-id="${k}" ${U.role=='admin'?'':'readonly'}>${esc(S.cfg.msgs[k])}</textarea></label>`).join('')}</div></div>`;
};

let EP='hoje';
V.entregas=()=>{
  const dist=S.ped.filter(p=>p.end&&['novo','preparo','saiu'].includes(p.status)).sort((a,b)=>a.data-b.data);
  const a=range(EP);const rota=S.ped.filter(p=>p.status=='saiu');
  const pay=U.role!='funcionario';
  return `<section class="hero"><div><h1>Entregas</h1><p>Quem levou cada pedido e quanto cada entregador tem a receber.</p></div><div class="row">${perSeg(EP,'ep')}${U.role=='admin'?'<button data-act="entEdit">+ Entregador</button>':''}</div></section>
  <div class="card"><h3>Distribuir pedidos para entregadores (${dist.length})</h3>${dist.length?`<div class="mini">${dist.map(p=>`<div class="mi dis"><b>#${p.num}</b><span>${esc(p.cliente)} · <span class="st">${STATUS[p.status]}</span><br><span class="mut">${esc(p.end)}</span></span><select data-ch="ent" data-id="${p.id}" aria-label="Entregador do pedido ${p.num}"><option value="">Escolher entregador</option>${S.ent.map(e=>`<option value="${e.id}" ${e.id==p.ent?'selected':''}>${esc(e.nome)}</option>`).join('')}</select></div>`).join('')}</div>`:'<p class="mut">Nenhum pedido de entrega em aberto.</p>'}</div>
  <div class="card"><h3>Em rota agora (${rota.length})</h3>${rota.length?`<div class="mini">${rota.map(p=>{const e=S.ent.find(x=>x.id==p.ent);return `<div class="mi"><b>#${p.num}</b><span>${esc(p.cliente)} · ${e?esc(e.nome):'sem entregador'}<br><span class="mut">${esc(p.end||'—')}</span></span><span class="st">${brl(tot(p))} ${p.pago?'':'· cobrar'}</span><button data-act="entregue" data-id="${p.id}">Entregue</button></div>`}).join('')}</div>`:'<p class="mut">Nenhuma entrega em andamento.</p>'}</div>
  <div class="kpis">${S.ent.map(e=>{const n=S.ped.filter(p=>p.ent==e.id&&p.status=='entregue'&&p.data>=a).length;const ganho=n*e.por;const pg=sum(S.lanc.filter(l=>l.entId==e.id&&l.data>=a).map(l=>l.valor));const sal=Math.max(ganho-pg,0);return `<div class="kpi"><span>${esc(e.nome)} · ${esc(e.tel)}</span><b>${n} entregas</b><small>${brl(e.por)} por entrega · ganho ${brl(ganho)} · pago ${brl(pg)}</small>${pay?`<div class="row" style="margin-top:10px"><button class="${sal?'pri':''}" data-act="payEnt" data-id="${e.id}" ${sal?'':'disabled'}>Pagar ${brl(sal)}</button>${U.role=='admin'?`<button data-act="entEdit" data-id="${e.id}">Editar</button>`:''}</div>`:''}</div>`}).join('')}</div>`;
};

let FP='mes';
V.financeiro=()=>{
  const a=range(FP);const ps=S.ped.filter(p=>p.data>=a&&p.status!='cancelado');const pagos=ps.filter(p=>p.pago);
  const ls=S.lanc.filter(l=>l.data>=a).sort((x,y)=>y.data-x.data);
  const rec=sum(pagos.map(tot)),ent=sum(ls.filter(l=>l.tipo=='entrada').map(l=>l.valor)),sai=sum(ls.filter(l=>l.tipo=='saida').map(l=>l.valor));
  const pend=S.ped.filter(p=>!p.pago&&p.status!='cancelado').sort((x,y)=>x.data-y.data);
  const fm=Object.keys(FORMAS).map(k=>[FORMAS[k],sum(pagos.filter(p=>p.forma==k).map(tot))]);const fmx=Math.max(...fm.map(x=>x[1]),1);
  const dias={};ps.forEach(p=>{const k=ymd(new Date(p.data));(dias[k]=dias[k]||{n:0,e:0,s:0}).n++;if(p.pago)dias[k].e+=tot(p)});ls.forEach(l=>{const k=ymd(new Date(l.data));dias[k]=dias[k]||{n:0,e:0,s:0};l.tipo=='entrada'?dias[k].e+=l.valor:dias[k].s+=l.valor});
  return `<section class="hero"><div><h1>Financeiro</h1><p>Caixa, quem pagou e quem não pagou, despesas e fechamento por dia.</p></div><div class="row">${perSeg(FP,'fp')}<button class="pri" data-act="lancNovo">+ Lançamento</button></div></section>
  <div class="kpis">${kpi('Saldo do período',brl(rec+ent-sai),'entradas menos saídas','hot')}${kpi('Recebido em pedidos',brl(rec),pagos.length+' pedidos pagos')}${kpi('Outras entradas',brl(ent),'lançamentos avulsos')}${kpi('Saídas',brl(sai),'despesas e entregadores','warn')}</div>
  <div class="g2c"><div class="card"><h3>Recebido por forma de pagamento</h3>${fm.map(([n,v])=>bar(n,v,fmx)).join('')}</div>
  <div class="card"><h3>Quem ainda não pagou · ${brl(sum(pend.map(tot)))}</h3>${pend.length?`<div class="mini">${pend.map(p=>`<div class="mi"><b>#${p.num}</b><span>${esc(p.cliente)}<br><span class="mut">${quando(p.data)} · ${FORMAS[p.forma]} · ${esc(p.tel)}</span></span><b>${brl(tot(p))}</b><button class="chip ok" data-act="pago" data-id="${p.id}">Marcar pago</button></div>`).join('')}</div>`:'<p class="mut">Tudo recebido. 👏</p>'}</div></div>
  <div class="card"><h3>Lançamentos do período</h3><table class="stack"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Valor</th><th></th></tr></thead><tbody>${ls.length?ls.map(l=>`<tr><td>${quando(l.data)}</td><td>${esc(l.desc)}</td><td>${esc(l.cat)}</td><td class="num" style="color:${l.tipo=='saida'?'var(--no)':'var(--ok)'}"><b>${l.tipo=='saida'?'−':'+'} ${brl(l.valor)}</b></td><td><button class="lnk" data-act="lancDel" data-id="${l.id}">Excluir</button></td></tr>`).join(''):'<tr><td colspan="5" class="empty">Sem lançamentos.</td></tr>'}</tbody></table></div>
  <div class="card"><h3>Fechamento por dia</h3><div class="scroll"><table><thead><tr><th>Dia</th><th class="num">Pedidos</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo</th></tr></thead><tbody>${Object.keys(dias).sort().reverse().slice(0,31).map(k=>{const x=dias[k],d=new Date(k+'T00:00');return `<tr><td>${DIAS[d.getDay()].slice(0,3)} ${dm(d)}</td><td class="num">${x.n}</td><td class="num">${brl(x.e)}</td><td class="num">${brl(x.s)}</td><td class="num"><b>${brl(x.e-x.s)}</b></td></tr>`}).join('')}</tbody></table></div></div>`;
};

V.cardapio=()=>{const cats=[...new Set(S.card.map(c=>c.cat))];return `<section class="hero"><div><h1>Cardápio</h1><p>Itens e preços usados nos pedidos. Altere o preço e ele vale para os próximos pedidos.</p></div></section>
<form id="cf" class="card g3" style="align-items:end"><label>Item<input name="nome" required placeholder="Ex.: Burger vegano"></label><label>Categoria<input name="cat" required list="cats" placeholder="Burgers"><datalist id="cats">${cats.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label><label>Preço (R$)<input name="preco" type="number" step="0.01" min="0" required></label><button class="pri">Adicionar item</button></form>
${cats.map(c=>`<div class="card"><h3>${esc(c)}</h3><table><tbody>${S.card.filter(x=>x.cat==c).map(x=>`<tr><td>${esc(x.nome)}</td><td style="width:140px"><input type="number" step="0.01" min="0" value="${x.preco}" data-ch="preco" data-id="${x.id}" aria-label="Preço de ${esc(x.nome)}"></td><td style="width:90px"><button class="lnk" data-act="cardDel" data-id="${x.id}">Remover</button></td></tr>`).join('')}</tbody></table></div>`).join('')}
<div class="card g2" style="align-items:end"><label>Taxa de entrega padrão (R$)<input type="number" step="0.01" min="0" value="${S.cfg.taxa}" data-ch="taxa"></label></div>`};

V.usuarios=()=>`<section class="hero"><div><h1>Usuários</h1><p>Quem acessa o sistema e com qual perfil.</p></div></section>
<div class="card"><table class="stack"><thead><tr><th>Nome</th><th>Login</th><th>Perfil</th><th></th></tr></thead><tbody>${S.users.map(u=>`<tr><td>${esc(u.nome)}</td><td>${esc(u.u)}</td><td>${ROLES[u.role]}</td><td>${u.id==U.id?'<span class="mut">você</span>':`<button class="lnk" data-act="userDel" data-id="${u.id}">Remover</button>`}</td></tr>`).join('')}</tbody></table></div>
<form id="uf" class="card g2" style="align-items:end"><label>Nome<input name="nome" required></label><label>Login<input name="u" required autocomplete="off"></label><label>Senha<input name="p" required autocomplete="new-password"></label><label>Perfil<select name="role">${opts(ROLES,'funcionario')}</select></label><button class="pri">Adicionar usuário</button></form>
<div class="card"><h3>O que cada perfil acessa</h3><p class="mut" style="margin:0"><b>Administrador:</b> tudo. <b>Financeiro:</b> painel, pedidos, entregas e pagamento de entregadores, financeiro. <b>Funcionário:</b> painel, pedidos, WhatsApp e entregas. <b>Entregador:</b> só as entregas dele, com Google Maps.</p></div>
<div class="card"><h3>Dados de demonstração</h3><p class="mut">Os dados ficam salvos só neste navegador. Você pode voltar ao exemplo inicial a qualquer momento.</p><button class="danger" data-act="reset">Restaurar dados de exemplo</button></div>`;

/* ---------- render ---------- */
function render(){
  const tkm=location.hash.match(/^#pedido-(\d+)$/);const tv=$('#tkv');if(tkm){tv.hidden=false;tv.innerHTML=trackPage(+tkm[1]);$('#login').hidden=true;$('#app').hidden=true;$('#phbtn').hidden=true;return}tv.hidden=true;TP=null;
  if(!U){$('#login').hidden=false;$('#app').hidden=true;$('#phone').hidden=true;$('#phbtn').hidden=true;return}
  $('#login').hidden=true;$('#app').hidden=false;
  let v=location.hash.slice(1);if(!can(v))v=MENU.find(m=>m[2].includes(U.role))[0];
  $('#nav-l').innerHTML=MENU.filter(m=>m[2].includes(U.role)).map(m=>`<a href="#${m[0]}" class="${m[0]==v?'on':''}">${ic(m[0])}${m[1]}${m[0]=='whatsapp'&&S.wa.on&&naoLidas()?`<em>${naoLidas()}</em>`:''}</a>`).join('');
  $('#who').innerHTML=`<div class="me"><span class="av2">${esc(U.nome.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase())}<i></i></span><div><b>${esc(U.nome)}</b><span>Online</span></div></div>`;
  $('#view').innerHTML=V[v]();
  $('#phbtn').hidden=!(S.wa.on&&$('#phone').hidden&&U.role!='entregador');
  if(v=='pedidos')drawPed();
  const ms=$('#msgs');if(ms)ms.scrollTop=ms.scrollHeight;
}

/* ---------- modal ---------- */
function openM(h){$('#mbox').innerHTML=h;$('#modal').hidden=false;const f=$('#mbox input:not([type=radio]),#mbox select');if(f&&innerWidth>700)f.focus()}
function closeM(){$('#modal').hidden=true;$('#mbox').innerHTML='';D=null}

let D=null;
function pedForm(id,pre){
  const p=id?S.ped.find(x=>x.id==id):null;
  D=p?JSON.parse(JSON.stringify(p)):Object.assign({id:'',origem:'casa',tipo:'marmita',cliente:'',tel:'',end:'',itens:[],manual:0,taxa:0,ent:'',forma:'pix',pago:false,status:'novo',obs:'',data:Date.now()},pre||{});
  const dl=new Date(D.data);const cats=[...new Set(S.card.map(c=>c.cat))];
  openM(`<h2>${p?'Pedido #'+p.num:'Novo pedido'}</h2><form id="pf">
  <div class="rad" role="radiogroup" aria-label="Origem"><label><input type="radio" name="origem" value="whatsapp" ${D.origem=='whatsapp'?'checked':''}> WhatsApp</label><label><input type="radio" name="origem" value="casa" ${D.origem=='casa'?'checked':''}> Pedido da casa</label></div>
  <div class="g2"><label>Cliente<input name="cliente" required value="${esc(D.cliente)}"></label><label>Telefone<input name="tel" inputmode="tel" value="${esc(D.tel)}"></label></div>
  <div class="g3"><label>Tipo<select name="tipo">${opts(TIPOS,D.tipo)}</select></label><label>Data e hora<input type="datetime-local" name="data" value="${ymd(dl)}T${hm(dl)}"></label><label>Status<select name="status">${opts(STATUS,D.status)}</select></label></div>
  <fieldset><legend>Itens</legend><div class="addit"><select id="isel" aria-label="Item do cardápio">${cats.map(c=>`<optgroup label="${esc(c)}">${S.card.filter(x=>x.cat==c).map(x=>`<option value="${x.id}">${esc(x.nome)} – ${brl(x.preco)}</option>`).join('')}</optgroup>`).join('')}</select><input id="iqtd" type="number" min="1" value="1" aria-label="Quantidade"><button type="button" data-act="addItem">Adicionar</button></div><div id="ilist"></div>
  <label>Valor avulso, fora do cardápio (R$)<input name="manual" type="number" step="0.01" min="0" value="${D.manual||''}" placeholder="0,00"></label></fieldset>
  <fieldset><legend>Entrega</legend><div class="g2"><label>Entregador<select name="ent"><option value="">Sem entrega (retirada/salão)</option>${S.ent.map(e=>`<option value="${e.id}" ${e.id==D.ent?'selected':''}>${esc(e.nome)}</option>`).join('')}</select></label><label>Taxa de entrega (R$)<input name="taxa" type="number" step="0.01" min="0" value="${D.taxa||''}" placeholder="0,00"></label></div><label>Endereço<input name="end" value="${esc(D.end)}"></label></fieldset>
  <fieldset><legend>Pagamento</legend><div class="g2" style="align-items:end"><label>Forma<select name="forma">${opts(FORMAS,D.forma)}</select></label><label class="chk"><input type="checkbox" name="pago" ${D.pago?'checked':''}> Cliente já pagou</label></div></fieldset>
  <label>Veio de qual anúncio?<select name="anuncio">${opts(ANUN,src(D))}</select></label><label>Observações<textarea name="obs" rows="2">${esc(D.obs)}</textarea></label>
  <div class="tot"><span>Total</span><b id="ptot"></b></div>
  <div class="acts">${p&&U.role=='admin'?`<button type="button" class="danger" data-act="delPed" data-id="${p.id}">Excluir</button>`:''}<span></span><button type="button" data-act="close">Cancelar</button><button class="pri">Salvar pedido</button></div></form>`);
  drawItens();
}
function drawItens(){
  $('#ilist').innerHTML=D.itens.length?D.itens.map((i,n)=>`<div class="il"><span>${i.qtd}× ${esc(i.nome)}</span><b>${brl(i.qtd*i.preco)}</b><button type="button" class="lnk" data-act="rmItem" data-id="${n}" aria-label="Remover">✕</button></div>`).join(''):'<p class="mut" style="margin:0">Nenhum item ainda. Adicione do cardápio ou use o valor avulso.</p>';
  $('#ptot').textContent=brl(tot(D));
}
function syncPed(){
  const f=$('#pf').elements;
  D.origem=$('#pf [name=origem]:checked').value;['cliente','tel','end','tipo','status','ent','forma','obs','anuncio'].forEach(k=>D[k]=f[k].value);
  D.manual=+f.manual.value||0;D.taxa=+f.taxa.value||0;D.pago=f.pago.checked;D.data=new Date(f.data.value).getTime()||Date.now();
  $('#ptot').textContent=brl(tot(D));
}
function parseWa(c){
  const txt=c.msgs.filter(m=>m.de=='c').map(m=>m.t).join('. ');const t=txt.toLowerCase();const it=[];
  for(const c of S.card){const m=t.match(new RegExp('(\\d+)\\s*'+c.nome.toLowerCase()));if(m)it.push({nome:c.nome,qtd:+m[1],preco:c.preco})}
  const r=t.match(/(\d+)\s*(refri|refrigerante)/);if(r){const x=S.card.find(y=>y.nome=='Refrigerante lata');if(x)it.push({nome:x.nome,qtd:+r[1],preco:x.preco})}
  const b=null;
  const e=txt.match(/entrega\s*(?:na|no|em)\s*([^.!?\n]+)/i);
  const q=sum(it.map(i=>i.qtd));
  return {itens:it,end:e?e[1].trim():'',tipo:b?'buffet':q>=10?'encomenda':'marmita',forma:/pix/.test(t)?'pix':'pix'};
}

/* ---------- actions ---------- */
const A={
  ifSim:()=>simIfood(),
  ifOpen:id=>showAl(S.ped.find(x=>x.id==id)),
  ifAc:id=>{const p=S.ped.find(x=>x.id==id);p.aceito=true;closeAl();ifSync(p,'novo');render()},
  ifRec:id=>{closeAl();ifCancel(id)},
  demo:r=>{let u=S.users.find(x=>x.role==r);if(r=='entregador'){const n=x=>S.ped.filter(p=>p.ent==x.entId&&['novo','preparo','saiu'].includes(p.status)).length;u=S.users.filter(x=>x.role==r).sort((a,b)=>n(b)-n(a))[0]}if(u)login(u)},
  rSaiu:id=>{const p=S.ped.find(x=>x.id==id);p.status='saiu';save();render();toast(`#${p.num} saiu para entrega`);notify(p,'saiu')},
  rEnt:id=>{const p=S.ped.find(x=>x.id==id);if(p.pago)return rFim(p,false);openM(`<h2>Pedido #${p.num} entregue</h2><p class="tl" style="margin:0 0 18px">Você recebeu <b>${brl(tot(p))}</b> (${FORMAS[p.forma]}) do cliente?</p><div class="acts"><span></span><button data-act="rNao" data-id="${p.id}">Não recebi</button><button class="pri" data-act="rSim" data-id="${p.id}">Sim, recebi</button></div>`)},
  rNao:id=>rFim(S.ped.find(x=>x.id==id),false),
  rSim:id=>rFim(S.ped.find(x=>x.id==id),true),
  logout:()=>{U=null;try{localStorage.removeItem('fo_user')}catch(e){}render()},
  novoPed:()=>pedForm(),
  editPed:id=>pedForm(id),
  close:closeM,
  pago:id=>{const p=S.ped.find(x=>x.id==id);p.pago=!p.pago;save();render();toast(`#${p.num} marcado como ${p.pago?'pago':'pendente'}`);if(p.pago)notify(p,'pago')},
  addItem:()=>{const c=S.card.find(x=>x.id==$('#isel').value);const q=Math.max(1,+$('#iqtd').value||1);const ex=D.itens.find(i=>i.nome==c.nome&&i.preco==c.preco);ex?ex.qtd+=q:D.itens.push({nome:c.nome,qtd:q,preco:c.preco});$('#iqtd').value=1;drawItens()},
  rmItem:n=>{D.itens.splice(+n,1);drawItens()},
  delPed:id=>{const b=$('[data-act=delPed]');if(b.dataset.c){S.ped=S.ped.filter(x=>x.id!=id);save();closeM();render();toast('Pedido excluído')}else{b.dataset.c=1;b.textContent='Confirmar exclusão'}},
  waConnect:()=>{S.wa.on=true;save();render();toast('WhatsApp conectado')},
  waOff:()=>{S.wa.on=false;WS='';save();render()},
  waSel:id=>{WS=id;const c=S.wa.conv.find(x=>x.id==id);c.nao=0;save();render()},
  waBack:()=>{WS='';render()},
  waSim:()=>{const T=[['Larissa','(19) 98456-1200','Boa tarde! Quero 3 Smash Duplo e 2 refri. Entrega na Rua José Paulino, 450'],['Fábio','(19) 99311-8080','Vocês têm opção vegetariana?'],['Tereza','(19) 98712-3434','Me manda o cardápio de burgers, por favor 🙏'],['Ana Souza','(19) 98123-4410','Pode mandar troco pra 100?']];const t=T[Math.floor(Math.random()*T.length)];let c=S.wa.conv.find(x=>x.tel==t[1]);if(!c){c={id:uid(),nome:t[0],tel:t[1],nao:0,ped:0,msgs:[]};S.wa.conv.push(c)}c.msgs.push({de:'c',t:t[2],h:Date.now()});if(c.id!=WS)c.nao++;save();render();toast('Nova mensagem de '+t[0])},
  waPed:id=>{const c=S.wa.conv.find(x=>x.id==id);const r=parseWa(c);pedForm('',{origem:'whatsapp',cliente:c.nome,tel:c.tel,itens:r.itens,end:r.end,tipo:r.tipo,taxa:r.end?S.cfg.taxa:0,obs:'WhatsApp: '+c.msgs.filter(m=>m.de=='c').slice(-2).map(m=>m.t).join(' / '),_conv:c.id})},
  ep:k=>{EP=k;render()},fp:k=>{FP=k;render()},
  entregue:id=>{const p=S.ped.find(x=>x.id==id);p.status='entregue';save();render();toast(`#${p.num} entregue`);notify(p,'entregue')},
  phClose:()=>{$('#phone').hidden=true;$('#phbtn').hidden=!(U&&S.wa.on)},
  phOpen:id=>{const c=id||PH||S.wa.conv[0]?.id;if(c)phone(c)},
  payEnt:id=>{const e=S.ent.find(x=>x.id==id);const a=range(EP);const n=S.ped.filter(p=>p.ent==e.id&&p.status=='entregue'&&p.data>=a).length;const v=n*e.por-sum(S.lanc.filter(l=>l.entId==e.id&&l.data>=a).map(l=>l.valor));if(v<=0)return;S.lanc.push({id:uid(),data:Date.now(),tipo:'saida',desc:'Pagamento entregador – '+e.nome,cat:'Entregadores',valor:v,entId:e.id});save();render();toast(`${brl(v)} pago a ${e.nome}`)},
  entEdit:id=>{const e=S.ent.find(x=>x.id==id)||{id:'',nome:'',tel:'',por:4};openM(`<h2>${e.id?'Editar':'Novo'} entregador</h2><form id="ef" data-id="${e.id}"><div class="g3"><label>Nome<input name="nome" required value="${esc(e.nome)}"></label><label>Telefone<input name="tel" value="${esc(e.tel)}"></label><label>Valor por entrega (R$)<input name="por" type="number" step="0.01" min="0" value="${e.por}"></label></div><div class="acts">${e.id?`<button type="button" class="danger" data-act="entDel" data-id="${e.id}">Remover</button>`:''}<span></span><button type="button" data-act="close">Cancelar</button><button class="pri">Salvar</button></div></form>`)},
  entDel:id=>{S.ent=S.ent.filter(x=>x.id!=id);save();closeM();render()},
  lancNovo:()=>openM(`<h2>Novo lançamento</h2><form id="lf2"><div class="rad"><label><input type="radio" name="tipo" value="saida" checked> Saída (despesa)</label><label><input type="radio" name="tipo" value="entrada"> Entrada</label></div><label>Descrição<input name="desc" required placeholder="Ex.: Compra de carvão"></label><div class="g3"><label>Categoria<select name="cat">${['Insumos','Aluguel','Funcionários','Entregadores','Contas (água, luz, gás)','Venda avulsa','Outros'].map(c=>`<option>${c}</option>`).join('')}</select></label><label>Valor (R$)<input name="valor" type="number" step="0.01" min="0.01" required></label><label>Data<input name="data" type="date" value="${ymd(new Date())}"></label></div><div class="acts"><span></span><button type="button" data-act="close">Cancelar</button><button class="pri">Salvar</button></div></form>`),
  lancDel:id=>{S.lanc=S.lanc.filter(x=>x.id!=id);save();render();toast('Lançamento excluído')},
  cardDel:id=>{S.card=S.card.filter(x=>x.id!=id);save();render()},
  userDel:id=>{S.users=S.users.filter(x=>x.id!=id);save();render()},
  reset:b=>{const el=$('[data-act=reset]');if(el.dataset.c){S=seed();save();U=S.users.find(x=>x.role=='admin');try{localStorage.setItem('fo_user',U.u)}catch(e){}render();toast('Dados de exemplo restaurados')}else{el.dataset.c=1;el.textContent='Clique de novo para confirmar'}}
};
const fill=(t,p)=>{const e=S.ent.find(x=>x.id==p.ent);return t.replace(/\{link\}/g,trackLink(p)).replace(/\{nome\}/g,(p.cliente||'').split(' ')[0]).replace(/\{num\}/g,p.num).replace(/\{total\}/g,brl(tot(p))).replace(/\{entregador\}/g,e?e.nome:'nosso entregador').replace(/\{forma\}/g,FORMAS[p.forma]||'')};
let PH='';
function notify(p,key){
  p.hist=p.hist||{};p.hist[key]=Date.now();save();
  if(p.origem=='ifood'){ifSync(p,key);return}
  if(!S.cfg.auto||!S.cfg.msgs[key])return;
  const tel=(p.tel||'').replace(/\D/g,'');
  let c=(tel&&S.wa.conv.find(x=>x.tel.replace(/\D/g,'')==tel))||S.wa.conv.find(x=>x.nome==p.cliente);
  if(!c){c={id:uid(),nome:p.cliente,tel:p.tel||'',nao:0,ped:p.num,msgs:[]};S.wa.conv.push(c)}
  c.msgs.push({de:'e',t:fill(S.cfg.msgs[key],p),h:Date.now(),auto:1});save();
  if($('#view .wa'))render();
  if(!window.AGX)phone(c.id,true);toast('WhatsApp enviado para '+c.nome);
}
function phone(id,anim){
  const c=S.wa.conv.find(x=>x.id==id);if(!c)return;PH=id;
  $('#phone').hidden=false;$('#phbtn').hidden=true;$('#ph-n').textContent='Celular de '+c.nome;
  const ms=c.msgs.map(m=>`<div class="pm ${m.de=='c'?'c':''}">${m.auto?'<small>Mensagem automática</small>':''}${m.voz?'<small>🎤 Áudio · transcrito</small>':''}${m.audio?'<span class="paud">▶ ▁▃▅▂▆▃▅▂▄ '+fdur(m.audio.dur)+'</span>':esc(m.t)}<span>${hm(new Date(m.h))}</span></div>`);
  const box=$('#ph-m');clearTimeout(phone.t);
  const full=()=>{box.innerHTML=ms.join('');$('#ph-st').textContent='online';box.scrollTop=box.scrollHeight};
  if(anim&&ms.length){box.innerHTML=ms.slice(0,-1).join('')+'<div class="pm typing"><i></i><i></i><i></i></div>';$('#ph-st').textContent='digitando…';box.scrollTop=box.scrollHeight;phone.t=setTimeout(()=>{if(PH==id)full()},1100)}else full();
}
function rFim(p,pago){p.status='entregue';if(pago)p.pago=true;save();closeM();render();toast(`#${p.num} entregue${pago?' e pago':''}`);notify(p,'entregue')}
V.rota=()=>{
  const e=S.ent.find(x=>x.id==U.entId);
  const at=S.ped.filter(p=>p.ent==U.entId&&['novo','preparo','saiu'].includes(p.status)).sort((a,b)=>(b.status=='saiu')-(a.status=='saiu')||a.data-b.data);
  const feitas=S.ped.filter(p=>p.ent==U.entId&&p.status=='entregue'&&p.data>=range('hoje'));
  return `<section class="hero"><div><h1>Minhas entregas</h1><p>${ic('entregas')}${e?esc(e.nome):''} · ${at.length} para entregar</p></div></section>
  <div class="kpis">${kpi('Para entregar',at.length,'atribuídos a você','hot')}${kpi('Entregues hoje',feitas.length,'você ganhou '+brl(feitas.length*(e?e.por:0)),'','check','g')}${kpi('A cobrar',brl(sum(at.filter(p=>!p.pago).map(tot))),'receber na entrega','warn','clock')}</div>
  ${at.length?at.map(p=>{const dest=encodeURIComponent((p.end||'')+', '+S.cfg.cidade);const tel=(p.tel||'').replace(/\D/g,'');return `<div class="card"><div class="ch"><h3>#${p.num} · ${esc(p.cliente)}</h3><span class="st">${STATUS[p.status]}</span></div>
  <p class="endr">${ic('pin')}${esc(p.end||'Endereço não informado')}</p>
  <p class="mut" style="margin:0">${p.itens.map(i=>i.qtd+'× '+esc(i.nome)).join(' · ')||'Itens avulsos'}${p.obs?'<br>Obs.: '+esc(p.obs):''}</p>
  <span class="pgb ${p.pago?'ok':'no'}">${p.pago?'Já pago · '+FORMAS[p.forma]:'Cobrar '+brl(tot(p))+' · '+FORMAS[p.forma]}</span>
  ${p.ifd?ifInfo(p):''}<div class="rb"><a class="btn pri" href="https://www.google.com/maps/dir/?api=1&destination=${dest}" target="_blank" rel="noopener">${ic('pin')}Abrir no Google Maps</a><a class="btn" href="https://waze.com/ul?q=${dest}&navigate=yes" target="_blank" rel="noopener">Waze</a><button data-act="ligar" data-id="${p.id}">${ic('phone')}Ligar para o cliente</button>
  ${p.status!='saiu'?`<button data-act="rSaiu" data-id="${p.id}">${ic('bike')}Saí para entrega</button>`:''}<button class="okb" data-act="rEnt" data-id="${p.id}">${ic('check')}Entregue</button></div></div>`}).join(''):'<div class="card empty">Nenhuma entrega atribuída agora. Quando o atendente distribuir um pedido, ele aparece aqui.</div>'}`;
};
const IFST={pronto:'Pedido pronto (readyToPickup)',disputa:'Negociação respondida',novo:'Pedido confirmado',preparo:'Em preparo',saiu:'Saiu para entrega (despachado)',entregue:'Pedido concluído',cancelado:'Pedido cancelado'};
function ifSync(p,key){if(!IFST[key])return;if(window.__foIf){toast('Enviando ao iFood: '+IFST[key]);return}S.iflog.unshift({h:Date.now(),t:`#${p.num} (iFood ${p.ifid}) → ${IFST[key]}`});S.iflog=S.iflog.slice(0,30);save();toast('✓ Atualizado no iFood: '+IFST[key]);if($('#view .ifp'))render()}
let AL=null;
function alarm(on){if(on){if(AL)return;try{const ac=new (window.AudioContext||window.webkitAudioContext)();const beep=()=>[0,.2].forEach(d=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+d;o.type='square';o.frequency.value=d?988:784;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.3,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.17);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.18)});beep();AL={ac,t:setInterval(beep,900)}}catch(e){AL={t:0}}}else if(AL){clearInterval(AL.t);try{AL.ac.close()}catch(e){}AL=null}}
function closeAl(){$('#ifal').hidden=true;alarm(false)}
function showAl(p){const el=$('#ifal');el.hidden=false;el.innerHTML=`<div class="ifbox" role="alertdialog" aria-label="Novo pedido iFood"><span class="ifh">iFood</span><h2>Novo pedido chegando!</h2><p class="tl" style="margin:0">#${p.num} · ${esc(p.cliente)}</p><p class="mut">${p.itens.map(i=>i.qtd+'× '+esc(i.nome)).join(' · ')}<br>${esc(p.end)}</p><b class="ift">${brl(tot(p))} · ${p.pago?'pago online':'cobrar na entrega'}</b>${ifPag(p)}<div class="acts"><button data-act="ifRec" data-id="${p.id}">Recusar</button><span></span><button class="pri ifbtn" data-act="ifAc" data-id="${p.id}">Aceitar pedido</button></div></div>`;alarm(true)}
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function simIfood(){const its=S.card.filter(c=>c.cat!='Bebidas'),a=rnd(its),b=rnd(S.card.filter(c=>c.cat=='Bebidas'));
  const p={id:uid(),num:++S.seq,data:Date.now(),origem:'ifood',tipo:'entrega',cliente:rnd(['Bruno Costa','Larissa Prado','Felipe Moura','Camila Torres','Diego Ramos','Júlia Freitas']),tel:'(19) 9'+(8000+Math.floor(Math.random()*1999))+'-'+(1000+Math.floor(Math.random()*8999)),end:rnd(['Rua das Palmeiras','Av. Brasil','Rua José Paulino','Rua Barão de Jaguara'])+', '+(100+Math.floor(Math.random()*800))+' – Campo Belo',itens:[{nome:a.nome,qtd:1+Math.floor(Math.random()*2),preco:a.preco},{nome:b.nome,qtd:1,preco:b.preco}],manual:0,taxa:0,ent:'',forma:'credito',pago:true,status:'novo',obs:'Pago online pelo iFood',aceito:false,ifid:Math.random().toString(36).slice(2,6).toUpperCase()};p.ifd=ifDemo(p);if(p.ifd.modo!='DELIVERY'){p.end='';p.tipo=p.ifd.modo=='TAKEOUT'?'retirada':'local'}if(!p.ifd.pagamentos[0].tipo.startsWith('ON'))p.pago=false;
  S.ped.push(p);save();render();showAl(p)}
V.ifood=()=>{const ps=S.ped.filter(p=>p.origem=='ifood').sort((a,b)=>b.data-a.data);const pend=ps.filter(p=>!p.aceito&&p.status=='novo');const and=ps.filter(p=>p.aceito&&!['entregue','cancelado'].includes(p.status));
  return `<section class="hero ifp"><div><h1>iFood</h1><p><span class="dot" style="background:#ea1d2c"></span>Loja conectada ao iFood · sincronização automática (demonstração)</p></div><button class="pri ifbtn" data-act="ifSim">${ic('ifood')}Simular pedido iFood</button></section>
  <div class="kpis">${kpi('Aguardando aceite',pend.length,'alerta toca até aceitar','hot')}${kpi('Em andamento',and.length,'sincronizados com o iFood','','entregas')}${kpi('Vendas iFood hoje',brl(sum(ps.filter(p=>p.status!='cancelado'&&p.data>=range('hoje')).map(tot))),'pagas online','','check','g')}</div>
  <div class="g2c"><div class="card"><h3>Pedidos do iFood</h3>${ps.length?`<div class="mini">${ps.slice(0,15).map(p=>`<div class="mi"><b>#${p.num}</b><span>${esc(p.cliente)} <span class="tag ifood">iFood ${p.ifid}</span><br><span class="mut">${quando(p.data)} · ${brl(tot(p))}</span></span>${!p.aceito&&p.status=='novo'?`<span></span><button class="pri ifbtn" data-act="ifOpen" data-id="${p.id}">Aceitar</button>`:`<span></span><select data-ch="status" data-id="${p.id}" aria-label="Status do pedido ${p.num}">${opts(STATUS,p.status)}</select>`}</div>`).join('')}</div>`:'<p class="mut">Nenhum pedido do iFood ainda. Clique em Simular pedido iFood.</p>'}</div>
  <div class="card"><h3>Sincronização com o iFood</h3>${S.iflog.length?S.iflog.map(l=>`<div class="ifl"><span class="okd">✓</span><span>${esc(l.t)}</span><small>${hm(new Date(l.h))}</small></div>`).join(''):'<p class="mut">Cada ação feita no sistema (aceitar, preparo, saiu, entregue) aparece aqui como enviada ao iFood.</p>'}</div></div>`};

/* ===== iFood: requisitos de homologação ===== */
const IFMOT=[[501,'Problemas de sistema'],[502,'Pedido em duplicidade'],[503,'Item indisponível'],[504,'Restaurante sem motoboy'],[505,'Cardápio desatualizado'],[506,'Pedido fora da área de entrega'],[507,'Cliente golpista / trote'],[508,'Fora do horário do delivery'],[509,'Dificuldades internas do restaurante'],[511,'Área de risco'],[512,'Restaurante abrirá mais tarde'],[513,'Restaurante fechou mais cedo']].map(([c,d])=>({cancelCodeId:String(c),description:d}));
const PGM={CREDIT:'Crédito',DEBIT:'Débito',CASH:'Dinheiro',PIX:'Pix',MEAL_VOUCHER:'Vale-refeição',FOOD_VOUCHER:'Vale-alimentação',DIGITAL_WALLET:'Carteira digital',GIFT_CARD:'Cartão-presente',OTHER:'Outro'};
const QUEM={IFOOD:'iFood',MERCHANT:'Loja',EXTERNAL:'Parceiro',CHAIN:'Rede'};
const MODO={DELIVERY:'Entrega',TAKEOUT:'Retirada no balcão',INDOOR:'Consumo no local'};
const DISP={CANCELLATION:'Cancelar o pedido',PARTIAL_CANCELLATION:'Cancelar parte do pedido',PROPOSED_AMOUNT_REFUND:'Reembolso de valor',ADDITIONAL_TIME:'Mais tempo'};
function ifDemo(p){const t=tot(p),m=rnd(['CREDIT','CREDIT','DEBIT','PIX','CASH','MEAL_VOUCHER']),on=m=='CASH'?'OFFLINE':rnd(['ONLINE','ONLINE','OFFLINE']),cup=Math.random()<.5?[{valor:8,alvo:'CART',quem:[{nome:rnd(['IFOOD','MERCHANT']),valor:8}]}]:[];
  return {display:String(1000+Math.floor(Math.random()*8999)),modo:rnd(['DELIVERY','DELIVERY','DELIVERY','TAKEOUT','INDOOR']),entregaPor:'MERCHANT',obsEntrega:rnd(['','Portão azul, tocar o interfone 12','Deixar na portaria']),codRetirada:String(1000+Math.floor(Math.random()*8999)),doc:Math.random()<.4?'123.456.789-09':'',
    pagamentos:[{metodo:m,tipo:on,valor:t,bandeira:/CREDIT|DEBIT|VOUCHER/.test(m)?rnd(['Visa','Mastercard','Elo','Alelo','Sodexo']):null,trocoPara:m=='CASH'?Math.ceil((t+10)/10)*10:null}],cupons:cup,agendado:null,mesa:''}}
const ifTroco=pg=>pg.trocoPara?Math.max(0,pg.trocoPara-pg.valor):0;
function ifPag(p){const f=p.ifd;if(!f||!f.pagamentos)return '';return `<div class="ifx">${f.pagamentos.map(g=>`<span>💳 ${PGM[g.metodo]||g.metodo}${g.bandeira?' · '+esc(g.bandeira):''} · ${g.tipo=='ONLINE'?'pago no app':'cobrar na entrega'} · ${brl(g.valor)}${g.trocoPara?` · <b>troco para ${brl(g.trocoPara)} = levar ${brl(ifTroco(g))}</b>`:''}</span>`).join('')}${(f.cupons||[]).map(c=>`<span>🏷️ Cupom ${brl(c.valor)} · pago por ${(c.quem||[]).map(q=>`${QUEM[q.nome]||q.nome} (${brl(q.valor)})`).join(' + ')||'—'}</span>`).join('')}</div>`}
function ifInfo(p){const f=p.ifd||{};return `<div class="ifx">
  <span>📦 ${MODO[f.modo]||'Entrega'}${f.display?` · pedido iFood <b>${esc(f.display)}</b>`:''}${f.agendado?` · <b>agendado para ${quando(new Date(f.agendado).getTime())}</b>`:''}${f.mesa?' · mesa '+esc(f.mesa):''}</span>
  ${f.codRetirada?`<span>🔑 Código de retirada: <b>${esc(f.codRetirada)}</b></span>`:''}
  ${f.obsEntrega?`<span>📝 Observação de entrega: <b>${esc(f.obsEntrega)}</b></span>`:''}${f.referencia?`<span>📍 Referência: ${esc(f.referencia)}</span>`:''}
  ${f.doc?`<span>🧾 CPF/CNPJ na nota: <b>${esc(f.doc)}</b></span>`:''}
  ${p.itens.filter(i=>i.obs).map(i=>`<span>🍔 ${i.qtd}× ${esc(i.nome)}: <b>${esc(i.obs)}</b></span>`).join('')}
  ${f.extra?`<span>ℹ️ ${esc(f.extra)}</span>`:''}${f.cancelErro?`<span style="color:var(--no)">⚠️ ${esc(f.cancelErro)}</span>`:''}</div>${ifPag(p)}`}
function ifDisp(p){const d=p.ifd&&p.ifd.disputa;if(!d||d.fim)return d&&d.fim?`<div class="ifx"><span>🤝 Negociação encerrada (${esc(d.fim)})</span></div>`:'';
  if(d.resp)return `<div class="ifx"><span>🤝 Negociação respondida: <b>${d.resp.tipo=='accept'?'aceita':d.resp.tipo=='reject'?'recusada':'contraproposta'}</b></span></div>`;
  return `<div class="ifdisp"><b>⚠️ Cliente abriu negociação: ${DISP[d.acao]||esc(d.acao||'')}</b><span>${esc(d.msg||'')}</span><small>Responder até ${d.expira?hm(new Date(d.expira)):'—'} · sem resposta o iFood vai ${d.timeout=='ACCEPT_CANCELLATION'?'aceitar':'recusar'} automaticamente</small>
  <div class="acts"><button data-act="ifDRej" data-id="${p.id}">Recusar</button>${(d.alternativas||[]).map((a,i)=>`<button data-act="ifDAlt" data-id="${p.id}|${i}">Oferecer ${DISP[a.type]||esc(a.type||'alternativa')}</button>`).join('')}<button class="pri ifbtn" data-act="ifDAce" data-id="${p.id}">Aceitar</button></div></div>`}
function ifCancel(id){const p=S.ped.find(x=>x.id==id);if(!p)return;openM(`<h2>Cancelar pedido #${p.num} no iFood</h2><p class="mut">O iFood exige informar o motivo. Carregando motivos…</p><div id="ifmot"></div>`);
  const pr=window.__foIfMotivos?window.__foIfMotivos(p):Promise.resolve(IFMOT);
  pr.then(ms=>{const el=$('#ifmot');if(!el)return;el.innerHTML=ms.length?`<div class="mini">${ms.map(m=>`<label class="ifmo"><input type="radio" name="ifm" value="${esc(m.cancelCodeId)}" data-d="${esc(m.description)}"> ${esc(m.description)}</label>`).join('')}</div><div class="acts" style="margin-top:14px"><button data-act="closeM">Voltar</button><span></span><button class="pri ifbtn" data-act="ifCanOk" data-id="${p.id}">Cancelar pedido</button></div>`:'<p>O iFood não permite cancelar este pedido agora.</p>';el.previousElementSibling.textContent='O iFood exige informar o motivo:'}).catch(e=>{const el=$('#ifmot');if(el)el.innerHTML=`<p style="color:var(--no)">Não foi possível buscar os motivos no iFood: ${esc(String(e.message||e))}</p>`})}
function ifResp(id,resp){const p=S.ped.find(x=>x.id==id);p.ifd=p.ifd||{};p.ifd.disputa={...p.ifd.disputa,resp};if(resp.tipo=='accept'&&/CANCEL/.test(p.ifd.disputa.acao||'')){p.status='cancelado';p.ifd.canceladoIfood=Date.now()}save();ifSync(p,'disputa');closeM();render()}
Object.assign(A,{
  closeM:()=>closeM(),
  ifCanOk:id=>{const r=document.querySelector('input[name=ifm]:checked');if(!r)return toast('Escolha um motivo');const p=S.ped.find(x=>x.id==id);p.ifd=p.ifd||{};p.ifd.cancel={codigo:r.value,desc:r.dataset.d};p.ifd.cancelErro=null;p.status='cancelado';p.aceito=true;p.hist=p.hist||{};p.hist.cancelado=Date.now();save();ifSync(p,'cancelado');closeM();render()},
  ifPronto:id=>{const p=S.ped.find(x=>x.id==id);p.ifd=p.ifd||{};p.ifd.pronto=Date.now();if(p.status=='novo')p.status='preparo';save();ifSync(p,'pronto');render()},
  ifDAce:id=>ifResp(id,{tipo:'accept'}),
  ifDRej:id=>{openM(`<h2>Recusar negociação</h2><label>Motivo (enviado ao iFood)<textarea id="ifdm" rows="3">Pedido já está em preparo</textarea></label><div class="acts" style="margin-top:14px"><button data-act="closeM">Voltar</button><span></span><button class="pri" data-act="ifDRejOk" data-id="${id}">Recusar</button></div>`)},
  ifDRejOk:id=>ifResp(id,{tipo:'reject',motivo:$('#ifdm').value.trim()||'Pedido já está em preparo'}),
  ifDAlt:k=>{const [id,i]=k.split('|');const p=S.ped.find(x=>x.id==id);const a=p.ifd.disputa.alternativas[+i];ifResp(id,{tipo:'alternative',alternativa:a.id,corpo:{type:a.type,metadata:a.metadata||{}}})},
  ifPrint:id=>{const p=S.ped.find(x=>x.id==id),f=p.ifd||{};const w=window.open('','_blank','width=380,height=640');if(!w)return toast('Permita pop-ups para imprimir');
    const pg=(f.pagamentos||[]).map(g=>`${PGM[g.metodo]||g.metodo}${g.bandeira?' '+g.bandeira:''} · ${g.tipo=='ONLINE'?'PAGO NO APP':'COBRAR NA ENTREGA'} · ${brl(g.valor)}${g.trocoPara?`<br><b>TROCO PARA ${brl(g.trocoPara)} → LEVAR ${brl(ifTroco(g))}</b>`:''}`).join('<br>');
    w.document.write(`<html><head><title>Pedido ${p.num}</title><style>body{font:14px monospace;margin:12px}h2,h3{margin:4px 0}hr{border:0;border-top:1px dashed #000}.big{font-size:18px;font-weight:bold}</style></head><body><h2>FORASTEIROS</h2><div>iFood ${esc(f.display||p.ifid)} · #${p.num}</div><div>${quando(p.data)}</div><div class="big">${MODO[f.modo]||'Entrega'}${f.agendado?' · AGENDADO '+quando(new Date(f.agendado).getTime()):''}</div><hr>
    <b>${esc(p.cliente)}</b><br>${esc(p.tel)}${p.end?'<br>'+esc(p.end):''}${f.referencia?'<br>Ref.: '+esc(f.referencia):''}${f.obsEntrega?`<br><span class="big">OBS. ENTREGA: ${esc(f.obsEntrega)}</span>`:''}${f.codRetirada?`<br><span class="big">CÓDIGO DE RETIRADA: ${esc(f.codRetirada)}</span>`:''}${f.doc?'<br>CPF/CNPJ na nota: '+esc(f.doc):''}<hr>
    ${p.itens.map(i=>`${i.qtd}x ${esc(i.nome)} ${brl(i.qtd*i.preco)}${i.obs?'<br>&nbsp;&nbsp;→ '+esc(i.obs):''}`).join('<br>')}<hr>
    ${p.taxa?'Taxa de entrega '+brl(p.taxa)+'<br>':''}${(f.cupons||[]).map(c=>`Cupom −${brl(c.valor)} (pago por ${(c.quem||[]).map(q=>QUEM[q.nome]||q.nome).join(' + ')})`).join('<br>')}<div class="big">TOTAL ${brl(tot(p))}</div>${pg}<hr></body></html>`);w.document.close();w.focus();w.print()},
  ifAuto:()=>{S.cfg.ifAuto=S.cfg.ifAuto===false;save();render();toast(S.cfg.ifAuto!==false?'Confirmação automática ligada':'Confirmação automática desligada')}
});
V.ifood=()=>{const ps=S.ped.filter(p=>p.origem=='ifood').sort((a,b)=>b.data-a.data);const pend=ps.filter(p=>!p.aceito&&p.status=='novo');const and=ps.filter(p=>p.aceito&&!['entregue','cancelado'].includes(p.status));const neg=ps.filter(p=>p.ifd&&p.ifd.disputa&&!p.ifd.disputa.resp&&!p.ifd.disputa.fim);
  return `<section class="hero ifp"><div><h1>iFood</h1><p><span class="dot" style="background:#ea1d2c"></span>Loja conectada ao iFood · sincronização automática</p></div><button class="pri ifbtn" data-act="ifSim">${ic('ifood')}Simular pedido iFood</button></section>
  <div class="kpis">${kpi('Aguardando aceite',pend.length,'alerta toca até aceitar','hot')}${kpi('Negociações abertas',neg.length,'responder dentro do prazo',neg.length?'hot':'')}${kpi('Em andamento',and.length,'sincronizados com o iFood','','entregas')}${kpi('Vendas iFood hoje',brl(sum(ps.filter(p=>p.status!='cancelado'&&p.data>=range('hoje')).map(tot))),'no iFood','','check','g')}</div>
  <div class="card" style="margin-bottom:18px"><label class="sw"><input type="checkbox" data-act="ifAuto" ${S.cfg.ifAuto!==false?'checked':''}> Confirmar sozinho pedidos não aceitos em ${S.cfg.ifAutoMin||5} min (garante o prazo de 8 min do iFood)</label></div>
  <div class="g2c"><div class="card"><h3>Pedidos do iFood</h3>${ps.length?`<div class="mini">${ps.slice(0,20).map(p=>{const f=p.ifd||{};const pode=p.aceito&&['novo','preparo'].includes(p.status)&&!f.pronto;
    return `<div class="ifo"><div class="mi"><b>#${p.num}</b><span>${esc(p.cliente)} <span class="tag ifood">iFood ${esc(f.display||p.ifid)}</span> <span class="tag">${tipoLbl(p)}</span>${f.pronto?' <span class="tag" style="color:var(--ok)">pronto</span>':''}${p.status=='entregue'?' <span class="tag" style="color:var(--ok);border-color:var(--ok)">✓ Concluído</span>':''}${p.status=='cancelado'?' <span class="tag" style="color:var(--no)">Cancelado</span>':''}<br><span class="mut">${quando(p.data)} · ${brl(tot(p))}</span></span>${!p.aceito&&p.status=='novo'?`<button data-act="ifRec" data-id="${p.id}">Recusar</button><button class="pri ifbtn" data-act="ifOpen" data-id="${p.id}">Aceitar</button>`:`${pode?`<button data-act="ifPronto" data-id="${p.id}">Pedido pronto</button>`:'<span></span>'}<select data-ch="status" data-id="${p.id}" aria-label="Status do pedido ${p.num}" ${p.status=='cancelado'?'disabled':''}>${opts(STATUS,p.status)}</select>`}</div>${ifDisp(p)}<details><summary>Detalhes do pedido (pagamento, cupons, observações)</summary>${ifInfo(p)}<button data-act="ifPrint" data-id="${p.id}" style="margin-top:8px">Imprimir comprovante</button></details></div>`}).join('')}</div>`:'<p class="mut">Nenhum pedido do iFood ainda.</p>'}</div>
  <div class="card"><h3>Sincronização com o iFood</h3>${S.iflog.length?S.iflog.map(l=>`<div class="ifl"><span class="okd">✓</span><span>${esc(l.t)}</span><small>${hm(new Date(l.h))}</small></div>`).join(''):'<p class="mut">Cada ação feita no sistema (aceitar, preparo, pronto, saiu, cancelar) aparece aqui como enviada ao iFood.</p>'}</div></div>`};

/* ===== conexão da loja com o iFood (app distribuído) ===== */
const IFEST={OK:'🟢 Aberta',WARNING:'🟡 Aberta com alertas',CLOSED:'🔴 Fechada',ERROR:'🔴 Com problema'};
function ifConCard(){const api=window.__foIf;if(!api)return `<div class="card" style="margin-bottom:18px"><h3>Conexão com o iFood</h3><p class="mut">Na versão oficial, aqui a loja é vinculada ao iFood e o status real dela aparece.</p></div>`;
  setTimeout(ifConLoad,0);return `<div class="card" id="ifcon" style="margin-bottom:18px"><h3>Conexão com o iFood</h3><p class="mut">Carregando status da loja no iFood…</p></div>`}
async function ifConLoad(){const el=$('#ifcon');if(!el)return;let s;try{s=await window.__foIf.status()}catch(e){el.innerHTML=`<h3>Conexão com o iFood</h3><p style="color:var(--no)">${esc(String(e.message||e))}</p>`;return}
  const st=(s&&s.status)||[];const adm=U.role=='admin';
  el.innerHTML=`<div class="hero" style="margin-bottom:8px"><div><h3 style="margin:0">Conexão com o iFood</h3><p class="mut" style="margin:4px 0 0">${s&&s.vinculado?`Loja vinculada: <b>${esc(s.merchant||'')}</b>`:'Loja ainda não vinculada ao sistema'}</p></div>${adm?`<button data-act="ifVinc">${s&&s.vinculado?'Vincular de novo':'Conectar loja iFood'}</button>`:''}</div>
  ${st.length?`<div class="ifx">${st.map(x=>`<span><b>Status da loja no iFood (${esc(x.op||'')}): ${IFEST[x.estado]||esc(x.estado||'')}</b>${x.msg?' · '+esc(x.msg):''}${x.sub?' · '+esc(x.sub):''}</span>${(x.validacoes||[]).filter(v=>v.estado!='OK').map(v=>`<span>⚠️ ${esc(v.msg||v.id)}</span>`).join('')}`).join('')}<small class="mut">Atualizado ${s.atualizado?hm(new Date(s.atualizado)):''} · <a href="#" data-act="ifLoja">atualizar agora</a></small></div>`:''}
  <div id="ifvinc"></div>`}
Object.assign(A,{
  ifLoja:async(_,b)=>{event&&event.preventDefault&&event.preventDefault();try{await window.__foIf.loja();toast('Status da loja atualizado')}catch(e){toast('iFood: '+(e.message||e))}ifConLoad()},
  ifVinc:async()=>{const box=$('#ifvinc');box.innerHTML='<p class="mut">Gerando código no iFood…</p>';try{const r=await window.__foIf.vincular();
    box.innerHTML=`<div class="ifdisp" style="border-color:var(--line);background:#ffffff08"><b>1. Abra o Portal do Parceiro do iFood e autorize o app</b><span>Código: <b style="font-size:20px;letter-spacing:2px">${esc(r.userCode)}</b> · <a href="${esc(r.url)}" target="_blank" rel="noopener">abrir o Portal do Parceiro</a> (vale ${Math.round((r.expira||600)/60)} min)</span><b>2. Cole aqui o código de autorização que o portal mostrar</b><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="ifcod" placeholder="Código de autorização" style="flex:1;min-width:180px"><button class="pri ifbtn" data-act="ifCod">Concluir</button></div></div>`}
    catch(e){box.innerHTML=`<p style="color:var(--no)">${esc(String(e.message||e))}</p>`}},
  ifCod:async()=>{const c=$('#ifcod').value.trim();if(!c)return toast('Cole o código de autorização');try{const r=await window.__foIf.codigo(c);toast('Loja vinculada: '+(r.merchant||''));ifConLoad()}catch(e){toast('iFood: '+(e.message||e))}}
});
{const v0=V.ifood;V.ifood=()=>{let h=v0();const i=h.indexOf('<div class="kpis">');return i<0?h:h.slice(0,i)+ifConCard()+h.slice(i)}}
/* ===== precificação, canais, marketing, agente ===== */
const ANUN={instagram:'Instagram Ads',facebook:'Facebook Ads',google:'Google',indicacao:'Indicação',organico:'Orgânico/perfil',ifood:'iFood'};
const src=p=>p.anuncio||(p.origem=='ifood'?'ifood':'organico');
S.card.forEach(c=>{if(c.custo==null)c.custo=Math.round(c.preco*(c.cat=='Bebidas'?.45:.38)*100)/100});
S.ped.forEach(p=>{if(!p.anuncio)p.anuncio=p.origem=='ifood'?'ifood':p.origem=='casa'?rnd(['organico','indicacao']):rnd(['instagram','instagram','facebook','google','organico'])});
if(!S.promos)S.promos=[{id:uid(),nome:'Terça do Smash',desc:'Smash Duplo por R$ 29 às terças',ativo:true},{id:uid(),nome:'Combo Casal + milkshake',desc:'Leve um milkshake grátis no Combo Casal',ativo:false}];
if(!S.ag)S.ag=[{de:'a',t:'Olá! Sou o agente da Forasteiros no seu WhatsApp. Pode mandar texto ou áudio: "vendas de hoje", "quem não pagou", "lança 80 reais de pão", "muda o preço do Cheddar Bacon para 40"…',h:Date.now()}];
if(!S.resg)S.resg={};if(!S.cfg.premio)S.cfg.premio=500;
save();
const custoItem=i=>{const c=S.card.find(x=>x.nome==i.nome);return i.qtd*(c?c.custo:i.preco*.4)};
const custoPed=p=>sum(p.itens.map(custoItem));
function clientes(){const m={};S.ped.filter(p=>p.status!='cancelado').forEach(p=>{const k=p.cliente.trim().toLowerCase();const c=m[k]=m[k]||{k,nome:p.cliente,tel:p.tel,n:0,gasto:0,ult:0,pts:0};c.n++;c.gasto+=tot(p);if(p.pago)c.pts+=Math.floor(tot(p));c.ult=Math.max(c.ult,p.data)});return Object.values(m).map(c=>(c.pts-=S.resg[c.k]||0,c)).sort((a,b)=>b.gasto-a.gasto)}
function waSend(nome,tel,t){const d=(tel||'').replace(/\D/g,'');let c=(d&&S.wa.conv.find(x=>x.tel.replace(/\D/g,'')==d))||S.wa.conv.find(x=>x.nome==nome);if(!c){c={id:uid(),nome,tel:tel||'',nao:0,ped:0,msgs:[]};S.wa.conv.push(c)}c.msgs.push({de:'e',t,h:Date.now(),auto:1});return c}
const pct=(a,b)=>b?Math.round(a/b*100):0;
I.marketing='<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1zM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/>';
I.agente='<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4M9 13h.01M15 13h.01"/><circle cx="12" cy="3" r="1"/>';
I.mic='<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>';

V.cardapio=()=>{const cats=[...new Set(S.card.map(c=>c.cat))];const ms=S.card.map(c=>pct(c.preco-c.custo,c.preco));
 return `<section class="hero"><div><h1>Cardápio e precificação</h1><p>Preço, custo, margem e lucro de cada produto.</p></div></section>
 <div class="kpis">${kpi('Margem média',Math.round(sum(ms)/ms.length)+'%','sobre o preço de venda','hot')}${kpi('Maior margem',(()=>{const c=[...S.card].sort((a,b)=>(b.preco-b.custo)/b.preco-(a.preco-a.custo)/a.preco)[0];return esc(c.nome)})(),'produto mais lucrativo em %','','check','g')}${kpi('Margem baixa',S.card.filter(c=>pct(c.preco-c.custo,c.preco)<50).length,'produtos abaixo de 50%','warn','clock')}</div>
 <form id="cf" class="card g3" style="align-items:end"><label>Item<input name="nome" required placeholder="Ex.: Burger vegano"></label><label>Categoria<input name="cat" required list="cats" placeholder="Burgers"><datalist id="cats">${cats.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label><label>Preço (R$)<input name="preco" type="number" step="0.01" min="0" required></label><button class="pri">Adicionar item</button></form>
 ${cats.map(c=>`<div class="card"><h3>${esc(c)}</h3><div class="scroll"><table><thead><tr><th>Item</th><th>Preço (R$)</th><th>Custo (R$)</th><th class="num">Margem</th><th class="num">Lucro/un.</th><th></th></tr></thead><tbody>${S.card.filter(x=>x.cat==c).map(x=>{const m=pct(x.preco-x.custo,x.preco);return `<tr><td>${esc(x.nome)}</td><td style="width:120px"><input type="number" step="0.01" min="0" value="${x.preco}" data-ch="preco" data-id="${x.id}" aria-label="Preço de ${esc(x.nome)}"></td><td style="width:120px"><input type="number" step="0.01" min="0" value="${x.custo}" data-ch="custo" data-id="${x.id}" aria-label="Custo de ${esc(x.nome)}"></td><td class="num"><b style="color:${m<50?'var(--no)':'var(--ok)'}">${m}%</b></td><td class="num">${brl(x.preco-x.custo)}</td><td><button class="lnk" data-act="cardDel" data-id="${x.id}">Remover</button></td></tr>`}).join('')}</tbody></table></div></div>`).join('')}
 <div class="card g2" style="align-items:end"><label>Taxa de entrega padrão (R$)<input type="number" step="0.01" min="0" value="${S.cfg.taxa}" data-ch="taxa"></label></div>`};

const fin0=V.financeiro;
V.financeiro=()=>{const a=range(FP);const ps=S.ped.filter(p=>p.data>=a&&p.status!='cancelado');const pagos=ps.filter(p=>p.pago);
 const fat=sum(pagos.map(tot)),cmv=sum(pagos.map(custoPed)),desp=sum(S.lanc.filter(l=>l.data>=a&&l.tipo=='saida'&&l.cat!='Insumos').map(l=>l.valor));
 const ch=['whatsapp','casa','ifood'].map(k=>{const l=ps.filter(p=>p.origem==k);return [ORIG[k],l.length,sum(l.map(tot))]});const chx=Math.max(...ch.map(x=>x[2]),1);
 const an=Object.keys(ANUN).map(k=>{const l=ps.filter(p=>src(p)==k);return [ANUN[k],l.length,sum(l.map(tot))]}).filter(x=>x[1]).sort((x,y)=>y[2]-x[2]);const anx=Math.max(...an.map(x=>x[2]),1);
 const extra=`<div class="card"><h3>Lucro estimado do período</h3><div class="kpis" style="margin:0">${kpi('Vendas recebidas',brl(fat),'pedidos pagos')}${kpi('Custo dos produtos',brl(cmv),'pela precificação do cardápio','warn')}${kpi('Outras despesas',brl(desp),'fora insumos','warn')}${kpi('Lucro estimado',brl(fat-cmv-desp),'margem de '+pct(fat-cmv-desp,fat)+'%','hot')}</div></div>
 <div class="g2c"><div class="card"><h3>Vendas por canal</h3>${ch.map(([n,q,v])=>`<div class="bar"><span>${n}</span><div><i style="width:${v/chx*100}%"></i></div><b>${brl(v)}</b></div><p class="mut" style="margin:-4px 0 8px 100px">${q} pedidos · ticket médio ${brl(q?v/q:0)}</p>`).join('')}</div>
 <div class="card"><h3>De qual anúncio vêm os clientes</h3>${an.map(([n,q,v])=>`<div class="bar"><span>${n}</span><div><i style="width:${v/anx*100}%"></i></div><b>${brl(v)}</b></div><p class="mut" style="margin:-4px 0 8px 100px">${q} pedidos</p>`).join('')}</div></div>`;
 const h=fin0();const i=h.indexOf('<div class="g2c">');return h.slice(0,i)+extra+h.slice(i)};

V.marketing=()=>{const cl=clientes();const ina=cl.filter(c=>Date.now()-c.ult>3*864e5);const prem=S.cfg.premio;
 const act=S.promos.filter(x=>x.ativo);
 const msg0=`🍔 Hoje na Forasteiros!\n${act.map(x=>'🔥 '+x.nome+': '+x.desc).join('\n')||'🔥 Cheddar Bacon saindo quentinho'}\n\nPeça agora pelo WhatsApp (19) 99014-5626 🛵`;
 return `<section class="hero"><div><h1>Marketing</h1><p>${ic('marketing')}Promoções, fidelidade, follow-up e disparos pelo WhatsApp</p></div></section>
 <div class="kpis">${kpi('Clientes',cl.length,'com pedido no sistema','hot')}${kpi('Promoções ativas',act.length,'aparecem no disparo')}${kpi('Clientes sumidos',ina.length,'sem pedir há 3+ dias','warn','clock')}${kpi('Prontos p/ prêmio',cl.filter(c=>c.pts>=prem).length,prem+' pontos = burger grátis','','check','g')}</div>
 <div class="g2m">
 <div class="card"><h3>Promoções</h3><div class="mini">${S.promos.map(x=>`<div class="mi"><b>${x.ativo?'🟢':'⚪'}</b><span>${esc(x.nome)}<br><span class="mut">${esc(x.desc)}</span></span><button data-act="promoTog" data-id="${x.id}">${x.ativo?'Pausar':'Ativar'}</button><button class="lnk" data-act="promoDel" data-id="${x.id}">✕</button></div>`).join('')}</div>
  <form id="pmf" class="g2" style="margin-top:12px;align-items:end"><label>Nome<input name="nome" required placeholder="Ex.: Sexta do Monstro"></label><label>Regra<input name="desc" required placeholder="Ex.: Monstro por R$ 39"></label><button class="pri">Criar promoção</button></form></div>
 <div class="card"><h3>Disparo com as opções do dia</h3><label>Mensagem<textarea id="dmsg" rows="6">${esc(msg0)}</textarea></label><div class="g2" style="margin-top:10px;align-items:end"><label>Para quem<select id="dpub"><option value="todos">Todos os clientes (${cl.length})</option><option value="ina">Só os sumidos (${ina.length})</option><option value="fieis">Clientes com 2+ pedidos (${cl.filter(c=>c.n>1).length})</option></select></label><button class="pri" data-act="disparo">Disparar no WhatsApp</button></div></div>
 <div class="card"><h3>Fidelidade · 1 real = 1 ponto</h3><div class="mini">${cl.slice(0,8).map(c=>`<div class="mi"><b>${Math.max(c.pts,0)} pts</b><span>${esc(c.nome)}<br><span class="mut">${c.n} pedidos · ${brl(c.gasto)}</span><div class="bar" style="padding:4px 0 0;grid-template-columns:minmax(0,1fr)"><div><i style="width:${Math.min(100,c.pts/prem*100)}%"></i></div></div></span>${c.pts>=prem?`<button class="pri" data-act="resg" data-id="${esc(c.k)}">Resgatar prêmio</button>`:`<span class="st">faltam ${prem-c.pts}</span>`}<button class="lnk" data-act="ptsMsg" data-id="${esc(c.k)}">Avisar</button></div>`).join('')}</div></div>
 <div class="card"><h3>Follow-up · clientes que sumiram</h3>${ina.length?`<div class="mini">${ina.map(c=>`<div class="mi"><b>${Math.floor((Date.now()-c.ult)/864e5)}d</b><span>${esc(c.nome)}<br><span class="mut">último pedido ${quando(c.ult)}</span></span><span></span><button data-act="fup" data-id="${esc(c.k)}">Enviar</button></div>`).join('')}</div><button class="pri" style="margin-top:12px" data-act="fupAll">Enviar follow-up para todos (${ina.length})</button>`:'<p class="mut">Todo mundo pediu nos últimos 3 dias.</p>'}</div>
 </div>`};

function agReply(t){const x=t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');const n=+((x.match(/(\d+[.,]?\d*)/)||[])[1]||'').replace(',','.');const a=range('hoje');
 if(/despesa|gasto|gastei|paguei|lanca|lanc/.test(x)&&n){const d=t.replace(/.*?\d+[.,]?\d*\s*(reais|r\$)?\s*(de|do|da|com)?\s*/i,'').trim()||'Despesa via WhatsApp';S.lanc.push({id:uid(),data:Date.now(),tipo:'saida',desc:d.charAt(0).toUpperCase()+d.slice(1),cat:/pao|carne|queijo|bacon|gas|insumo/.test(x)?'Insumos':'Outros',valor:n});return `✅ Lancei a despesa de ${brl(n)} (${d}) no financeiro.`}
 if(/preco/.test(x)&&n){const c=S.card.find(c=>x.includes(c.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')));if(c){c.preco=n;return `✅ Preço do ${c.nome} agora é ${brl(n)}. Margem: ${pct(n-c.custo,n)}%.`}return 'Não achei esse produto no cardápio. Fala o nome como está lá, por exemplo: "muda o preço do Cheddar Bacon para 40".'}
 if(/promo/.test(x)&&/ativ|cria|lanca/.test(x)){const nm=t.replace(/.*promo[cç][aã]o\s*/i,'').trim()||'Promoção relâmpago';S.promos.push({id:uid(),nome:nm.charAt(0).toUpperCase()+nm.slice(1),desc:'Criada pelo WhatsApp',ativo:true});return `✅ Promoção "${nm}" criada e ativa. Ela já entra no próximo disparo.`}
 if(/nao pag|pendente|deve|devendo/.test(x)){const l=S.ped.filter(p=>!p.pago&&p.status!='cancelado');return l.length?`💸 ${l.length} pedidos em aberto, total ${brl(sum(l.map(tot)))}:\n`+l.slice(0,6).map(p=>`• #${p.num} ${p.cliente}: ${brl(tot(p))}`).join('\n'):'Ninguém devendo 👏'}
 if(/lucro|margem/.test(x)){const ps=S.ped.filter(p=>p.data>=range('mes')&&p.pago&&p.status!='cancelado');const f=sum(ps.map(tot)),c=sum(ps.map(custoPed));return `📈 Mês até agora: vendas ${brl(f)}, custo dos produtos ${brl(c)}, lucro bruto ${brl(f-c)} (${pct(f-c,f)}%).`}
 if(/aberto|fila|andamento|cozinha|preparo/.test(x)){const l=S.ped.filter(p=>['novo','preparo','saiu'].includes(p.status));return `🍳 ${l.filter(p=>p.status=='novo').length} novos, ${l.filter(p=>p.status=='preparo').length} em preparo, ${l.filter(p=>p.status=='saiu').length} em rota.`}
 if(/venda|vendeu|fatur|hoje|caixa/.test(x)){const l=S.ped.filter(p=>p.data>=a&&p.status!='cancelado');return `💰 Hoje: ${l.length} pedidos, ${brl(sum(l.map(tot)))}.\n`+['whatsapp','casa','ifood'].map(k=>{const q=l.filter(p=>p.origem==k);return `• ${ORIG[k]}: ${q.length} pedidos, ${brl(sum(q.map(tot)))}`}).join('\n')}
 if(/client|fiel|melhor/.test(x)){return '🏆 Melhores clientes:\n'+clientes().slice(0,3).map((c,i)=>`${i+1}. ${c.nome}: ${c.n} pedidos, ${brl(c.gasto)}`).join('\n')}
 return 'Posso: mostrar vendas de hoje, quem não pagou, pedidos em aberto, lucro do mês, lançar despesa ("lança 80 reais de pão"), mudar preço ("muda o preço do Smash Duplo para 38") e criar promoção ("ativa promoção Sexta do Monstro").'}
const SUG=['Vendas de hoje','Quem não pagou?','Lança 80 reais de pão','Muda o preço do Cheddar Bacon para 40','Ativa promoção Sexta do Monstro','Lucro do mês'];
V.agente=()=>`<section class="hero"><div><h1>Agente no WhatsApp</h1><p>${ic('agente')}Controle o sistema mandando texto ou áudio para o número da loja</p></div></section>
 <div class="agw"><div class="wh"><span class="av logo"></span><div><b>Agente Forasteiros</b><small>WhatsApp do dono · online</small></div></div>
 <div class="msgs" id="msgs">${S.ag.map(m=>`<div class="m ${m.de=='u'?'e':''}">${m.voz?`<small class="au">🎤 Áudio · transcrito</small>`:''}<p style="white-space:pre-line">${esc(m.t)}</p><span>${hm(new Date(m.h))}</span></div>`).join('')}</div>
 <div class="chips">${SUG.map(t=>`<button data-act="agSug" data-id="${esc(t)}">${esc(t)}</button>`).join('')}</div>
 <form id="agf" class="wsend"><input name="t" placeholder="Digite ou toque no microfone…" autocomplete="off" aria-label="Mensagem para o agente"><button type="button" data-act="agVoz" aria-label="Enviar como áudio" title="Enviar como áudio">${ic('mic')}</button><button class="pri">Enviar</button></form></div>
 <p class="mut">Demonstração: o áudio é simulado (o texto digitado vira um áudio transcrito). Na versão real, o agente recebe os áudios no WhatsApp, transcreve e executa.</p>`;
function agSend(t,voz){t=(t||'').trim();if(!t)return;S.ag.push({de:'u',t,h:Date.now(),voz});save();render();setTimeout(()=>{S.ag.push({de:'a',t:agReply(t),h:Date.now()});save();if($('#agf'))render()},700)}
Object.assign(A,{
 agSug:t=>agSend(t,false),
 agVoz:()=>{const i=$('#agf input');agSend(i.value||'Lança 50 reais de gás',true)},
 promoTog:id=>{const x=S.promos.find(y=>y.id==id);x.ativo=!x.ativo;save();render()},
 promoDel:id=>{S.promos=S.promos.filter(y=>y.id!=id);save();render()},
 disparo:()=>{const cl=clientes(),pb=$('#dpub').value,t=$('#dmsg').value;const l=pb=='ina'?cl.filter(c=>Date.now()-c.ult>3*864e5):pb=='fieis'?cl.filter(c=>c.n>1):cl;let c;l.forEach(x=>c=waSend(x.nome,x.tel,t));save();render();toast(`Disparo enviado para ${l.length} clientes`);if(c)phone(c.id,true)},
 fup:k=>{const c=clientes().find(x=>x.k==k);const w=waSend(c.nome,c.tel,`Oi, ${c.nome.split(' ')[0]}! Sentimos sua falta na Forasteiros 🍔 Hoje tem ${S.promos.find(x=>x.ativo)?.nome||'burger saindo na chapa'}. Bora pedir?`);save();render();toast('Follow-up enviado para '+c.nome);phone(w.id,true)},
 fupAll:()=>{const l=clientes().filter(c=>Date.now()-c.ult>3*864e5);l.forEach(c=>waSend(c.nome,c.tel,`Oi, ${c.nome.split(' ')[0]}! Sentimos sua falta na Forasteiros 🍔 Bora pedir hoje?`));save();render();toast(`Follow-up enviado para ${l.length} clientes`)},
 ptsMsg:k=>{const c=clientes().find(x=>x.k==k);const w=waSend(c.nome,c.tel,`${c.nome.split(' ')[0]}, você tem ${Math.max(c.pts,0)} pontos na Forasteiros! Com ${S.cfg.premio} pontos você ganha um burger 🍔`);save();toast('Saldo enviado');phone(w.id,true)},
 resg:k=>{const c=clientes().find(x=>x.k==k);S.resg[k]=(S.resg[k]||0)+S.cfg.premio;const w=waSend(c.nome,c.tel,`Parabéns, ${c.nome.split(' ')[0]}! 🎉 Você trocou ${S.cfg.premio} pontos por um burger grátis na Forasteiros.`);save();render();toast('Prêmio resgatado');phone(w.id,true)}
});
document.addEventListener('submit',e=>{const f=e.target;if(f.id=='agf'){e.preventDefault();agSend(f.elements.t.value,false)}if(f.id=='pmf'){e.preventDefault();S.promos.push({id:uid(),nome:f.elements.nome.value.trim(),desc:f.elements.desc.value.trim(),ativo:true});save();render();toast('Promoção criada')}});
/* ===== assistente no WhatsApp do dono ===== */
if(!S.cfg.dono)S.cfg.dono='(19) 98888-0000';if(!S.cfg.relh)S.cfg.relh='23:30';
if(!S.wa.conv.some(c=>c.dono))S.wa.conv.unshift({id:uid(),dono:true,nome:'Dono · Assistente',tel:S.cfg.dono,nao:0,ped:0,msgs:[{de:'e',t:'Olá! Sou o assistente da Forasteiros. Este número está autorizado a controlar o sistema. Mande texto ou áudio e eu faço no sistema: pedidos, status, entregadores, cardápio, preços, despesas, pagamentos, promoções, loja do iFood e relatórios. Mande "ajuda" para ver os comandos. Todo dia às '+S.cfg.relh+' eu mando o relatório.',h:Date.now()}]});
save();
const donoC=()=>S.wa.conv.find(c=>c.dono);
function donoReply(){const c=donoC();const l=c.msgs[c.msgs.length-1];if(!l||l.de!='c')return;if(PH==c.id)$('#ph-st').textContent='digitando…';setTimeout(()=>{c.msgs.push({de:'e',t:agReply(l.t),h:Date.now()});save();if(PH==c.id&&!$('#phone').hidden)phone(c.id,true);render()},700)}
document.addEventListener('submit',e=>{if(e.target.id=='phf'&&donoC()&&PH==donoC().id)setTimeout(donoReply,0)});
function relatorio(){const c=donoC();c.msgs.push({de:'e',t:'📊 Relatório do dia · Forasteiros\n\n'+agReply('vendas de hoje')+'\n\n'+agReply('pedidos em aberto')+'\n\n'+agReply('quem não pagou')+'\n\n'+agReply('lucro do mês'),h:Date.now()});S.cfg.relDia=ymd(new Date());save();return c}
setInterval(()=>{const n=new Date();if(hm(n)==S.cfg.relh&&S.cfg.relDia!=ymd(n)){relatorio();toast('Relatório enviado ao WhatsApp do dono')}},20000);
const wa0=V.whatsapp;
V.whatsapp=()=>wa0()+`<div class="card" style="margin-top:18px"><div class="hero" style="margin-bottom:10px"><div><h3 style="margin:0">Assistente no WhatsApp do dono</h3><p class="mut">Pelo número pessoal autorizado, o dono recebe relatórios e manda pedidos ao sistema por texto ou áudio, direto na conversa do WhatsApp.</p></div><div class="row"><button data-act="phOpen" data-id="${donoC().id}">Abrir celular do dono</button><button class="pri" data-act="relDono">Enviar relatório agora</button></div></div>
<div class="g3"><label>Número autorizado (WhatsApp pessoal)<input value="${esc(S.cfg.dono)}" data-ch="dono" inputmode="tel" ${U.role=='admin'?'':'readonly'}></label><label>Relatório automático todo dia às<input type="time" value="${esc(S.cfg.relh)}" data-ch="relh" ${U.role=='admin'?'':'readonly'}></label><label>Comandos de exemplo<input readonly value="vendas de hoje · quem não pagou · lança 80 de pão"></label></div></div>`;
/* ===== Conexão do WhatsApp por QR code ===== */
function waCon(){if(U.role!='admin')return '';const w=window.__foWa;
  if(!w)return `<div class="card wacon"><h3>Conexão do WhatsApp</h3><p class="mut">Na versão oficial, aqui aparece o QR code para conectar o WhatsApp da loja (como no WhatsApp Web).</p></div>`;
  const st={conectado:'🟢 Conectado',qr:'📷 Aguardando leitura do QR code',reconectando:'🟡 Reconectando…',desconectado:'🔴 Desconectado',pausado:'⏸️ Desconectado · QR code pausado'}[w.status]||w.status;
  const off=w.atualizado&&Date.now()-new Date(w.atualizado).getTime()>180000&&w.status=='conectado';
  const inf=w.info||{};
  return `<div class="card wacon"><div class="hero" style="margin-bottom:8px"><div><h3 style="margin:0">Conexão do WhatsApp</h3><p class="mut" style="margin:4px 0 0">${off?'⚠️ A ponte do WhatsApp parece desligada (computador desligado ou sem internet).':st}${w.numero?` · ${esc(w.numero)}`:''}</p></div>${w.status=='conectado'?`<button data-act="waDesc">Desconectar</button>`:''}${['pausado','desconectado'].includes(w.status)?`<button class="pri" data-act="waQr">Gerar QR code</button>`:''}</div>
  ${w.status=='qr'&&w.qr?`<div class="waqr"><img src="${w.qr}" alt="QR code do WhatsApp"><ol><li>Abra o WhatsApp no celular da loja</li><li>Toque em <b>Aparelhos conectados</b> → <b>Conectar um aparelho</b></li><li>Aponte a câmera para este QR code</li></ol></div>`:''}
  ${['pausado','desconectado'].includes(w.status)&&!w.qr?'<p class="mut">Clique em <b>Gerar QR code</b> e escaneie com o celular da loja em até 1 minuto.</p>':''}
  ${w.status=='conectado'?`<p class="mut" style="margin:0">🛡️ Trava antibloqueio ativa: só envia para quem falou com a loja nos últimos 30 dias, com intervalo e "digitando…" entre mensagens. Hoje: ${inf.enviadosHoje??0}/${inf.limiteDia??600} mensagens · ${inf.promocoesHoje??0}/${inf.limitePromocoes??40} promoções.</p>`:''}</div>`}
A.waQr=()=>{window.__foWaCmd&&window.__foWaCmd('qr');toast('Gerando QR code… aparece aqui em alguns segundos')};A.waDesc=()=>{if(!confirmDesc())return;window.__foWaCmd&&window.__foWaCmd('desconectar');toast('Desconectando o WhatsApp…')};
let _cd=0;function confirmDesc(){if(Date.now()-_cd<4000)return true;_cd=Date.now();toast('Toque de novo em Desconectar para confirmar');return false}
{const w0=V.whatsapp;V.whatsapp=()=>{let h=w0();const w=window.__foWa;if(w){h=h.replace(/WhatsApp demo · [^<]*/,w.status=='conectado'?'WhatsApp da loja conectado'+(w.numero?' · '+esc(w.numero):''):'WhatsApp da loja · conecte pelo QR code acima').replace('<button data-act="waSim">Simular mensagem recebida</button>','')}return waCon()+h}}
Object.assign(A,{
 relDono:()=>{const c=relatorio();render();phone(c.id,true);toast('Relatório enviado ao WhatsApp do dono')},
 phVoz:()=>{const c=S.wa.conv.find(x=>x.id==PH);if(!c)return;const i=$('#phf input');const t=i.value.trim()||(c.dono?'Quanto vendemos hoje?':'Pode mandar sem cebola?');i.value='';c.msgs.push({de:'c',t,h:Date.now(),voz:true});if(WS!=c.id)c.nao++;save();phone(c.id);render();if(c.dono)donoReply()}
});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.ch=='dono'){S.cfg.dono=t.value;donoC().tel=t.value;save();toast('Número autorizado atualizado')}if(t.dataset.ch=='relh'){S.cfg.relh=t.value;save();toast('Horário do relatório: '+t.value)}});
/* ===== rotas ===== */
function prioScore(p){const m=(Date.now()-p.data)/60000;return (p.prio?1000:0)+(p.origem=='ifood'?300:0)+Math.min(m,180)*2+(tot(p)>150?80:0)+(p.status=='saiu'?40:0)}
function motivos(p){const r=[];if(p.prio)r.push('⭐ Prioridade');if(p.origem=='ifood')r.push('iFood · prazo');const m=Math.round((Date.now()-p.data)/60000);if(m>40)r.push((m>180?'+3h':m+' min')+' esperando');if(tot(p)>150)r.push('Pedido grande');return r}
const rotaDe=entId=>S.ped.filter(p=>p.ent==entId&&p.end&&['novo','preparo','saiu'].includes(p.status)).sort((a,b)=>prioScore(b)-prioScore(a));
function rotaUrl(ps){const a=ps.slice(0,10).map(p=>encodeURIComponent((p.end||'')+', '+S.cfg.cidade));const d=a.pop();return `https://www.google.com/maps/dir/?api=1&destination=${d}${a.length?'&waypoints='+a.join('%7C'):''}&travelmode=driving`}
I.phone='<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>';
const hh=t=>{let h=2166136261;for(const c of t){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
function mapa(ps){const pt=p=>{const h=hh(p.end||p.cliente);return [50+(h%997)/997*500,35+(Math.floor(h/997)%613)/613*210]};const L=[300,150];const P=ps.slice(0,10).map(pt);
 const st=[];for(let x=0;x<=600;x+=46)st.push(`<path d="M${x} 0L${x+((x/46)%3-1)*18} 300"/>`);for(let y=0;y<=300;y+=38)st.push(`<path d="M0 ${y}L600 ${y+((y/38)%3-1)*10}"/>`);
 const route=[L,...P].map((q,i)=>(i?'L':'M')+q[0]+' '+q[1]).join('');
 return `<a class="mapa" href="${rotaUrl(ps)}" target="_blank" rel="noopener" aria-label="Abrir a rota completa no Google Maps"><svg viewBox="0 0 600 300" role="img" aria-label="Mapa da rota com ${P.length} paradas"><rect width="600" height="300" fill="#0d0f14"/><g stroke="#1e2230" stroke-width="7" fill="none">${st.join('')}</g><path d="M40 260C160 220 230 280 340 240S520 200 590 230" stroke="#16324a" stroke-width="16" fill="none"/>
 <path d="${route}" stroke="#ef4444" stroke-width="4" fill="none" stroke-dasharray="10 7" stroke-linecap="round"/>
 <g><circle cx="${L[0]}" cy="${L[1]}" r="17" fill="#f5a524"/><text x="${L[0]}" y="${L[1]+5}" text-anchor="middle" font-size="15" font-weight="800" fill="#111">🍔</text><text x="${L[0]}" y="${L[1]-24}" text-anchor="middle" font-size="12" font-weight="700" fill="#f5a524">Loja</text></g>
 ${P.map((q,i)=>`<g><circle cx="${q[0]}" cy="${q[1]}" r="15" fill="#ef4444" stroke="#fff" stroke-width="2"/><text x="${q[0]}" y="${q[1]+5}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${i+1}</text><text x="${q[0]}" y="${q[1]+31}" text-anchor="middle" font-size="11" fill="#cbd5e1">${esc((ps[i].end||'').split(',')[0])}</text></g>`).join('')}</svg>
 <span class="mtag">${ic('pin')}Toque para abrir a rota completa no Google Maps</span></a>`}
const rotaCard=(ps,ent)=>ps.length?`<div class="card"><div class="ch"><h3>${ent?'Rota de '+esc(ent.nome):'Minha rota'} · ${ps.length} parada${ps.length>1?'s':''}</h3><span class="mut">ordem por prioridade</span></div>
 ${mapa(ps)}${ps.map((p,i)=>`<div class="rt"><b>${i+1}</b><span><strong>#${p.num} · ${esc(p.cliente)}</strong><br><span class="mut">${esc(p.end)}</span><br><span class="prio">${motivos(p).map(m=>`<em>${m}</em>`).join('')}</span></span>${U.role=='entregador'?`<button data-act="ligar" data-id="${p.id}" aria-label="Ligar para ${esc(p.cliente)}">${ic('phone')}</button>`:`<button class="${p.prio?'pri':''}" data-act="prio" data-id="${p.id}" title="Marcar como prioridade">⭐</button>`}</div>`).join('')}
 <div class="rb"><a class="btn pri" href="${rotaUrl(ps)}" target="_blank" rel="noopener">${ic('pin')}Abrir rota completa no Google Maps</a>${U.role=='entregador'&&ps.some(p=>p.status!='saiu')?`<button data-act="rotaIni">${ic('bike')}Iniciar rota (saí com todos)</button>`:''}</div>
 ${ps.length>10?'<p class="mut">O Google Maps aceita até 10 paradas por rota; as demais entram na próxima.</p>':''}</div>`:'';
const rota0=V.rota;
const meTrk=()=>{const e=S.ent.find(x=>x.id==U.entId);if(!e)return '';return `<div class="card"><div class="ch"><h3>Rastreamento</h3><span style="color:${e.on?'var(--ok)':'var(--no)'};font-weight:700">${e.on?'● Ligado':'○ Desligado'}</span></div>
 <ol class="steps"><li>Instale o app grátis <b>Traccar Client</b>: <a href="https://play.google.com/store/apps/details?id=org.traccar.client" target="_blank" rel="noopener">Android</a> · no iPhone, busque "Traccar Client" na App Store</li><li>Em <b>Identificador do dispositivo</b>, cole <code>${esc(e.trk)}</code> <button class="lnk" data-act="cp" data-id="${esc(e.trk)}">copiar</button></li><li>Em <b>URL do servidor</b>, cole <code>${esc(S.cfg.trkUrl)}</code> <button class="lnk" data-act="cp" data-id="${esc(S.cfg.trkUrl)}">copiar</button></li><li>Frequência <b>30 segundos</b> e ligue o <b>Serviço de rastreamento</b></li></ol>
 <button class="${e.on?'':'okb'}" data-act="trkTog">${e.on?'Simular: desligar rastreamento':'Simular: ligar rastreamento'}</button></div>`};
V.rota=()=>{const h=rota0();const i=h.indexOf('</div>',h.indexOf('class="kpis"'));const k=h.indexOf('<div class="card',h.indexOf('class="kpis"'));const at=rotaDe(U.entId);const cut=k>0?k:h.length;return h.slice(0,cut)+rotaCard(at)+meTrk()+h.slice(cut)};
/* ===== rastreamento ===== */
if(!S.cfg.trkUrl)S.cfg.trkUrl='https://forasteiros-rastreio.supabase.co/functions/v1/traccar';
S.ent.forEach((e,i)=>{if(!e.trk)e.trk='FOR-'+e.nome.toUpperCase().normalize('NFD').replace(/[^A-Z]/g,'')+'-'+(1000+Math.floor(Math.random()*8999));if(e.on==null)e.on=i!=1});save();
const PL=[300,150];
function livePos(e,k){const ps=rotaDe(e.id).filter(p=>p.status=='saiu');if(!e.on||!ps.length)return [PL[0]+Math.cos(k*2.2+.6)*95,PL[1]+Math.sin(k*2.2+.6)*70];
 const pts=[PL,...ps.map(p=>{const h=hh(p.end||p.cliente);return [50+(h%997)/997*500,35+(Math.floor(h/997)%613)/613*210]})];
 const seg=[];let T=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);seg.push(d);T+=d}
 let x=((Date.now()/1000+k*17)%60)/60*T;for(let i=0;i<seg.length;i++){if(x<=seg[i]){const f=x/seg[i];return [pts[i][0]+(pts[i+1][0]-pts[i][0])*f,pts[i][1]+(pts[i+1][1]-pts[i][1])*f,ps[i],i,ps.length]}x-=seg[i]}const L=pts[pts.length-1];return [L[0],L[1],ps[ps.length-1],ps.length-1,ps.length]}
function liveSvg(){const st=[];for(let x=0;x<=600;x+=46)st.push(`<path d="M${x} 0L${x+((x/46)%3-1)*18} 300"/>`);for(let y=0;y<=300;y+=38)st.push(`<path d="M0 ${y}L600 ${y+((y/38)%3-1)*10}"/>`);
 const C=['#3b82f6','#a855f7','#14b8a6','#f97316'];
 return `<svg viewBox="0 0 600 300" role="img" aria-label="Mapa com os entregadores ao vivo"><rect width="600" height="300" fill="#0d0f14"/><g stroke="#1e2230" stroke-width="7" fill="none">${st.join('')}</g><path d="M40 260C160 220 230 280 340 240S520 200 590 230" stroke="#16324a" stroke-width="16" fill="none"/>
 ${S.ped.filter(p=>p.status=='saiu'&&p.end).map(p=>{const h=hh(p.end||p.cliente);const x=50+(h%997)/997*500,y=35+(Math.floor(h/997)%613)/613*210;return `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#ef4444" stroke-width="2"/>`}).join('')}
 <circle cx="${PL[0]}" cy="${PL[1]}" r="15" fill="#f5a524"/><text x="${PL[0]}" y="${PL[1]+5}" text-anchor="middle" font-size="14">🍔</text>
 ${S.ent.map((e,k)=>{const [x,y,tg]=livePos(e,k);const c=e.on?C[k%4]:'#52525b';return `<g><circle cx="${x}" cy="${y}" r="16" fill="${c}" stroke="#fff" stroke-width="2.5"/><text x="${x}" y="${y+5}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${esc(e.nome[0])}</text><text x="${x}" y="${y-22}" text-anchor="middle" font-size="12" font-weight="700" fill="${e.on?'#fff':'#71717a'}">${esc(e.nome)}${e.on?(tg?' → #'+tg.num:''):' (offline)'}</text></g>`}).join('')}</svg>`}
const cfgMsg=e=>`Olá, ${e.nome}! Configure o rastreamento das entregas da Forasteiros:\n\n1) Instale o app *Traccar Client* (Play Store ou App Store)\n2) Em *Identificador do dispositivo*, cole: ${e.trk}\n3) Em *URL do servidor*, cole: ${S.cfg.trkUrl}\n4) Frequência: 30 segundos\n5) Ligue o *Serviço de rastreamento*\n\nO rastreamento só é usado durante o seu expediente. Obrigado!`;
const trkCard=()=>`<div class="card"><form id="trkf" class="row" style="margin-bottom:14px"><input name="n" inputmode="numeric" placeholder="Nº do pedido para acompanhar (ex.: 1052)" style="flex:1" aria-label="Número do pedido"><button class="pri">Acompanhar pedido</button></form><div class="ch"><h3>Entregadores ao vivo</h3><span class="mut"><span class="dot"></span>${S.ent.filter(e=>e.on).length} rastreando · atualiza sozinho</span></div>
 <div class="mapa" id="livemap">${liveSvg()}</div>
 <div class="mini">${S.ent.map(e=>`<div class="mi trk"><b style="color:${e.on?'var(--ok)':'var(--mut)'}">${e.on?'● Online':'○ Offline'}</b><span>${esc(e.nome)} · ${(()=>{const [,,tg,i,n]=livePos(e,0);return tg&&e.on?`indo para <a href="#pedido-${tg.num}">#${tg.num} · ${esc(tg.cliente)}</a> (parada ${i+1} de ${n})`:rotaDe(e.id).filter(p=>p.status=='saiu').length+' em rota'})()}<br><span class="mut">Código: <code>${esc(e.trk)}</code>${e.on?' · atualizado agora':' · app de rastreamento desligado'}</span></span><button data-act="trkCopy" data-id="${e.id}">Copiar config</button><a class="btn wbtn pri" href="https://wa.me/55${(e.tel||'').replace(/\D/g,'')}?text=${encodeURIComponent(cfgMsg(e))}" target="_blank" rel="noopener">${ic('whatsapp')}Enviar pelo WhatsApp</a></div>`).join('')}</div>
 <p class="mut">Demonstração: as posições são simuladas. Na versão real, cada entregador usa o app gratuito Traccar Client com o código acima e a posição chega no sistema a cada 30 segundos.</p></div>`;
setInterval(()=>{const m=$('#livemap');if(m)m.innerHTML=liveSvg();const t=$('#trkmap');if(t&&TP)t.innerHTML=trackSvg(TP)},2000);
if(!S.cfg.site)S.cfg.site='https://claude.ai/artifact/5vHiAYDrZr82v9ZBVQpfgf';
if(S.cfg.msgs.saiu&&!S.cfg.msgs.saiu.includes('{link}'))S.cfg.msgs.saiu+=' Acompanhe em tempo real: {link}';save();
function trackLink(p){return S.cfg.site+'#pedido-'+p.num}
const ptXY=p=>{const h=hh(p.end||p.cliente);return [50+(h%997)/997*500,35+(Math.floor(h/997)%613)/613*210]};
let TP=null;
function trackSvg(p){const e=S.ent.find(x=>x.id==p.ent);const k=S.ent.indexOf(e);const d=ptXY(p);let m='';
 if(e&&p.status=='saiu'){const [x,y]=livePos(e,k);m=`<g><circle cx="${x}" cy="${y}" r="17" fill="#3b82f6" stroke="#fff" stroke-width="3"/><text x="${x}" y="${y+5}" text-anchor="middle" font-size="14">🛵</text></g>`}
 const st=[];for(let x=0;x<=600;x+=46)st.push(`<path d="M${x} 0L${x+((x/46)%3-1)*18} 300"/>`);for(let y=0;y<=300;y+=38)st.push(`<path d="M0 ${y}L600 ${y+((y/38)%3-1)*10}"/>`);
 return `<svg viewBox="0 0 600 300" role="img" aria-label="Mapa do pedido"><rect width="600" height="300" fill="#0d0f14"/><g stroke="#1e2230" stroke-width="7" fill="none">${st.join('')}</g><path d="M40 260C160 220 230 280 340 240S520 200 590 230" stroke="#16324a" stroke-width="16" fill="none"/>
 <circle cx="${PL[0]}" cy="${PL[1]}" r="15" fill="#f5a524"/><text x="${PL[0]}" y="${PL[1]+5}" text-anchor="middle" font-size="14">🍔</text>
 <g><circle cx="${d[0]}" cy="${d[1]}" r="20" fill="#ef444433"/><circle cx="${d[0]}" cy="${d[1]}" r="10" fill="#ef4444" stroke="#fff" stroke-width="3"/><text x="${d[0]}" y="${d[1]+34}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">Você</text></g>${m}</svg>`}
function trackPage(num){const p=S.ped.find(x=>x.num==num);TP=p||null;
 if(!p)return `<div class="tk"><div class="logow tkl"></div><div class="card"><h2>Pedido não encontrado</h2><p class="mut">Confira o número do pedido.</p></div></div>`;
 const e=S.ent.find(x=>x.id==p.ent);const fila=e?rotaDe(e.id).filter(x=>x.status=='saiu'):[];const pos=fila.findIndex(x=>x.id==p.id);
 const ST=[['novo','Pedido recebido'],['preparo','Em preparo'],['saiu','Saiu para entrega'],['entregue','Entregue']];const cur=ST.findIndex(x=>x[0]==p.status);
 const H=p.hist||{};const tm=(k,i)=>H[k]?hm(new Date(H[k])):(i==0?hm(new Date(p.data)):(i<=cur?'✓':''));
 const fim=p.status=='entregue',can=p.status=='cancelado';
 return `<div class="tk"><div class="logow tkl" role="img" aria-label="Forasteiros"></div>
 <div class="card"><span class="mut">Pedido #${p.num} · ${esc(p.cliente.split(' ')[0])}</span><h2 style="margin:6px 0 4px">${can?'Pedido cancelado':fim?'Pedido entregue! 🍔':p.status=='saiu'?(pos>0?`A caminho · você é a ${pos+1}ª entrega`:'A caminho · você é a próxima entrega!'):p.status=='preparo'?'Seu pedido está na chapa 🔥':'Recebemos seu pedido'}</h2>
 <p class="mut" style="margin:0">${p.status=='saiu'&&e?`${esc(e.nome)} está levando seu pedido${pos>=0?' · previsão de '+(8+pos*7)+' a '+(15+pos*8)+' min':''}`:esc(p.end||'Retirada no balcão')}</p></div>
 ${!fim&&!can?`<div class="mapa" id="trkmap">${trackSvg(p)}</div>`:''}
 <div class="card"><div class="tl2">${ST.map(([k,n],i)=>`<div class="${i<=cur&&!can?'on':''}"><i></i><b>${n}</b><span>${tm(k,i)}</span></div>`).join('')}</div></div>
 <div class="card"><h3>Seu pedido</h3><p class="mut" style="margin:0 0 10px">${p.itens.map(i=>i.qtd+'× '+esc(i.nome)).join('<br>')}</p><b>${brl(tot(p))} · ${p.pago?'pago':'pagar na entrega ('+FORMAS[p.forma]+')'}</b></div>
 <a class="btn wbtn pri" style="width:100%" href="https://wa.me/5519990145626" target="_blank" rel="noopener">${ic('whatsapp')}Falar com a Forasteiros</a>
 ${U?`<button style="width:100%;margin-top:10px" data-act="tkBack">← Voltar ao sistema</button>`:''}
 <p class="mut" style="text-align:center">Atualiza sozinho · demonstração</p></div>`}
setInterval(()=>{if(TP&&$('#tkv')&&!$('#tkv').hidden){const n=TP.num;$('#tkv').innerHTML=trackPage(n)}},5000);
document.addEventListener('submit',e=>{if(e.target.id=='trkf'){e.preventDefault();const n=e.target.elements.n.value.replace(/\D/g,'');if(n)location.hash='pedido-'+n}});
A.tkBack=()=>{location.hash='entregas'};
const ent0=V.entregas;
V.entregas=()=>{const h=trkCard()+ent0();const rotas=S.ent.map(e=>rotaCard(rotaDe(e.id),e)).join('');const i=h.indexOf('<div class="card"><h3>Em rota agora');const hs=h.indexOf('<section'),he=h.indexOf('</section>')+10;const H=h.slice(hs,he)+h.slice(0,hs)+h.slice(he);const j=H.indexOf('<div class="card"><h3>Em rota agora');return H.slice(0,j)+rotas+H.slice(j)};
Object.assign(A,{
 cp:t=>{try{navigator.clipboard.writeText(t).then(()=>toast('Copiado'),()=>toast(t))}catch(e){toast(t)}},
 trkCopy:id=>{const e=S.ent.find(x=>x.id==id);A.cp(cfgMsg(e))},
 trkTog:()=>{const e=S.ent.find(x=>x.id==U.entId);e.on=!e.on;save();render();toast(e.on?'Rastreamento ligado':'Rastreamento desligado')},
 ligar:id=>{const p=S.ped.find(x=>x.id==id);const t=(p.tel||'').replace(/\D/g,'');openM(`<h2>Ligar para ${esc(p.cliente)}</h2><p class="tl" style="margin:0 0 6px;font-size:24px;font-weight:700">${esc(p.tel||'sem telefone')}</p><p class="mut" style="margin:0 0 18px">Pedido #${p.num} · ${esc(p.end||'')}</p><div class="rb" style="margin:0"><a class="btn pri wbtn" href="https://wa.me/55${t}" target="_blank" rel="noopener">${ic('whatsapp')}Ligar pelo WhatsApp</a><a class="btn" href="tel:+55${t}">${ic('phone')}Ligação normal</a></div><p class="mut" style="margin:14px 0 0">No WhatsApp, a conversa do cliente abre e é só tocar no ícone de telefone para chamar. A ligação normal usa o discador do celular.</p><div class="acts" style="margin-top:14px"><span></span><button data-act="close">Fechar</button></div>`)},
 prio:id=>{const p=S.ped.find(x=>x.id==id);p.prio=!p.prio;save();render();toast(p.prio?`#${p.num} marcado como prioridade`:`#${p.num} sem prioridade`)},
 rotaIni:()=>{rotaDe(U.entId).forEach(p=>{if(p.status!='saiu'){p.status='saiu';notify(p,'saiu')}});save();render();toast('Rota iniciada: clientes avisados')}
});
/* ===== WhatsApp: áudio e visual ===== */
const AUD={};
const fdur=d=>Math.floor(d/60)+':'+String(Math.round(d%60)).padStart(2,'0');
const wcol=t=>['#6b7280','#0ea5e9','#a855f7','#f97316','#14b8a6','#e11d48','#84cc16'][hh(t||'x')%7];
const wav=c=>c.dono?`<span class="wav logo"></span>`:`<span class="wav" style="background:${wcol(c.nome)}">${esc((c.nome||'?').split(/\s+/).filter(w=>/[a-zà-ú]/i.test(w[0]||'')).map(x=>x[0]).slice(0,2).join('').toUpperCase())}</span>`;
function abub(m,k){const n=28,h0=hh(String(m.h));const bars=Array.from({length:n},(_,i)=>4+((h0>>(i%24))&7)*2.2+(i%5==0?6:0));
 return `<div class="aud" data-k="${k}"><button type="button" class="ap" data-act="aPlay" data-id="${k}" aria-label="Tocar áudio">▶</button><div class="wv">${bars.map(b=>`<i style="height:${Math.min(b,22)}px"></i>`).join('')}</div><span class="ad">${fdur(m.audio.dur)}</span><span class="am">${ic('mic')}</span></div>`}
let REC=null;
function recUI(){const b=$('#recbar');if(!b)return;if(!REC){b.hidden=true;$('#wsend').hidden=false;return}const sec=(Date.now()-REC.t0)/1000;b.hidden=false;$('#wsend').hidden=true;
 b.innerHTML=`<button type="button" class="wib" data-act="recCancel" aria-label="Cancelar">🗑</button><span class="rdot"></span><b>${fdur(sec)}</b><div class="wv live">${Array.from({length:24},(_,i)=>`<i style="height:${4+Math.abs(Math.sin(sec*5+i))*16}px"></i>`).join('')}</div><button type="button" class="wib snd on" data-act="recSend" aria-label="Enviar áudio">➤</button>`}
setInterval(()=>{if(REC)recUI()},200);
function sendAudio(dur,src){const c=S.wa.conv.find(x=>x.id==WS);if(!c)return;const m={de:'e',t:'',h:Date.now(),audio:{dur:Math.max(1,Math.round(dur))}};c.msgs.push(m);if(src)AUD[c.id+'_'+(c.msgs.length-1)]=src;save();render();toast('Áudio enviado para '+c.nome)}
Object.assign(A,{
 recStart:()=>{REC={t0:Date.now()};recUI()},
 recCancel:()=>{REC=null;recUI()},
 recSend:()=>{const d=(Date.now()-REC.t0)/1000;REC=null;sendAudio(d)},
 waFile:()=>$('#wafile').click(),
 aPlay:k=>{const el=document.querySelector(`.aud[data-k="${k}"]`);if(!el)return;const btn=el.querySelector('.ap');if(AUD[k]){try{const a=new Audio(AUD[k]);a.play();btn.textContent='❚❚';a.onended=()=>btn.textContent='▶'}catch(e){}}
  const bars=el.querySelectorAll('.wv i');let i=0;btn.textContent='❚❚';const t=setInterval(()=>{if(i<bars.length)bars[i++].classList.add('pl');else{clearInterval(t);btn.textContent='▶';bars.forEach(b=>b.classList.remove('pl'))}},120)}
});
document.addEventListener('change',e=>{const t=e.target;if(t.id=='wafile'&&t.files[0]){const f=t.files[0],u=URL.createObjectURL(f);const a=new Audio(u);a.onloadedmetadata=()=>{sendAudio(isFinite(a.duration)?a.duration:5,u)};a.onerror=()=>sendAudio(5,u);t.value=''}});
document.addEventListener('input',e=>{const t=e.target;if(t.closest&&t.closest('#wsend')){$('#wsend').classList.toggle('typ',!!t.value)}if(t.dataset&&t.dataset.ch=='wq'){const q=t.value.toLowerCase();document.querySelectorAll('.wc').forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q))}});
/* ===== Entregas com abas ===== */
let ET='rotas',ER='';
const ent1=V.entregas;
V.entregas=()=>{const h=ent1();const cut=(a,b)=>{const i=h.indexOf(a);if(i<0)return '';const j=b?h.indexOf(b,i+a.length):h.length;return h.slice(i,j<0?h.length:j)};
 const hero=cut('<section','</section>')+'</section>';
 let dist=cut('<div class="card"><h3>Distribuir','<div class="card"><h3>Em rota agora');{const k=dist.indexOf('<div class="card"><div class="ch"><h3>Rota de');if(k>0)dist=dist.slice(0,k)}
 const emr=cut('<div class="card"><h3>Em rota agora','<div class="kpis">');
 const pag=h.slice(h.lastIndexOf('<div class="kpis">'));
 const semEnt=S.ped.filter(p=>p.end&&!p.ent&&['novo','preparo','saiu'].includes(p.status)).length;
 const ativos=S.ped.filter(p=>p.end&&p.ent&&['novo','preparo','saiu'].includes(p.status)).length;
 const T=[['rotas','Rotas',ativos],['dist','Distribuir',semEnt||''],['vivo','Ao vivo',S.ent.filter(e=>e.on).length+' on'],['equipe','Equipe e pagamentos','']];
 if(!ER||!S.ent.some(e=>e.id==ER))ER=(S.ent.find(e=>rotaDe(e.id).length)||S.ent[0]||{}).id;
 let body='';
 if(ET=='rotas'){const e=S.ent.find(x=>x.id==ER);body=`<div class="echips">${S.ent.map(x=>{const n=rotaDe(x.id).length;return `<button class="echip ${x.id==ER?'on':''}" data-act="erSel" data-id="${x.id}"><span class="wav" style="background:${x.on?'#16a34a':'#52525b'};width:30px;height:30px;font-size:12px">${esc(x.nome[0])}</span>${esc(x.nome)}<em>${n}</em></button>`}).join('')}</div>`+(e?(rotaCard(rotaDe(e.id),e)||`<div class="card empty">${esc(e.nome)} não tem entregas agora. Distribua pedidos na aba Distribuir.</div>`):'')+emr}
 else if(ET=='dist')body=dist;
 else if(ET=='vivo')body=trkCard();
 else body=pag;
 return hero+`<div class="etabs" role="tablist">${T.map(([k,n,c])=>`<button role="tab" aria-selected="${k==ET}" class="${k==ET?'on':''}" data-act="etab" data-id="${k}">${n}${c!==''?`<em>${c}</em>`:''}</button>`).join('')}</div>`+body};
A.etab=k=>{ET=k;render()};A.erSel=id=>{ER=id;render()};
/* ===== comandos completos do dono ===== */
const nrm=t=>(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const NUMW={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10};
const fPed=x=>{const m=x.match(/#?\b(1\d{3})\b/);return m?S.ped.find(p=>p.num==+m[1]):null};
const fEnt=x=>S.ent.find(e=>x.includes(nrm(e.nome)));
const fProd=x=>S.card.filter(c=>{const n=nrm(c.nome);return x.includes(n)||n.split(' ').some(w=>w.length>3&&x.includes(w))});
const devido=e=>{const a=range('hoje');return S.ped.filter(p=>p.ent==e.id&&p.status=='entregue'&&p.data>=a).length*e.por-sum(S.lanc.filter(l=>l.entId==e.id&&l.data>=a).map(l=>l.valor))};
if(S.cfg.lojaAberta==null)S.cfg.lojaAberta=true;
const agReply0=agReply;
agReply=function(t){window.AGX=true;try{return agRun(t)}finally{window.AGX=false}};
function agRun(t){const x=nrm(t).trim();const P=S.agPend;
 if(P&&/^(sim|s|confirmo|pode|ok|isso)\b/.test(x)){S.agPend=null;
  if(P.a=='cancel'){const p=S.ped.find(q=>q.id==P.id);p.status='cancelado';notify(p,'cancelado');return `✅ Pedido #${p.num} cancelado. O cliente foi avisado.`}
  if(P.a=='payEnt'){const e=S.ent.find(q=>q.id==P.id);S.lanc.push({id:uid(),data:Date.now(),tipo:'saida',desc:'Pagamento entregador – '+e.nome,cat:'Entregadores',valor:P.v,entId:e.id});return `✅ Pagamento de ${brl(P.v)} para ${e.nome} lançado no financeiro.`}
  if(P.a=='disparo'){const cl=clientes();const act=S.promos.filter(q=>q.ativo);const msg=`🍔 Hoje na Forasteiros!\n${act.map(q=>'🔥 '+q.nome+': '+q.desc).join('\n')||'🔥 Cheddar Bacon saindo quentinho'}\n\nPeça pelo WhatsApp (19) 99014-5626 🛵`;cl.forEach(c=>waSend(c.nome,c.tel,msg));return `✅ Disparo enviado para ${cl.length} clientes.`}}
 if(P&&/^(nao|n|cancela|deixa)\b/.test(x)){S.agPend=null;return 'Ok, não fiz nada.'}
 const p=fPed(x),e=fEnt(x);
 if(/cancel/.test(x)&&p){S.agPend={a:'cancel',id:p.id};return `⚠️ Cancelar o pedido #${p.num} de ${p.cliente} (${brl(tot(p))})? Responda SIM para confirmar.`}
 if(p&&e&&/mand|entreg|atribu|pro |pra |com /.test(x)){p.ent=e.id;if(!p.taxa)p.taxa=S.cfg.taxa;return `✅ Pedido #${p.num} enviado para ${e.nome}. Já aparece no app dele.`}
 if(p&&/pago|pagou|recebi/.test(x)){p.pago=true;notify(p,'pago');return `✅ Pedido #${p.num} marcado como pago.`}
 if(p){const st=/saiu|rota|saindo/.test(x)?'saiu':/entreg/.test(x)?'entregue':/prepar|chapa|cozinha/.test(x)?'preparo':null;if(st){p.status=st;notify(p,st);return `✅ Pedido #${p.num} agora está "${STATUS[st]}". Cliente avisado.`}
  return `📦 Pedido #${p.num} · ${p.cliente}\n${p.itens.map(i=>i.qtd+'× '+i.nome).join('\n')}\nTotal ${brl(tot(p))} · ${p.pago?'pago':'pendente'} · ${STATUS[p.status]}${p.ent?' · '+(S.ent.find(q=>q.id==p.ent)||{}).nome:''}`}
 if(e&&/pag/.test(x)&&!/nao pag/.test(x)){const v=devido(e);if(v<=0)return `${e.nome} não tem nada a receber hoje.`;S.agPend={a:'payEnt',id:e.id,v};return `⚠️ Pagar ${brl(v)} para ${e.nome} (entregas de hoje)? Responda SIM.`}
 if(/novo pedido|anota|registra pedido|lanca (um )?pedido/.test(x)){const it=[];S.card.forEach(c=>{const m=x.match(new RegExp('(\\d+|'+Object.keys(NUMW).join('|')+')\\s*(x\\s*)?'+nrm(c.nome)));if(m)it.push({nome:c.nome,qtd:NUMW[m[1]]||+m[1],preco:c.preco})});
  if(!it.length)return 'Não entendi os itens. Exemplo: "novo pedido 2 Smash Duplo e 1 Milkshake para João, entrega na Rua das Palmeiras, 50".';
  const cm=t.match(/(?:para|pra|pro|cliente)\s+([A-Za-zÀ-ú ]+?)(?:,|\.|$|\s+entrega|\s+no\s|\s+na\s)/i);const em=t.match(/entrega\s+(?:na|no|em)?\s*([^.]+)$/i);
  const np={id:uid(),num:++S.seq,data:Date.now(),origem:'whatsapp',tipo:'marmita',cliente:cm?cm[1].trim():'Cliente WhatsApp',tel:'',end:em?em[1].trim():'',itens:it,manual:0,taxa:em?S.cfg.taxa:0,ent:'',forma:'pix',pago:false,status:'novo',obs:'Criado pelo WhatsApp do dono',anuncio:'organico'};S.ped.push(np);
  return `✅ Pedido #${np.num} criado: ${it.map(i=>i.qtd+'× '+i.nome).join(', ')} · ${np.cliente} · ${brl(tot(np))}${np.end?'\nEntrega: '+np.end:''}`}
 if(/acabou|sem estoque|pausa|tira do cardapio|esgot/.test(x)&&!/promo/.test(x)){const ps=fProd(x);if(ps.length){ps.forEach(c=>c.pausado=true);return `⏸️ Pausado no cardápio: ${ps.map(c=>c.nome).join(', ')}. Diga "voltou o ..." para reativar.`}}
 if(/voltou|chegou|reativa|ativa o|ativa a/.test(x)&&!/promo/.test(x)){const ps=fProd(x);if(ps.length){ps.forEach(c=>c.pausado=false);return `▶️ De volta ao cardápio: ${ps.map(c=>c.nome).join(', ')}.`}}
 if(/pausa|desativa|encerra/.test(x)&&/promo/.test(x)){const pr=S.promos.find(q=>x.includes(nrm(q.nome)))||S.promos.find(q=>q.ativo);if(pr){pr.ativo=false;return `⏸️ Promoção "${pr.nome}" pausada.`}}
 if(/fecha/.test(x)&&/loja|ifood/.test(x)){S.cfg.lojaAberta=false;return '🔴 Loja fechada no iFood. Diga "abre a loja" para voltar.'}
 if(/abre|abrir/.test(x)&&/loja|ifood/.test(x)){S.cfg.lojaAberta=true;return '🟢 Loja aberta no iFood.'}
 if(/dispar|opcoes do dia|manda.*promo/.test(x)){S.agPend={a:'disparo'};return `⚠️ Enviar as opções do dia para ${clientes().length} clientes? Responda SIM.`}
 if(/follow|sumid/.test(x)){const l=clientes().filter(c=>Date.now()-c.ult>3*864e5);l.forEach(c=>waSend(c.nome,c.tel,`Oi, ${c.nome.split(' ')[0]}! Sentimos sua falta na Forasteiros 🍔 Bora pedir hoje?`));return `✅ Follow-up enviado para ${l.length} clientes que sumiram.`}
 if(/semana|ontem|7 dias/.test(x)){const a=/ontem/.test(x)?range('hoje')-864e5:range('7d'),b=/ontem/.test(x)?range('hoje'):Infinity;const l=S.ped.filter(q=>q.data>=a&&q.data<b&&q.status!='cancelado');return `📊 ${/ontem/.test(x)?'Ontem':'Últimos 7 dias'}: ${l.length} pedidos, ${brl(sum(l.map(tot)))}, ticket médio ${brl(l.length?sum(l.map(tot))/l.length:0)}.\n`+['whatsapp','casa','ifood'].map(k=>{const q=l.filter(z=>z.origem==k);return `• ${ORIG[k]}: ${q.length} · ${brl(sum(q.map(tot)))}`}).join('\n')}
 if(/caixa|saldo/.test(x)){const a=range('hoje');const ent=sum(S.ped.filter(q=>q.data>=a&&q.pago&&q.status!='cancelado').map(tot)),sai=sum(S.lanc.filter(l=>l.data>=a&&l.tipo=='saida').map(l=>l.valor));return `💵 Caixa de hoje: entradas ${brl(ent)}, saídas ${brl(sai)}, saldo ${brl(ent-sai)}.`}
 if(/ajuda|comandos|o que voce faz/.test(x))return 'Posso fazer tudo pelo WhatsApp:\n• "novo pedido 2 Smash Duplo para João, entrega na Rua X, 50"\n• "pedido 1052 saiu" / "1052 entregue" / "1052 pago"\n• "manda o 1054 pro Marcos"\n• "cancela o 1055" (peço confirmação)\n• "acabou o bacon" / "voltou o bacon"\n• "muda o preço do Smash Duplo para 38"\n• "lança 80 reais de pão"\n• "paga o Rafael" (peço confirmação)\n• "fecha a loja" / "abre a loja"\n• "ativa promoção X" / "pausa a promoção"\n• "dispara as opções do dia" / "manda follow-up"\n• "vendas de hoje", "como foi a semana", "caixa", "quem não pagou", "lucro do mês"';
 return agReply0(t)}
const ifo=V.ifood;V.ifood=()=>ifo().replace('Loja conectada ao iFood · sincronização automática',window.__foIf?'Pedidos do iFood sincronizados automaticamente':(S.cfg.lojaAberta?'Loja ABERTA no iFood':'Loja FECHADA no iFood'));
const cdp=V.cardapio;V.cardapio=()=>{let h=cdp();S.card.filter(c=>c.pausado).forEach(c=>{h=h.replace(`<td>${esc(c.nome)}</td>`,`<td>${esc(c.nome)} <span class="tag" style="color:#f87171;border-color:#7f1d1d">pausado</span></td>`)});return h};
const TOUR=[
  ['Visão geral','Um só sistema para a hamburgueria: pedidos do WhatsApp e da casa, pagamentos, entregas e caixa.',['3 perfis de acesso: Admin, Financeiro e Funcionário','Funciona no navegador do computador e do celular','Tudo atualiza na hora, sem planilha'],ALL,'painel'],
  ['Painel','A foto do dia assim que você entra.',['Pedidos de hoje separados por WhatsApp e casa','Quanto já foi recebido e quanto está em aberto','Entregas em rota e últimos pedidos'],ALL,'painel'],
  ['Pedidos','Lanche, combo ou encomenda com tudo registrado: dia, data, hora, cliente e entregador.',['Itens do cardápio ou valor avulso','Status: novo → em preparo → saiu → entregue','Pago ou pendente com um clique, por Pix, cartão ou dinheiro'],ALL,'pedidos'],
  ['WhatsApp','Todas as conversas do WhatsApp da hamburgueria dentro do sistema. Na demo, já vem conectado.',['Responde o cliente sem sair do sistema','Gerar pedido lê itens e endereço da mensagem','Avisa o cliente sozinho quando o status do pedido muda'],['admin','funcionario'],'whatsapp'],
  ['Entregas','Quem levou cada pedido e quanto cada entregador tem a receber.',['O que está em rota agora, com botão Entregue','Entregas por entregador no dia, semana ou mês','Pagar o entregador já lança a saída no caixa'],ALL,'entregas'],
  ['Financeiro','O caixa da hamburgueria, sem conta de cabeça.',['Saldo, entradas e saídas do período','Quem ainda não pagou, com botão Marcar pago','Recebido por forma de pagamento e fechamento por dia'],['admin','financeiro'],'financeiro'],
  ['App do entregador','Cada entregador tem login próprio e vê só os pedidos que recebeu.',['Mapa da rota, rastreamento ao vivo e link para o cliente acompanhar','Mostra se precisa cobrar, quanto e em qual forma','Botão Entregue avisa o cliente e atualiza o sistema'],['entregador'],'entregas'],
  ['iFood integrado','Pedidos do iFood caem direto no sistema, com alerta alto até alguém aceitar.',['Aceitar ou recusar sem abrir o app do iFood','Preparo, saiu para entrega e entregue atualizam o iFood sozinhos','Histórico de tudo que foi sincronizado'],['admin','funcionario'],'ifood'],
  ['Marketing e agente','Venda mais e controle tudo pelo WhatsApp.',['Precificação com custo, margem e lucro por produto','Relatórios por canal (WhatsApp, casa, iFood) e por anúncio','Promoções, pontos, follow-up, disparos e assistente no WhatsApp do dono'],['admin'],'marketing'],
  ['Cardápio e usuários','Ajustes que só o administrador faz.',['Preços de burgers, combos, porções e bebidas','Taxa de entrega padrão','Cria logins e define o perfil de cada pessoa'],['admin'],'cardapio']
];
let TI=0;
function tour(){const [t,d,b,r,v]=TOUR[TI];const fim=TI==TOUR.length-1;openM(`<div class="tour"><div class="tp"><i style="width:${(TI+1)/TOUR.length*100}%"></i></div><span class="mut">${TI+1} de ${TOUR.length}</span><h2>${t}</h2><p class="tl">${d}</p><ul>${b.map((x,i)=>`<li style="animation-delay:${.1+i*.12}s">${x}</li>`).join('')}</ul><div class="row"><span class="mut">Quem acessa:</span>${r.map(x=>`<span class="tag">${ROLES[x]}</span>`).join('')}</div><div class="acts"><button type="button" data-act="tourNav" data-id="-1" ${TI?'':'disabled'}>Anterior</button><span></span>${U&&can(v)?`<button type="button" data-act="tourGo" data-id="${v}">Abrir tela</button>`:''}<button type="button" class="pri" data-act="${fim?'close':'tourNav'}" data-id="1">${fim?'Concluir':'Próximo'}</button></div></div>`)}
A.tour=()=>{TI=0;tour()};
A.tourNav=n=>{TI=Math.min(Math.max(TI+(+n),0),TOUR.length-1);tour()};
A.tourGo=v=>{closeM();location.hash=v;render()};
document.addEventListener('keydown',e=>{if($('.tour')&&(e.key=='ArrowRight'||e.key=='ArrowLeft'))A.tourNav(e.key=='ArrowRight'?1:-1)});
function login(u){U=u;try{localStorage.setItem('fo_user',u.u)}catch(e){}$('#lerr').textContent='';if(!location.hash)location.hash='painel';render()}

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.disabled)return;const f=A[b.dataset.act];if(f)f(b.dataset.id,b)});
$('#modal').addEventListener('click',e=>{if(e.target.id=='modal')closeM()});
document.addEventListener('keydown',e=>{if(e.key=='Escape'&&!$('#modal').hidden)closeM()});
document.addEventListener('input',e=>{const t=e.target;if(t.closest('#pf'))syncPed();if(t.id&&t.id.startsWith('f-')){F[t.id.slice(2)]=t.value;drawPed()}});
document.addEventListener('change',e=>{const t=e.target,ch=t.dataset.ch;
  if(t.closest('#pf')){if(t.name=='ent'&&t.value&&!$('#pf').elements.taxa.value){$('#pf').elements.taxa.value=S.cfg.taxa}syncPed()}
  if(t.id&&t.id.startsWith('f-')){F[t.id.slice(2)]=t.value;drawPed()}
  if(ch=='status'&&t.value=='cancelado'){const p0=S.ped.find(x=>x.id==t.dataset.id);if(p0&&p0.origem=='ifood'){t.value=p0.status;ifCancel(p0.id);return}}
  if(ch=='status'){const p=S.ped.find(x=>x.id==t.dataset.id);p.status=t.value;save();toast(`#${p.num}: ${STATUS[p.status]}`);notify(p,p.status)}
  if(ch=='auto'){S.cfg.auto=t.checked;save();toast(t.checked?'Mensagens automáticas ativadas':'Mensagens automáticas desativadas')}
  if(ch=='ent'){const p=S.ped.find(x=>x.id==t.dataset.id);p.ent=t.value;if(t.value&&!p.taxa)p.taxa=S.cfg.taxa;save();const e=S.ent.find(x=>x.id==t.value);toast(e?`#${p.num} enviado para ${e.nome}: já aparece no app dele`:`#${p.num} sem entregador`);render()}
  if(ch=='custo'){const c=S.card.find(x=>x.id==t.dataset.id);c.custo=Math.max(0,+t.value||0);save();render();toast('Custo atualizado')}
  if(ch=='msg'){S.cfg.msgs[t.dataset.id]=t.value;save();toast('Mensagem salva')}
  if(ch=='preco'){const c=S.card.find(x=>x.id==t.dataset.id);c.preco=Math.max(0,+t.value||0);save();toast('Preço atualizado')}
  if(ch=='taxa'){S.cfg.taxa=Math.max(0,+t.value||0);save();toast('Taxa padrão atualizada')}
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,v=n=>f.elements[n]?.value?.trim()||'';
  if(f.id=='lf'){const u=S.users.find(x=>x.u==v('u')&&x.p==f.elements.p.value);u?login(u):$('#lerr').textContent='Usuário ou senha incorretos.'}
  if(f.id=='pf'){syncPed();if(!D.cliente.trim())return;const conv=D._conv;delete D._conv;const old=D.id?S.ped.find(x=>x.id==D.id):null;const p=D;if(!p.id){p.id=uid();p.num=++S.seq;S.ped.push(p)}else{S.ped[S.ped.findIndex(x=>x.id==p.id)]=p}if(conv){const c=S.wa.conv.find(x=>x.id==conv);if(c){c.ped=p.num;if(!p.tel)p.tel=c.tel}}save();closeM();render();toast(`Pedido #${p.num} salvo`);if(!old||old.status!=p.status)notify(p,p.status);else if(p.pago&&!old.pago)notify(p,'pago')}
  if(f.id=='phf'){const t=v('t');if(!t)return;const c=S.wa.conv.find(x=>x.id==PH);if(!c)return;c.msgs.push({de:'c',t,h:Date.now()});if(WS!=c.id)c.nao++;save();f.reset();phone(PH);render()}
  if(f.id=='wsend'){const t=v('t');if(!t)return;const c=S.wa.conv.find(x=>x.id==WS);c.msgs.push({de:'e',t,h:Date.now()});save();render();$('#wsend input')?.focus()}
  if(f.id=='ef'){const id=f.dataset.id;const o={nome:v('nome'),tel:v('tel'),por:Math.max(0,+v('por')||0)};if(id)Object.assign(S.ent.find(x=>x.id==id),o);else S.ent.push({id:uid(),...o});save();closeM();render()}
  if(f.id=='lf2'){const d=new Date(v('data')+'T12:00');S.lanc.push({id:uid(),data:isNaN(d)?Date.now():d.getTime(),tipo:f.querySelector('[name=tipo]:checked').value,desc:v('desc'),cat:v('cat'),valor:Math.max(0,+v('valor')||0)});save();closeM();render();toast('Lançamento salvo')}
  if(f.id=='cf'){S.card.push({id:uid(),nome:v('nome'),cat:v('cat'),preco:Math.max(0,+v('preco')||0)});save();render();toast('Item adicionado')}
  if(f.id=='uf'){if(S.users.some(x=>x.u==v('u'))){toast('Esse login já existe');return}const nu={id:uid(),nome:v('nome'),u:v('u'),p:f.elements.p.value,role:v('role')};if(nu.role=='entregador'){let e=S.ent.find(x=>x.nome.toLowerCase()==nu.nome.toLowerCase());if(!e){e={id:uid(),nome:nu.nome,tel:'',por:4};S.ent.push(e)}nu.entId=e.id}S.users.push(nu);save();render();toast('Usuário criado')}
});
addEventListener('hashchange',render);
window.__fo={get S(){return S},set S(v){S=v},get U(){return U},set U(v){U=v},render,A,save,toast,notify};
render();
}
