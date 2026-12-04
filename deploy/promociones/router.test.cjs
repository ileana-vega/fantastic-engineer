const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {createHandler,validate}=require('./router.cjs');
test('publicación autenticada, fotos, conflictos, persistencia y cierre de sesión',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ceitsa-promociones-'));
 const html=fs.readFileSync(path.join(__dirname,'../../promociones-contenido.html'),'utf8');
 const seed=JSON.parse(html.match(/<script\b[^>]*id="ce-catalog-seed"[^>]*>([\s\S]*?)<\/script>/)[1]);
 Object.assign(seed,validate(seed));
 const password='prueba-'+crypto.randomBytes(16).toString('hex'),salt=crypto.randomBytes(16).toString('hex');
 fs.writeFileSync(path.join(dir,'config.json'),JSON.stringify({origin:'https://ceitsa.mx',salt,hash:crypto.scryptSync(password,salt,64).toString('hex')}));
 fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(seed));
 let server=http.createServer(createHandler({dir}));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let base=`http://127.0.0.1:${server.address().port}/api/promociones`;
 const call=(action,body,extra={})=>fetch(base+'?action='+action,{method:body===undefined?'GET':'POST',headers:{Origin:'https://ceitsa.mx','Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)});
 try {
  assert.equal((await call('session')).status,401);
  assert.equal((await call('publish',{})).status,403);
  assert.equal((await call('login',{password},{Origin:'https://evil.example'})).status,403);
  assert.equal((await call('login',{password:'incorrecta'})).status,401);
  const login=await call('login',{password});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
  const auth={Cookie:cookie.split(';')[0],'X-CEITSA-CSRF':(await login.json()).csrf};
  assert.equal((await call('session',undefined,auth)).status,200);
  assert.equal((await call('publish',{},{Cookie:auth.Cookie})).status,403);
  const draft=structuredClone(seed);
  draft.products[0].image='https://images.example.com/producto.png';
  draft.products[0].title='Producto actualizado desde otro equipo';
  const bad=structuredClone(draft);bad.products[0].image='data:image/svg+xml;base64,PHN2Zz4=';
  assert.equal((await call('publish',{revision:seed.revision,catalog:bad},auth)).status,400);
  for(const image of ['data:image/png;base64,iVBORw0KGgo=','https://ceitsa.mx/uploads/foto.png','blob:https://ceitsa.mx/foto']) {
    bad.products[0].image=image;
    assert.equal((await call('publish',{revision:seed.revision,catalog:bad},auth)).status,400);
  }
  const result=await call('publish',{revision:seed.revision,catalog:draft},auth);assert.equal(result.status,200);const published=(await result.json()).catalog;
  assert.notEqual(published.revision,seed.revision);
  assert.equal((await call('publish',{revision:seed.revision,catalog:draft},auth)).status,409);
  assert.equal((await (await call('catalog')).json()).catalog.products[0].image,draft.products[0].image);
  assert.equal((await (await call('version')).json()).revision,published.revision);
  assert.equal(fs.existsSync(path.join(dir,'catalog.previous.json')),false);
  const withoutPhoto=structuredClone(published);withoutPhoto.products[0].image='';
  const removed=await call('publish',{revision:published.revision,catalog:withoutPhoto},auth);
  assert.equal(removed.status,200);
  const finalCatalog=(await removed.json()).catalog;
  assert.equal(finalCatalog.products[0].image,'');
  assert(!fs.readFileSync(path.join(dir,'catalog.json'),'utf8').includes('images.example.com/producto.png'));
  assert.equal((await call('logout',{},auth)).status,200);
  assert.equal((await call('session',undefined,auth)).status,401);
  await new Promise(r=>server.close(r));
  server=http.createServer(createHandler({dir}));await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}/api/promociones`;
  assert.equal((await (await call('catalog')).json()).catalog.revision,finalCatalog.revision);
  for(let i=0;i<10;i++) assert.equal((await call('login',{password:'incorrecta'})).status,401);
  assert.equal((await call('login',{password})).status,429);
 } finally { await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true}); }
});
test('migración elimina fotos incrustadas y respaldos sin perder productos ni enlaces externos',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ceitsa-migration-'));
 try {
  const html=fs.readFileSync(path.join(__dirname,'../../promociones-contenido.html'),'utf8');
  const seed=JSON.parse(html.match(/<script\b[^>]*id="ce-catalog-seed"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const originalURL=seed.products[1].image;
  seed.products[0].image='data:image/png;base64,iVBORw0KGgo=';
  fs.writeFileSync(path.join(dir,'config.json'),'{}');
  for(const name of ['catalog.json','catalog.previous.json','catalog.tmp']) fs.writeFileSync(path.join(dir,name),JSON.stringify(seed));
  createHandler({dir});
  const actual=JSON.parse(fs.readFileSync(path.join(dir,'catalog.json')));
  assert.equal(actual.products.length,seed.products.length);
  assert.equal(actual.products[0].image,'');
  assert.equal(actual.products[1].image,originalURL);
  assert.notEqual(actual.revision,seed.revision);
  assert(!fs.existsSync(path.join(dir,'catalog.previous.json')));
  assert(!fs.existsSync(path.join(dir,'catalog.tmp')));
  assert(!fs.readFileSync(path.join(dir,'catalog.json'),'utf8').includes('data:image'));
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
