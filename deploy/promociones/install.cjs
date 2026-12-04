'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), cp=require('node:child_process');
const {validate}=require('./router.cjs');
const root=path.resolve(__dirname,'../..');
const api=process.env.CEITSA_API_DIR || '/var/www/ceitsa-api';
const dir=path.join(api,'data/promociones');
const server=path.join(api,'server.js');
const mount="app.use('/api/promociones', require('./routes/promociones.cjs'));";
async function main(){
  let source=fs.readFileSync(server,'utf8');
  if(!source.includes('const app = express();')) throw Error('No se reconoce server.js; no se modificó.');
  if(source.includes('/api/promociones')&&!source.includes(mount)) throw Error('Ya existe otra ruta de promociones; revisar antes de instalar.');
  const html=fs.readFileSync(path.join(root,'promociones-contenido.html'),'utf8');
  const match=html.match(/<script\b[^>]*id="ce-catalog-seed"[^>]*>([\s\S]*?)<\/script>/);
  if(!match) throw Error('No se encontró el catálogo inicial.');
  const seed=JSON.parse(match[1]);
  const initial={...validate(seed),revision:seed.revision,publishedAt:seed.publishedAt||null};
  fs.mkdirSync(dir,{recursive:true,mode:0o700}); fs.chmodSync(dir,0o700);
  const configPath=path.join(dir,'config.json');
  if(!fs.existsSync(configPath)) {
    let password=''; for await(const chunk of process.stdin) password+=chunk;
    password=password.replace(/\r?\n$/,'');
    if(password.length<12||password.length>256) throw Error('La contraseña debe tener entre 12 y 256 caracteres.');
    const salt=crypto.randomBytes(32).toString('hex');
    const hash=crypto.scryptSync(password,salt,64).toString('hex'); password='';
    fs.writeFileSync(configPath,JSON.stringify({origin:'https://ceitsa.mx',salt,hash}),{mode:0o600,flag:'wx'});
  }
  if(!fs.existsSync(path.join(dir,'catalog.json'))) fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(initial),{mode:0o600,flag:'wx'});
  fs.mkdirSync(path.join(api,'routes'),{recursive:true});
  fs.copyFileSync(path.join(__dirname,'router.cjs'),path.join(api,'routes/promociones.cjs'));
  if(!source.includes(mount)) {
    const backup=path.join(dir,'server.'+Date.now()+'.bak'); fs.copyFileSync(server,backup);
    source=source.replace('const app = express();','const app = express();\n'+mount);
    const tmp=server+'.promociones-tmp.cjs'; fs.writeFileSync(tmp,source);
    cp.execFileSync(process.execPath,['--check',tmp]); fs.renameSync(tmp,server);
  }
  console.log('API instalada. Catálogo y contraseña existentes conservados.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
