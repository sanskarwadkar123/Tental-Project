// Run under the same Windows profile for backup and restore verification.
// The archive contains database records, not files stored outside MongoDB.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {spawnSync}=require("node:child_process");
const {gzipSync,gunzipSync}=require("node:zlib");
const {MongoClient,BSON,ObjectId}=require("mongoose").mongo;
const assert=require("node:assert/strict");
const project="691168d14cf3d278058ef7cb",name="tenant_representation",cluster="Cluster0";
const folder=path.join(process.env.LOCALAPPDATA,"RicozzBackups");
const atlas=process.env.ATLAS_CLI||"atlas.exe";
const opts={windowsHide:true,encoding:"utf8",timeout:60000};
function dpapi(key,action){
  const result=spawnSync(path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"),["-NoProfile","-NonInteractive","-Command",
    "Add-Type -AssemblyName System.Security; $k=[Convert]::FromBase64String([Console]::ReadLine());[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::"+action+"($k,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))"],
    {...opts,input:key.toString("base64")+"\n"});
  if(result.status||!result.stdout?.trim())throw Error("DPAPI failed");
  return Buffer.from(result.stdout.trim(),"base64");
}
async function backup(){
  const key=crypto.randomBytes(32),nonce=crypto.randomBytes(12);
  const wrapped=dpapi(key,"Protect");
  const username="backup_"+crypto.randomBytes(7).toString("hex"),password=crypto.randomBytes(32).toString("hex");
  const user={databaseName:"admin",username,password,roles:[{roleName:"read",databaseName:name}],scopes:[{type:"CLUSTER",name:cluster}],
    deleteAfterDate:new Date(Date.now()+3600000).toISOString().replace(/\.\d+Z$/,"Z")};
  const add=spawnSync(atlas,["api","databaseUsers","createDatabaseUser","--groupId",project],{...opts,input:JSON.stringify(user)});
  if(add.status!==0){console.error("Atlas user creation failed",add.stderr?.replaceAll(password,"[hidden]").slice(0,280));throw Error("No database access");}
  const client=new MongoClient("mongodb+srv://cluster0.jjouy4x.mongodb.net/"+name,{auth:{username,password},authSource:"admin",tls:true,tlsAllowInvalidCertificates:false,tlsAllowInvalidHostnames:false,serverSelectionTimeoutMS:9000});
  try{
    let ready=false;
    for(let i=0;i<14&&!ready;i++){
      await new Promise(r=>setTimeout(r,4000));
      try{await client.connect();ready=true;}catch(e){if(i===13)throw e;}
    }
    const db=client.db();
    assert.ok(await db.collection("workspaces").findOne({_id:new ObjectId("6b28249ed5e36e45efed3b10")},{projection:{_id:1}}),"Expected workspace missing");
    const tables=await db.listCollections().toArray();
    const data={name,created:new Date().toISOString(),collections:[]};
    const session=client.startSession({snapshot:true});
    try{
      for(const t of tables){
        if(t.name.startsWith("system."))continue;
        assert.equal(t.type,"collection");
        const c=db.collection(t.name),indexes=await c.indexes();
        const docs=[];
        for await(const row of c.find({},{raw:true,session}).sort({_id:1})){assert.ok(Buffer.isBuffer(row));docs.push(row.toString("base64"));}
        data.collections.push({name:t.name,options:t.options,indexes,docs});
      }
    }finally{await session.endSession();}
    const cipher=crypto.createCipheriv("aes-256-gcm",key,nonce);
    const content=Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))),cipher.final()]);
    fs.mkdirSync(folder,{recursive:true});
    const file=path.join(folder,"ricozz-"+data.created.replace(/[:.]/g,"-")+".enc");
    fs.writeFileSync(file,JSON.stringify([wrapped,nonce,cipher.getAuthTag(),content].map(b=>b.toString("base64"))),{flag:"wx"});
    console.log("Encrypted archive",file,fs.statSync(file).size,"bytes");
    return file;
  }finally{
    await client.close();
    const del=spawnSync(atlas,["dbusers","delete",username,"--force","--projectId",project],opts);
    if(del.status!==0)throw Error("Temporary reader cleanup failed: "+username);
    console.log("Temporary reader removed");
  }
}
async function verify(file){
  const [wrapped,nonce,tag,content]=JSON.parse(fs.readFileSync(file,"utf8")).map(b=>Buffer.from(b,"base64"));
  const key=file.endsWith(".cloud") ? crypto.privateDecrypt({
    key:crypto.createPrivateKey({key:dpapi(fs.readFileSync(path.join(folder,"recovery.dpapi")),"Unprotect"),type:"pkcs8",format:"der"}),
    oaepHash:"sha256"
  },wrapped) : dpapi(wrapped,"Unprotect");
  const cipher=crypto.createDecipheriv("aes-256-gcm",key,nonce);
  cipher.setAuthTag(tag);
  const data=JSON.parse(gunzipSync(Buffer.concat([cipher.update(content),cipher.final()])));
  const {MongoMemoryServer}=require("mongodb-memory-server-core");
  const password=crypto.randomBytes(24).toString("hex");
  const tmp=await MongoMemoryServer.create({instance:{ip:"127.0.0.1",args:["--setParameter","ttlMonitorEnabled=false"]},auth:{enable:true,customRootName:"restore",customRootPwd:password}});
  const client=new MongoClient(tmp.getUri("recovery_test"),{authSource:"admin",auth:{username:"restore",password}});
  let count=0,idx=0;
  try{
    const db=client.db();
    for(const t of data.collections){
      const c=await db.createCollection(t.name,t.options);
      for(const encoded of t.docs)await c.insertOne(BSON.deserialize(Buffer.from(encoded,"base64"),{promoteValues:false}));
      for(const {key,name,v,ns,...options} of t.indexes)if(name!=="_id_")await c.createIndex(key,{name,...options});
      const restored=await c.indexes();
      for(const original of t.indexes){
        const match=restored.find(i=>i.name===original.name);
        assert.ok(match);
        for(const k of Object.keys(original))if(!["ns","v","background"].includes(k))assert.deepEqual(match[k],original[k]);
      }
      idx+=restored.length;
      let n=0;
      for await(const doc of c.find({},{raw:true}).sort({_id:1})){
        if(!doc.equals(Buffer.from(t.docs[n++],"base64")))throw Error("BSON mismatch for "+t.name);
      }
      assert.equal(n,t.docs.length); count+=n;
      if(t.name==="documents")console.log("Document metadata records",n);
    }
    console.log("Restore verified",data.collections.length,"collections",count,"records",idx,"indexes");
  }finally{await client.close();await tmp.stop();}
}
(async()=>verify(process.argv[2]||await backup()))().catch(e=>{
  console.error(e.name,e.code||"",String(e.message).replace(/mongodb[^ ]+/g,"[db]").slice(0,220));process.exitCode=1;
});
