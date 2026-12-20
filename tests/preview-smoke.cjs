// Public, read-only checks against a preview with synthetic staging data.
const assert = require("node:assert/strict");
async function verify(webOrigin,apiOrigin) {
  for(const origin of [webOrigin,apiOrigin]) {
    const url=new URL(origin);
    assert.equal(url.origin,origin,"Use an origin without a path or trailing slash");
    assert.ok(url.protocol==="https:" || url.hostname==="localhost","Use HTTPS for hosted previews");
  }
  const get=(url,headers={})=>fetch(url,{headers,redirect:"error",signal:AbortSignal.timeout(30000)});
  const login=await get(webOrigin+"/login");
  assert.equal(login.status,200);
  assert.match(await login.text(),/Welcome back/);
  const protectedRoute=await get(apiOrigin+"/api/v1/listings",{Origin:webOrigin});
  assert.equal(protectedRoute.status,401,"Expected a configured API that requires sign-in");
  assert.equal(protectedRoute.headers.get("access-control-allow-origin"),webOrigin);
  const health=await get(apiOrigin+"/api/v1/health");
  assert.equal(health.status,200);
  assert.equal((await health.json()).data.api,"healthy");
  console.log("Login, API health, origin and sign-in checks passed.");
}
module.exports=verify;
if(require.main===module) verify(...process.argv.slice(2)).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
