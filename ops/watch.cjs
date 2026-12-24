// Local Windows health monitor and daily backup watchdog. Never log response bodies or URLs with credentials.
const path=require("node:path"),fs=require("node:fs"),{spawnSync}=require("node:child_process");
const root=path.join(process.env.LOCALAPPDATA,"RicozzBackups");
const stamp=path.join(root,"last-verified.txt");
const log=path.join(root,"operations.log");
const status=path.join(root,"health.json");
const day=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
const checks={
  customer:["https://ricozz-offices.vercel.app/offices",200],
  workspace:["https://tenant-representation-web.vercel.app/login",200],
  api:["https://tenant-representation-api.vercel.app/api/v1/health",200],
  database:["https://tenant-representation-api.vercel.app/api/v1/auth/me",401],
};
function write(text){fs.appendFileSync(log,new Date().toISOString()+" "+text+"\n");}
async function probe([label,[url,expected]]){
  const start=Date.now();
  for(let i=0;i<2;i++){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error"});
      const body=await res.text();
      if(res.status===expected&&(label==="database"?JSON.parse(body).success===false:
         label==="api"?JSON.parse(body).success===true:body.toLowerCase().includes("ricozz"))){
        return {label,ok:true,ms:Date.now()-start};
      }
    }catch{}
    if(i===0)await new Promise(r=>setTimeout(r,3000));
  }
  return {label,ok:false,ms:Date.now()-start};
}
async function run(){
  fs.mkdirSync(root,{recursive:true});
  const results=await Promise.all(Object.entries(checks).map(probe));
  const previous=fs.existsSync(status)?JSON.parse(fs.readFileSync(status,"utf8")):{};
  const today=day();
  if(!fs.existsSync(stamp)||fs.readFileSync(stamp,"utf8").trim()!==today){
    const run=spawnSync(process.execPath,[path.join(__dirname,"backup.cjs")],{
      cwd:__dirname,windowsHide:true,timeout:600000,encoding:"utf8",
      env:{...process.env,ATLAS_CLI:path.join(__dirname,"atlas.exe"),NODE_PATH:path.join(__dirname,"node_modules"),
        MONGOMS_SYSTEM_BINARY:path.join(__dirname,"mongod.exe"),MONGOMS_RUNTIME_DOWNLOAD:"false"}
    });
    const summary=run.stdout?.match(/Restore verified \d+ collections \d+ records \d+ indexes/);
    if(run.status===0&&summary){
      fs.writeFileSync(stamp,today);
      write(summary[0]);
    }else{
      write("Backup or recovery check failed. Check Atlas CLI login, IP rules and disk space.");
      results.push({label:"backup",ok:false});
    }
  }
  const errors=results.filter(r=>!r.ok).map(r=>r.label);
  const report={checked:new Date().toISOString(),results,errors};
  fs.writeFileSync(status,JSON.stringify(report,null,2));
  write(results.map(r=>r.label+"="+(r.ok?r.ms+"ms":"FAILED")).join(" "));
  if(errors.length){
    if(errors.join()!==previous.errors?.join()){
      spawnSync("msg.exe",[process.env.USERNAME,"/TIME:60","Ricozz check failed: "+errors.join(", ")+". See RicozzBackups/health.json."],{windowsHide:true,timeout:8000});
    }
    process.exitCode=1;
  }
}
run().catch(()=>{write("Monitoring process failed");process.exitCode=1;});
