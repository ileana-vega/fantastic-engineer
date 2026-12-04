'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const BRANDS = ['smc', 'turck', 'chint', 'delta'];
const LIMIT = 25 * 1024 * 1024;
function externalImage(value) {
  try { const u=new URL(value); return u.protocol==='https:' && !u.username && !u.password && u.hostname!=='ceitsa.mx' && !u.hostname.endsWith('.ceitsa.mx'); } catch { return false; }
}
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
function validate(input) {
  if (!input || !input.brands || !Array.isArray(input.products) || input.products.length > 2000) fail(400, 'Catálogo inválido.');
  const str = (v, max) => { if (typeof v !== 'string' || v.length > max) fail(400, 'Texto inválido.'); return v; };
  const count = v => { if (!Number.isInteger(v) || v < 0) fail(400, 'Contador inválido.'); return v; };
  const flag = v => { if (typeof v !== 'boolean') fail(400, 'Estado inválido.'); return v; };
  const url = v => { try { const u = new URL(v); if (u.protocol === 'https:' && !u.username && !u.password) return str(v, 4096); } catch {} fail(400, 'Usa enlaces HTTPS válidos.'); };
  const image = v => {
    if (v==='') return '';
    if (!externalImage(v)) fail(400, 'Usa un enlace HTTPS de una imagen alojada fuera de ceitsa.mx. No se admiten archivos cargados.');
    return url(v);
  };
  const brands = Object.fromEntries(BRANDS.map(k => { const b=input.brands[k]; if (!b) fail(400,'Marca faltante.'); return [k,{deleted:flag(b.deleted),restores:count(b.restores)}]; }));
  const ids = new Set();
  const products = input.products.map(p => {
    if (!p || !BRANDS.includes(p.brand)) fail(400,'Marca inválida.');
    const id=str(p.id,100); if (!id || ids.has(id)) fail(400,'Identificador duplicado.'); ids.add(id);
    if (p.percent !== null && (typeof p.percent!=='number' || !Number.isFinite(p.percent) || p.percent<0 || p.percent>100)) fail(400,'Descuento inválido.');
    return {id,brand:p.brand,title:str(p.title,500),description:str(p.description,8000),image:p.deleted?'':image(p.image),link:url(p.link),discount:p.discount ? image(p.discount) : '',percent:p.percent,deleted:flag(p.deleted),restores:count(p.restores)};
  });
  return {brands,products};
}
function createHandler(options = {}) {
  const dir = options.dir || path.join(__dirname, '../data/promociones');
  const config = JSON.parse(fs.readFileSync(path.join(dir,'config.json'),'utf8'));
  const file = path.join(dir,'catalog.json');
  let catalog = JSON.parse(fs.readFileSync(file,'utf8'));
  // Remove old embedded photos and private historical copies on the first request after restart.
  const sanitized=validate({...catalog,products:catalog.products.map(p=>({...p,image:externalImage(p.image)?p.image:'',discount:externalImage(p.discount)?p.discount:''}))});
  if(JSON.stringify(sanitized.products)!==JSON.stringify(catalog.products) || JSON.stringify(sanitized.brands)!==JSON.stringify(catalog.brands)) {
    catalog={...sanitized,revision:crypto.randomUUID(),publishedAt:new Date().toISOString()};
    fs.writeFileSync(path.join(dir,'catalog.tmp'),JSON.stringify(catalog),{mode:0o600});fs.renameSync(path.join(dir,'catalog.tmp'),file);
  }
  for(const name of ['catalog.previous.json','catalog.tmp']) fs.rmSync(path.join(dir,name),{force:true});
  const sessions = new Map(), attempts = new Map();
  let activeLogins = 0;
  const cookieName = '__Secure-ceitsa_promociones';
  const cookie = (token, age) => `${cookieName}=${token}; Path=/api/promociones; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
  const readBody = async req => {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) fail(415,'Se requiere JSON.');
    let size=0, chunks=[];
    for await (const chunk of req) { size+=chunk.length; if(size>LIMIT) fail(413,'El catálogo supera el límite de 25 MB.'); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { fail(400,'JSON inválido.'); }
  };
  return async function handler(req,res) {
    const send = (status, body) => { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(JSON.stringify(body)); };
    try {
      const action = new URL(req.url,'http://localhost').searchParams.get('action') || 'catalog';
      if (req.method==='GET' && action==='catalog') return send(200,{catalog});
      if (req.method==='GET' && action==='version') return send(200,{revision:catalog.revision});
      const now=Date.now();
      for(const [k,v] of sessions) if(v.expires<now) sessions.delete(k);
      for(const [k,v] of attempts) if(v.expires<now) attempts.delete(k);
      const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
      const session=sessions.get(token);
      if (req.method==='POST') {
        if(req.headers.origin!==config.origin) fail(403,'Origen no autorizado.');
        if(action!=='login' && (!session || req.headers['x-ceitsa-csrf']!==session.csrf)) fail(403,'Sesión vencida o solicitud no autorizada.');
      }
      if(req.method==='GET' && action==='session') {
        if(!session) fail(401,'Inicia sesión para administrar las promociones.');
        return send(200,{csrf:session.csrf,catalog});
      }
      if(req.method!=='POST') fail(404,'Ruta no encontrada.');
      if(action==='login') {
        // Use the actual socket peer: no client-supplied forwarding header can bypass this limit.
        const key=req.socket.remoteAddress || 'proxy';
        let attempt=attempts.get(key); if(!attempt) { attempt={count:0,expires:now+15*60*1000}; attempts.set(key,attempt); }
        if(attempt.count>=10 || activeLogins>=2) fail(429,'Demasiados intentos. Espera 15 minutos.');
        attempt.count++;
        const body=await readBody(req);
        if(typeof body.password!=='string' || body.password.length>256) fail(401,'Contraseña incorrecta.');
        activeLogins++;
        let hash;
        try { hash=await scrypt(body.password,config.salt,64); } finally { activeLogins--; }
        if(!crypto.timingSafeEqual(hash,Buffer.from(config.hash,'hex'))) fail(401,'Contraseña incorrecta.');
        attempts.delete(key);
        if(token) sessions.delete(token);
        if(sessions.size>=100) sessions.delete(sessions.keys().next().value);
        const next=crypto.randomBytes(32).toString('hex'), csrf=crypto.randomBytes(32).toString('hex');
        sessions.set(next,{csrf,expires:now+8*3600*1000}); res.setHeader('Set-Cookie',cookie(next,8*3600));
        return send(200,{csrf});
      }
      if(action==='logout') { sessions.delete(token); res.setHeader('Set-Cookie',cookie('',0)); return send(200,{ok:true}); }
      if(action==='publish') {
        const body=await readBody(req);
        if(body.revision!==catalog.revision) fail(409,'Otra persona publicó cambios. Reabre el panel antes de continuar.');
        const next={...validate(body.catalog),revision:crypto.randomUUID(),publishedAt:new Date().toISOString()};
        const serialized=JSON.stringify(next);
        if(Buffer.byteLength(serialized)>LIMIT) fail(413,'El catálogo supera el límite de 25 MB.');
        // Synchronous atomic replacement keeps revision checks and writes ordered in this single PM2 process.
        const tmp=path.join(dir,'catalog.tmp');
        fs.writeFileSync(tmp,serialized,{mode:0o600}); fs.renameSync(tmp,file);
        catalog=next; return send(200,{catalog});
      }
      fail(404,'Ruta no encontrada.');
    } catch(e) { if(!e.status) console.error('Promociones:',e.code||e.name); if(!res.headersSent) send(e.status||500,{error:e.status?e.message:'No se pudo guardar o cargar el catálogo.'}); }
  };
}
let defaultHandler;
module.exports = (req,res) => { if(!defaultHandler) defaultHandler=createHandler(); return defaultHandler(req,res); };
module.exports.createHandler=createHandler;
module.exports.validate=validate;
