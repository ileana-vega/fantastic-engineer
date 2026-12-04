const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
test('instalador conserva catálogo, contraseña y rutas existentes al repetirse',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ceitsa-install-'));
 try {
  fs.writeFileSync(path.join(dir,'server.js'),"const express = require('express');\nconst app = express();\napp.use(express.json({limit:'5mb'}));\napp.use('/api/catalogo', require('./routes/catalogo'));\n");
  const install=()=>cp.execFileSync(process.execPath,[path.join(__dirname,'install.cjs')],{env:{...process.env,CEITSA_API_DIR:dir},input:'contraseña-de-prueba-12345',encoding:'utf8'});
  install();const config=fs.readFileSync(path.join(dir,'data/promociones/config.json'),'utf8');
  const catalogPath=path.join(dir,'data/promociones/catalog.json');
  const catalog=JSON.parse(fs.readFileSync(catalogPath));catalog.revision='existing-publication';fs.writeFileSync(catalogPath,JSON.stringify(catalog));
  install();const source=fs.readFileSync(path.join(dir,'server.js'),'utf8');
  assert.equal((source.match(/app.use\('\/api\/promociones'/g)||[]).length,1);
  assert(source.indexOf('/api/promociones')<source.indexOf('express.json'));
  assert(source.includes("app.use('/api/catalogo'"));
  assert.equal(fs.readFileSync(path.join(dir,'data/promociones/config.json'),'utf8'),config);
  assert.equal(JSON.parse(fs.readFileSync(catalogPath)).revision,'existing-publication');
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
