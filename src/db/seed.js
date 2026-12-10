const bcrypt = require('bcryptjs');
const pool = require('./pool');

const CYCLE_CURRENT = 'Q3 FY26';
const CYCLE_PREV = 'Q2 FY26';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20260714);
const pick = arr => arr[Math.floor(rng() * arr.length)];
const ri = (min, max) => Math.floor(rng() * (max - min + 1)) + min;

const FIRST_NAMES = ["Aarav","Vivaan","Aditya","Vihaan","Arjun","Sai","Reyansh","Ayaan","Krishna","Ishaan",
"Rohan","Karthik","Nikhil","Varun","Siddharth","Aditi","Ananya","Diya","Ishita","Kavya",
"Meera","Priya","Riya","Sanya","Tanya","Neha","Pooja","Shreya","Anjali","Divya",
"Rahul","Amit","Suresh","Ramesh","Deepak","Manoj","Vikram","Sanjay","Ajay","Vinod",
"Kiran","Lakshmi","Sunita","Geeta","Rekha","Nisha","Preeti","Swati","Kritika","Harsha"];
const LAST_NAMES = ["Sharma","Verma","Iyer","Nair","Reddy","Rao","Gupta","Menon","Pillai","Kulkarni",
"Patel","Shah","Joshi","Mehta","Chatterjee","Banerjee","Das","Bose","Naidu","Krishnan",
"Agarwal","Bhatt","Desai","Kapoor","Malhotra","Chauhan","Yadav","Singh","Thakur","Pandey"];
const CITIES = ["Hyderabad","Bengaluru","Pune","Ahmedabad","Jaipur","Lucknow","Chennai","Nagpur"];

const DEPARTMENTS = [
  { id: 'SCP', name: 'Sales & Channel Partners', target: 30, orgOkr: ['O4', 'O1'] },
  { id: 'VOP', name: 'Vendor Operations', target: 25, orgOkr: ['O1', 'O2'] },
  { id: 'CRF', name: 'Credit & Financing', target: 20, orgOkr: ['O3'] },
  { id: 'INX', name: 'Installation & Execution', target: 35, orgOkr: ['O2'] },
  { id: 'CSX', name: 'Customer Success', target: 20, orgOkr: ['O4', 'O3'] },
  { id: 'TEC', name: 'Technology', target: 12, orgOkr: ['O5'] },
  { id: 'HRF', name: 'HR & Finance', target: 7, orgOkr: ['O5', 'O3'] },
];
const ORG_OKRS = [
  { id: 'O1', title: 'Scale the vendor & channel partner network nationally', weight: 25 },
  { id: 'O2', title: 'Improve execution speed — dispatch & installation SLA', weight: 25 },
  { id: 'O3', title: 'Strengthen financing & subsidy turnaround', weight: 20 },
  { id: 'O4', title: 'Grow channel partner & homeowner revenue', weight: 20 },
  { id: 'O5', title: 'Build platform, data & AI capabilities', weight: 10 },
];
const DEPT_OKRS = [
  { id: 'D-SCP-1', dept: 'SCP', orgOkr: 'O4', title: 'Onboard 500 new active channel partners', weight: 60 },
  { id: 'D-SCP-2', dept: 'SCP', orgOkr: 'O1', title: 'Expand active presence into 10 new cities', weight: 40 },
  { id: 'D-VOP-1', dept: 'VOP', orgOkr: 'O1', title: 'Onboard & certify 300 vetted vendors', weight: 50 },
  { id: 'D-VOP-2', dept: 'VOP', orgOkr: 'O2', title: 'Achieve 90% vendor SLA adherence', weight: 50 },
  { id: 'D-CRF-1', dept: 'CRF', orgOkr: 'O3', title: 'Cut subsidy disbursement TAT to under 30 days', weight: 60 },
  { id: 'D-CRF-2', dept: 'CRF', orgOkr: 'O3', title: 'Raise financing approval rate to 85%', weight: 40 },
  { id: 'D-INX-1', dept: 'INX', orgOkr: 'O2', title: 'Hit 48-hr install target on 80% of orders', weight: 50 },
  { id: 'D-INX-2', dept: 'INX', orgOkr: 'O2', title: 'Hit 24-hr dispatch target on 75% of orders', weight: 50 },
  { id: 'D-CSX-1', dept: 'CSX', orgOkr: 'O4', title: 'Maintain homeowner NPS above 65', weight: 50 },
  { id: 'D-CSX-2', dept: 'CSX', orgOkr: 'O3', title: 'Cut net-metering delay complaints by 40%', weight: 50 },
  { id: 'D-TEC-1', dept: 'TEC', orgOkr: 'O5', title: 'Ship AI-powered lead scoring v2', weight: 50 },
  { id: 'D-TEC-2', dept: 'TEC', orgOkr: 'O5', title: 'Hold platform uptime at 99.5%', weight: 50 },
  { id: 'D-HRF-1', dept: 'HRF', orgOkr: 'O5', title: 'Keep annual attrition below 12%', weight: 50 },
  { id: 'D-HRF-2', dept: 'HRF', orgOkr: 'O3', title: 'Close monthly books within 5 working days', weight: 50 },
];
const KPI_TEMPLATES = {
  SCP: [{ t: 'New channel partners onboarded', u: 'count', target: 12, w: 40 }, { t: 'Leads converted to orders', u: '%', target: 22, w: 30 }, { t: 'Partner training sessions run', u: 'count', target: 4, w: 30 }],
  VOP: [{ t: 'Vendors onboarded & certified', u: 'count', target: 6, w: 35 }, { t: 'Vendor SLA adherence', u: '%', target: 90, w: 40 }, { t: 'Quality audit score', u: '%', target: 92, w: 25 }],
  CRF: [{ t: 'Subsidy/loan files processed', u: 'count', target: 25, w: 35 }, { t: 'Approval TAT', u: 'days', target: 20, w: 35, lowerBetter: true }, { t: 'Approval rate', u: '%', target: 85, w: 30 }],
  INX: [{ t: 'Installations completed', u: 'count', target: 10, w: 40 }, { t: 'On-time dispatch rate', u: '%', target: 80, w: 30 }, { t: 'Installation quality score', u: '%', target: 95, w: 30 }],
  CSX: [{ t: 'Homeowner NPS', u: 'score', target: 65, w: 40 }, { t: 'Net-metering cases resolved', u: 'count', target: 15, w: 30 }, { t: 'Complaint resolution TAT', u: 'days', target: 5, w: 30, lowerBetter: true }],
  TEC: [{ t: 'Sprint delivery rate', u: '%', target: 90, w: 40 }, { t: 'Production bugs resolved', u: 'count', target: 20, w: 30 }, { t: 'System uptime', u: '%', target: 99.5, w: 30 }],
  HRF: [{ t: 'Attrition rate', u: '%', target: 12, w: 35, lowerBetter: true }, { t: 'Hiring TAT', u: 'days', target: 25, w: 30, lowerBetter: true }, { t: 'Books closure TAT', u: 'days', target: 5, w: 35, lowerBetter: true }],
};
const DESIGNATIONS = { employee: ['Associate', 'Executive', 'Senior Executive', 'Analyst'], manager: ['Department Head', 'Team Lead'] };
const DEFAULT_PASSWORD = process.env.SEED_DEMO_PASSWORD;

function achievementPct(k) {
  const pct = k.lowerBetter ? (k.target / Math.max(k.actual, 0.01)) * 100 : (k.actual / k.target) * 100;
  return Math.max(0, Math.round(pct));
}
function weightedScorePct(kpis) {
  if (!kpis.length) return 0;
  const total = kpis.reduce((s, k) => s + (k.weight / 100) * Math.min(achievementPct(k), 150), 0);
  return Math.round(total);
}
function suggestedRating(pct) { if (pct >= 110) return 5; if (pct >= 95) return 4; if (pct >= 80) return 3; if (pct >= 60) return 2; return 1; }

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is forbidden in production');
  if (!DEFAULT_PASSWORD || DEFAULT_PASSWORD.length < 12) throw new Error('Set SEED_DEMO_PASSWORD (12+ characters) to generate sample employees');
  const client = await pool.connect();
  try {
    const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);

    console.log('Seeding departments...');
    for (const d of DEPARTMENTS) {
      await client.query(
        `INSERT INTO departments (id, name, org_okr_ids) VALUES ($1,$2,$3)
         ON CONFLICT (id) DO UPDATE SET name=$2, org_okr_ids=$3`,
        [d.id, d.name, d.orgOkr]
      );
    }
    await client.query(
      `INSERT INTO departments (id, name, org_okr_ids) VALUES ('EXEC','Executive','{}')
       ON CONFLICT (id) DO NOTHING`
    );

    console.log('Seeding employees (Employee Master)...');
    const employees = [{
      id: 'E0', code: 'RNG-1000', name: 'Admin CEO', dept: 'EXEC', role: 'ceo',
      email: 'admin@pms-demo.example', phone: '+91 90000 10000', designation: 'Founder & CEO',
      location: 'Hyderabad', joinDate: '2021-01-05', employmentType: 'Full-time', isHRAdmin: true
    }];
    let n = 1001;
    DEPARTMENTS.forEach(d => {
      for (let i = 0; i < d.target; i++) {
        const role = i === 0 ? 'manager' : 'employee';
        const name = pick(FIRST_NAMES) + ' ' + pick(LAST_NAMES);
        employees.push({
          id: 'E' + n, code: 'RNG-' + n, name, dept: d.id, role,
          designation: pick(DESIGNATIONS[role]),
          email: name.toLowerCase().replace(/\s+/g, '.') + n + '@rengy.in',
          phone: '+91 9' + ri(100000000, 999999999).toString().slice(0, 8),
          location: pick(CITIES),
          joinDate: '20' + ri(21, 26) + '-' + String(ri(1, 12)).padStart(2, '0') + '-' + String(ri(1, 28)).padStart(2, '0'),
          employmentType: rng() > 0.9 ? 'Contract' : 'Full-time',
          isHRAdmin: false
        });
        n++;
      }
    });
    const hrHead = employees.find(e => e.dept === 'HRF' && e.role === 'manager');
    if (hrHead) hrHead.isHRAdmin = true;

    // Insert employees first without manager_id (self-reference resolved after)
    for (const e of employees) {
      await client.query(
        `INSERT INTO employees (id, code, name, email, phone, password_hash, dept_id, role, is_hr_admin, designation, location, join_date, employment_type, password_reset_required)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [e.id, e.code, e.name, e.email, e.phone, passwordHash, e.dept, e.role, e.isHRAdmin, e.designation, e.location, e.joinDate, e.employmentType, process.env.NODE_ENV!=='test']
      );
    }
    // Wire up manager_id and department head_id
    for (const d of DEPARTMENTS) {
      const head = employees.find(e => e.dept === d.id && e.role === 'manager');
      if (head) {
        await client.query(`UPDATE departments SET head_id=$1 WHERE id=$2`, [head.id, d.id]);
        await client.query(`UPDATE employees SET manager_id=$1 WHERE dept_id=$2 AND id<>$1`, [head.id, d.id]);
      }
    }

    console.log('Seeding org OKRs, dept OKRs, KPI templates...');
    for (const o of ORG_OKRS) {
      await client.query(
        `INSERT INTO org_okrs (id, title, weight, cycle) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [o.id, o.title, o.weight, CYCLE_CURRENT]
      );
    }
    for (const d of DEPT_OKRS) {
      await client.query(
        `INSERT INTO dept_okrs (id, dept_id, org_okr_id, title, weight, cycle) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [d.id, d.dept, d.orgOkr, d.title, d.weight, CYCLE_CURRENT]
      );
    }

    console.log('Generating current-cycle KPIs for every employee...');
    const empKpiMap = {};
    for (const e of employees.filter(e => e.dept !== 'EXEC')) {
      const kpis = [];
      for (const k of KPI_TEMPLATES[e.dept]) {
        const variance = k.lowerBetter ? (1 - 0.25 + rng() * 0.5) : (0.65 + rng() * 0.65);
        let actual = Math.round(k.target * variance * 100) / 100;
        if (k.u === '%' && !k.lowerBetter) actual = Math.min(actual, 100);
        const res = await client.query(
          `INSERT INTO kpis (employee_id, dept_id, title, unit, target, actual, weight, lower_better, cycle)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (employee_id, title, cycle) DO NOTHING RETURNING id`,
          [e.id, e.dept, k.t, k.u, k.target, actual, k.w, !!k.lowerBetter, CYCLE_CURRENT]
        );
        kpis.push({ ...k, actual, lowerBetter: !!k.lowerBetter, weight: k.w });
      }
      empKpiMap[e.id] = kpis;
    }

    console.log('Generating previous-cycle completed ratings...');
    for (const e of employees.filter(e => e.dept !== 'EXEC')) {
      const empKpis = KPI_TEMPLATES[e.dept].map(k => {
        const variance = k.lowerBetter ? (1 - 0.3 + rng() * 0.6) : (0.6 + rng() * 0.7);
        return { ...k, actual: Math.round(k.target * variance * 100) / 100, lowerBetter: !!k.lowerBetter, weight: k.w };
      });
      const pct = weightedScorePct(empKpis);
      const self = Math.min(5, Math.max(1, suggestedRating(pct) + (rng() > 0.7 ? 1 : 0)));
      const mgr = Math.min(5, Math.max(1, suggestedRating(pct) + (rng() > 0.8 ? -1 : 0)));
      const final = Math.round((self * 0.4 + mgr * 0.6) * 10) / 10;
      await client.query(
        `INSERT INTO ratings (employee_id, cycle, kpi_achievement, self_score, self_notes, manager_score, manager_notes, final_score, status, submitted_self_at, submitted_manager_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'completed',$9,$10)
         ON CONFLICT (employee_id, cycle) DO NOTHING`,
        [e.id, CYCLE_PREV, pct, self,
          'Closed out the quarter focused on core targets; solid execution overall with room to sharpen a couple of metrics.',
          mgr, 'Consistent contributor this quarter. Encourage continued focus on the lagging KPI next cycle.',
          final, '2026-04-28', '2026-05-03']
      );
    }

    console.log('Seeding cycles...');
    await client.query(
      `INSERT INTO cycles (id, name, status, start_date, end_date) VALUES
       ('C1', $1, 'closed', '2026-04-01', '2026-06-30'),
       ('C2', $2, 'open', '2026-07-01', '2026-09-30')
       ON CONFLICT (id) DO NOTHING`,
      [CYCLE_PREV, CYCLE_CURRENT]
    );

    console.log('Seeding sample recognition...');
    const existingRecog = (await client.query(`SELECT count(*)::int AS c FROM recognition`)).rows[0].c;
    if (existingRecog === 0) {
      const inx = employees.find(e => e.dept === 'INX' && e.role === 'employee');
      const scp = employees.find(e => e.dept === 'SCP' && e.role === 'employee');
      const tec = employees.find(e => e.dept === 'TEC' && e.role === 'manager');
      if (inx) await client.query(`INSERT INTO recognition (employee_id, type, title, message, issued_by) VALUES ($1,'kudos','Fastest installation this month','Closed a tricky rooftop install two days ahead of schedule.','Admin CEO')`, [inx.id]);
      if (scp) await client.query(`INSERT INTO recognition (employee_id, type, title, message, issued_by, file_name) VALUES ($1,'appreciation','Appreciation email from a channel partner','Partner praised the onboarding support and training quality.','Regional Partner','appreciation-email.txt')`, [scp.id]);
      if (tec) await client.query(`INSERT INTO recognition (employee_id, type, title, message, issued_by, file_name) VALUES ($1,'certification','AWS Certified Solutions Architect','Renewed certification, relevant to the platform reliability OKR.','Self','aws-cert.pdf')`, [tec.id]);
    } else {
      console.log('Recognition already has data — skipping sample rows.');
    }

    console.log(`Done. Seeded ${employees.length} employees (Employee Master), 7 departments, 5 org OKRs, ${DEPT_OKRS.length} dept OKRs, KPIs for ${CYCLE_CURRENT}, and completed ratings for ${CYCLE_PREV}.`);
    console.log(`Default login password for every seeded account: ${DEFAULT_PASSWORD}`);
  } finally {
    client.release();
  }
}

module.exports = seed;

// Only run + exit the process when invoked directly (`node src/db/seed.js`),
// not when imported by the server (e.g. the one-time /api/setup route).
if (require.main === module) {
  seed().then(() => pool.end()).catch(err => { console.error(err); process.exit(1); });
}
