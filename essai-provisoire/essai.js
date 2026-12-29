const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright-core');
(async()=>{const cp=spawn('cmd.exe',['/d','/c',path.resolve(process.argv[2])],{env:{...process.env,TESSERA_ESSAI_SANS_NAVIGATEUR:'1'},stdio:['pipe','pipe','pipe']});
let s='';cp.stdout.on('data',d=>s+=d);cp.stderr.on('data',d=>s+=d);
for(let i=0;i<60&&!/localhost:\d+/.test(s);i++)await new Promise(r=>setTimeout(r,500));console.log(s);
const url=s.match(/http:\/\/localhost:\d+\//)[0],b=await chromium.launch({channel:'msedge'});console.log('Edge',b.version());
const ctx=await b.newContext(),p=await ctx.newPage(),c=await ctx.newCDPSession(p);
await c.send('WebAuthn.enable');await c.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',ctap2Version:'ctap2_1',transport:'usb',hasPrf:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
// Dossier simulé (stockage privé du navigateur) à la place de la fenêtre de choix
await p.addInitScript(()=>{window.showDirectoryPicker=()=>navigator.storage.getDirectory()});
let t=Date.now();await p.goto(url);console.log('ouverture ms',Date.now()-t);
const n=async(id,k)=>{await p.click('#'+id);await p.waitForFunction(k=>document.getElementById('r').textContent.split('\n').length>k,k,{timeout:20000})};
await n('b1',6);await n('b2',7);await p.reload();await n('b3',3);await n('b4',4);
const r=await p.textContent('#r');console.log(r);
const h=await fetch(url.replace('localhost','127.0.0.1')).then(x=>x.status);console.log('autre hôte',h);
await p.screenshot({path:'page.png',fullPage:true});await b.close();spawn('taskkill',['/T','/F','/PID',String(cp.pid)]);
if(/ÉCHEC/.test(r)||h!==404||!/autre ouverture/.test(r)||!/effacé/.test(r))process.exit(1);console.log('TOUT EST BON');setTimeout(()=>process.exit(0),1000)})().catch(e=>{console.error(e);process.exit(1)});
