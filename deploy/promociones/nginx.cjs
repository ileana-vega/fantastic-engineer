'use strict';
const fs=require('node:fs'), cp=require('node:child_process');
const file=fs.realpathSync('/etc/nginx/sites-enabled/ceitsa.mx');
const before=fs.readFileSync(file,'utf8');
const regex=/location\s+\/api\/\s*\{[^{}]*\}/g;
const matches=before.match(regex);
if(!matches || !matches.every(x=>x.includes('proxy_pass'))) throw Error('No se reconoce el bloque /api/ de Nginx.');
const after=before.replace(regex,block=>/client_max_body_size\s+[^;]+;/.test(block)?block.replace(/client_max_body_size\s+[^;]+;/,'client_max_body_size 25m;'):block.replace('{','{\n        client_max_body_size 25m;'));
cp.execFileSync('nginx',['-t'],{stdio:'inherit'});
if(after!==before){
  const backup='/root/ceitsa-nginx-promociones-'+Date.now()+'.conf'; fs.copyFileSync(file,backup);
  fs.writeFileSync(file,after);
  try {cp.execFileSync('nginx',['-t'],{stdio:'inherit'});cp.execFileSync('systemctl',['reload','nginx'],{stdio:'inherit'});}
  catch(e){fs.writeFileSync(file,before);throw e;}
  console.log('Nginx actualizado. Respaldo: '+backup);
}
