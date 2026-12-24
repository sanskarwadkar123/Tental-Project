// Isolated HTTP benchmark. Build apps/api first.
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

(async () => {
  const db = await MongoMemoryReplSet.create({replSet:{count:1}});
  let server;
  try {
    Object.assign(process.env, {
      NODE_ENV:"production", MONGODB_URI:db.getUri("load_test"),
      JWT_SECRET:randomBytes(48).toString("hex"), DEV_EMAIL_CAPTURE:"false",
    });
    const app = require("../apps/api/dist/app").default;
    await require("../apps/api/dist/database/connect").connectDatabase();
    const User = require("../apps/api/dist/modules/users/user.model").default;
    const {Listing} = require("../apps/api/dist/modules/listings/listing.model");
    const users = await User.insertMany(Array.from({length:21}, (_,i)=>({
      name:"Fixture "+i, email:"user"+i+"@example.test", passwordHash:"unused",
      marketplace:i>0, role:i?"Tenant":"Landlord", status:"Active"
    })));
    const owner = users.shift();
    const listings = await Listing.insertMany(Array.from({length:100}, (_,i)=>({
      title:"Office "+i, owner:owner.id, city:"Mumbai", area:2000, rent:100000, status:"Approved"
    })));
    await new Promise(resolve=>{server=app.listen(0,"127.0.0.1",resolve)});
    const base="http://127.0.0.1:"+server.address().port+"/api/v1/listings";
    const times=[], failures={}, start=performance.now();
    await Promise.all(users.map(async (user,i)=>{
      const token=jwt.sign({sub:user.id,ver:0},process.env.JWT_SECRET,{expiresIn:"10m"});
      for(let j=0;j<20;j++){
        const id=listings[(i*20+j)%100].id;
        const route=["","/alerts","/instant/"+id,"/visits","/"+id][j%5];
        const t=performance.now();
        const res=await fetch(base+route,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(15000)});
        const body=await res.text();
        const {data}=JSON.parse(body);
        const valid=j%5===4 ? data?._id===id : Array.isArray(data) && (j%5!==0 || data.length===100);
        if(!res.ok || !valid || body.includes("@example.test")){
          const key=(j%5)+" status "+res.status;
          failures[key]=(failures[key]||0)+1;
        }
        times.push(performance.now()-t);
      }
    }));
    times.sort((a,b)=>a-b);
    const percentile=p=>Math.round(times[Math.ceil(times.length*p)-1]);
    console.log({requests:times.length,failures,rps:Math.round(times.length*1000/(performance.now()-start)),
      p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)});
    if(Object.keys(failures).length) process.exitCode=1;
  } finally {
    server?.close();
    await mongoose.disconnect();
    await db.stop();
  }
})().catch(err=>{console.error(err.message);process.exitCode=1});
