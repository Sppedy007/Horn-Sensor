process.env.DB_PATH=':memory:';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const db=require('../db');
const {loadRoute}=require('../../simulationRoute');
const {server}=require('../server');
const {provision}=require('../credentials');

test('separate owners can register matching regional plates and record trips worldwide',async t=>{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const send=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  for(const region of ['london','tokyo','nairobi','sydney','bogota']){
    const {deviceKey,pairingCode}=provision(region);
    const paired=await send('/api/users/register',{arduinoId:region,pairingCode,numberPlate:'1',phoneNumber:'+44 (20) 7123-4567',password:'sample-password'});
    assert.equal(paired.status,200);
    const {token}=await paired.json();
    const point=loadRoute(region).points[0];
    assert.equal((await send('/api/location',{arduinoId:region,eventId:'first',...point},{'X-Device-Key':deviceKey})).status,200);
    const dashboard=await (await fetch(base+'/api/users/'+region+'/dashboard',{headers:{Authorization:'Bearer '+token}})).json();
    assert.equal(dashboard.activeTrip.path[0].lat,point.lat);
    assert.equal(dashboard.activeTrip.path[0].lng,point.lng);
  }
  assert.equal(db.get('SELECT count(*) AS n FROM trips').n,5);
});
