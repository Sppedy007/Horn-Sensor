const {test} = require("node:test");
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const path = require("node:path");
const {setTimeout: delay} = require("node:timers/promises");

test("demo waits for login, shares one drive across sessions, archives on stop and replays", {timeout:20000}, async t => {
  const child = spawn(process.execPath, ["demo.js","london"], {
    cwd:path.join(__dirname,".."), env:{...process.env,DEMO_PORT:"0",OVERPASS_URL:"http://127.0.0.1:1"},stdio:["ignore","pipe","pipe"]
  });
  const closed = once(child,"close");
  t.after(async()=>{child.kill();await closed;});
  let log="";
  child.stdout.on("data",chunk=>{log+=chunk;});
  async function until(check) {
    for(let i=0;i<150;i++){
      const result=await check();
      if(result)return result;
      await delay(30);
    }
    assert.fail("Timed out waiting for demo state");
  }
  const password = await until(()=>log.match(/Password: (\S+)\n/)?.[1]);
  const port = log.match(/localhost:(\d+)/)[1];
  const base="http://127.0.0.1:"+port;
  const arduinoId="DEMO-SENSOR";
  function request(endpoint, body,token) {
    return fetch(base+endpoint,{
      method:body?"POST":"GET",
      headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
      body:body?JSON.stringify(body):undefined
    });
  }
  await request("/");
  assert.equal((await request("/api/users/login",{arduinoId,password:"incorrect-password"})).status,401);
  assert.equal((await request("/api/demo/replay",{})).status,401);
  await delay(700);
  assert.ok(!log.includes("Simulating"));
  async function login(){return (await (await request("/api/users/login",{arduinoId,password})).json()).token;}
  const [token]=await Promise.all([login(),login()]);
  const dashboard=async()=> (await request("/api/users/"+arduinoId+"/dashboard",null,token)).json();
  const history=async()=> (await request("/api/users/"+arduinoId+"/history",null,token)).json();
  const trip=await until(async()=>{const {activeTrip}=await dashboard();return activeTrip?.path.length && activeTrip;});
  assert.equal((await dashboard()).demo.city,"london");
  assert.ok(Math.abs(trip.path[0].lat - 51.51) < 0.04);
  assert.ok(Math.abs(trip.path[0].lng + 0.12) < 0.05);
  assert.equal((await history()).length,0);
  await request("/api/demo/replay",{},token);
  assert.equal((await dashboard()).activeTrip.id,trip.id);
  await request("/api/trips/end",{arduinoId},token);
  await delay(650);
  assert.equal((await dashboard()).activeTrip,null);
  assert.equal((await dashboard()).demo.state,"finished");
  assert.equal((await history())[0].id,trip.id);
  await Promise.all([request("/api/demo/replay",{},token),request("/api/demo/replay",{},token)]);
  await until(async()=>{const current=(await dashboard()).activeTrip;return current && current.id!==trip.id;});
  await until(()=>log.split("Simulating london").length===3);
});
