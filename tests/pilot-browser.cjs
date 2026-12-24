// Run on a local production build targeting http://localhost:5000/api/v1.
const {chromium}=require("playwright-core");
const {MongoMemoryReplSet}=require("mongodb-memory-server-core");
const {randomBytes}=require("node:crypto");
const assert=require("node:assert/strict");
const path=require("node:path");
const http=require("node:http");
const base="http://localhost:3107";
const api="http://localhost:5000";
const listen=(server,port)=>new Promise((ok,fail)=>server.once("error",fail).listen(port,"127.0.0.1",ok));
const password=randomBytes(18).toString("hex")+"A!";
const errors=[];
let browser,db,web,server,next,latest;

async function check(page,label) {
  latest=page;
  const original=page.viewportSize();
  for(const width of [320,390,768,1366]){
    await page.setViewportSize({width,height:850});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const excess=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if(excess>1) errors.push([label,width,excess]);
    if(process.env.QA_SHOTS && (width===320 || width===1366))
      await page.screenshot({path:path.join(process.env.QA_SHOTS,label+width+".png"),fullPage:true});
  }
  await page.setViewportSize(original);
  console.log("Checked",label);
}
const text=(p,s)=>p.getByText(s,{exact:true}).first().waitFor();
const click=(p,s)=>p.getByRole("button",{name:s,exact:true}).first().click();
async function login(role,heading,width=390){
  const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<600});
  latest=p;
  p.setDefaultTimeout(12000);
  p.on("dialog",dialog=>dialog.accept());
  p.on("pageerror",e=>errors.push([role,e.message]));
  await p.route("**/*",r=>{
    if([base,api].includes(new URL(r.request().url()).origin)) return r.continue();
    return r.abort();
  });
  await p.goto(base+"/login",{waitUntil:"networkidle"});
  if(role==="Landlord") await check(p,"login");
  await p.fill('[name=email]',role+"@example.test");
  await p.fill('[name=password]',password);
  await p.click('button[type=submit]');
  await text(p,heading);
  return p;
}
async function board(p){
  latest=p;
  await p.goto(base+"/enquiries",{waitUntil:"networkidle"});
  await text(p,"Riverside Tower");
}
async function run(){
  db=await MongoMemoryReplSet.create({replSet:{count:1}});
  Object.assign(process.env,{NODE_ENV:"production",KYC_FILE_KEY:randomBytes(32).toString("hex"),CLIENT_ORIGIN:base,DEV_EMAIL_CAPTURE:"false",
    MONGODB_URI:db.getUri("browser_test"),JWT_SECRET:randomBytes(48).toString("hex")});
  const apiRequire=require("module").createRequire(path.resolve(__dirname,"../apps/api/package.json"));
  const pushes=[];
  if(process.env.QA_MARKET){
    const push=apiRequire("web-push");
    const pair=push.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY=pair.publicKey;
    process.env.VAPID_PRIVATE_KEY=pair.privateKey;
    require.cache[apiRequire.resolve("web-push")].exports={...push,sendNotification:async(device,payload,opts)=>{
      assert.ok(push.generateRequestDetails(device,payload,opts).headers.Authorization);
      pushes.push(JSON.parse(payload));
    }};
  }
  const inbox=new Map();
  if(process.env.QA_MARKET||process.env.QA_SECURITY){
    Object.assign(process.env,{SMTP_HOST:"mail.example.test",SMTP_FROM:"test@example.test",SMTP_PORT:"587",SMTP_SECURE:"false",SMTP_USER:"",SMTP_PASS:""});
    require("nodemailer").createTransport=()=>({close(){},async sendMail(m){
      inbox.set(m.to,m.text.match(/\b[0-9]{6}\b/)[0]);
    }});
  }
  const app=require("../apps/api/dist/app").default;
  await require("../apps/api/dist/database/connect").connectDatabase();
  const User=require("../apps/api/dist/modules/users/user.model").default;
  const Client=require("../apps/api/dist/modules/clients/client.model").default;
  const {Slot}=require("../apps/api/dist/modules/listings/visits.routes");
  const passwordHash=await require("bcryptjs").hash(password,5);
  for(const role of ["Tenant","Admin","Consultant","Landlord"]){
    const email=role.toLowerCase()+"@example.test";
    const user=await User.create({name:role+" Demo",role,email,passwordHash,emailVerifiedAt:new Date()});
    if(role==="Tenant") await Client.create({name:"Tenant Demo",company:"Pilot Company",email,phone:"0000000000",tenantUser:user.id,status:"Active"});
  }
  await listen(server=http.createServer(app),5000);
  next=require("next")({dev:false,dir:path.resolve(__dirname,"../apps/web"),hostname:"localhost",port:3107});
  await next.prepare();
  await listen(web=http.createServer(next.getRequestHandler()),3107);
  browser=await chromium.launch({channel:process.env.QA_BROWSER||"chrome",headless:true});
  if(process.env.QA_SECURITY){
    const Workspace=require("../apps/api/dist/modules/workspaces/workspace.model").default;
    const ws=await Workspace.create({name:"Market",slug:"market",status:"Active"});
    process.env.CUSTOMER_WORKSPACE_ID=ws.id;
    const manager="review@example.test";
    await User.create({name:"Reviewer",role:"Admin",email:manager,passwordHash,workspaceId:ws.id});
    const email="owner@example.test", details={name:"Owner Example",company:"Example Offices",phone:"9999999999",registration:"TEST123456",email,password};
    async function call(path,body,token){
      return fetch(api+"/api/v1/"+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
    }
    const p=latest=await browser.newPage();
    p.setDefaultTimeout(15000);
    await p.goto(base+"/offices?landlord=1");
    await text(p,"Landlord application");
    for(const [k,v] of Object.entries(details))await p.fill("[name="+k+"]",v);
    await click(p,"Send verification code");
    await p.locator("[name=otp]").waitFor();
    const otp=inbox.get(email);
    assert.ok(otp);
    assert.equal((await call("auth/email-code",{email,purpose:"landlord"})).status,429);
    assert.equal((await call("auth/customers",{...details,otp})).status,400);
    assert.equal((await call("auth/landlords",{...details,otp:otp==="000000"?"111111":"000000"})).status,400);
    await p.fill("[name=otp]",otp);
    await click(p,"Verify and apply");
    await text(p,"Company verification · Pending");
    assert.equal((await call("auth/landlords",{...details,otp})).status,400);
    const token=await p.evaluate(()=>sessionStorage.getItem("tenant-workspace.access-token"));
    assert.equal((await call("listings",null,token)).status,403);
    assert.equal((await call("auth/reviews",null,token)).status,403);
    const a=latest=await browser.newPage();
    a.setDefaultTimeout(15000);
    await a.goto(base+"/login");
    await a.fill("[name=email]",manager);
    await a.fill("[name=password]",password);
    await a.click("button[type=submit]");
    await a.waitForURL("**/admin/dashboard");
    await a.goto(base+"/users");
    await a.locator('select[name=state]').selectOption("Rejected");
    await a.fill("[name=note]","Correct registration");
    await click(a,"Save decision");
    await text(a,"Decision saved for Example Offices");
    await p.reload();
    await text(p,"Company verification · Rejected");
    await p.fill("[name=registration]","TEST123457");
    await click(p,"Submit for review");
    await text(p,"Company verification · Pending");
    await a.reload();
    await a.locator('select[name=state]').selectOption("Approved");
    await a.fill("[name=note]","Checked records");
    await click(a,"Save decision");
    await text(a,"Decision saved for Example Offices");
    assert.equal((await call("listings",null,token)).status,200);
    latest=p;
    await p.reload();
    await text(p,"Company verification · Approved");
    await p.fill("[name=current]",password);
    await p.fill("[name=password]",password+"z");
    await click(p,"Change password");
    await p.waitForURL("**/login");
    assert.equal((await call("listings",null,token)).status,401);
    assert.equal((await call("auth/login",{email,password})).status,401);
    assert.equal((await call("auth/login",{email,password:password+"z"})).status,200);
    console.log("OTP, cooldown, replay, role access, review, resubmission, password and revocation passed");
    return;
  }
  if(process.env.QA_MARKET){
    const Workspace=require("../apps/api/dist/modules/workspaces/workspace.model").default;
    const {Listing}=require("../apps/api/dist/modules/listings/listing.model");
    const ws=await Workspace.create({name:"Market",slug:"market",status:"Active"});
    process.env.CUSTOMER_WORKSPACE_ID=ws.id;
    const data={owner:(await User.findOne({role:"Landlord"})).id,title:"Market Tower",city:"Pune",area:1500,rent:50000,status:"Approved"};
    const photos=await Promise.all(["#117764","#917528"].map(async background=>{
      const image=await require("sharp")({create:{width:480,height:300,channels:3,background}}).jpeg().toBuffer();
      return {image,thumbnail:image};
    }));
    await Listing.create([{...data,workspaceId:ws.id,locality:"Baner",photos,pin:{lat:18.49975,lng:73.85746}},{...data,workspaceId:ws.id,title:"Garden House",city:"Mumbai",rent:67000},{...data,workspaceId:ws.id,title:"Lake Court",rent:48000,locality:"Kharadi"},{...data,title:"Private"},{...data,title:"Pending",status:"Pending",workspaceId:ws.id}]);
    const office=await Listing.findOne({title:"Market Tower",workspaceId:ws.id});
    await User.create({workspaceId:ws.id,name:"Test Agent",role:"Consultant",email:"agent2@example.test",passwordHash});
    await Slot.create({listing:office._id,owner:office.owner,start:new Date(Date.now()+2700000),workspaceId:ws.id});
    const p=latest=await browser.newPage();
    p.on("dialog",d=>d.accept());
    p.setDefaultTimeout(15000);
    await p.goto(base);
    await check(p,"signup");
    const email="new@example.test";
    for(const [k,v] of Object.entries({name:"New Customer",phone:"9999999999",company:"Example",email,password}))await p.fill("[name="+k+"]",v);
    await click(p,"Send verification code");
    await p.locator("[name=otp]").waitFor();
    assert.equal(await User.exists({email}),null);
    await p.fill("[name=otp]",inbox.get(email));
    await click(p,"Verify and explore");
    await text(p,"Market Tower");
    assert.equal(await p.locator("article").count(),3);
    const account=await User.findOne({email});
    assert.equal(account.role,"Tenant");
    assert.ok(account.emailVerifiedAt);
    assert.ok(await Client.exists({tenantUser:account.id,workspaceId:ws.id}));
    const token=await p.evaluate(()=>sessionStorage.getItem("tenant-workspace.access-token"));
    assert.equal((await fetch(api+"/api/v1/clients",{headers:{Authorization:"Bearer "+token}})).status,403);
    await p.getByLabel("Browse city").selectOption("Pune");
    await p.getByLabel("Browse locality").selectOption("Baner");
    assert.equal(await p.locator("article").count(),1);
    await p.context().grantPermissions(["geolocation"]);
    await p.context().setGeolocation({latitude:18.49975,longitude:73.85746});
    await p.getByLabel("Browse city").selectOption("");
    await p.locator("summary").first().click();
    await p.getByLabel("Distance to metro").selectOption("0.5");
    assert.equal(await p.locator("article").count(),1);
    await click(p,"Use my location");
    await p.getByLabel("Distance from me").selectOption("1");
    await p.getByLabel("Distance to metro").selectOption("");
    assert.equal(await p.locator("article").count(),1);
    assert.match(await p.locator('article a[href*="maps/dir"]').getAttribute("href"),/destination=18.49975,73.85746/);
    await click(p,"Next photo");
    await text(p,"2 / 2");
    await p.locator("article img").waitFor();
    await click(p,"Save office");
    await text(p,"Office saved.");
    await click(p,"Profile");
    await text(p,email);
    await click(p,"Saved offices · 1");
    assert.equal(await p.locator("article").count(),1);
    await click(p,"Browse all offices");
    await p.getByLabel("Search properties").fill("Pune");
    await check(p,"market");
    assert.equal(await p.locator("article").count(),2);
    await click(p,"Featured offices");
    await p.getByLabel("Compare",{exact:true}).first().check();
    await p.getByLabel("Compare",{exact:true}).last().check();
    await click(p,"Compare now");
    await text(p,"₹48,250");
    await check(p,"compare");
    await click(p,"For you");
    await p.getByLabel("Monthly limit").fill("49000");
    await text(p,"Lake Court");
    assert.equal(await p.locator("article").count(),1);
    await p.getByLabel("Search properties").fill("");
    await click(p,"Map search");
    await p.locator(".leaflet-marker-icon[title=Pune]").click();
    await p.getByLabel("Locality",{exact:true}).selectOption("Baner");
    await text(p,"Market Tower");
    assert.equal(await p.locator("article").count(),1);
    await check(p,"map");
    await p.locator('.leaflet-marker-icon[title="Market Tower"]').click();
    await p.locator(".leaflet-popup-content a").click();
    await p.getByText(/Swargate · Pune Metro/).first().waitFor();
    assert.match(await p.getByText("Walking route ↗").first().getAttribute("href"),/travelmode=walking/);
    const fakeDevice={endpoint:"https://fcm.googleapis.com/fcm/send/QA",keys:{
      auth:randomBytes(16).toString("base64url"),p256dh:apiRequire("web-push").generateVAPIDKeys().publicKey}};
    const device=await fetch(api+"/api/v1/listings/alerts/device",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(fakeDevice)});
    assert.equal(device.status,200);
    const registered=await require("mongoose").model("ListingDevice").findOne().lean();
    assert.equal(String(registered.workspaceId),ws.id,"device workspace");
    assert.equal(String(registered.recipient),account.id,"recipient");
    assert.equal(registered.version,0,"device version");
    assert.equal((await User.findById(account.id).select("_id +tokenVersion").lean()).tokenVersion,0,"user version");
    await p.locator("#book-visit button").filter({hasText:"IST"}).first().click();
    await p.getByText(/Visit confirmed for/).waitFor();
    assert.ok(pushes.some(x=>x.href==="/enquiries"));
    await p.getByRole("button",{name:/Notifications/}).click();
    await p.getByText(/Within 1h/).first().waitFor();
    await click(p,"Mark all read");
    await p.getByRole("button",{name:"Notifications · 0 unread",includeHidden:true}).waitFor({state:"attached"});
    await check(p,"notifications");
    await click(p,"Close notifications");
    await p.goto(base+"/customers");
    await click(p,"Sign out");
    await p.waitForURL("**/offices?login=1");
    await p.fill("[name=email]",email);
    await p.fill("[name=password]",password);
    await click(p,"Log in");
    await text(p,"Market Tower");
    assert.deepEqual(errors,[]);
    console.log("Customer registration, CRM, isolation and login passed");
    return;
  }
  const owner=await login("Landlord","My properties");
  await click(owner,"Add property");
  for(const [name,value] of Object.entries({title:"Riverside Tower",city:"Pune",rent:"80000",area:"1800",locality:"Baner"}))
    await owner.fill("[name="+name+"]",value);
  await check(owner,"editor");
  await owner.locator('[aria-label="Office location map"].leaflet-container').click({position:{x:120,y:120}});
  assert.ok(await owner.inputValue("[name=lat]"));
  await owner.fill("[name=lat]","18.49975");
  await owner.fill("[name=lng]","73.85746");
  await click(owner,"Submit for review");
  await text(owner,"Submitted for review.");
  await owner.getByText(/Details & manage photos/).click();
  await owner.locator("input[type=file]").setInputFiles(await Promise.all(["blue","green"].map(async color=>({
    name:color+".png",mimeType:"image/png",buffer:await require("sharp")({create:{width:600,height:360,channels:3,background:color}}).png().toBuffer()
  }))));
  await click(owner,"Upload for review");
  await text(owner,"Photos saved. Awaiting review.");
  await click(owner,"Next");
  await owner.getByAltText("Riverside Tower · photo 2").waitFor();
  await check(owner,"gallery");
  const admin=await login("Admin","Listing reviews",1366);
  await owner.goto(base+"/landlord/dashboard");
  await owner.getByText("Identity & ownership review").first().click();
  await admin.getByText("Identity & ownership review").first().click();
  for(const kind of ["identity","ownership"]){
    const title=kind==="identity"?"Landlord identity":"Property ownership";
    await owner.getByLabel(title+" image").setInputFiles({name:"proof.png",mimeType:"image/png",
      buffer:await require("sharp")({create:{width:600,height:360,channels:3,background:"blue"}}).png().toBuffer()});
    await click(owner,"Submit "+kind);
    await text(owner,title+" · Pending");
    await admin.reload();
    await admin.getByText("Identity & ownership review").first().click();
    await click(admin,"Inspect "+kind);
    await click(admin,"Verify "+kind);
    await text(admin,title+" · Approved");
  }
  await click(admin,"Approve");
  await text(admin,"Listing approved.");
  await check(admin,"admin");
  const tenant=await login("Tenant","Find your next office");
  await tenant.locator("summary").first().click();
  await tenant.getByLabel("Max rent (₹)").fill("79000");
  await text(tenant,"No properties match this view.");
  await click(tenant,"Reset filters");
  await check(tenant,"client");
  await click(tenant,"Save office");
  await text(tenant,"Office saved.");
  await tenant.getByText("Negotiate rent",{exact:true}).first().click();
  const price=tenant.getByLabel("Monthly offer in rupees");
  await price.fill("77199");
  if(await tenant.getByRole("button",{name:"Make offer"}).isEnabled()) throw Error("Underpriced offer");
  await price.fill("77200");
  await click(tenant,"Make offer");
  await text(tenant,"Your offer · ₹77,200");
  await check(tenant,"customer-chat");
  await owner.goto(base+"/rent-chat");
  await click(owner,"Accept");
  await text(owner,"Agreed in principle · ₹77,200 per month");
  await tenant.reload();
  await text(tenant,"Agreed in principle · ₹77,200 per month");
  await tenant.goto(base+"/customers");
  await click(tenant,"Unsave");
  await text(tenant,"Removed from saved offices.");
  await click(tenant,"Send enquiry");
  await text(tenant,"Enquiry sent to Ricozz.");
  await board(admin);
  await admin.getByLabel("CRM consultant").selectOption({label:"Consultant Demo"});
  await click(admin,"Assign client");
  await text(admin,"CRM consultant assigned.");
  await check(admin,"assignment");
  await board(owner);
  await owner.fill("[name=date]",new Date(Date.now()+172800000).toISOString().slice(0,10));
  await click(owner,"Add availability");
  await text(owner,"Availability published.");
  await check(owner,"availability");
  await board(tenant);
  await click(tenant,"Book visit");
  await text(tenant,"Visit scheduled.");
  const download=tenant.waitForEvent("download");
  await click(tenant,"Add to calendar");
  const event=require("fs").readFileSync(await (await download).path(),"utf8");
  assert.ok(event.includes("TRIGGER:-PT24H")&&event.includes("TRIGGER:-PT1H"));
  await Slot.updateOne({state:"Scheduled"},{$set:{start:new Date(Date.now()-7200000)}});
  const agent=await login("Consultant","Assigned enquiries",1366);
  await agent.getByText("Loading workspace records…").waitFor({state:"hidden"});
  await check(agent,"operations");
  await agent.setViewportSize({width:320,height:844});
  await agent.getByRole("button",{name:"Sign out"}).waitFor();
  await board(agent);
  await click(agent,"Mark contacted");
  await text(agent,"Marked as contacted.");
  await click(agent,"Mark completed");
  await text(agent,"Visit completed.");
  await board(tenant);
  await tenant.selectOption("[name=rating]","5");
  await tenant.fill("[name=feedback]","Great location");
  await check(tenant,"feedback");
  await click(tenant,"Submit feedback");
  await text(tenant,"Feedback submitted.");
  await board(admin);
  await text(admin,"5/5 · Great location");
  await admin.getByText(/Pilot Company/).first().click();
  await text(admin,"Client Details");
  const colors=await admin.getByRole("dialog").evaluate(dialog=>[getComputedStyle(dialog).backgroundColor,getComputedStyle(dialog.querySelector("strong")).color]);
  console.log("CRM dialog background and text",colors);
  assert.notEqual(colors[0],"rgb(21, 31, 46)");
  await check(admin,"crm");
  await board(owner);
  assert.equal(await owner.getByText(/Great location/).count(),0);
  await click(owner,"Sign out");
  await owner.waitForURL("**/login");
  assert.deepEqual(errors,[]);
}
run().catch(async e=>{
  console.error(e.message,errors);
  if(latest) console.error(latest.url(),(await latest.locator("body").innerText().catch(()=>"")).slice(-420));
  process.exitCode=1;
}).finally(async()=>{
  await browser?.close(); server?.close(); web?.close();
  await next?.close(); await require("mongoose").disconnect(); await db?.stop();
  process.exit(process.exitCode||0);
});
