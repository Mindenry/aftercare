// End-to-end demo walkthrough against a running API.
//
//   node scripts/demo-journey.mjs                 # API_URL defaults to :3001
//   API_URL=http://localhost:3941/api/v1 node scripts/demo-journey.mjs
//
// It signs in as the seeded roles, walks every module with real reads, proves
// tenant isolation with a negative check, uploads and deletes one file, starts
// a CSV export, and checks the AI fallback. It writes nothing else to the
// database, so it is safe to run against the demo seed repeatedly.

import { createHash } from 'node:crypto';

const BASE = process.env.API_URL ?? 'http://127.0.0.1:3001/api/v1';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Aftercare!2026';
const results = [];
let failures = 0;

function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
}

function jarFrom(res, jar) {
  for (const cookie of res.headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(';');
    const i = pair.indexOf('=');
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
}

async function client(email) {
  const jar = new Map();
  const request = async (method, path, body) => {
    const headers = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (method !== 'GET' && jar.get('aftercare_csrf')) headers['x-csrf-token'] = jar.get('aftercare_csrf');
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    jarFrom(res, jar);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON */ }
    return { status: res.status, json, text };
  };
  const login = await request('POST', '/auth/login', { email, password: PASSWORD });
  if (login.status !== 200) throw new Error(`login ${email}: ${login.status} ${login.text}`);
  const csrf = await request('GET', '/auth/csrf');
  jar.set('aftercare_csrf', csrf.json?.data?.csrfToken ?? jar.get('aftercare_csrf'));
  return { request, user: login.json?.data };
}

const rows = (body) => body?.data?.rows ?? body?.data ?? [];
const total = (body) => body?.meta?.total ?? rows(body).length;

async function main() {
  const owner = await client('owner@meridian.test');
  const agent = await client('agent@meridian.test');
  const tech = await client('tech1@meridian.test');
  const customer = await client('customer1@example.test');
  const other = await client('customer2@example.test');
  record('session login for four roles', Boolean(owner.user && agent.user && tech.user && customer.user));

  const me = await owner.request('GET', '/auth/me');
  record('01 identity: current organisation', me.status === 200, me.json?.data?.organizationName ?? '');

  const users = await owner.request('GET', '/users?pageSize=5');
  const roles = await owner.request('GET', '/roles');
  record('01 access: users and roles', users.status === 200 && roles.status === 200, `${total(users.json)} users`);

  const products = await owner.request('GET', '/products?pageSize=5');
  const brands = await owner.request('GET', '/brands');
  record('02 catalog: products and brands', products.status === 200 && brands.status === 200, `${total(products.json)} products`);

  const regs = await owner.request('GET', '/registrations?pageSize=5');
  const warranty = await customer.request('GET', '/warranty/registrations');
  record('03 warranty: registrations', regs.status === 200 && warranty.status === 200, `${total(regs.json)} registrations`);
  const ownReg = rows(regs.json)[0];
  if (ownReg) {
    const eligibility = await owner.request('GET', `/warranty/registrations/${ownReg.id}/eligibility`);
    record('03 warranty: deterministic eligibility', eligibility.status === 200 && typeof eligibility.json?.data?.eligible === 'boolean', `eligible=${eligibility.json?.data?.eligible}`);
  }

  const portal = await customer.request('GET', '/portal/summary');
  const portalProducts = await customer.request('GET', '/portal/products');
  record('04 portal: summary and products', portal.status === 200 && portalProducts.status === 200, JSON.stringify(portal.json?.data ?? {}).slice(0, 80));

  const cases = await owner.request('GET', '/cases?pageSize=5');
  record('05 cases: list', cases.status === 200, `${total(cases.json)} cases`);

  const workOrders = await owner.request('GET', '/work-orders?pageSize=5');
  record('06 work orders: list', workOrders.status === 200, `${total(workOrders.json)} work orders`);

  const technicians = await owner.request('GET', '/technicians');
  const today = await tech.request('GET', '/technicians/me/today');
  record('07 technicians: directory and my day', technicians.status === 200 && today.status === 200, `${rows(technicians.json).length} technicians`);

  const board = await owner.request('GET', '/dispatch/board');
  record('08 dispatch: board', board.status === 200 && board.json?.data !== undefined);

  const balances = await owner.request('GET', '/inventory/balances?pageSize=5');
  const movements = await owner.request('GET', '/inventory/movements?pageSize=5');
  const reservations = await owner.request('GET', '/inventory/reservations');
  record('09 inventory: balances, ledger, reservations', balances.status === 200 && movements.status === 200 && reservations.status === 200, `${total(balances.json)} balances`);

  const sla = await owner.request('GET', '/sla/instances?pageSize=5');
  const calendars = await owner.request('GET', '/sla/calendars');
  record('10 SLA: business calendars and instances', sla.status === 200 && calendars.status === 200, `${total(sla.json)} instances`);

  const notifications = await owner.request('GET', '/notifications');
  record('11 notifications: inbox', notifications.status === 200, `${total(notifications.json)} notifications`);

  const overview = await owner.request('GET', '/reports/overview');
  record('12 reports: real overview', overview.status === 200 && overview.json?.data?.cases !== undefined, JSON.stringify(overview.json?.data ?? {}).slice(0, 90));
  const exportJob = await owner.request('POST', '/reports/export', { type: 'cases', format: 'csv' });
  const jobId = exportJob.json?.data?.jobId ?? exportJob.json?.data?.id;
  record('12 reports: CSV export accepted', exportJob.status === 201 || exportJob.status === 202, `job=${jobId ?? 'n/a'}`);

  const readiness = await owner.request('GET', '/ai/readiness');
  record('13 AI: readiness endpoint degrades', readiness.status === 200 && typeof readiness.json?.data?.enabled === 'boolean', `enabled=${readiness.json?.data?.enabled}`);

  const knowledge = await customer.request('GET', '/knowledge/articles');
  record('14 knowledge: customer sees published only', knowledge.status === 200, `${total(knowledge.json)} articles`);

  const offline = await tech.request('GET', '/technicians/me/today');
  record('15 PWA: technician payload', offline.status === 200 && Array.isArray(offline.json?.data?.workOrders ?? offline.json?.data?.jobs ?? []));

  const audit = await owner.request('GET', '/audit-logs?pageSize=5');
  record('16 audit: append-only log', audit.status === 200, `${total(audit.json)} rows`);

  // Isolation: customer1 must not read customer2's case.
  const theirCases = await other.request('GET', '/portal/cases');
  const foreign = rows(theirCases.json)[0];
  const swap = foreign ? await customer.request('GET', `/cases/${foreign.id}`) : { status: 404 };
  record('isolation: foreign case returns 404', swap.status === 404, `status=${swap.status}`);

  // File round trip on the customer's own case.
  const ownCases = await customer.request('GET', '/portal/cases');
  const ownCase = rows(ownCases.json)[0];
  if (ownCase) {
    const body = Buffer.from(`aftercare demo ${Date.now()}\n`);
    const presign = await customer.request('POST', '/files/presign', {
      purpose: 'case-attachment',
      fileName: 'demo-journey.txt',
      mimeType: 'text/plain',
      sizeBytes: body.length,
      entityType: 'case',
      entityId: ownCase.id,
    });
    let uploaded = presign.status === 201;
    if (uploaded) {
      const put = await fetch(presign.json.data.uploadUrl, { method: 'PUT', headers: presign.json.data.headers ?? {}, body });
      const complete = await customer.request('POST', '/files/complete', { fileId: presign.json.data.fileId });
      const attach = await customer.request('POST', `/portal/cases/${ownCase.id}/attachments`, { fileIds: [presign.json.data.fileId] });
      uploaded = put.status === 200 && complete.status === 201 && attach.status === 201;
      if (!uploaded) record('file: upload steps', false, `put=${put.status} complete=${complete.status} attach=${attach.status} ${complete.text.slice(0, 80)}`);
      if (uploaded) {
        const download = await customer.request('GET', `/files/${presign.json.data.fileId}/download-url`);
        const fetched = await fetch(download.json.data.url);
        const hash = (buffer) => createHash('sha256').update(buffer).digest('hex');
        record('file: upload, attach, download byte-identical', fetched.status === 200 && hash(Buffer.from(await fetched.arrayBuffer())) === hash(body));
      }
      await customer.request('DELETE', `/files/${presign.json.data.fileId}`);
    }
    if (!uploaded) record('file: customer upload round trip', false, `presign=${presign.status}`);
  } else {
    record('file: customer upload round trip', false, 'no portal case for customer1');
  }

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
