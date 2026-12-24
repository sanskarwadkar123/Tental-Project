// Run after the API build with mongodb-memory-server-core available in NODE_PATH.
const {MongoMemoryReplSet}=require("mongodb-memory-server-core");
const {spawn}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const path=require("node:path"),os=require("node:os"),fs=require("node:fs");
const suites=["listings/listing","listings/pilot","workspaces/workspace.registration","workspaces/tenant-boundaries","documents/document.security"];
(async()=>{
  const db=await MongoMemoryReplSet.create({replSet:{count:1}});
  try{
    for(const suite of suites){
      const cwd=fs.mkdtempSync(path.join(os.tmpdir(),"ricozz-test-"));
      const uri=db.getUri("pilot_"+randomBytes(6).toString("hex")+"_test").split("?")[0];
      const env={...process.env,NODE_ENV:"test",DEV_EMAIL_CAPTURE:"false",SMTP_HOST:"",SMTP_PASS:"",SMTP_USER:"",SMTP_FROM:"",
        MONGODB_URI:uri,JWT_SECRET:randomBytes(48).toString("hex"),CLIENT_ORIGIN:"http://localhost:3107"};
      const status=await new Promise((resolve,reject)=>spawn(process.execPath,["--test",path.resolve(__dirname,"../apps/api/dist/modules",suite+".test.js")],
        {cwd,stdio:"inherit",env,timeout:120000}).on("error",reject).on("close",resolve));
      if(status!==0)process.exitCode=1;
    }
  }finally{await db.stop();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
