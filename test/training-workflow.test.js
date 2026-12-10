const test=require('node:test'),assert=require('node:assert/strict');
const t=require('../src/services/training-workflows');
test('monthly 31st rolls to end of short months without drifting',()=>{
 assert.equal(t.cycleDate('2026-01-31','monthly','2026-02-28'),'2026-02-28');
 assert.equal(t.cycleDate('2026-01-31','monthly','2026-03-02'),'2026-02-28');
 assert.equal(t.cycleDate('2026-01-31','monthly','2026-03-31'),'2026-03-31');
});
test('quarterly, annual and one-time dates are repeatable',()=>{
 assert.equal(t.cycleDate('2026-01-15','quarterly','2026-07-14'),'2026-04-15');
 assert.equal(t.cycleDate('2026-01-15','quarterly','2026-07-15'),'2026-07-15');
 assert.equal(t.cycleDate('2026-11-01','annual','2026-12-15'),'2026-11-01');
 assert.equal(t.cycleDate('2027-01-01','once','2026-12-15'),null);
 assert.equal(t.withDays('2026-12-27',10),'2027-01-06');
});
test('invalid recurrence dates are rejected',()=>{
 assert.throws(()=>t.cycleDate('2026-02-30','monthly'));
 assert.throws(()=>t.cycleDate('2026-01-01','invalid-frequency'));
 assert.equal(t.cycleDate('2026-12-01','weekly','2026-12-16'),'2026-12-15');
 assert.equal(t.cycleDate('2026-12-01','fortnightly','2026-12-16'),'2026-12-15');
});

test('PostgreSQL Date objects are accepted as recurrence dates',()=>{
 assert.equal(t.cycleDate(new Date('2026-01-31T00:00:00.000Z'),'monthly','2026-02-28'),'2026-02-28');
});

test('recurrence uses organization timezone instead of UTC date',()=>{
 const instant=new Date('2026-12-10T20:45:00Z');
 assert.equal(t.dateAtZone('Asia/Kolkata',instant),'2026-12-11');
 assert.equal(t.dateAtZone('UTC',instant),'2026-12-10');
});
