// From apps/api, run vercel env run -e production -- node ../../ops/download-cloud.cjs
// Then run node ops/backup.cjs <downloaded-file> under the recovery Windows account.
const {get,list}=require("@vercel/blob");
const fs=require("node:fs"),path=require("node:path");
(async()=>{
  const token=process.env.BLOB_READ_WRITE_TOKEN;
  if(!token)throw Error("Storage credentials unavailable");
  const {blobs}=await list({prefix:"ricozz/v1/",token});
  const file=blobs.filter(b=>/^ricozz\/v1\/[0-9T-]+\.cloud$/.test(b.pathname))
    .sort((a,b)=>b.pathname.localeCompare(a.pathname))[0];
  if(!file){console.log("No snapshots");return}
  const result=await get(file.url,{access:"private",token});
  if(!result?.stream)throw Error();
  const dest=path.join(process.env.LOCALAPPDATA,"RicozzBackups",path.basename(file.pathname));
  fs.writeFileSync(dest,Buffer.from(await new Response(result.stream).arrayBuffer()),{flag:"wx"});
  console.log("Downloaded",path.basename(dest));
})().catch(()=>{console.error("Cloud download failed. Check private storage access and destination.");process.exitCode=1});
