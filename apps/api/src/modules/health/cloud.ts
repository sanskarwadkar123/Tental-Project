import {put, get, list, del} from "@vercel/blob";
import {randomBytes, publicEncrypt,createCipheriv,createPublicKey} from "node:crypto";
import {gzipSync} from "node:zlib";
import type {RequestHandler} from "express";
import mongoose from "mongoose";
import {env} from "../../config/env";

export const cloudBackup:RequestHandler=async(req,res)=>{
  const secret=req.method==="GET"?process.env.CRON_SECRET:process.env.BACKUP_TRIGGER;
  if(!secret||req.get("authorization")!=="Bearer "+secret.trim()){
    res.sendStatus(401);return;
  }
  const client=new mongoose.mongo.MongoClient(env.mongoUri!,{maxPoolSize:2,serverSelectionTimeoutMS:10000});
  let phase="configuration";
  try{
    const pub=createPublicKey({key:Buffer.from(process.env.BACKUP_PUBLIC_KEY!,"base64"),type:"spki",format:"der"});
    const key=randomBytes(32),nonce=randomBytes(12);
    const wrapped=publicEncrypt({key:pub,oaepHash:"sha256"},key);
    phase="snapshot";
    await client.connect();
    const db=client.db(),created=new Date().toISOString();
    if(!await db.collection("workspaces").findOne({},{projection:{_id:1}}))throw Error();
    const collections=[];
    let bytes=0,records=0;
    const session=client.startSession({snapshot:true});
    try{
      for(const t of await db.listCollections({},{nameOnly:false}).toArray()){
        if(t.name.startsWith("system."))continue;
        if(t.type!=="collection")throw Error();
        const c=db.collection(t.name),indexes=await c.indexes(),docs=[];
        for await(const row of c.find({},{raw:true,session}).sort({_id:1})){
          if(!Buffer.isBuffer(row))throw Error();
          bytes+=row.length;
          if(bytes>64*1024*1024)throw Error();
          docs.push(row.toString("base64"));records++;
        }
        collections.push({name:t.name,options:t.options,indexes,docs});
      }
    }finally{await session.endSession();}
    phase="encryption";
    const cipher=createCipheriv("aes-256-gcm",key,nonce);
    const content=Buffer.concat([cipher.update(gzipSync(JSON.stringify({name:db.databaseName,created,collections}))),cipher.final()]);
    const body=Buffer.from(JSON.stringify([wrapped,nonce,cipher.getAuthTag(),content].map(b=>b.toString("base64"))));
    phase="storage";
    const prefix="ricozz/v1/";
    const file=await put(prefix+created.slice(0,19).replace(/:/g,"-")+".cloud",body,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/octet-stream"});
    const read=await get(file.url,{access:"private"});
    if(!read?.stream||!Buffer.from(await new Response(read.stream).arrayBuffer()).equals(body))throw Error();
    phase="retention";
    const files=(await list({prefix})).blobs.filter(b=>/^ricozz\/v1\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.cloud$/.test(b.pathname))
      .sort((a,b)=>b.pathname.localeCompare(a.pathname));
    if(files.length>7)await del(files.slice(7).map(b=>b.url));
    console.info("Cloud backup verified",collections.length,records);
    res.json({success:true,collections:collections.length,records});
  }catch{
    console.error("Cloud backup failed",phase);
    res.status(503).json({success:false,phase});
  }finally{await client.close();}
};
