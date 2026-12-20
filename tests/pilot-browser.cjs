// Run on a local production build targeting http://localhost:5000/api/v1.
const {chromium}=require("playwright-core");
const {MongoMemoryServer}=require("mongodb-memory-server-core");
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
  db=process.env.QA_MARKET ? await require("mongodb-memory-server-core").MongoMemoryReplSet.create({replSet:{count:1}}) : await MongoMemoryServer.create();
  Object.assign(process.env,{NODE_ENV:"production",CLIENT_ORIGIN:base,DEV_EMAIL_CAPTURE:"false",
    MONGODB_URI:db.getUri("browser_test"),JWT_SECRET:randomBytes(48).toString("hex")});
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
    await Listing.create([{...data,workspaceId:ws.id,locality:"Baner",photos},{...data,workspaceId:ws.id,title:"Garden House",city:"Mumbai",rent:67000},{...data,workspaceId:ws.id,title:"Lake Court",rent:48000,locality:"Kharadi"},{...data,title:"Private"},{...data,title:"Pending",status:"Pending",workspaceId:ws.id}]);
    const p=latest=await browser.newPage();
    p.setDefaultTimeout(12000);
    await p.goto(base);
    await check(p,"signup");
    const email="new@example.test";
    for(const [k,v] of Object.entries({name:"New Customer",phone:"9999999999",company:"Example",email,password}))await p.fill("[name="+k+"]",v);
    await click(p,"Sign up and explore");
    await text(p,"Market Tower");
    assert.equal(await p.locator("article").count(),3);
    const account=await User.findOne({email});
    assert.equal(account.role,"Tenant");
    assert.ok(await Client.exists({tenantUser:account.id,workspaceId:ws.id}));
    const token=await p.evaluate(()=>sessionStorage.getItem("tenant-workspace.access-token"));
    assert.equal((await fetch(api+"/api/v1/clients",{headers:{Authorization:"Bearer "+token}})).status,403);
    await p.getByLabel("Browse city").selectOption("Pune");
    await p.getByLabel("Browse locality").selectOption("Baner");
    assert.equal(await p.locator("article").count(),1);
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
