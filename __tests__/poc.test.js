import pocReducer, { initialState, roundIdFor, areaProgress, inspectionKey } from '../src/store/poc';
import { AREAS, findEquipment } from '../src/data/tepeagua';
import { buildVosoaHtml } from '../src/poc/report';
import { parseQr, qrPayload, buildQrLabelsHtml } from '../src/poc/qr';
import { demoGate, normalizeCode } from '../src/poc/demo';

const AREA = AREAS[0];
const EQ = AREA.equipment[0];
const ROUND = roundIdFor(AREA.id, '2026-11-17');
const run = (actions, s = { ...initialState, technician: { name: 'Ana' } }) => actions.reduce(pocReducer, s);

test('catalog matches the VOSOA forms', () => {
  expect(AREAS.map((a) => a.equipment.length)).toEqual([10, 9, 12]);
  const crit = AREAS.flatMap((a) => a.equipment).reduce((m, e) => ({ ...m, [e.criticality]: (m[e.criticality] || 0) + 1 }), {});
  expect(crit).toEqual({ A: 24, B: 7 });
  expect(AREAS[0].equipment.reduce((n, e) => n + e.items.length, 0)).toBe(135);
  expect(findEquipment('HZA0.331-TB1').equipment.items).toHaveLength(17);
  const tunel = findEquipment('HZA0.321-BT1').equipment.items;
  expect(tunel).toHaveLength(18);
  expect(tunel[11].text).toMatch(/detector de metales/);
  expect(tunel[12].allowsNA).toBe(true);
  for (const tag of ['HZA0.331-BT4', 'HZA0.331-BTA']) {
    const items = findEquipment(tag).equipment.items;
    expect(items).toHaveLength(17);
    expect(items[4].text).toMatch(/sensores ópticos/);
  }
  expect(findEquipment('HZA0.331-BT1').equipment.items).toHaveLength(16);
});

test('a Malo becomes an open fault on completion and disappears if changed back', () => {
  const at = 1;
  const base = { areaId: AREA.id, roundId: ROUND, equipmentId: EQ.id, at };
  let s = run([
    { type: 'SET_ALL_GOOD', ...base },
    { type: 'SET_RESULT', ...base, itemId: EQ.items[1].id, patch: { outcome: 'bad', note: 'Fuga' } },
    { type: 'COMPLETE_EQUIPMENT', ...base },
  ]);
  const faults = Object.values(s.faults);
  expect(faults).toHaveLength(1);
  expect(faults[0]).toMatchObject({ status: 'open', criticality: 'B', note: 'Fuga', reportedBy: 'Ana' });
  expect(areaProgress(s, AREA, ROUND)).toMatchObject({ done: 1, bad: 1, points: EQ.items.length });

  s = run(
    [
      { type: 'SET_RESULT', ...base, itemId: EQ.items[1].id, patch: { outcome: 'good' } },
      { type: 'COMPLETE_EQUIPMENT', ...base },
    ],
    s,
  );
  expect(Object.values(s.faults)).toHaveLength(0);
});

test('VOSOA html lists only the reviewed equipment and the signature', () => {
  const base = { areaId: AREA.id, roundId: ROUND, equipmentId: EQ.id, at: Date.now() };
  const s = run([
    { type: 'SET_ALL_GOOD', ...base },
    { type: 'COMPLETE_EQUIPMENT', ...base },
    { type: 'CLOSE_ROUND', roundId: ROUND, comments: 'Todo <ok>', signature: { paths: ['M1,1 L2,2'], width: 300, height: 180 }, at: Date.now() },
  ]);
  const html = buildVosoaHtml(s, ROUND);
  expect(html).toContain(EQ.tag);
  for (const e of AREA.equipment.slice(1)) expect(html).not.toContain(e.tag);
  expect(html).not.toContain('NO REVISADO');
  expect(html).toContain('Equipos revisados: <b>1</b>');
  expect(html).toContain('Todo &lt;ok&gt;');
  expect(html).toContain('<path d="M1,1 L2,2"');
  expect(s.inspections[inspectionKey(ROUND, EQ.id)].completedAt).toBeTruthy();
});

test('only equipment left half-done blocks closing the round', () => {
  const other = AREA.equipment[1];
  const base = { areaId: AREA.id, roundId: ROUND, at: 1 };
  let s = run([
    { type: 'SET_ALL_GOOD', ...base, equipmentId: EQ.id },
    { type: 'COMPLETE_EQUIPMENT', ...base, equipmentId: EQ.id },
  ]);
  expect(areaProgress(s, AREA, ROUND).inProgress).toEqual([]);
  s = run([{ type: 'SET_RESULT', ...base, equipmentId: other.id, itemId: other.items[0].id, patch: { outcome: 'good' } }], s);
  expect(areaProgress(s, AREA, ROUND).inProgress.map((e) => e.id)).toEqual([other.id]);
  s = run([{ type: 'DISCARD_EQUIPMENT', roundId: ROUND, equipmentId: other.id }], s);
  expect(areaProgress(s, AREA, ROUND).inProgress).toEqual([]);
  // un equipo ya terminado no se descarta
  s = run([{ type: 'DISCARD_EQUIPMENT', roundId: ROUND, equipmentId: EQ.id }], s);
  expect(areaProgress(s, AREA, ROUND).done).toBe(1);
});

test('QR codes resolve to their equipment and the label sheet covers all 31', () => {
  expect(parseQr(qrPayload('HZA0.311-TY1')).equipment.name).toBe('Tolva metálica de alimentación');
  expect(parseQr(' vosoa:HZA0.331-BTA ').area.id).toBe('HZA0.331');
  expect(parseQr('HZA0.321-TI1').equipment.id).toBe('HZA0.321-TI1');
  expect(parseQr('https://example.com')).toBeNull();
  const html = buildQrLabelsHtml();
  expect((html.match(/class="label"/g) || []).length).toBe(31);
  expect((html.match(/class="qr"><svg/g) || []).length).toBe(31);
});

test('item galleries go to the fault and to the PDF annex', () => {
  const base = { areaId: AREA.id, roundId: ROUND, equipmentId: EQ.id, at: Date.now() };
  const [first, second] = EQ.items;
  const s = run([
    { type: 'SET_RESULT', ...base, itemId: first.id, patch: { outcome: 'bad', note: 'Fuga', photos: ['ph_a', 'ph_b'] } },
    { type: 'SET_RESULT', ...base, itemId: second.id, patch: { outcome: 'good', photos: ['ph_c'] } },
    { type: 'SET_ALL_GOOD', ...base },
    { type: 'COMPLETE_EQUIPMENT', ...base },
    { type: 'CLOSE_ROUND', roundId: ROUND, comments: '', signature: null, at: Date.now() },
  ]);
  expect(s.faults[`${ROUND}|${first.id}`].photos).toEqual(['ph_a', 'ph_b']);
  const html = buildVosoaHtml(s, ROUND, { ph_a: 'data:image/jpeg;base64,AAA', ph_b: 'data:image/jpeg;base64,BBB', ph_c: 'data:image/jpeg;base64,CCC' });
  expect(html).toContain('Anexo — Evidencia fotográfica');
  expect((html.match(/<img src="data:image\/jpeg/g) || []).length).toBe(3);
});

test('demo gate: code first, blocks when expired, lets the pending sheet close when exhausted', () => {
  const now = Date.parse('2026-12-16T00:00:00Z');
  const future = '2026-12-20T00:00:00Z';
  expect(normalizeCode(' ab12cd34 ')).toBe('AB12-CD34');
  let s = run([]);
  expect(demoGate(s, now)).toBe('code');
  s = run([{ type: 'SET_DEMO', code: 'AB12-CD34', result: { status: 'active', remaining: 5, max: 5, expires_at: future } }], s);
  expect(demoGate(s, now)).toBe('open');
  expect(demoGate(s, Date.parse(future) + 1)).toBe('blocked');
  // Al agotar los 5 equipos con una ronda abierta, se deja cerrar para entregar la hoja.
  const base = { areaId: AREA.id, roundId: ROUND, equipmentId: EQ.id, at: 1 };
  s = run(
    [
      { type: 'SET_ALL_GOOD', ...base },
      { type: 'COMPLETE_EQUIPMENT', ...base },
      { type: 'SET_DEMO', result: { status: 'exhausted', remaining: 0 } },
    ],
    s,
  );
  expect(demoGate(s, now)).toBe('open');
  s = run([{ type: 'CLOSE_ROUND', roundId: ROUND, comments: '', signature: null, at: 2 }], s);
  expect(demoGate(s, now)).toBe('blocked');
  // Reiniciar demo no borra el código.
  expect(run([{ type: 'RESET_DEMO' }], s).demo.code).toBe('AB12-CD34');
  expect(demoGate(run([{ type: 'SET_DEMO', clear: true }], s), now)).toBe('code');
});
